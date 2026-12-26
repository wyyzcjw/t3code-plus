import { inspectedThreadWorktreeRemoval } from "@t3tools/client-runtime/plus/safeCleanup";
import { ThreadId } from "@t3tools/contracts/baseSchemas";
import type { PlusThreadCleanupInspection } from "@t3tools/contracts/rpc";
import { expect, it } from "vite-plus/test";

const threadId = ThreadId.make("mobile-thread");
const path = "/checkout";
const clean: PlusThreadCleanupInspection = {
  threadId,
  worktreePath: path,
  branch: "main",
  canRemoveWorktree: true,
  worktreeKeptReason: null,
  isWorking: false,
  dirtyFileCount: 0,
  unmergedCommitCount: 0,
  openTerminalCount: 0,
  gitOperationInProgress: false,
  detachedHead: false,
};

it.each([
  null,
  { ...clean, canRemoveWorktree: false, worktreeKeptReason: "shared" },
  { ...clean, worktreePath: "/other" },
  { ...clean, threadId: ThreadId.make("other") },
])(
  "does not add a worktree removal to the mobile delete on a failed or mismatched inspection",
  (result) => {
    expect(inspectedThreadWorktreeRemoval(threadId, path, result)).toBeNull();
  },
);

it("allows only a non-forced request, even when the user confirms a known dirty checkout", () => {
  for (const dirtyFileCount of [0, 1]) {
    expect(inspectedThreadWorktreeRemoval(threadId, path, { ...clean, dirtyFileCount })).toEqual({
      path,
      force: false,
    });
  }
});
