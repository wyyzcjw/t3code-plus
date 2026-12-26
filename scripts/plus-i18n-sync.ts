#!/usr/bin/env node
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Command from "effect/cli/Command";
import * as Flag from "effect/cli/Flag";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

const TRANSLATION_APPS = [
  { name: "web", dir: "apps/web/src/i18n/translations", cwd: "apps/web", canGenerate: true },
  {
    name: "mobile",
    dir: "apps/mobile/src/i18n/translations",
    cwd: "apps/mobile",
    canGenerate: true,
  },
  {
    name: "desktop",
    dir: "apps/desktop/src/i18n/translations",
    cwd: "apps/desktop",
    canGenerate: false,
  },
] as const;

const CatalogJson = Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown));
const CatalogPrettyJson = Schema.fromJsonString(Schema.Record(Schema.String, Schema.Unknown), {
  space: 2,
});
const UnknownJson = Schema.fromJsonString(Schema.Unknown);
const decodeCatalog = Schema.decodeUnknownEffect(CatalogJson);
const encodeCatalogPretty = Schema.encodeUnknownEffect(CatalogPrettyJson);
const encodeUnknownJson = Schema.encodeUnknownEffect(UnknownJson);

const checkCatalogs = Effect.fn("PlusI18n.checkCatalogs")(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const errors: string[] = [];

  for (const app of TRANSLATION_APPS) {
    const files = (yield* fs.readDirectory(app.dir))
      .filter((name) => name.endsWith(".json"))
      .toSorted();
    const enPath = path.join(app.dir, "en.json");
    const enRaw = yield* fs.readFileString(enPath);
    const enCatalog = yield* decodeCatalog(enRaw);
    const enKeys = new Set(Object.keys(enCatalog));

    for (const file of files) {
      const fullPath = path.join(app.dir, file);
      const raw = yield* fs.readFileString(fullPath);
      if (raw.includes("T3 Code")) {
        errors.push(`${fullPath}: contains upstream branding "T3 Code"`);
      }
      if (file === "en.json") continue;
      const localeKeys = new Set(Object.keys(yield* decodeCatalog(raw)));
      const missing = [...enKeys].filter((key) => !localeKeys.has(key));
      const extra = [...localeKeys].filter((key) => !enKeys.has(key));
      if (missing.length > 0 || extra.length > 0) {
        errors.push(
          `${fullPath}: drifted from en.json (missing=${missing.length}, extra=${extra.length})`,
        );
      }
    }
  }

  if (errors.length > 0) {
    return yield* Effect.fail(errors.join("\n"));
  }
  yield* Console.log("Plus i18n catalogs OK (key parity + zero upstream brand drift).");
});

const diffAndOptionalApply = Effect.fn("PlusI18n.diffAndOptionalApply")(function* (
  applyEn: boolean,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const summary: Record<string, Record<string, unknown>> = {};

  for (const app of TRANSLATION_APPS) {
    if (!app.canGenerate) continue;
    const files = (yield* fs.readDirectory(app.dir)).filter((name) => name.endsWith(".json"));
    const snapshot = new Map<string, Uint8Array>();
    for (const file of files) {
      const fullPath = path.join(app.dir, file);
      snapshot.set(fullPath, yield* fs.readFile(fullPath));
    }

    const enPath = path.join(app.dir, "en.json");
    const beforeEn = yield* decodeCatalog(yield* fs.readFileString(enPath));

    const restore = Effect.forEach(
      snapshot.entries(),
      ([fullPath, bytes]) => fs.writeFile(fullPath, bytes),
      { discard: true },
    ).pipe(Effect.ignore);

    const generatedEn = yield* Effect.ensuring(
      Effect.gen(function* () {
        const exitCode = yield* spawner.exitCode(
          ChildProcess.make("vp", ["run", "i18n:generate"], {
            cwd: app.cwd,
            stdout: "ignore",
            stderr: "ignore",
          }),
        );
        if (exitCode !== 0) {
          return yield* Effect.fail(`gt generate failed in ${app.cwd} (exit ${exitCode})`);
        }
        return yield* decodeCatalog(yield* fs.readFileString(enPath));
      }),
      restore,
    );

    const added: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(generatedEn)) {
      if (!(key in beforeEn)) {
        const serialized = yield* encodeUnknownJson(value);
        if (serialized.includes("T3 Code")) {
          yield* Console.warn(
            `[warn] ${app.name} key ${key} contains "T3 Code" in source; review copy.`,
          );
        }
        added[key] = value;
      }
    }
    summary[app.name] = added;

    if (applyEn && Object.keys(added).length > 0) {
      const merged = { ...beforeEn, ...added };
      const encoded = yield* encodeCatalogPretty(merged);
      yield* fs.writeFileString(enPath, `${encoded}\n`);
    }
  }

  let totalAdded = 0;
  for (const [appName, added] of Object.entries(summary)) {
    const count = Object.keys(added).length;
    totalAdded += count;
    yield* Console.log(`=== ${appName}: ${count} new key(s) ===`);
    if (count > 0) {
      yield* Console.log(yield* encodeCatalogPretty(added));
    }
  }
  if (totalAdded === 0) {
    yield* Console.log("No new i18n keys to add.");
  } else if (applyEn) {
    yield* Console.log(
      `Applied ${totalAdded} new key(s) to en.json only (existing translations & branding preserved). Translate matching keys in all other locales and run --check.`,
    );
  }
});

const command = Command.make(
  "plus-i18n-sync",
  {
    check: Flag.Boolean("check").pipe(Flag.withDefault(false)),
    diff: Flag.Boolean("diff").pipe(Flag.withDefault(false)),
    applyEn: Flag.Boolean("apply-en").pipe(Flag.withDefault(false)),
  },
  Effect.fn("PlusI18n.main")(function* ({ diff, applyEn }) {
    if (diff || applyEn) {
      yield* diffAndOptionalApply(applyEn);
      return;
    }
    yield* checkCatalogs();
  }),
);

if (import.meta.main) {
  Command.run(command, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
}
