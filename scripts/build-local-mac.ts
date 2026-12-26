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
import * as ChildProcess from "effect/process/ChildProcess";
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner";

import { BuildCommandFailedError } from "./build-desktop-artifact.ts";
import { resolveLocalPlusVersion } from "./lib/plus-version.ts";

class LocalBuildError extends Schema.TaggedError<LocalBuildError>()("LocalBuildError", {
  message: Schema.String,
}) {}

export const buildLocalMac = Effect.fn("buildLocalMac")(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const downloads = path.join(yield* Config.String("HOME"), "Downloads");
  const output = yield* fs.makeTempDirectoryScoped({ prefix: "tplus-code-mac-" });
  const { version } = yield* resolveLocalPlusVersion();
  const run = Effect.fn("buildLocalMac.run")(function* (command: string, args: string[]) {
    const child = yield* spawner.spawn(
      ChildProcess.make(command, args, {
        env: { APP_VERSION: version, CSC_IDENTITY_AUTO_DISCOVERY: "false" },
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

  yield* Console.log(`Building TPlus Code ${version} for macOS arm64`);
  yield* run("pnpm", ["--filter", "@t3tools/web", "build"]);
  yield* run("pnpm", ["--filter", "t3", "build:bundle"]);
  yield* run("pnpm", ["build:desktop"]);
  yield* run("pnpm", [
    "dist:desktop:dmg:arm64",
    "--build-version",
    version,
    "--skip-build",
    "--output-dir",
    output,
  ]);
  const images = (yield* fs.readDirectory(output)).filter((name) => name.endsWith(".dmg"));
  const [image] = images;
  if (!image || images.length !== 1) {
    return yield* new LocalBuildError({ message: "Expected one macOS disk image." });
  }
  const source = path.join(output, image);
  const destination = path.join(downloads, image);
  yield* run("hdiutil", ["verify", source]);
  yield* fs.makeDirectory(downloads, { recursive: true });
  yield* fs.copyFile(source, destination);
  yield* Console.log(`Saved ${destination}`);
  yield* run("open", ["-R", destination]);
});

if (import.meta.main) {
  const command = Command.make("build-local-mac", {}, () => buildLocalMac().pipe(Effect.scoped));
  Command.run(command, { version: "0.0.0" }).pipe(
    Effect.provide(NodeServices.layer),
    NodeRuntime.runMain,
  );
}
