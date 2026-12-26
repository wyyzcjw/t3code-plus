import { CHECKPOINT_DIFF_TRUNCATED_MARKER } from "@t3tools/contracts/checkpointDiff";
import { unquoteGitPatchPath } from "@t3tools/shared/gitPatchPath";
import { joinDiffFilePath, resolveDiffPathForWorkspace } from "../../diffFileActions";

/**
 * E7 inline diff pure logic, adapted from t3code-enhancer
 * `lib/runtime/inline-diff-ui.mjs` (`t3ParseUnifiedDiff`) as source TypeScript.
 */

export type InlineDiffRowKind = "add" | "del" | "ctx" | "hunk" | "file";

export interface InlineDiffRow {
  /** Stable within one parse; used as the React key. */
  readonly id: number;
  /** Ordinal among code rows (add/del/ctx), null for file/hunk rows. */
  readonly codeIndex: number | null;
  readonly kind: InlineDiffRowKind;
  /** 1-based line number in the old file, null when not applicable. */
  readonly oldLine: number | null;
  /** 1-based line number in the new file, null when not applicable. */
  readonly newLine: number | null;
  /** "+", "-" or " " so add/delete never relies on color alone. */
  readonly sign: "+" | "-" | " " | "";
  readonly text: string;
  /** Set on "file" rows: the path this section belongs to. */
  readonly filePath?: string;
}

export interface ParsedInlineDiff {
  readonly rows: ReadonlyArray<InlineDiffRow>;
  /** Total rows including any beyond the parse cap. */
  readonly rowCount: number;
  readonly additions: number;
  readonly deletions: number;
  readonly isBinary: boolean;
  /** True when rows were dropped at the parse cap (counts stay complete). */
  readonly parseTruncated: boolean;
  readonly filePaths: ReadonlyArray<string>;
}

/** Rows shown before the user asks for more (enhancer card limit). */
export const INLINE_DIFF_INITIAL_ROWS = 320;
/** Each "show more" step reveals at most this many extra rows. */
export const INLINE_DIFF_ROW_STEP = 1_000;
/** Hard parse cap so a giant patch cannot stall the timeline. */
export const INLINE_DIFF_MAX_PARSED_ROWS = 10_000;

const HEADER_PREFIXES = [
  "index ",
  "new file mode",
  "deleted file mode",
  "old mode",
  "new mode",
  "rename from ",
  "rename to ",
  "copy from ",
  "copy to ",
  "similarity index ",
  "dissimilarity index ",
] as const;

function splitNormalizedLines(value: string): string[] {
  const lines = value.replace(/\r\n/g, "\n").split("\n");
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
  return lines;
}

