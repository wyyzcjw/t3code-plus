import { describe, expect, it } from "vite-plus/test";

import type { WorkLogEntry } from "../../session-logic";
import {
  aggregateEditStats,
  classifyWorkEntry,
  formatReadRanges,
  groupSameFileEntries,
  normalizeFilePathKey,
  summarizeTurnChanges,
  type FoldableFileInfo,
} from "./foldLogic";

let sequence = 0;
function entry(partial: Partial<WorkLogEntry>): WorkLogEntry {
  sequence += 1;
  return {
    id: `entry-${sequence}`,
    createdAt: "2026-12-20T00:00:00.000Z",
    label: "Tool",
    tone: "tool",
    ...partial,
  };
}

const read = (path: string, runId = "run-1") =>
  entry({
    label: "Read",
    requestKind: "file-read",
    runId: runId as NonNullable<WorkLogEntry["runId"]>,
    toolData: { input: { file_path: path } },
  });

const edit = (path: string, runId = "run-1") =>
  entry({
    label: "Edit",
    itemType: "file_change",
    runId: runId as NonNullable<WorkLogEntry["runId"]>,
    changedFiles: [path],
  });

const command = () => entry({ label: "Bash", itemType: "command_execution", command: "ls" });

const classify = (item: WorkLogEntry) => classifyWorkEntry(item, "/workspace/project");

describe("groupSameFileEntries", () => {
  it("keeps a single entry unfolded", () => {
    const items = groupSameFileEntries([read("src/a.ts")], classify);
    expect(items).toHaveLength(1);
    expect(items[0]?.type).toBe("single");
  });

  it("folds consecutive reads of the same file", () => {
    const items = groupSameFileEntries(
      [read("src/a.ts"), read("src/a.ts"), read("src/a.ts")],
      classify,
    );
    expect(items).toHaveLength(1);
    const group = items[0];
    expect(group?.type).toBe("file-group");
    if (group?.type === "file-group") {
      expect(group.entries).toHaveLength(3);
      expect(group.readCount).toBe(3);
      expect(group.editCount).toBe(0);
      expect(group.displayPath).toBe("project/src/a.ts");
    }
  });

  it("folds mixed reads and writes of the same file together", () => {
    const items = groupSameFileEntries(
      [read("src/a.ts"), edit("src/a.ts"), read("src/a.ts")],
      classify,
    );
    expect(items).toHaveLength(1);
    const group = items[0];
    if (group?.type === "file-group") {
      expect(group.readCount).toBe(2);
      expect(group.editCount).toBe(1);
    } else {
      throw new Error("expected a file group");
    }
  });

  it("does not fold interleaved files", () => {
    const items = groupSameFileEntries(
      [read("src/a.ts"), read("src/b.ts"), read("src/a.ts")],
      classify,
    );
    expect(items.map((item) => item.type)).toEqual(["single", "single", "single"]);
  });

  it("does not fold across turns", () => {
    const items = groupSameFileEntries(
      [read("src/a.ts", "run-1"), read("src/a.ts", "run-2"), read("src/a.ts", "run-2")],
      classify,
    );
    expect(items.map((item) => item.type)).toEqual(["single", "file-group"]);
  });

  it("a non-file entry breaks the run", () => {
    const items = groupSameFileEntries(
      [read("src/a.ts"), read("src/a.ts"), command(), read("src/a.ts"), read("src/a.ts")],
      classify,
    );
    expect(items.map((item) => item.type)).toEqual(["file-group", "single", "file-group"]);
  });

  it("matches absolute and relative spellings of one file", () => {
    const items = groupSameFileEntries(
      [read("/workspace/project/src/a.ts"), read("./src/a.ts")],
      classify,
    );
    expect(items).toHaveLength(1);
    expect(items[0]?.type).toBe("file-group");
  });
});

describe("classifyWorkEntry", () => {
  it("rejects multi-file, failed and command entries", () => {
    expect(classify(entry({ itemType: "file_change", changedFiles: ["a.ts", "b.ts"] }))).toBeNull();
    expect(classify({ ...read("src/a.ts"), toolLifecycleStatus: "failed" })).toBeNull();
    expect(classify(command())).toBeNull();
    expect(classify(entry({ itemType: "reasoning", tone: "thinking" }))).toBeNull();
  });

  it("classifies edits from changedFiles", () => {
    const info: FoldableFileInfo | null = classify(edit("src/a.ts"));
    expect(info?.kind).toBe("edit");
    expect(info?.key).toBe("project/src/a.ts");
  });
});

describe("normalizeFilePathKey", () => {
  it("unifies separators and strips ./", () => {
    expect(normalizeFilePathKey("./src\\a.ts")).toBe("src/a.ts");
    expect(normalizeFilePathKey("  ")).toBeNull();
  });

  it("lowercases only Windows drive paths", () => {
    expect(normalizeFilePathKey("C:\\Work\\A.ts")).toBe("c:/work/a.ts");
    expect(normalizeFilePathKey("Src/A.ts")).toBe("Src/A.ts");
  });
});

describe("formatReadRanges", () => {
  it("merges and dedupes ranges", () => {
    const ranged = (input: Record<string, unknown>) =>
      entry({ requestKind: "file-read", toolData: { input: { file_path: "a.ts", ...input } } });
    expect(
      formatReadRanges([
        ranged({ offset: 1, limit: 20 }),
        ranged({ offset: 1, limit: 20 }),
        ranged({ startLine: 35, endLine: 40 }),
        ranged({ startLine: 50 }),
        ranged({ startLine: 60, endLine: 61 }),
      ]),
    ).toBe("L1-20, L35-40 +2");
    expect(formatReadRanges([read("src/a.ts")])).toBeNull();
  });
});

describe("aggregateEditStats", () => {
  it("sums projected counts and diff hunks", () => {
    const counted = entry({
      itemType: "file_change",
      changedFiles: ["a.ts"],
      structuredPayload: { additions: 3, deletions: 1 } as NonNullable<
        WorkLogEntry["structuredPayload"]
      >,
    });
    const diffed = entry({
      itemType: "file_change",
      changedFiles: ["a.ts"],
      structuredPayload: {
        diffStr: "diff --git a/a.ts b/a.ts\n@@ -1,2 +1,3 @@\n+one\n+two\n-old\n ctx\n",
      } as NonNullable<WorkLogEntry["structuredPayload"]>,
    });
    expect(aggregateEditStats([counted, diffed])).toEqual({ additions: 5, deletions: 2 });
  });

  it("returns null when any entry lacks stats", () => {
    expect(aggregateEditStats([edit("a.ts")])).toBeNull();
    expect(aggregateEditStats([])).toBeNull();
  });
});

describe("summarizeTurnChanges", () => {
  it("sums the file list and prefers checkpoint totals when truncated", () => {
    const files = [
      { path: "a.ts", kind: "modified", additions: 2, deletions: 1 },
      { path: "b.ts", kind: "added", additions: 5, deletions: 0 },
    ];
    expect(summarizeTurnChanges({ files })).toEqual({
      fileCount: 2,
      additions: 7,
      deletions: 1,
      truncated: false,
    });
    expect(
      summarizeTurnChanges({ files, filesTotal: { count: 9, additions: 20, deletions: 4 } }),
    ).toEqual({ fileCount: 9, additions: 20, deletions: 4, truncated: true });
  });
});
