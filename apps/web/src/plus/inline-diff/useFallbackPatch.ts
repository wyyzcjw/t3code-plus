import { vcsEnvironment } from "../../state/vcs";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { turnDiffSections } from "@t3tools/client-runtime/state/thread-repositories";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2TurnItem } from "@t3tools/contracts/orchestrationV2";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import {
  resolveWorkspaceFilePath,
  isHostPath,
  isWindowsAbsolutePath,
  workspaceRelativeFilePath,
} from "@t3tools/shared/path";
import { useProject, useThreadCheckpointSummaries, useThreadWorkspace } from "../../state/entities";
import { useFilesystemReadAccess } from "../../state/filesystem";
import { useCheckpointDiff } from "../../state/queries";
import { useEnvironmentQuery } from "../../state/query";
import { reviewEnvironment } from "../../state/review";
import { selectFallbackFilePatch } from "./inlineDiff.logic";

/** A projected tool call belongs to its source checkout, not the chat displaying it. */
export function useToolCallCwd(source: ScopedThreadRef | null) {
  const workspace = useThreadWorkspace(source);
  const project = useProject(
    source && workspace && !workspace.worktreePath
      ? { environmentId: source.environmentId, projectId: workspace.projectId }
      : null,
  );
  return source && workspace ? (workspace.worktreePath ?? project?.workspaceRoot) : undefined;
}

export function useFallbackPatch(
  target: {
    environmentId: EnvironmentId;
    threadId: ThreadId;
    item: Extract<OrchestrationV2TurnItem, { type: "file_change" }>;
    cwd: string | undefined;
  } | null,
) {
  const raw = target?.item.changes?.[0]?.path ?? target?.item.fileName ?? "";
  const path = workspaceRelativeFilePath(raw, target?.cwd) ?? raw;
  const relative = (
    target?.cwd && isWindowsAbsolutePath(target.cwd) ? path.replaceAll("\\", "/") : path
  ).replace(/^\.\//, "");
  const enabled =
    target &&
    target.item.status === "completed" &&
    (target.item.changes?.length ?? 0) <= 1 &&
    relative &&
    !isHostPath(relative) &&
    !relative.split("/").includes("..")
      ? target
      : null;
  const summaries = useThreadCheckpointSummaries(
    enabled ? scopeThreadRef(enabled.environmentId, enabled.threadId) : null,
  );
  const turn = summaries.find((t) => t.runId === enabled?.item.runId);
  const count =
    turn && (turn.status === "ready" || turn.repositories?.length)
      ? turn.checkpointTurnCount
      : null;
  const checkpoint = useCheckpointDiff({
    environmentId: enabled?.environmentId ?? null,
    threadId: enabled?.threadId ?? null,
    fromTurnCount: count ? count - 1 : null,
    toTurnCount: count,
    ignoreWhitespace: false,
    cacheScope: turn ? "turn:" + turn.runId : null,
  });
  // Both checkpoint and working-tree patches name files from their own repository roots.
  // Resolve the source thread's root before matching its root checkpoint; tracked repositories
  // carry their folder relative to that same source thread in the checkpoint response.
  const access = useFilesystemReadAccess(enabled?.cwd ? enabled.environmentId : null);
  const status = useEnvironmentQuery(
    enabled?.cwd && access.canReadFiles
      ? vcsEnvironment.status({ environmentId: enabled.environmentId, input: { cwd: enabled.cwd } })
      : null,
  );
  const root = status.data?.isRepo ? status.data.workingTree.rootPath : undefined;
  const file =
    enabled?.cwd && root
      ? workspaceRelativeFilePath(resolveWorkspaceFilePath(relative, enabled.cwd), root)
      : null;
  let checkpointPatch:
    | (NonNullable<ReturnType<typeof selectFallbackFilePatch>> & { repositoryRoot: string })
    | undefined;
  if (enabled?.cwd && count && checkpoint.data) {
    for (const section of turnDiffSections(checkpoint.data, "")) {
      const prefix =
        section.relativePath && section.relativePath !== "." ? section.relativePath + "/" : "";
      if (section.repositoryPath !== null && !relative.startsWith(prefix)) continue;
      const repositoryRoot =
        section.repositoryPath === null
          ? root
          : prefix === ""
            ? enabled.cwd
            : resolveWorkspaceFilePath(section.relativePath, enabled.cwd);
      const path = section.repositoryPath === null ? file : relative.slice(prefix.length);
      if (!repositoryRoot || !path) continue;
      const selected = selectFallbackFilePatch(section.diff, path);
      if (selected) {
        checkpointPatch = { ...selected, repositoryRoot };
        break;
      }
    }
  }
  const working =
    enabled && !checkpointPatch && !checkpoint.isPending && enabled.cwd ? enabled : null;
  const tree = useEnvironmentQuery(
    working?.cwd && file && access.canReadFiles
      ? reviewEnvironment.diffPreview({
          environmentId: working.environmentId,
          input: {
            cwd: working.cwd,
            sourceKind: "working-tree",
            ignoreWhitespace: false,
            file: { path: file, previousPath: null, sourceKind: "working-tree" },
          },
        })
      : null,
  );
  const source = tree.data?.sources.find((s) => s.kind === "working-tree");
  const selectedCurrent =
    source?.diff && file && root
      ? selectFallbackFilePatch(source.diff, file, source.truncated)
      : undefined;
  const current =
    selectedCurrent && root ? { ...selectedCurrent, repositoryRoot: root } : undefined;
  const selected = checkpointPatch ?? current;
  return {
    patch: selected?.patch,
    repositoryRoot: selected?.repositoryRoot,
    truncated: selected?.truncated ?? false,
    source: checkpointPatch ? "turn" : current ? "working" : null,
    pending:
      checkpoint.isPending ||
      (!checkpointPatch &&
        (status.isPending || tree.isPending || (!!enabled?.cwd && access.isPending))),
  };
}
