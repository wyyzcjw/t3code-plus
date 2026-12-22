import {
  PlusThreadCleanupError,
  type PlusThreadCleanupInspection,
  type PlusThreadCleanupInspectionInput,
  type ThreadId,
} from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Option from "effect/Option";
import * as Path from "effect/Path";

import * as GitWorkflowService from "../../git/GitWorkflowService.ts";
import * as ThreadManagementService from "../../orchestration-v2/ThreadManagementService.ts";
import * as ManagedProjectFolders from "../../project/ManagedProjectFolders.ts";
import * as ProjectService from "../../project/ProjectService.ts";
import * as ServerSettings from "../../serverSettings.ts";
import * as TerminalManager from "../../terminal/Manager.ts";
import * as TaskFolders from "../../workspace/TaskFolders.ts";

const GIT_OP_MARKERS = [
  "MERGE_HEAD",
  "REBASE_HEAD",
  "rebase-merge",
  "rebase-apply",
  "CHERRY_PICK_HEAD",
  "REVERT_HEAD",
  "BISECT_LOG",
] as const;

export const makeInspectThreadCleanup = Effect.fn("PlusThreadCleanup.make")(function* () {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const settings = yield* ServerSettings.ServerSettingsService;
  const managedFolders = yield* ManagedProjectFolders.ManagedProjectFolders;
  const threadManagement = yield* ThreadManagementService.ThreadManagementService;
  const projectService = yield* ProjectService.ProjectService;
  const terminalManager = yield* TerminalManager.TerminalManager;
  const taskFolders = yield* TaskFolders.TaskFolders;
  const gitWorkflow = yield* GitWorkflowService.GitWorkflowService;

  return Effect.fn("PlusThreadCleanup.inspect")(function* (
    input: PlusThreadCleanupInspectionInput,
  ): Effect.fn.Return<PlusThreadCleanupInspection, PlusThreadCleanupError> {
    const serverSettings = yield* settings.getSettings.pipe(Effect.orElseSucceed(() => null));
    if (serverSettings?.plus["plus.workspace.safeThreadCleanup"] === false) {
      return yield* new PlusThreadCleanupError({
        message: "Thread cleanup inspection is disabled.",
      });
    }

    const shell = yield* threadManagement
      .getThreadShell(input.threadId)
      .pipe(Effect.orElseSucceed(() => null));
    if (shell === null || shell.deletedAt !== null) {
      return yield* new PlusThreadCleanupError({
        message: `Thread ${input.threadId} could not be found.`,
      });
    }

    const [terminals, records] = yield* Effect.all([
      terminalManager.listMetadata.pipe(Effect.orElseSucceed(() => [] as const)),
      threadManagement
        .getProjectThreadRecords({ projectId: shell.projectId, threadId: input.threadId }, ["runs"])
        .pipe(Effect.orElseSucceed(() => null)),
    ]);
    const openTerminalCount = terminals.filter((entry) => entry.threadId === input.threadId).length;
    const isWorking = Boolean(
      records?.runs.some((run) => run.status === "running" || run.status === "queued"),
    );

    const worktreePath = shell.worktreePath;
    if (worktreePath === null) {
      return {
        threadId: input.threadId,
        worktreePath: null,
        branch: shell.branch,
        isWorking,
        openTerminalCount,
        dirtyFileCount: 0,
        unmergedCommitCount: 0,
        detachedHead: false,
        gitOperationInProgress: false,
        canRemoveWorktree: false,
        worktreeKeptReason: null,
      };
    }

    const exists = yield* fs.exists(worktreePath).pipe(Effect.orElseSucceed(() => false));
    if (!exists) {
      return {
        threadId: input.threadId,
        worktreePath,
        branch: shell.branch,
        isWorking,
        openTerminalCount,
        dirtyFileCount: 0,
        unmergedCommitCount: 0,
        detachedHead: false,
        gitOperationInProgress: false,
        canRemoveWorktree: false,
        worktreeKeptReason: "missing",
      };
    }

    const projectOpt = yield* projectService
      .getShell(shell.projectId)
      .pipe(Effect.orElseSucceed(() => Option.none()));
    const project = Option.getOrUndefined(projectOpt);
    const isProjectRoot =
      project !== undefined && path.resolve(project.workspaceRoot) === path.resolve(worktreePath);
    const isScratch = yield* managedFolders
      .isScratchProject(shell.projectId)
      .pipe(Effect.orElseSucceed(() => false));

    const family = yield* Effect.flatten(
      threadManagement.readShellSnapshot({ familyOf: input.threadId }),
    ).pipe(Effect.orElseSucceed(() => null));
    const cascadedIds = new Set<ThreadId>([input.threadId]);
    if (family !== null) {
      const entries = [...family.threads, ...family.archivedThreads];
      for (const parentId of cascadedIds) {
        for (const entry of entries) {
          if (entry.lineage.parentThreadId !== parentId) continue;
          if (
            entry.lineage.sideChat === true ||
            entry.lineage.relationshipToParent === "subagent"
          ) {
            cascadedIds.add(entry.id);
          }
        }
      }
    }

    const occupantIds = yield* taskFolders
      .worktreeThreadIds(worktreePath)
      .pipe(Effect.orElseSucceed(() => [] as ReadonlyArray<ThreadId>));
    const sharedWithOtherThread = occupantIds.some((id) => !cascadedIds.has(id));

    const canRemoveWorktree = !isProjectRoot && !isScratch && !sharedWithOtherThread;
    const worktreeKeptReason = isProjectRoot
      ? "project_root"
      : isScratch
        ? "scratch"
        : sharedWithOtherThread
          ? "shared"
          : null;

    const [localStatus, remoteStatus, headFile] = yield* Effect.all([
      gitWorkflow.localStatus({ cwd: worktreePath }).pipe(Effect.orElseSucceed(() => null)),
      gitWorkflow.remoteStatus({ cwd: worktreePath }).pipe(Effect.orElseSucceed(() => null)),
      gitWorkflow.headPath(worktreePath),
    ]);

    let gitOperationInProgress = false;
    if (headFile !== null) {
      const adminDir = path.dirname(headFile);
      const checks = yield* Effect.all(
        GIT_OP_MARKERS.map((marker) =>
          fs.exists(path.join(adminDir, marker)).pipe(Effect.orElseSucceed(() => false)),
        ),
      );
      gitOperationInProgress = checks.some(Boolean);
    }

    const dirtyFileCount = localStatus
      ? (localStatus.workingTree.fileCount ?? localStatus.workingTree.files.length)
      : 0;
    const detachedHead = Boolean(localStatus?.isRepo && localStatus.refName === null);
    const branch = localStatus?.refName ?? shell.branch;
    const unmergedCommitCount = remoteStatus
      ? (remoteStatus.aheadOfDefaultCount ?? remoteStatus.aheadCount)
      : 0;

    return {
      threadId: input.threadId,
      worktreePath,
      branch,
      isWorking,
      openTerminalCount,
      dirtyFileCount,
      unmergedCommitCount,
      detachedHead,
      gitOperationInProgress,
      canRemoveWorktree,
      worktreeKeptReason,
    };
  });
});
