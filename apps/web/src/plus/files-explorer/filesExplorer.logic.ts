/** E8 core logic; enhancer files-explorer rewrite as pure functions over upstream vcs status + review metadata. */
import type {
  ReviewDiffChangeType,
  ReviewDiffPreviewSource,
  ReviewDiffPreviewSourceKind,
} from "@t3tools/contracts/review";

/** Same normalization as enhancer / timeline / inline-diff: one spelling per file. */
export function normalizeRelPath(raw: string): string {
  return String(raw || "")
    .replace(/\\/g, "/")
    .replace(/^(?:\.\/)+/, "")
    .replace(/^\/+/, "");
}

export type ChangedFileKind = "new" | "modified" | "deleted" | "renamed";

export interface ChangedFile {
  readonly path: string;
  readonly previousPath: string | null;
  readonly changeType: ReviewDiffChangeType | undefined;
  readonly kind: ChangedFileKind;
  readonly additions: number;
  readonly deletions: number;
  /** Which comparison this row opens; branch-range wins over working-tree. */
  readonly sourceKind: Exclude<ReviewDiffPreviewSourceKind, "commit">;
}

export function changedFileKind(changeType: ReviewDiffChangeType | undefined): ChangedFileKind {
  switch (changeType) {
    case "new":
      return "new";
    case "deleted":
      return "deleted";
    case "rename-pure":
    case "rename-changed":
      return "renamed";
    default:
      return "modified";
  }
}

/** Merge status + review metadata; branch-range describes a duplicated path. Change type only from metadata, so emptied files stay modified. */
export function mergeChangedFiles(input: {
  readonly workingFiles: ReadonlyArray<{
    readonly path: string;
    readonly insertions: number;
    readonly deletions: number;
  }>;
  readonly sources: ReadonlyArray<ReviewDiffPreviewSource>;
}): ChangedFile[] {
  const byPath = new Map<string, ChangedFile>();
  for (const kind of ["branch-range", "working-tree"] as const) {
    const source = input.sources.find((entry) => entry.kind === kind);
    for (const file of source?.files ?? []) {
      const path = normalizeRelPath(file.path);
      if (!path || byPath.has(path)) continue;
      byPath.set(path, {
        path,
        previousPath: file.previousPath,
        changeType: file.changeType,
        kind: changedFileKind(file.changeType),
        additions: file.additions,
        deletions: file.deletions,
        sourceKind: kind,
      });
    }
  }
  for (const file of input.workingFiles) {
    const path = normalizeRelPath(file.path);
    if (!path || byPath.has(path)) continue;
    byPath.set(path, {
      path,
      previousPath: null,
      changeType: undefined,
      kind: "modified",
      additions: file.insertions,
      deletions: file.deletions,
      sourceKind: "working-tree",
    });
  }
  return [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path));
}

export type ChangedTreeNode =
  | {
      readonly kind: "dir";
      readonly name: string;
      readonly path: string;
      readonly children: ReadonlyArray<ChangedTreeNode>;
    }
  | {
      readonly kind: "file";
      readonly name: string;
      readonly path: string;
      readonly file: ChangedFile;
    };

interface MutableDir {
  name: string;
  path: string;
  dirs: Map<string, MutableDir>;
  files: ChangedFile[];
}

/**
 * Directory tree built only from changed files (never scans the repo).
 * Search filters files but keeps their ancestor chain; empty directories
 * left by filtering are dropped with their files.
 */
export function buildChangedFileTree(
  files: ReadonlyArray<ChangedFile>,
  query: string,
): ChangedTreeNode[] {
  const q = query.trim().toLowerCase();
  const root: MutableDir = { name: "", path: "", dirs: new Map(), files: [] };
  const seen = new Set<string>();
  for (const file of files) {
    const path = normalizeRelPath(file.path);
    if (!path || seen.has(path)) continue;
    if (q && !path.toLowerCase().includes(q)) continue;
    seen.add(path);
    const parts = path.split("/").filter(Boolean);
    let current = root;
    let prefix = "";
    for (let index = 0; index < parts.length - 1; index++) {
      const segment = parts[index]!;
      prefix = prefix ? `${prefix}/${segment}` : segment;
      let next = current.dirs.get(segment);
      if (!next) {
        next = { name: segment, path: prefix, dirs: new Map(), files: [] };
        current.dirs.set(segment, next);
      }
      current = next;
    }
    current.files.push(file);
  }
  const finalize = (node: MutableDir): ChangedTreeNode[] => [
    ...[...node.dirs.values()]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((dir): ChangedTreeNode => ({
        kind: "dir",
        name: dir.name,
        path: dir.path,
        children: finalize(dir),
      })),
    ...node.files
      .slice()
      .sort((a, b) => a.path.localeCompare(b.path))
      .map((file): ChangedTreeNode => ({
        kind: "file",
        name: file.path.split("/").at(-1) ?? file.path,
        path: file.path,
        file,
      })),
  ];
  return finalize(root);
}

