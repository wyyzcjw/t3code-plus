// oxlint-disable effecttsgo/node-builtin-import -- Exercises Git tag and baselines discovery against temporary repositories.
import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodeOS from "node:os";
import * as NodePath from "node:path";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { it } from "@effect/vitest";
import * as Effect from "effect/Effect";
import { expect } from "vite-plus/test";

import {
  formatLocalPlusBuildVersion,
  parsePlusReleaseTag,
  resolveLocalPlusVersion,
  selectLatestPlusReleaseTag,
} from "./plus-version.ts";

function makeTempRepo() {
  const root = NodeFS.mkdtempSync(NodePath.join(NodeOS.tmpdir(), "plus-version-"));
  const git = (...args: ReadonlyArray<string>) =>
    NodeChildProcess.execFileSync(
      "git",
      ["-c", "user.name=Test", "-c", "user.email=test@example.com", ...args],
      { cwd: root, stdio: "pipe" },
    );
  const writeBaselines = (releaseVersion: string) => {
    const target = NodePath.join(root, "docs/plus/baselines.json");
    NodeFS.mkdirSync(NodePath.dirname(target), { recursive: true });
    NodeFS.writeFileSync(target, JSON.stringify({ releaseVersion }));
  };
  git("init", "--quiet");
  NodeFS.writeFileSync(NodePath.join(root, "README.md"), "init\n");
  git("add", ".");
  git("commit", "--quiet", "--no-gpg-sign", "-m", "init");

  return {
    root,
    git,
    writeBaselines,
    [Symbol.dispose]: () => NodeFS.rmSync(root, { recursive: true, force: true }),
  };
}

it("compares Plus release tags numerically rather than lexicographically", () => {
  expect(parsePlusReleaseTag("v0.1.17-plus.10")).toEqual({
    tag: "v0.1.17-plus.10",
    major: 0,
    minor: 1,
    patch: 17,
    plus: 10,
  });
  expect(parsePlusReleaseTag("v0.1.17")).toBeNull();
  expect(
    selectLatestPlusReleaseTag(["v0.1.17-plus.7", "v0.1.17-plus.9", "v0.1.17-plus.10", "invalid"]),
  ).toBe("v0.1.17-plus.10");
  expect(selectLatestPlusReleaseTag(["v0.1.17-plus.99", "v0.1.18-plus.1"])).toBe("v0.1.18-plus.1");
  expect(formatLocalPlusBuildVersion("v0.1.17-plus.9", 1798000000000)).toBe(
    "0.1.17-plus.9.local.1798000000000",
  );
});

it.effect("prefers docs/plus/baselines.json when local git tags lag behind", () =>
  Effect.gen(function* () {
    using repo = makeTempRepo();
    repo.git("tag", "v0.1.17-plus.7");
    repo.writeBaselines("v0.1.17-plus.9");

    const resolved = yield* resolveLocalPlusVersion({ repoRoot: repo.root });
    expect(resolved.tag).toBe("v0.1.17-plus.9");
    expect(resolved.version).toMatch(/^0\.1\.17-plus\.9\.local\.\d+$/);
  }).pipe(Effect.provide(NodeServices.layer)),
);

it.effect("picks a newer reachable git tag when it exceeds baselines.json", () =>
  Effect.gen(function* () {
    using repo = makeTempRepo();
    repo.writeBaselines("v0.1.17-plus.9");
    repo.git("tag", "v0.1.17-plus.10");

    const resolved = yield* resolveLocalPlusVersion({ repoRoot: repo.root });
    expect(resolved.tag).toBe("v0.1.17-plus.10");
    expect(resolved.version).toMatch(/^0\.1\.17-plus\.10\.local\.\d+$/);
  }).pipe(Effect.provide(NodeServices.layer)),
);
