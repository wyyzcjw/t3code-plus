import { WS_METHODS } from "@t3tools/contracts";
import type { Atom } from "effect/reactivity";
import type { EnvironmentRegistry } from "../connection/registry.ts";
import type { EnvironmentThreadShell } from "../state/models.ts";
import { createEnvironmentRpcCommand } from "../state/runtime.ts";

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
