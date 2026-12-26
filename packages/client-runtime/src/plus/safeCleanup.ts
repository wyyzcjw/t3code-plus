import { WS_METHODS, type PlusThreadCleanupInspection } from "@t3tools/contracts/rpc";
import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import type * as Atom from "effect/reactivity/Atom";
import type { EnvironmentRegistry } from "../connection/registry.ts";
import type { EnvironmentThreadShell } from "../state/models.ts";
import { createEnvironmentRpcCommand } from "../state/runtime.ts";

/** Thread deletion may ask Git for an ordinary removal, never to discard work. */
export function inspectedThreadWorktreeRemoval(
  threadId: ThreadId,
  worktreePath: string | null,
  inspection: PlusThreadCleanupInspection | null,
) {
  return worktreePath !== null &&
    inspection?.canRemoveWorktree === true &&
    inspection.threadId === threadId &&
    inspection.worktreePath === worktreePath
    ? { path: worktreePath, force: false as const }
    : null;
}

export function isThreadNeedsDecision(
  thread: Pick<
    EnvironmentThreadShell,
    "hasPendingApprovals" | "hasPendingUserInput" | "pendingSubagentRequest"
  > & {
    readonly hasPendingSecretRequests?: boolean | undefined;
    readonly hasPendingLinkRequests?: boolean | undefined;
  },
): boolean {
  return Boolean(
    thread.hasPendingApprovals ||
    thread.hasPendingUserInput ||
    thread.pendingSubagentRequest != null ||
    thread.hasPendingSecretRequests ||
    thread.hasPendingLinkRequests,
  );
}

export function createPlusSafeCleanupCommands<R, E>(
  runtime: Atom.AtomRuntime<EnvironmentRegistry | R, E>,
) {
  return {
    inspectCleanup: createEnvironmentRpcCommand(runtime, {
      label: "plus:thread:inspectCleanup",
      tag: WS_METHODS.plusThreadInspectCleanup,
    }),
  };
}
