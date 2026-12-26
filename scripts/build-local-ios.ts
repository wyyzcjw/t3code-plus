#!/usr/bin/env node

import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import * as NodeServices from "@effect/platform-node/NodeServices";
import * as Config from "effect/Config";
import * as Console from "effect/Console";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Command from "effect/cli/Command";
import * as Flag from "effect/cli/Flag";
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import { BuildCommandFailedError } from "./build-desktop-artifact.ts";
import { resolveLocalPlusVersion } from "./lib/plus-version.ts";

class LocalIosBuildError extends Schema.TaggedError<LocalIosBuildError>()("LocalIosBuildError", {
  message: Schema.String,
}) {}

const withTemporaryPublicEnv = Effect.fn("buildLocalIos.withTemporaryPublicEnv")(function* (
  repoRoot: string,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const envPath = path.join(repoRoot, ".env");
  const examplePath = path.join(repoRoot, ".env.example");

  return yield* Effect.acquireRelease(
    Effect.gen(function* () {
      const existed = yield* fs.exists(envPath);
      if (!existed && (yield* fs.exists(examplePath))) {
        yield* fs.copyFile(examplePath, envPath);
        return true;
      }
      return false;
    }),
    (created) => (created ? fs.remove(envPath, { force: true }).pipe(Effect.ignore) : Effect.void),
  );
});

export const buildLocalIos = Effect.fn("buildLocalIos")(function* (options: {
  readonly skipPrebuild: boolean;
  readonly skipPodInstall: boolean;
}) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const repoRoot = yield* path.fromFileUrl(new URL("..", import.meta.url));
  const mobileRoot = path.join(repoRoot, "apps/mobile");
  const iosRoot = path.join(mobileRoot, "ios");
  const downloads = path.join(yield* Config.String("HOME"), "Downloads");
  const stage = yield* fs.makeTempDirectoryScoped({ prefix: "tplus-code-ios-" });
  const { version } = yield* resolveLocalPlusVersion({ repoRoot });

  const run = Effect.fn("buildLocalIos.run")(function* (
    command: string,
    args: ReadonlyArray<string>,
    cwd: string,
    env: Record<string, string> = {},
  ) {
    const child = yield* spawner.spawn(
      ChildProcess.make(command, [...args], {
        cwd,
        env,
        extendEnv: true,
        stdout: "inherit",
        stderr: "inherit",
      }),
    );
    const exitCode = Number(yield* child.exitCode);
    if (exitCode !== 0) {
      return yield* new BuildCommandFailedError({
        command: [command, ...args].join(" "),
        exitCode,
      });
    }
  });

  yield* Console.log(`Building TPlus Code ${version} for iOS arm64 (unsigned IPA)`);
  yield* withTemporaryPublicEnv(repoRoot);

  if (!options.skipPrebuild) {
    yield* run("npx", ["expo", "prebuild", "--clean", "--platform", "ios"], mobileRoot, {
      APP_VARIANT: "production",
      EXPO_NO_GIT_STATUS: "1",
    });
  }
  if (!options.skipPodInstall) {
    yield* run("pod", ["install"], iosRoot, { LANG: "en_US.UTF-8" });
  }

  const iosEntries = yield* fs.readDirectory(iosRoot);
  const workspace = iosEntries.find((entry) => entry.endsWith(".xcworkspace"));
  if (!workspace) {
    return yield* new LocalIosBuildError({
      message: "No .xcworkspace found in apps/mobile/ios. Run without --skip-pod-install.",
    });
  }
  const scheme = workspace.slice(0, -".xcworkspace".length);
  yield* run(
    "xcodebuild",
    [
      "-workspace",
      workspace,
      "-scheme",
      scheme,
      "-configuration",
      "Release",
      "-sdk",
      "iphoneos",
      "-derivedDataPath",
      "build",
      "CODE_SIGNING_ALLOWED=NO",
      "CODE_SIGNING_REQUIRED=NO",
      "build",
    ],
    iosRoot,
    { APP_VARIANT: "production" },
  );

  const productsDir = path.join(iosRoot, "build/Build/Products/Release-iphoneos");
  const appName = (yield* fs.readDirectory(productsDir)).find((entry) => entry.endsWith(".app"));
  if (!appName) {
    return yield* new LocalIosBuildError({
      message: `No .app bundle found under ${productsDir}.`,
    });
  }

  const payloadDir = path.join(stage, "Payload");
  const ipaName = `TPlus-Code-${version}-ios-arm64.ipa`;
  const stagedIpa = path.join(stage, ipaName);
  yield* fs.makeDirectory(payloadDir, { recursive: true });
  yield* run("cp", ["-R", path.join(productsDir, appName), `${payloadDir}/`], stage);
  yield* run("zip", ["-qry", ipaName, "Payload"], stage);
  yield* run("unzip", ["-tq", stagedIpa], stage);

  const destination = path.join(downloads, ipaName);
  yield* fs.makeDirectory(downloads, { recursive: true });
  yield* fs.copyFile(stagedIpa, destination);
  yield* Console.log(`Saved ${destination}`);
  yield* run("open", ["-R", destination], stage);
});

if (import.meta.main) {
  const command = Command.make(
    "build-local-ios",
    {
      skipPrebuild: Flag.Boolean("skip-prebuild").pipe(
        Flag.withDefault(false),
        Flag.withDescription(
          "Reuse existing apps/mobile/ios without running expo prebuild --clean.",
        ),
      ),
      skipPodInstall: Flag.Boolean("skip-pod-install").pipe(
        Flag.withDefault(false),
        Flag.withDescription("Skip running CocoaPods install before xcodebuild."),
      ),
    },
    (flags) => buildLocalIos(flags).pipe(Effect.scoped),
  );
  Command.run(command, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
}
