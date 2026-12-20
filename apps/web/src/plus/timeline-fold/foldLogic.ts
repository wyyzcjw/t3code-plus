// Plus E6 timeline folding, rewritten as source from t3code-enhancer's
// timeline module (lib/runtime/timeline-ui.mjs). Pure functions over
// work-log entries: unit-testable, no DOM injection.
import { toolGroupAction } from "@t3tools/client-runtime/work-log/presentation";
import { collectToolFilePaths } from "@t3tools/shared/toolActivity";

import { formatWorkspaceRelativePath } from "../../filePathDisplay";
import type { WorkLogEntry } from "../../session-logic";

export type FileEntryKind = "read" | "edit";

export interface FoldableFileInfo {
  /** Grouping key: normalized path (Windows drive paths lowercased). */
  readonly key: string;
  /** Workspace-relative path shown in the fold header. */
  readonly displayPath: string;
  readonly kind: FileEntryKind;
  /** Turn boundary: entries from different runs never fold together. */
  readonly runId: string | null;
}

export type TimelineFoldItem<T> =
  | { readonly type: "single"; readonly entry: T }
  | {
      readonly type: "file-group";
      readonly id: string;
      readonly key: string;
      readonly displayPath: string;
      readonly runId: string | null;
      readonly entries: ReadonlyArray<T>;
      /** Parallel to `entries`: whether each entry read or edited the file. */
      readonly kinds: ReadonlyArray<FileEntryKind>;
      readonly readCount: number;
      readonly editCount: number;
    };

/**
 * Fold consecutive entries that touch the same file in the same turn.
 * Reads and writes of one file fold together; any non-foldable entry, a
 * different file, or a different run breaks the run. A lone entry stays a
 * single so the upstream row renders unchanged.
 */
export function groupSameFileEntries<T extends { readonly id: string }>(
  entries: ReadonlyArray<T>,
  classify: (entry: T) => FoldableFileInfo | null,
): ReadonlyArray<TimelineFoldItem<T>> {
  const result: Array<TimelineFoldItem<T>> = [];
  let pending: {
    info: FoldableFileInfo;
    entries: T[];
    kinds: FileEntryKind[];
    readCount: number;
    editCount: number;
  } | null = null;

  const flush = () => {
    if (!pending) return;
    if (pending.entries.length >= 2) {
      result.push({
        type: "file-group",
        id: `${pending.entries[0]!.id}:plus-file-fold`,
        key: pending.info.key,
        displayPath: pending.info.displayPath,
        runId: pending.info.runId,
        entries: pending.entries,
        kinds: pending.kinds,
        readCount: pending.readCount,
        editCount: pending.editCount,
      });
    } else {
      result.push({ type: "single", entry: pending.entries[0]! });
    }
    pending = null;
  };

  for (const entry of entries) {
    const info = classify(entry);
    if (!info) {
      flush();
      result.push({ type: "single", entry });
      continue;
    }
    if (pending && pending.info.key === info.key && pending.info.runId === info.runId) {
      pending.entries.push(entry);
      pending.kinds.push(info.kind);
      if (info.kind === "read") pending.readCount += 1;
      else pending.editCount += 1;
    } else {
      flush();
      pending = {
        info,
        entries: [entry],
        kinds: [info.kind],
        readCount: info.kind === "read" ? 1 : 0,
        editCount: info.kind === "edit" ? 1 : 0,
      };
    }
  }
  flush();
  return result;
}

