import {
  createPlusSafeCleanupCommands,
  inspectedThreadWorktreeRemoval,
} from "@t3tools/client-runtime/plus/safeCleanup";
import {
  atomCommandFailureMessage,
  runAtomCommand,
  settlePromise,
} from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { LocalApi } from "@t3tools/contracts/ipc";
import type { PlusThreadCleanupInspection } from "@t3tools/contracts/rpc";
import { msg, part, plural } from "gt-react";

import { stackedThreadToast, toastManager } from "../../components/ui/toast";
import { connectionAtomRuntime } from "../../connection/runtime";
import type { MessageResolver } from "../../i18n/messages";
import { appAtomRegistry } from "../../rpc/atomRegistry";

export const plusSafeCleanup = createPlusSafeCleanupCommands(connectionAtomRuntime);

export function hasThreadCleanupHazards(inspection: PlusThreadCleanupInspection): boolean {
  return (
    inspection.isWorking ||
    inspection.dirtyFileCount > 0 ||
    inspection.unmergedCommitCount > 0 ||
    inspection.detachedHead ||
    inspection.gitOperationInProgress ||
    inspection.openTerminalCount > 0
  );
}

export function formatThreadCleanupHazardLines(
  inspection: PlusThreadCleanupInspection,
  m: MessageResolver,
): string[] {
  const lines: string[] = [];
  if (inspection.isWorking) {
    lines.push(`• ${m(msg("An agent run is still active and will be stopped."))}`);
  }
  if (inspection.dirtyFileCount > 0) {
    const count = inspection.dirtyFileCount;
    lines.push(
      `• ${m(msg`${plural({ count }, { one: part`${{ count }} uncommitted file`, other: part`${{ count }} uncommitted files` })}`)}`,
    );
  }
  if (inspection.unmergedCommitCount > 0) {
    const count = inspection.unmergedCommitCount;
    lines.push(
      `• ${m(msg`${plural({ count }, { one: part`${{ count }} unmerged commit`, other: part`${{ count }} unmerged commits` })}`)}`,
    );
  }
  if (inspection.gitOperationInProgress) {
    lines.push(`• ${m(msg("A Git merge, rebase, or cherry-pick is in progress."))}`);
  }
  if (inspection.detachedHead) {
    lines.push(`• ${m(msg("Worktree is on a detached HEAD."))}`);
  }
  if (inspection.openTerminalCount > 0) {
    const count = inspection.openTerminalCount;
    lines.push(
      `• ${m(msg`${plural({ count }, { one: part`${{ count }} open terminal`, other: part`${{ count }} open terminals` })}`)}`,
    );
  }
  return lines;
}

export async function confirmPlusSafeWorktreeDelete(input: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly worktreePath: string;
  readonly displayWorktreePath: string;
  readonly automaticWorktreeCleanup: boolean;
  readonly localApi: LocalApi | undefined;
  readonly m: MessageResolver;
}) {
  const inspectionResult = await runAtomCommand(appAtomRegistry, plusSafeCleanup.inspectCleanup, {
    environmentId: input.environmentId,
    input: { threadId: input.threadId },
  });
  if (inspectionResult._tag === "Failure") {
    toastManager.add(
      stackedThreadToast({
        type: "warning",
        title: input.m(msg("Git status is unavailable.")),
        description: atomCommandFailureMessage(inspectionResult, input.m),
      }),
    );
    return settlePromise(() => Promise.resolve(false));
  }
  const inspection = inspectionResult.value;
  if (!inspectedThreadWorktreeRemoval(input.threadId, input.worktreePath, inspection))
    return settlePromise(() => Promise.resolve(false));
  const hazardLines = formatThreadCleanupHazardLines(inspection, input.m);

  if (input.automaticWorktreeCleanup && hazardLines.length === 0) {
    return settlePromise(() => Promise.resolve(true));
  }

  const promptParts = [
    input.m(msg("This thread is the only one linked to this worktree:")),
    input.displayWorktreePath,
    ...(inspection.branch ? [input.m(msg`Branch: ${{ branch: inspection.branch }}`)] : []),
    ...(hazardLines.length > 0
      ? ["", input.m(msg("Detected before cleanup:")), ...hazardLines]
      : []),
    "",
    input.m(msg("Delete the worktree too?")),
  ];
  const promptText = promptParts.join("\n");
  const localApi = input.localApi;

  if (localApi) {
    return settlePromise(() => localApi.dialogs.confirm(promptText, { variant: "destructive" }));
  }
  return settlePromise(() => Promise.resolve(globalThis.confirm(promptText)));
}
