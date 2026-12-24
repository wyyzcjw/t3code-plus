import { vcsEnvironment } from "../../state/vcs";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { turnDiffSections } from "@t3tools/client-runtime/state/thread-repositories";
import type { EnvironmentId, ThreadId, OrchestrationV2TurnItem } from "@t3tools/contracts";
import {
  resolveWorkspaceFilePath,
  isHostPath,
  workspaceRelativeFilePath,
} from "@t3tools/shared/path";
import { useThreadCheckpointSummaries } from "../../state/entities";
import { useFilesystemReadAccess } from "../../state/filesystem";
import { useCheckpointDiff } from "../../state/queries";
import { useEnvironmentQuery } from "../../state/query";
import { reviewEnvironment } from "../../state/review";
import { selectFilePatch } from "./inlineDiff.logic";

export function useFallbackPatch(
  target: {
    environmentId: EnvironmentId;
    threadId: ThreadId;
    item: Extract<OrchestrationV2TurnItem, { type: "file_change" }>;
    cwd: string | undefined;
  } | null,
) {
  const raw = target?.item.changes?.[0]?.path ?? target?.item.fileName ?? "";
  const relative = (workspaceRelativeFilePath(raw, target?.cwd) ?? raw)
    .replaceAll("\\", "/")
    .replace(/^\.\//, "");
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
  let patch: string | undefined;
  if (enabled && count && checkpoint.data) {
    for (const section of turnDiffSections(checkpoint.data, "")) {
      const prefix =
        section.relativePath && section.relativePath !== "." ? section.relativePath + "/" : "";
      if (!relative.startsWith(prefix)) continue;
      patch = selectFilePatch(section.diff, relative.slice(prefix.length));
      if (patch) break;
    }
  }
  const working = enabled && !patch && !checkpoint.isPending && enabled.cwd ? enabled : null;
  const access = useFilesystemReadAccess(working?.environmentId ?? null);
  const status = useEnvironmentQuery(
    working?.cwd && access.canReadFiles
      ? vcsEnvironment.status({ environmentId: working.environmentId, input: { cwd: working.cwd } })
      : null,
  );
  // Git file selectors are relative to the repository root, even for a project opened in a subfolder.
  const root = status.data?.workingTree.rootPath;
  const file =
    working?.cwd && root && status.data?.isRepo
      ? workspaceRelativeFilePath(resolveWorkspaceFilePath(relative, working.cwd), root)
      : null;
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
  const current = source?.diff && file ? selectFilePatch(source.diff, file) : undefined;
  return {
    patch: patch ?? current,
    source: patch ? "turn" : current ? "working" : null,
    pending:
      checkpoint.isPending || status.isPending || tree.isPending || (!!working && access.isPending),
  };
}
