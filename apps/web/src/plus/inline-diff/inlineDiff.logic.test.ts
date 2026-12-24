import { describe, expect, it } from "vite-plus/test";

import {
  INLINE_DIFF_INITIAL_ROWS,
  INLINE_DIFF_MAX_PARSED_ROWS,
  nextVisibleRowCount,
  parseUnifiedDiffRows,
  selectFallbackFilePatch,
  selectFilePatch,
  resolveInlineDiffOpenAction,
  resolveFallbackWorkspacePath,
} from "./inlineDiff.logic";

const PATCH = [
  "diff --git a/src/app.ts b/src/app.ts",
  "index 1111111..2222222 100644",
  "--- a/src/app.ts",
  "+++ b/src/app.ts",
  "@@ -10,3 +10,4 @@ function main() {",
  " const a = 1;",
  "-const b = 2;",
  "+const b = 3;",
  "+const c = 4;",
  " const d = 5;",
  "@@ -30,2 +31,2 @@",
  " keep",
  "-old",
  "+new",
  "\\ No newline at end of file",
].join("\n");

describe("parseUnifiedDiffRows", () => {
  it("parses file, add, delete and context rows with line numbers and signs", () => {
    const parsed = parseUnifiedDiffRows(PATCH);
    expect(parsed.filePaths).toEqual(["src/app.ts"]);
    expect(parsed.additions).toBe(3);
    expect(parsed.deletions).toBe(2);
    expect(parsed.isBinary).toBe(false);
    expect(parsed.rows[0]).toMatchObject({ kind: "file", filePath: "src/app.ts" });
    const body = parsed.rows.filter((row) => row.kind !== "file" && row.kind !== "hunk");
    expect(body.map((row) => [row.kind, row.oldLine, row.newLine, row.sign])).toEqual([
      ["ctx", 10, 10, " "],
      ["del", 11, null, "-"],
      ["add", null, 11, "+"],
      ["add", null, 12, "+"],
      ["ctx", 12, 13, " "],
      ["ctx", 30, 31, " "],
      ["del", 31, null, "-"],
      ["add", null, 32, "+"],
    ]);
    // The second hunk is separated, the first is not.
    expect(parsed.rows.filter((row) => row.kind === "hunk")).toHaveLength(1);
  });

  it("handles bare hunks and header-only patches without diff --git", () => {
    const bare = parseUnifiedDiffRows("@@ -1,1 +1,1 @@\n-a\n+b\n");
    expect(bare.additions).toBe(1);
    expect(bare.deletions).toBe(1);
    expect(bare.filePaths).toEqual([]);

    const headerOnly = parseUnifiedDiffRows("--- a/x.md\n+++ b/x.md\n@@ -1 +1 @@\n-a\n+b\n");
    expect(headerOnly.filePaths).toEqual(["x.md"]);
  });

  it("marks binary patches and skips their payload", () => {
    const parsed = parseUnifiedDiffRows(
      [
        "diff --git a/logo.png b/logo.png",
        "GIT binary patch",
        "literal 3",
        "KcmZQzU|?vn",
        "diff --git a/readme.md b/readme.md",
        "--- a/readme.md",
        "+++ b/readme.md",
        "@@ -1 +1 @@",
        "-a",
        "+b",
      ].join("\n"),
    );
    expect(parsed.isBinary).toBe(true);
    expect(parsed.filePaths).toEqual(["logo.png", "readme.md"]);
    expect(parsed.additions).toBe(1);
  });

  it("returns an empty result for missing or blank patches", () => {
    for (const input of [undefined, "", "  \n"]) {
      const parsed = parseUnifiedDiffRows(input);
      expect(parsed.rows).toEqual([]);
      expect(parsed.rowCount).toBe(0);
    }
  });

  it("caps stored rows but keeps complete counts", () => {
    const lines = ["@@ -1,1 +1,20000 @@"];
    for (let index = 0; index < INLINE_DIFF_MAX_PARSED_ROWS + 500; index += 1) {
      lines.push(`+line ${index}`);
    }
    const parsed = parseUnifiedDiffRows(lines.join("\n"));
    expect(parsed.rows).toHaveLength(INLINE_DIFF_MAX_PARSED_ROWS);
    expect(parsed.rowCount).toBe(INLINE_DIFF_MAX_PARSED_ROWS + 500);
    expect(parsed.additions).toBe(INLINE_DIFF_MAX_PARSED_ROWS + 500);
    expect(parsed.parseTruncated).toBe(true);
  });
});

