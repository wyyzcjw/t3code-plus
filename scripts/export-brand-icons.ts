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
import sharp from "sharp";
import { DEVELOPMENT_PUBLIC_ICON_OVERRIDES } from "./lib/brand-assets.ts";
import { encodePngIco, WINDOWS_ICON_SIZES } from "./lib/icon-export.ts";
export class IconExportFileSystemError extends Schema.TaggedError<IconExportFileSystemError>()(
  "IconExportFileSystemError",
  {
    operation: Schema.Literals([
      "resolve-repository-root",
      "check-path",
      "read-file",
      "make-directory",
      "make-temp-file",
      "write-file",
      "rename-file",
    ]),
    path: Schema.String,
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return `Icon export file-system operation '${this.operation}' failed for ${this.path}.`;
  }
}

export class IconExportEncodingError extends Schema.TaggedError<IconExportEncodingError>()(
  "IconExportEncodingError",
  {
    variant: Schema.String,
    cause: Schema.Defect(),
  },
) {
  override get message(): string {
    return `Failed to render assets for the ${this.variant} icon.`;
  }
}

export class IconExportAssetsStaleError extends Schema.TaggedError<IconExportAssetsStaleError>()(
  "IconExportAssetsStaleError",
  {
    paths: Schema.Array(Schema.String),
  },
) {
  override get message(): string {
    return `Generated icon assets are stale:\n${this.paths.map((path) => `- ${path}`).join("\n")}`;
  }
}

const RepositoryRoot = Effect.service(Path.Path).pipe(
  Effect.flatMap((path) => path.fromFileUrl(new URL("..", import.meta.url))),
  Effect.mapError(
    (cause) =>
      new IconExportFileSystemError({
        operation: "resolve-repository-root",
        path: new URL("..", import.meta.url).pathname,
        cause,
      }),
  ),
);
const writeAtomically = Effect.fn("iconExport.writeAtomically")(function* (
  repositoryRoot: string,
  relativePath: string,
  contents: Buffer,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const targetPath = path.join(repositoryRoot, relativePath);
  const targetDirectory = path.dirname(targetPath);
  yield* fs.makeDirectory(targetDirectory, { recursive: true }).pipe(
    Effect.mapError(
      (cause) =>
        new IconExportFileSystemError({
          operation: "make-directory",
          path: targetDirectory,
          cause,
        }),
    ),
  );
  const temporaryPath = yield* fs
    .makeTempFileScoped({
      directory: targetDirectory,
      prefix: ".t3-icon-export-",
      suffix: ".tmp",
    })
    .pipe(
      Effect.mapError(
        (cause) =>
          new IconExportFileSystemError({
            operation: "make-temp-file",
            path: targetDirectory,
            cause,
          }),
      ),
    );
  yield* fs.writeFile(temporaryPath, contents).pipe(
    Effect.mapError(
      (cause) =>
        new IconExportFileSystemError({
          operation: "write-file",
          path: temporaryPath,
          cause,
        }),
    ),
  );
  yield* fs.rename(temporaryPath, targetPath).pipe(
    Effect.mapError(
      (cause) =>
        new IconExportFileSystemError({
          operation: "rename-file",
          path: targetPath,
          cause,
        }),
    ),
  );
});

const isCurrent = Effect.fn("iconExport.isCurrent")(function* (
  repositoryRoot: string,
  relativePath: string,
  expected: Buffer,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const targetPath = path.join(repositoryRoot, relativePath);
  const exists = yield* fs.exists(targetPath).pipe(
    Effect.mapError(
      (cause) =>
        new IconExportFileSystemError({
          operation: "check-path",
          path: targetPath,
          cause,
        }),
    ),
  );
  if (!exists) return false;

  const actual = yield* fs.readFile(targetPath).pipe(
    Effect.mapError(
      (cause) =>
        new IconExportFileSystemError({
          operation: "read-file",
          path: targetPath,
          cause,
        }),
    ),
  );
  return Buffer.from(actual).equals(expected);
});