/** Strip a leading a/ or b/ and surrounding quotes from a patch header path. */
function headerPath(raw: string): string {
  const token = raw.trim();
  const path = token.startsWith('"') && token.endsWith('"') ? unquoteGitPatchPath(token) : token;
  if (path === "/dev/null") return path;
  return path.replace(/^[ab]\//, "");
}

function gitHeaderPaths(line: string): { oldPath: string; newPath: string } | null {
  const names = /^diff --git ("a\/(?:[^"\\]|\\.)*"|a\/.+?) ("b\/(?:[^"\\]|\\.)*"|b\/.+?)\r?$/.exec(
    line,
  );
  if (!names) return null;
  return { oldPath: headerPath(names[1]!), newPath: headerPath(names[2]!) };
}

export function parseUnifiedDiffRows(patch: string | undefined): ParsedInlineDiff {
  const rows: InlineDiffRow[] = [];
  const filePaths: string[] = [];
  let rowCount = 0;
  let additions = 0;
  let deletions = 0;
  let isBinary = false;

  let codeCount = 0;
  const appendRow = (row: Omit<InlineDiffRow, "id" | "codeIndex">) => {
    const codeIndex = row.kind === "file" || row.kind === "hunk" ? null : codeCount++;
    if (rows.length < INLINE_DIFF_MAX_PARSED_ROWS) {
      rows.push({ ...row, id: rowCount, codeIndex });
    }
    rowCount += 1;
  };
  const appendFileRow = (path: string) => {
    if (!path || path === "/dev/null") return;
    if (filePaths[filePaths.length - 1] === path && rows[rows.length - 1]?.kind === "file") {
      return;
    }
    filePaths.push(path);
    appendRow({ kind: "file", oldLine: null, newLine: null, sign: "", text: path, filePath: path });
  };

  const raw = typeof patch === "string" ? patch : "";
  if (!raw.trim()) {
    return { rows, rowCount, additions, deletions, isBinary, parseTruncated: false, filePaths };
  }

  let oldLine = 1;
  let newLine = 1;
  let sawHunk = false;
  let inBinaryPatch = false;
  let pendingOldPath: string | null = null;

  for (const line of splitNormalizedLines(raw)) {
    if (line.startsWith("diff --git ")) {
      sawHunk = false;
      inBinaryPatch = false;
      pendingOldPath = null;
      const paths = gitHeaderPaths(line);
      if (paths) appendFileRow(paths.newPath !== "/dev/null" ? paths.newPath : paths.oldPath);
      continue;
    }
    if (line.startsWith("Index: ")) {
      sawHunk = false;
      inBinaryPatch = false;
      appendFileRow(headerPath(line.slice("Index: ".length)));
      continue;
    }
    if (line.startsWith("GIT binary patch") || line.startsWith("Binary files ")) {
      isBinary = true;
      inBinaryPatch = line.startsWith("GIT binary patch");
      continue;
    }
    if (inBinaryPatch) continue;
    if (!sawHunk && HEADER_PREFIXES.some((prefix) => line.startsWith(prefix))) continue;
    if (!sawHunk && line.startsWith("--- ")) {
      pendingOldPath = headerPath(line.slice(4));
      continue;
    }
    if (!sawHunk && line.startsWith("+++ ")) {
      const newPath = headerPath(line.slice(4));
      appendFileRow(newPath !== "/dev/null" ? newPath : (pendingOldPath ?? ""));
      pendingOldPath = null;
      continue;
    }
    const hunk = /^@@\s+-(\d+)(?:,\d+)?\s+\+(\d+)(?:,\d+)?\s+@@(.*)$/.exec(line);
    if (hunk) {
      const last = rows[rows.length - 1];
      if (rowCount > 0 && last?.kind !== "file" && last?.kind !== "hunk") {
        appendRow({
          kind: "hunk",
          oldLine: null,
          newLine: null,
          sign: "",
          text: hunk[3]!.trim(),
        });
      }
      oldLine = Number.parseInt(hunk[1]!, 10) || 1;
      newLine = Number.parseInt(hunk[2]!, 10) || 1;
      sawHunk = true;
      continue;
    }
    if (line.startsWith("\\ No newline at end of file")) continue;
    if (line.startsWith("+") && (sawHunk || !line.startsWith("+++"))) {
      additions += 1;
      appendRow({ kind: "add", oldLine: null, newLine: newLine++, sign: "+", text: line.slice(1) });
    } else if (line.startsWith("-") && (sawHunk || !line.startsWith("---"))) {
      deletions += 1;
      appendRow({ kind: "del", oldLine: oldLine++, newLine: null, sign: "-", text: line.slice(1) });
    } else if (sawHunk || line.startsWith(" ")) {
      appendRow({
        kind: "ctx",
        oldLine: oldLine++,
        newLine: newLine++,
        sign: " ",
        text: line.startsWith(" ") ? line.slice(1) : line,
      });
    }
    // Stray pre-hunk lines (commit messages, separators) are not diff rows.
  }

  return {
    rows,
    rowCount,
    additions,
    deletions,
    isBinary,
    parseTruncated: rowCount > rows.length,
    filePaths,
  };
}

/** Next visible row count after one "show more" step, clamped to the total. */
export function nextVisibleRowCount(current: number, total: number): number {
  return Math.min(total, Math.max(current, INLINE_DIFF_INITIAL_ROWS) + INLINE_DIFF_ROW_STEP);
}

export type InlineDiffOpenAction = "files-explorer" | "upstream-diff" | "none";

/**
 * E7 ↔ E8 linkage decision. Clicking a file path goes to the E8 files
 * explorer only when that switch is on AND E8 has registered a reveal
 * handler; otherwise it degrades to the upstream diff panel, and with
 * neither available the path is plain text (never a dead link).
 */
export function resolveInlineDiffOpenAction(input: {
  readonly filesExplorerEnabled: boolean;
  readonly hasFilesReveal: boolean;
  readonly hasUpstreamOpen: boolean;
}): InlineDiffOpenAction {
  if (input.filesExplorerEnabled && input.hasFilesReveal) return "files-explorer";
  if (input.hasUpstreamOpen) return "upstream-diff";
  return "none";
}

/** A turn may edit many files. Never substitute a basename match from a different directory. */
export function selectFilePatch(diff: string, path: string): string | undefined {
  for (const part of diff.split(/^(?=diff --git |Index: )/m)) {
    const first = part.split("\n", 1)[0] ?? "";
    const names = gitHeaderPaths(first);
    if (names) {
      if (names.newPath === path || names.oldPath === path) return part;
    } else if (first.startsWith("Index: ")) {
      if (headerPath(first.slice(7)) === path) return part;
    } else if (first.startsWith("--- ")) {
      const paths = parseUnifiedDiffRows(part).filePaths;
      if (paths.length === 1 && paths[0] === path) return part;
    }
  }
  return undefined;
}

/** Select first so a later, cut-off file does not mark this file incomplete. */
export function selectFallbackFilePatch(diff: string, path: string, sourceTruncated = false) {
  const selected = selectFilePatch(diff, path);
  if (!selected) return undefined;
  const hasMarker = selected.endsWith(CHECKPOINT_DIFF_TRUNCATED_MARKER);
  return {
    patch: hasMarker ? selected.slice(0, -CHECKPOINT_DIFF_TRUNCATED_MARKER.length) : selected,
    truncated: hasMarker || sourceTruncated,
  };
}

/** Convert a patch's repository-relative header to a safe path in its source thread. */
export function resolveFallbackWorkspacePath(
  filePath: string,
  workspaceRoot: string | undefined,
  repositoryRoot: string | undefined,
): string | null {
  if (!workspaceRoot || !repositoryRoot) return null;
  const repositoryPath = resolveDiffPathForWorkspace({
    filePath,
    workspaceRoot: repositoryRoot,
    repositoryRoot: undefined,
  });
  if (repositoryPath === null) return null;
  return resolveDiffPathForWorkspace({
    filePath: joinDiffFilePath(repositoryRoot, repositoryPath),
    workspaceRoot,
    repositoryRoot: undefined,
  });
}
