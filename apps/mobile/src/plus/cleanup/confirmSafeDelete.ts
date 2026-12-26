import {
  createPlusSafeCleanupCommands,
  inspectedThreadWorktreeRemoval,
} from "@t3tools/client-runtime/plus/safeCleanup";
import { atomCommandFailureMessage, runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { AuthSourceControlWriteScope } from "@t3tools/contracts/auth";
import type { PlusThreadCleanupInspection } from "@t3tools/contracts/rpc";
import { msg, part, plural } from "gt-react-native";

import * as Dialog from "../../components/ui/Dialog";
import type { MessageResolver } from "../../i18n/messages";
import { appAtomRegistry } from "../../state/atom-registry";
import { environmentServerConfigsAtom } from "../../state/server";
import { readEnvironmentScope } from "../../state/session";

let cachedSafeCleanup: ReturnType<typeof createPlusSafeCleanupCommands> | null = null;

async function getSafeCleanupCommands() {
  if (cachedSafeCleanup === null) {
    const { connectionAtomRuntime } = await import("../../connection/runtime");
    cachedSafeCleanup = createPlusSafeCleanupCommands(connectionAtomRuntime);
  }
  return cachedSafeCleanup;
}

function formatMobileHazardLines(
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

export function isMobileSafeThreadCleanupEnabled(thread: EnvironmentThreadShell): boolean {
  const config = appAtomRegistry.get(environmentServerConfigsAtom).get(thread.environmentId);
  return (
    config?.settings !== undefined &&
    config.settings.plus?.["plus.workspace.safeThreadCleanup"] !== false
  );
}

export async function confirmMobileSafeThreadDeletion(input: {
  readonly m: MessageResolver;
  readonly thread: EnvironmentThreadShell;
  readonly executeDelete: () => Promise<boolean>;
}): Promise<void> {
  const { m, thread, executeDelete } = input;
  const [{ environmentProjects }, { vcsEnvironment }, plusSafeCleanup] = await Promise.all([
    import("../../state/projects"),
    import("../../state/vcs"),
    getSafeCleanupCommands(),
  ]);
  const inspectionResult =
    thread.worktreePath !== null
      ? await runAtomCommand(appAtomRegistry, plusSafeCleanup.inspectCleanup, {
          environmentId: thread.environmentId,
          input: { threadId: thread.id },
        })
      : null;

  const inspection =
    inspectionResult !== null && inspectionResult._tag === "Success"
      ? inspectionResult.value
      : null;
  const hazardLines = inspection ? formatMobileHazardLines(inspection, m) : [];

  const canWriteSourceControl = readEnvironmentScope(
    thread.environmentId,
    AuthSourceControlWriteScope,
  );
  const project = appAtomRegistry
    .get(environmentProjects.projectsAtom)
    .find(
      (candidate) =>
        candidate.environmentId === thread.environmentId && candidate.id === thread.projectId,
    );

  const removalInput =
    canWriteSourceControl && project
      ? inspectedThreadWorktreeRemoval(thread.id, thread.worktreePath, inspection)
      : null;
  const details: string[] = [
    m(
      msg`“${{ title: thread.title }}” will be permanently deleted, including its terminal history.`,
    ),
  ];

  if (inspection?.worktreePath) {
    details.push("");
    details.push(
      removalInput
        ? m(msg`Linked worktree will also be removed: ${{ path: inspection.worktreePath }}`)
        : inspection.worktreeKeptReason === "shared"
          ? m(msg("Linked worktree is shared with another thread and will be kept."))
          : m(msg`Linked worktree: ${{ path: inspection.worktreePath }}`),
    );
  }
  if (inspectionResult?._tag === "Failure" && thread.worktreePath) {
    details.push(
      "",
      m(msg`Linked worktree: ${{ path: thread.worktreePath }}`),
      atomCommandFailureMessage(inspectionResult, m),
    );
  }
  if (hazardLines.length > 0) {
    details.push("");
    details.push(m(msg("Detected before cleanup:")));
    details.push(...hazardLines);
  }

  Dialog.confirm({
    title: m(msg("Delete thread?")),
    message: details.join("\n"),
    confirmText: removalInput
      ? m(msg("Delete thread & worktree"))
      : m(msg({ context: "verb, confirms deleting a thread" })`Delete`),
    destructive: true,
    onConfirm: () => {
      void (async () => {
        const deleted = await executeDelete();
        if (deleted && removalInput && project) {
          const removal = await runAtomCommand(appAtomRegistry, vcsEnvironment.removeWorktree, {
            environmentId: thread.environmentId,
            input: {
              cwd: project.workspaceRoot,
              ...removalInput,
            },
          });
          if (removal._tag !== "Success") {
            Dialog.alert(m(msg("Git action failed")), atomCommandFailureMessage(removal, m));
            return;
          }
          await runAtomCommand(appAtomRegistry, vcsEnvironment.refreshStatus, {
            environmentId: thread.environmentId,
            input: { cwd: project.workspaceRoot },
          });
        }
      })();
    },
  });
}