export const exportBrandIcons = Effect.fn("exportBrandIcons")(function* (
  checkOnly: boolean,
  androidOnly = false,
) {
  const fs = yield* FileSystem.FileSystem;
  const repositoryRoot = yield* RepositoryRoot;
  const path = yield* Path.Path;
  const source = yield* fs.readFile(path.join(repositoryRoot, "assets/codeplus/source.png"));
  const mask = yield* fs.readFile(path.join(repositoryRoot, "assets/codeplus/logo.svg"));
  const generated = yield* Effect.tryPromise({
    try: async () => {
      const outputs = new Map<string, Buffer>();
      const mobile = "apps/mobile/assets";
      const clear = { r: 0, g: 0, b: 0, alpha: 0 };
      const stencil = (width: number, size: number) =>
        sharp(mask)
          .negate({ alpha: false })
          .resize(width)
          .png()
          .toBuffer()
          .then((input) =>
            sharp({ create: { width: size, height: size, channels: 4, background: clear } })
              .composite([{ input }])
              .png()
              .toBuffer(),
          );
      const monochrome = await stencil(207, 432);
      const foreground = await sharp(source)
        .extract({ left: 270, top: 406, width: 725, height: 462 })
        .resize(207, 132)
        .extend({ top: 150, bottom: 150, left: 112, right: 113, background: clear })
        .composite([{ input: monochrome, blend: "dest-in" }])
        .png()
        .toBuffer();
      outputs.set(`${mobile}/android-icon-foreground.png`, foreground);
      outputs.set(`${mobile}/android-icon-mark.png`, monochrome);
      outputs.set(`${mobile}/android-notification-icon.png`, await stencil(88, 96));
      outputs.set(
        "apps/mobile-nitro/android/app/src/main/res/drawable-nodpi/ic_launcher_foreground.png",
        foreground,
      );
      const background = await sharp({
        create: { width: 432, height: 432, channels: 3, background: "#000" },
      })
        .png()
        .toBuffer();
      for (const channel of ["dev", "nightly"])
        outputs.set(`${mobile}/android-icon-background-${channel}.png`, background);
      if (androidOnly) return outputs;
      const png = (size: number) => sharp(source).resize(size).png().toBuffer();
      const desktop = await png(1024);
      // The OS supplies the mask. Keep the original black tile flush with its edges.
      const tile = sharp(source)
        .extract({ left: 125, top: 125, width: 1004, height: 1004 })
        .flatten({ background: "#000" });
      const appleTile = await tile.clone().resize(1024).png().toBuffer();
      const renditions = [];
      for (const size of WINDOWS_ICON_SIZES) {
        renditions.push({ size, contents: await png(size) });
      }
      const ico = encodePngIco(renditions);
      const web = new Map([
        ["favicon.ico", ico],
        ["favicon-16x16.png", await png(16)],
        ["favicon-32x32.png", await png(32)],
        ["apple-touch-180.png", await tile.clone().resize(180).png().toBuffer()],
        ["icon-192x192.png", await png(192)],
        ["icon-512x512.png", await png(512)],
      ]);
      outputs.set("assets/codeplus/icon-1024.png", desktop);
      // Finder adds a second rounded backing when the ICNS already includes transparent padding.
      outputs.set("assets/codeplus/macos-1024.png", appleTile);
      outputs.set("assets/codeplus/ios-1024.png", appleTile);
      // Keep the glossy rim out of the Home Screen transition while preserving the T+ gradient.
      const iosHomeIcon = await sharp(appleTile)
        .extract({ left: 112, top: 240, width: 800, height: 544 })
        .extend({ left: 112, right: 112, top: 240, bottom: 240, background: "#000" })
        .png()
        .toBuffer();
      outputs.set("assets/codeplus/ios-home-1024.png", iosHomeIcon);
      outputs.set("assets/codeplus/windows.ico", ico);
      for (const [file, data] of web) {
        outputs.set(`assets/codeplus/${file}`, data);
        const name = file.replace("180", "icon");
        if (!name.startsWith("icon-")) outputs.set(`apps/marketing/public/${name}`, data);
        if (name === "favicon.ico" || name === "apple-touch-icon.png")
          outputs.set(`apps/docs/public/${name}`, data);
      }
      const marketing = await sharp(desktop).webp({ quality: 95 }).toBuffer();
      outputs.set("apps/marketing/src/assets/icon.webp", marketing);
      outputs.set("apps/marketing/src/assets/icon-nightly.webp", marketing);
      for (const [channel, prefix, webPrefix] of [
        ["dev", "blueprint", "blueprint"],
        ["nightly", "nightly", "nightly"],
        ["prod", "black", "t3-black"],
      ] as const) {
        const base = `assets/${channel}/${prefix}`;
        outputs.set(`${base}-macos-1024.png`, appleTile);
        outputs.set(`${base}-universal-1024.png`, desktop);
        outputs.set(`${base}-ios-1024.png`, appleTile);
        outputs.set(`assets/${channel}/${webPrefix}-windows.ico`, ico);
        for (const [file, data] of web)
          outputs.set(`assets/${channel}/${webPrefix}-web-${file}`, data);
      }
      for (const root of [
        "assets/codeplus/app-icon.icon",
        "assets/dev/app-icon.icon",
        "assets/prod/app-icon.icon",
        "assets/nightly/app-icon.icon",
        "apps/mobile-nitro/ios/ReactNitro/AppIcon.icon",
      ]) {
        outputs.set(`${root}/Assets/artwork.png`, appleTile);
      }
      const mark = await sharp(source)
        .resize(420, 324, { fit: "contain", background: clear })
        .png()
        .toBuffer();
      for (const scheme of ["dark", "light"]) {
        const dir = `${mobile}/welcome-motion${scheme === "light" ? "/light" : ""}`;
        outputs.set(`${dir}/mark.png`, mark);
        // Match the initial position and opacity in welcomeMotion.motion(layer, 0).
        const horizon = await sharp(path.join(repositoryRoot, dir, "horizon.jpg"))
          .extract({ left: 0, top: 0, width: 1920, height: 1044 })
          .ensureAlpha(0.28)
          .png()
          .toBuffer();
        const splash = await sharp({
          create: {
            width: 1920,
            height: 1140,
            channels: 3,
            background: scheme === "light" ? "#fff" : "#000",
          },
        })
          .composite([
            { input: horizon, left: 0, top: 96 },
            { input: mark, left: 750, top: 342 },
          ])
          .png()
          .toBuffer();
        outputs.set(`${mobile}/splash/welcome-${scheme}.png`, splash);
      }
      return outputs;
    },
    catch: (cause) => new IconExportEncodingError({ variant: "TPlus", cause }),
  });

  for (const override of androidOnly ? [] : DEVELOPMENT_PUBLIC_ICON_OVERRIDES) {
    const sourceContents = generated.get(override.sourceRelativePath);
    if (sourceContents === undefined) {
      return yield* Effect.die(
        new Error(`Generated development web icon is missing: ${override.sourceRelativePath}`),
      );
    }
    generated.set(override.targetRelativePath, sourceContents);
  }

  if (checkOnly) {
    const stale = yield* Effect.filter(
      [...generated.entries()],
      ([relativePath, contents]) =>
        isCurrent(repositoryRoot, relativePath, contents).pipe(Effect.map((current) => !current)),
      { concurrency: "unbounded" },
    );
    if (stale.length > 0) {
      return yield* new IconExportAssetsStaleError({
        paths: stale.map(([relativePath]) => relativePath),
      });
    }
    yield* Console.log(`All ${generated.size} generated icon assets are current.`);
    return;
  }

  yield* Effect.forEach(
    generated,
    ([relativePath, contents]) => writeAtomically(repositoryRoot, relativePath, contents),
    { concurrency: 1, discard: true },
  );
  yield* Console.log(`Updated ${generated.size} generated icon assets.`);
});

export const exportBrandIconsCommand = Command.make(
  "export-brand-icons",
  {
    check: Flag.Boolean("check").pipe(
      Flag.withDescription("Verify generated icon assets without modifying files."),
      Flag.withDefault(false),
    ),
  },
  ({ check }) => exportBrandIcons(check).pipe(Effect.scoped),
).pipe(
  Command.withDescription(
    "Export development, preview, and production assets from the TPlus source PNG.",
  ),
);

if (import.meta.main) {
  Command.run(exportBrandIconsCommand, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
}