describe("nextVisibleRowCount", () => {
  it("steps up from the initial limit and clamps to the total", () => {
    expect(nextVisibleRowCount(INLINE_DIFF_INITIAL_ROWS, 5_000)).toBe(
      INLINE_DIFF_INITIAL_ROWS + 1_000,
    );
    expect(nextVisibleRowCount(4_500, 5_000)).toBe(5_000);
    expect(nextVisibleRowCount(100, 200)).toBe(200);
  });
});

describe("resolveInlineDiffOpenAction", () => {
  it("prefers the files explorer only when E8 is on and registered", () => {
    expect(
      resolveInlineDiffOpenAction({
        filesExplorerEnabled: true,
        hasFilesReveal: true,
        hasUpstreamOpen: true,
      }),
    ).toBe("files-explorer");
    // E8 switch on but not implemented yet: degrade to upstream, no dead link.
    expect(
      resolveInlineDiffOpenAction({
        filesExplorerEnabled: true,
        hasFilesReveal: false,
        hasUpstreamOpen: true,
      }),
    ).toBe("upstream-diff");
    expect(
      resolveInlineDiffOpenAction({
        filesExplorerEnabled: false,
        hasFilesReveal: true,
        hasUpstreamOpen: true,
      }),
    ).toBe("upstream-diff");
    expect(
      resolveInlineDiffOpenAction({
        filesExplorerEnabled: false,
        hasFilesReveal: false,
        hasUpstreamOpen: false,
      }),
    ).toBe("none");
  });
});

it("isolates the exact fallback path across directories and renames", () => {
  const first = "diff --git a/other/a.ts b/other/a.ts\n@@ -1 +1 @@\n-x\n+y\n";
  const second =
    'diff --git "a/src/old name.ts" "b/src/a.ts"\nrename from src/old name.ts\nrename to src/a.ts\n';
  expect(selectFilePatch(first + second, "src/a.ts")).toBe(second);
  expect(selectFilePatch(first + second, "src/old name.ts")).toBe(second);
  expect(selectFilePatch(first + second, "a.ts")).toBeUndefined();
});

it("decodes Git octal bytes and C escapes consistently for display and file selection", () => {
  const before = String.raw`src/\344\270\255.txt`;
  const after = String.raw`src/\346\226\207\t\"\\.txt`;
  const patch = [
    `diff --git "a/${before}" "b/${after}"`,
    `--- "a/${before}"`,
    `+++ "b/${after}"`,
    "@@ -1 +1 @@",
    "-before",
    "+after",
  ].join("\n");
  const newPath = 'src/文\t"\\.txt';
  expect(parseUnifiedDiffRows(patch).filePaths).toEqual([newPath]);
  expect(selectFilePatch(patch, "src/中.txt")).toBe(patch);
  expect(selectFilePatch(patch, newPath)).toBe(patch);
});

it("propagates only the selected file's truncation without rendering the checkpoint marker", () => {
  const second = "diff --git a/second b/second\n@@ -1 +1 @@\n-a\n+partial";
  const first = PATCH + "\n";
  const checkpoint = first + second + "\n\n[truncated]";
  expect(selectFallbackFilePatch(checkpoint, "src/app.ts")).toEqual({
    patch: first,
    truncated: false,
  });
  expect(selectFallbackFilePatch(checkpoint, "second")).toEqual({ patch: second, truncated: true });
  expect(selectFallbackFilePatch(second, "second", true)).toEqual({
    patch: second,
    truncated: true,
  });
  expect(selectFallbackFilePatch(second, "missing", true)).toBeUndefined();
});

describe("resolveFallbackWorkspacePath", () => {
  it("strips the root checkout prefix and adds tracked repository prefixes", () => {
    expect(resolveFallbackWorkspacePath("sub/a.ts", "/repo/sub", "/repo")).toBe("a.ts");
    expect(resolveFallbackWorkspacePath("a.ts", "/wrapper", "/wrapper/repoA")).toBe("repoA/a.ts");
    expect(resolveFallbackWorkspacePath("sub/a.ts", "C:\\repo\\sub", "C:\\repo")).toBe("a.ts");
    expect(resolveFallbackWorkspacePath("a.ts", "C:\\wrapper", "C:\\wrapper\\repoA")).toBe(
      "repoA/a.ts",
    );
  });
  it("refuses unknown roots, traversal and files outside the source workspace", () => {
    expect(resolveFallbackWorkspacePath("other/a.ts", "/repo/sub", "/repo")).toBeNull();
    expect(resolveFallbackWorkspacePath("../a.ts", "/repo", "/repo")).toBeNull();
    expect(resolveFallbackWorkspacePath("a.ts", undefined, "/repo")).toBeNull();
    expect(resolveFallbackWorkspacePath("a.ts", "/repo", undefined)).toBeNull();
  });
});