export function collectDirPaths(nodes: ReadonlyArray<ChangedTreeNode>): string[] {
  const paths: string[] = [];
  for (const node of nodes) {
    if (node.kind === "dir") paths.push(node.path, ...collectDirPaths(node.children));
  }
  return paths;
}

/** The single-file patch request for a changed file, or null when stale. */
export function findChangedFileSource(
  sources: ReadonlyArray<ReviewDiffPreviewSource>,
  path: string,
): {
  readonly source: ReviewDiffPreviewSource;
  readonly file: NonNullable<ReviewDiffPreviewSource["files"]>[number];
} | null {
  const normalized = normalizeRelPath(path);
  for (const kind of ["branch-range", "working-tree"] as const) {
    const source = sources.find((entry) => entry.kind === kind);
    const file = source?.files?.find((entry) => normalizeRelPath(entry.path) === normalized);
    if (source && file) return { source, file };
  }
  return null;
}

export type FileViewMode = "diff" | "rendered" | "source";

/** Segmented modes: deleted files only get changes; renderable files also get rendered. */
export function resolveFileViewModes(input: {
  readonly canRender: boolean;
  readonly isDeleted: boolean;
  readonly textDiff: boolean | undefined;
}): FileViewMode[] {
  if (input.isDeleted) return ["diff"];
  const modes: FileViewMode[] = ["diff"];
  if (input.canRender || input.textDiff === false) modes.push("rendered");
  if (input.canRender || input.textDiff !== false) modes.push("source");
  return modes;
}

export function resolveDefaultFileViewMode(input: {
  readonly canRender: boolean;
  readonly isDeleted: boolean;
  readonly textDiff: boolean | undefined;
}): FileViewMode {
  if (input.isDeleted || input.textDiff !== false) return "diff";
  return input.canRender ? "rendered" : "source";
}

/**
 * What a settled single-file patch means for the open comparison.
 * Loading or failure is never "no changes": only a settled metadata read
 * without the file, or a settled patch without text hunks, falls back.
 */
export type ComparisonResolution =
  | { readonly kind: "pending" }
  | { readonly kind: "failed" }
  | { readonly kind: "gone" }
  | { readonly kind: "no-text-diff"; readonly isDeleted: boolean }
  | { readonly kind: "text-diff"; readonly isDeleted: boolean };

export function resolveComparison(input: {
  readonly metadataSettled: boolean;
  readonly metadataFailed: boolean;
  readonly hasSourceFile: boolean;
  readonly patchSettled: boolean;
  readonly patchFailed: boolean;
  readonly hasTextHunks: boolean;
  readonly isDeleted: boolean;
}): ComparisonResolution {
  if (input.metadataFailed || input.patchFailed) return { kind: "failed" };
  if (!input.metadataSettled) return { kind: "pending" };
  if (!input.hasSourceFile) return { kind: "gone" };
  if (!input.patchSettled) return { kind: "pending" };
  return input.hasTextHunks
    ? { kind: "text-diff", isDeleted: input.isDeleted }
    : { kind: "no-text-diff", isDeleted: input.isDeleted };
}

/** Changed paths are repo-root relative; only layer them on a root workspace. */
export function isWorkspaceRepoRoot(cwd: string, rootPath: string | undefined): boolean {
  if (!rootPath) return true;
  const trim = (value: string) => value.replace(/\\/g, "/").replace(/\/+$/, "");
  // macOS Git resolves /tmp and /var through /private, while the project keeps its original path.
  const workspace = trim(cwd);
  const root = trim(rootPath);
  return (
    workspace === root || (/^\/(?:tmp|var)\//.test(workspace) && root === `/private${workspace}`)
  );
}
