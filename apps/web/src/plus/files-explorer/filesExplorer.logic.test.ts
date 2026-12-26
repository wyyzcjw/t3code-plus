import type { ReviewDiffPreviewSource } from "@t3tools/contracts/review";
import { describe, expect, it } from "vite-plus/test";

import {
  buildChangedFileTree,
  collectDirPaths,
  findChangedFileSource,
  isWorkspaceRepoRoot,
  mergeChangedFiles,
  normalizeRelPath,
  resolveComparison,
  resolveDefaultFileViewMode,
  resolveFileViewModes,
  type ChangedFile,
} from "./filesExplorer.logic";

function source(
  kind: ReviewDiffPreviewSource["kind"],
  files: NonNullable<ReviewDiffPreviewSource["files"]>,
): ReviewDiffPreviewSource {
  return {
    id: kind,
    kind,
    title: kind,
    baseRef: kind === "branch-range" ? "main" : null,
    headRef: "HEAD",
    diff: "",
    diffHash: `hash-${kind}`,
    truncated: false,
    files,
  };
}

const changed = (path: string, kind: ChangedFile["kind"] = "modified"): ChangedFile => ({
  path,
  previousPath: null,
  changeType: kind === "new" ? "new" : kind === "deleted" ? "deleted" : "change",
  kind,
  additions: 1,
  deletions: 1,
  sourceKind: "working-tree",
});

describe("normalizeRelPath", () => {
  it("unifies separators and strips leading ./ and /", () => {
    expect(normalizeRelPath("./src\\app.ts")).toBe("src/app.ts");
    expect(normalizeRelPath("/src/app.ts")).toBe("src/app.ts");
    expect(normalizeRelPath("src/app.ts")).toBe("src/app.ts");
  });
});

describe("mergeChangedFiles", () => {
  it("lists branch files when the working tree is clean", () => {
    const files = mergeChangedFiles({
      workingFiles: [],
      sources: [
        source("branch-range", [
          {
            path: "src/a.ts",
            previousPath: null,
            changeType: "change",
            additions: 2,
            deletions: 1,
          },
        ]),
      ],
    });
    expect(files).toHaveLength(1);
    expect(files[0]).toMatchObject({ path: "src/a.ts", sourceKind: "branch-range" });
  });

  it("dedupes a path in both sources, branch-range describing the row", () => {
    const files = mergeChangedFiles({
      workingFiles: [{ path: "src/a.ts", insertions: 5, deletions: 5 }],
      sources: [
        source("working-tree", [
          {
            path: "src/a.ts",
            previousPath: null,
            changeType: "change",
            additions: 5,
            deletions: 5,
          },
        ]),
        source("branch-range", [
          { path: "src/a.ts", previousPath: null, changeType: "new", additions: 9, deletions: 0 },
        ]),
      ],
    });
    expect(files).toHaveLength(1);
    expect(files[0]).toMatchObject({ kind: "new", sourceKind: "branch-range", additions: 9 });
  });

  it("keeps working files missing from metadata and deleted/renamed kinds", () => {
    const files = mergeChangedFiles({
      workingFiles: [{ path: "notes.md", insertions: 1, deletions: 0 }],
      sources: [
        source("working-tree", [
          {
            path: "gone.ts",
            previousPath: null,
            changeType: "deleted",
            additions: 0,
            deletions: 3,
          },
          {
            path: "new-name.ts",
            previousPath: "old-name.ts",
            changeType: "rename-pure",
            additions: 0,
            deletions: 0,
          },
          // Contents emptied but file still on disk: change, not deleted.
          {
            path: "emptied.ts",
            previousPath: null,
            changeType: "change",
            additions: 0,
            deletions: 8,
          },
        ]),
      ],
    });
    expect(files.map((file) => [file.path, file.kind])).toEqual([
      ["emptied.ts", "modified"],
      ["gone.ts", "deleted"],
      ["new-name.ts", "renamed"],
      ["notes.md", "modified"],
    ]);
  });
});