/** Normalize a path for comparison: unify separators, drop `./`, fold case on Windows drive paths only. */
export function normalizeFilePathKey(rawPath: string): string | null {
  const normalized = rawPath.trim().replaceAll("\\", "/").replace(/^\.\//, "");
  if (!normalized) return null;
  return /^[A-Za-z]:\//.test(normalized) ? normalized.toLowerCase() : normalized;
}

function entryRawPaths(entry: WorkLogEntry): ReadonlyArray<string> {
  if (entry.changedFiles && entry.changedFiles.length > 0) return entry.changedFiles;
  const structured = entry.structuredPayload;
  if (structured?.type === "dynamic_tool") {
    const paths = collectToolFilePaths({ input: structured.input });
    if (paths.length > 0) return paths;
  }
  const data =
    entry.toolData !== null && typeof entry.toolData === "object" && !Array.isArray(entry.toolData)
      ? (entry.toolData as Record<string, unknown>)
      : undefined;
  const paths = collectToolFilePaths(data);
  if (paths.length > 0) return paths;
  return entry.viewedImagePath ? [entry.viewedImagePath] : [];
}

/**
 * Decide whether a work entry is a single-file read/write that may fold.
 * Failed, pending-approval and non-tool entries never fold, and an entry
 * touching several files stays whole so no file is hidden behind another.
 */
export function classifyWorkEntry(
  entry: WorkLogEntry,
  workspaceRoot: string | undefined,
): FoldableFileInfo | null {
  if (
    entry.itemType === "reasoning" ||
    entry.itemType === "approval_request" ||
    entry.itemType === "user_input_request" ||
    entry.itemType === "system_notice" ||
    entry.questionAnswer !== undefined ||
    entry.toolLifecycleStatus === "failed"
  ) {
    return null;
  }
  const action = toolGroupAction(entry);
  const kind: FileEntryKind | null =
    action === "read"
      ? "read"
      : action === "edit" || entry.itemType === "file_change"
        ? "edit"
        : null;
  if (!kind) return null;

  const byKey = new Map<string, string>();
  for (const rawPath of entryRawPaths(entry)) {
    const displayPath = formatWorkspaceRelativePath(rawPath, workspaceRoot);
    const key = normalizeFilePathKey(displayPath);
    if (key && !byKey.has(key)) byKey.set(key, displayPath);
  }
  if (byKey.size !== 1) return null;
  const [key, displayPath] = [...byKey.entries()][0]!;
  return { key, displayPath, kind, runId: entry.runId ?? null };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function entryToolInput(entry: WorkLogEntry): Record<string, unknown> | undefined {
  const structured = entry.structuredPayload;
  if (structured?.type === "dynamic_tool") return asRecord(structured.input);
  const data = asRecord(entry.toolData);
  return asRecord(data?.input) ?? data;
}

/** Merge read line ranges into a short label like `L1-20, L35-40 +2`; null when no range is known. */
export function formatReadRanges(entries: ReadonlyArray<WorkLogEntry>): string | null {
  const ranges: string[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const input = entryToolInput(entry);
    if (!input) continue;
    const rawStart = input.StartLine ?? input.startLine ?? input.start_line ?? input.offset;
    if (rawStart === undefined || rawStart === null || rawStart === "") continue;
    const start = Number(rawStart);
    if (!Number.isFinite(start) || start < 0) continue;
    const rawEnd = input.EndLine ?? input.endLine ?? input.end_line;
    const end = rawEnd === undefined || rawEnd === null || rawEnd === "" ? NaN : Number(rawEnd);
    const rawLimit = input.limit;
    const limit =
      rawLimit === undefined || rawLimit === null || rawLimit === "" ? NaN : Number(rawLimit);
    let label: string | null = null;
    if (Number.isFinite(end) && end >= start) {
      label = `L${start}-${end}`;
    } else if (Number.isFinite(limit) && limit > 0) {
      const firstLine = start === 0 ? 1 : start;
      label = `L${firstLine}-${firstLine + limit - 1}`;
    } else if (start > 0) {
      label = `L${start}+`;
    }
    if (label && !seen.has(label)) {
      seen.add(label);
      ranges.push(label);
    }
  }
  if (ranges.length === 0) return null;
  return ranges.length <= 2
    ? ranges.join(", ")
    : `${ranges.slice(0, 2).join(", ")} +${ranges.length - 2}`;
}

/**
 * Sum additions/deletions across edit entries when every entry carries them
 * (projected item counts or a unified diff). Null when any entry lacks data,
 * so the header never shows a partial total as if it were complete.
 */
export function aggregateEditStats(
  entries: ReadonlyArray<WorkLogEntry>,
): { additions: number; deletions: number } | null {
  if (entries.length === 0) return null;
  let additions = 0;
  let deletions = 0;
  for (const entry of entries) {
    const item = asRecord(entry.projectedItem?.item ?? entry.structuredPayload);
    const itemAdditions = item?.additions;
    const itemDeletions = item?.deletions;
    if (typeof itemAdditions === "number" && typeof itemDeletions === "number") {
      additions += itemAdditions;
      deletions += itemDeletions;
      continue;
    }
    const diff = typeof item?.diffStr === "string" ? item.diffStr : undefined;
    if (diff === undefined) return null;
    let inHunk = false;
    let sawHunk = false;
    for (const line of diff.split(/\r?\n/)) {
      if (line.startsWith("diff --git ") || line.startsWith("GIT binary patch")) {
        inHunk = false;
      } else if (/^@@\s+-\d+/.test(line)) {
        inHunk = true;
        sawHunk = true;
      } else if (inHunk && line.startsWith("+")) {
        additions += 1;
      } else if (inHunk && line.startsWith("-")) {
        deletions += 1;
      }
    }
    if (!sawHunk) return null;
  }
  return { additions, deletions };
}

export interface TurnChangeFile {
  readonly path: string;
  readonly kind: string;
  readonly additions: number;
  readonly deletions: number;
}

export interface TurnChangeTotals {
  readonly fileCount: number;
  readonly additions: number;
  readonly deletions: number;
  /** True when the summary only carries a prefix of the file list. */
  readonly truncated: boolean;
}

/** Totals for the per-turn change card; prefers the checkpoint's own totals when the file list is truncated. */
export function summarizeTurnChanges(input: {
  readonly files: ReadonlyArray<TurnChangeFile>;
  readonly filesTotal?:
    | { readonly count: number; readonly additions: number; readonly deletions: number }
    | undefined;
}): TurnChangeTotals {
  if (input.filesTotal) {
    return {
      fileCount: input.filesTotal.count,
      additions: input.filesTotal.additions,
      deletions: input.filesTotal.deletions,
      truncated: input.filesTotal.count > input.files.length,
    };
  }
  return {
    fileCount: input.files.length,
    additions: input.files.reduce((sum, file) => sum + file.additions, 0),
    deletions: input.files.reduce((sum, file) => sum + file.deletions, 0),
    truncated: false,
  };
}
