import { describe, expect, it } from "vite-plus/test";

import {
  compareSemverTag,
  filterIgnoredCommits,
  isStableReleaseTag,
  pickLatestStableTag,
  readLatestStableRelease,
} from "./plus-audit-sources.ts";
import { classifySyncPaths, validateCiManualDispatchOnly } from "./plus-guard.ts";

describe("plus-guard sync buckets & CI trigger protection", () => {
  it("classifies upstream changed paths into red, yellow, plus-isolated, other, and green buckets", () => {
    const upstreamChanged = [
      "apps/web/src/components/ChatView.tsx",
      "apps/web/src/i18n/translations/zh.json",
      ".github/workflows/ci.yml",
      "apps/mobile/app.config.ts",
      "apps/web/src/plus/registry.ts",
      "apps/server/src/unrelated.ts",
      "apps/server/src/fork-touched.ts",
    ];
    const forkChanged = new Set([
      "apps/web/src/components/ChatView.tsx",
      "apps/server/src/fork-touched.ts",
    ]);

    const buckets = classifySyncPaths(upstreamChanged, forkChanged);
    expect(buckets.red).toEqual(["apps/web/src/components/ChatView.tsx"]);
    expect(buckets.yellow).toEqual([
      "apps/web/src/i18n/translations/zh.json",
      ".github/workflows/ci.yml",
      "apps/mobile/app.config.ts",
    ]);
    expect(buckets.plusIsolated).toEqual(["apps/web/src/plus/registry.ts"]);
    expect(buckets.otherOverlap).toEqual(["apps/server/src/fork-touched.ts"]);
    expect(buckets.greenCount).toBe(1);
  });

  it("enforces workflow_dispatch-only triggers on upstream ci.yml", () => {
    expect(
      validateCiManualDispatchOnly("name: CI\non:\n  workflow_dispatch:\n\njobs:\n"),
    ).toBeNull();
    expect(
      validateCiManualDispatchOnly(
        "name: CI\non:\n  push:\n    branches: [main]\n  workflow_dispatch:\n",
      ),
    ).toContain("workflow_dispatch");
  });
});

describe("plus-audit-sources semver and ignored-commit filtering", () => {
  it("picks only formal stable semver tags and ignores nightly/prereleases", () => {
    expect(isStableReleaseTag("v0.1.18")).toBe(true);
    expect(isStableReleaseTag("v0.1.18-nightly.1")).toBe(false);
    expect(isStableReleaseTag("v0.1.18-beta.2")).toBe(false);
    expect(compareSemverTag("v0.1.18", "v0.1.17")).toBeGreaterThan(0);
    expect(pickLatestStableTag(["v0.1.17", "v0.1.19-nightly.1", "v0.1.18", "v0.2.0-rc.1"])).toBe(
      "v0.1.18",
    );
  });

  it("finds the highest published stable across nightly-only pages and later backports", async () => {
    const release = (tag_name: string, prerelease = false, draft = false) => ({
      tag_name,
      prerelease,
      draft,
    });
    const latest = await readLatestStableRelease(async (page, perPage) => {
      const nightly = release("v0.2.0-nightly.1", true);
      if (page === 1) return Array.from({ length: perPage }, () => nightly);
      if (page === 2) {
        return [release("v0.1.9"), ...Array.from({ length: perPage - 1 }, () => nightly)];
      }
      return [release("v0.1.18"), release("v0.3.0", true), release("v0.4.0", false, true)];
    });
    expect(latest).toBe("v0.1.18");
  });

  it("reports missing stable releases and incomplete scans instead of returning no update", async () => {
    await expect(readLatestStableRelease(async () => [])).rejects.toThrow("No published stable");
    await expect(
      readLatestStableRelease(async (_page, perPage) =>
        Array.from({ length: perPage }, () => ({
          tag_name: "v0.1.17",
          prerelease: false,
          draft: false,
        })),
      ),
    ).rejects.toThrow("page limit");
  });

  it("filters commits listed in ignoredCommits by short or full SHA prefix", () => {
    const commits = [
      { sha: "1111aaaa", fullSha: "1111aaaa0000", date: "2026-12-22", subject: "keep me" },
      { sha: "2222bbbb", fullSha: "2222bbbb9999", date: "2026-12-22", subject: "ignore me" },
    ];
    expect(filterIgnoredCommits(commits, ["2222bbbb"])).toEqual([commits[0]]);
  });
});