describe("buildChangedFileTree", () => {
  const files = [changed("src/app.ts"), changed("src/lib/util.ts"), changed("README.md")];

  it("builds a sorted directory tree from changed files only", () => {
    const tree = buildChangedFileTree(files, "");
    expect(tree.map((node) => node.path)).toEqual(["src", "README.md"]);
    expect(collectDirPaths(tree)).toEqual(["src", "src/lib"]);
  });

  it("search filters files but keeps the ancestor chain, dropping empty dirs", () => {
    const tree = buildChangedFileTree(files, "util");
    expect(tree).toHaveLength(1);
    expect(collectDirPaths(tree)).toEqual(["src", "src/lib"]);
    expect(buildChangedFileTree(files, "no-match")).toEqual([]);
  });
});

describe("findChangedFileSource", () => {
  it("prefers branch-range and normalizes paths", () => {
    const sources = [
      source("working-tree", [
        { path: "src/a.ts", previousPath: null, changeType: "change", additions: 1, deletions: 1 },
      ]),
      source("branch-range", [
        { path: "src/a.ts", previousPath: null, changeType: "change", additions: 2, deletions: 2 },
      ]),
    ];
    expect(findChangedFileSource(sources, "./src\\a.ts")?.source.kind).toBe("branch-range");
    expect(findChangedFileSource(sources, "src/missing.ts")).toBeNull();
  });
});

describe("file view modes", () => {
  it("code files get changes/source, renderable files also rendered", () => {
    expect(resolveFileViewModes({ canRender: false, isDeleted: false, textDiff: true })).toEqual([
      "diff",
      "source",
    ]);
    expect(resolveFileViewModes({ canRender: true, isDeleted: false, textDiff: true })).toEqual([
      "diff",
      "rendered",
      "source",
    ]);
  });

  it("deleted files only get changes; no-text-diff defaults to native preview", () => {
    expect(resolveFileViewModes({ canRender: true, isDeleted: true, textDiff: false })).toEqual([
      "diff",
    ]);
    expect(resolveDefaultFileViewMode({ canRender: true, isDeleted: false, textDiff: false })).toBe(
      "rendered",
    );
    expect(
      resolveDefaultFileViewMode({ canRender: false, isDeleted: false, textDiff: false }),
    ).toBe("source");
    expect(
      resolveDefaultFileViewMode({ canRender: true, isDeleted: false, textDiff: undefined }),
    ).toBe("diff");
  });
});

describe("resolveComparison", () => {
  const base = {
    metadataSettled: true,
    metadataFailed: false,
    hasSourceFile: true,
    patchSettled: true,
    patchFailed: false,
    hasTextHunks: true,
    isDeleted: false,
  };

  it("loading and failure are never no-changes", () => {
    expect(resolveComparison({ ...base, metadataSettled: false }).kind).toBe("pending");
    expect(resolveComparison({ ...base, patchSettled: false }).kind).toBe("pending");
    expect(resolveComparison({ ...base, metadataFailed: true }).kind).toBe("failed");
    expect(resolveComparison({ ...base, patchFailed: true }).kind).toBe("failed");
  });

  it("settled without the file is gone; settled without hunks is no-text-diff", () => {
    expect(resolveComparison({ ...base, hasSourceFile: false }).kind).toBe("gone");
    expect(resolveComparison({ ...base, hasTextHunks: false })).toEqual({
      kind: "no-text-diff",
      isDeleted: false,
    });
    expect(resolveComparison(base)).toEqual({ kind: "text-diff", isDeleted: false });
  });
});

describe("isWorkspaceRepoRoot", () => {
  it("accepts the repo root and unknown roots, rejects subdirectories", () => {
    expect(isWorkspaceRepoRoot("/repo", "/repo/")).toBe(true);
    expect(isWorkspaceRepoRoot("/repo", undefined)).toBe(true);
    expect(isWorkspaceRepoRoot("/repo/sub", "/repo")).toBe(false);
    expect(isWorkspaceRepoRoot("/tmp/demo", "/private/tmp/demo")).toBe(true);
    expect(isWorkspaceRepoRoot("/var/demo/sub", "/private/var/demo")).toBe(false);
  });
});
