/** E8 single-file diff body; enhancer `T3FileComparison` rewrite on upstream review queries + Pierre `FileDiff`. Settled no-text-diff/stale falls back to the native preview. */
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { FileDiff } from "@pierre/diffs/react";
import { T, useMessages } from "gt-react";
import { useEffect, useRef } from "react";

import { DiffWorkerPoolProvider } from "../../components/DiffWorkerPoolProvider";
import diffThemeCss from "../../lib/diffTheme.css?inline";
import { useRenderedAppearance } from "../../hooks/useTheme";
import { getRenderablePatch, useDiffThemeName } from "../../lib/diffRendering";
import { PREFERRED_HIGHLIGHTER } from "../../lib/syntaxHighlighting";
import { useEnvironmentQuery } from "../../state/query";
import { reviewEnvironment } from "../../state/review";
import { vcsEnvironment } from "../../state/vcs";
import { updateFileComparison, type FileComparison } from "./comparisonStore";
import {
  findChangedFileSource,
  resolveComparison,
  resolveDefaultFileViewMode,
} from "./filesExplorer.logic";

export function FileComparisonDiff(props: {
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
  readonly threadRef: ScopedThreadRef;
  readonly comparison: FileComparison;
  readonly revealRequestId: number;
  readonly canRender: boolean;
}) {
  const messages = useMessages();
  const appearance = useRenderedAppearance();
  const diffThemeName = useDiffThemeName(appearance);
  const { comparison } = props;
  const statusQuery = useEnvironmentQuery(
    vcsEnvironment.status({
      environmentId: props.environmentId,
      input: { cwd: props.cwd, omitWorkingTreeFiles: false },
    }),
  );
  const branchBaseRef = statusQuery.data?.branchChanges?.baseRef ?? null;
  const previewInput = {
    cwd: props.cwd,
    metadataOnly: true,
    ignoreWhitespace: false,
    ...(branchBaseRef ? { baseRef: branchBaseRef } : {}),
  };
  const metadataQuery = useEnvironmentQuery(
    statusQuery.data
      ? reviewEnvironment.diffPreview({
          environmentId: props.environmentId,
          input: previewInput,
        })
      : null,
  );
  const found = metadataQuery.data
    ? findChangedFileSource(metadataQuery.data.sources, comparison.path)
    : null;
  const patchTarget = found
    ? {
        environmentId: props.environmentId,
        input: {
          cacheKey: `files-explorer:${found.source.diffHash}`,
          preview: previewInput,
          request: {
            cwd: props.cwd,
            ...(found.source.kind === "branch-range" && branchBaseRef
              ? { baseRef: branchBaseRef }
              : {}),
            ...(found.source.mergeBase ? { mergeBase: found.source.mergeBase } : {}),
            ignoreWhitespace: false,
            file: {
              path: found.file.path,
              previousPath: found.file.previousPath,
              ...(found.file.changeType ? { changeType: found.file.changeType } : {}),
              sourceKind: found.source.kind as "working-tree" | "branch-range",
            },
          },
        },
      }
    : null;
  const patchQuery = useEnvironmentQuery(
    patchTarget ? reviewEnvironment.diffFilePatch(patchTarget) : null,
  );
  const patch = patchQuery.data
    ? getRenderablePatch(
        patchQuery.data.diff,
        "files-explorer",
        { compactPartialHunkOffsets: true },
        messages,
      )
    : null;
  const fileDiff = patch?.kind === "files" ? patch.files[0] : undefined;
  const isDeleted =
    fileDiff?.type === "deleted" || found?.file.changeType === "deleted" || comparison.isDeleted;
  const resolution = resolveComparison({
    metadataSettled: metadataQuery.data !== null,
    metadataFailed: metadataQuery.error !== null,
    hasSourceFile: found !== null,
    patchSettled: patchQuery.data !== null,
    patchFailed: patchQuery.error !== null,
    hasTextHunks: (fileDiff?.hunks.length ?? 0) > 0,
    isDeleted,
  });

  // Record settled facts and auto-fall-back unless the user chose a mode.
  const resolutionKind = resolution.kind;
  const viewChosen = comparison.viewChosen;
  const canRender = props.canRender;
  const threadRef = props.threadRef;
  const revealRequestId = props.revealRequestId;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- writes settled patch facts back to the comparison store so the segmented switch can react
  useEffect(() => {
    if (resolutionKind === "gone") {
      updateFileComparison(threadRef, revealRequestId, {
        mode: "rendered",
        hasDiff: false,
        textDiff: false,
        isDeleted: false,
      });
    } else if (resolutionKind === "no-text-diff") {
      updateFileComparison(threadRef, revealRequestId, {
        hasDiff: true,
        textDiff: false,
        isDeleted,
        ...(viewChosen
          ? {}
          : {
              mode: resolveDefaultFileViewMode({ canRender, isDeleted, textDiff: false }),
            }),
      });
    } else if (resolutionKind === "text-diff") {
      updateFileComparison(threadRef, revealRequestId, {
        hasDiff: true,
        textDiff: true,
        isDeleted,
      });
    }
  }, [resolutionKind, viewChosen, canRender, isDeleted, threadRef, revealRequestId]);

  const revealedRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scopeLabel =
    found?.source.kind === "branch-range" ? (
      <>
        <T>Branch</T>
        {branchBaseRef ? ` · ${branchBaseRef}` : ""}
      </>
    ) : found ? (
      <T>Uncommitted</T>
    ) : null;

  if (resolution.kind === "gone" && !comparison.viewChosen) return null;

  return (
    <div
      className="absolute inset-0 z-10 flex min-h-0 min-w-0 flex-col overflow-hidden bg-background"
      data-plus-file-diff={comparison.path}
    >
      <div className="flex shrink-0 items-center gap-2 border-b border-border/60 px-3 py-1 text-xs text-muted-foreground">
        <span className="min-w-0 flex-1 truncate">{scopeLabel}</span>
        {isDeleted ? (
          <span className="shrink-0 text-diff-deletion-foreground">
            <T>Deleted file</T>
          </span>
        ) : null}
      </div>
      <div ref={scrollRef} className="min-h-0 min-w-0 flex-1 overflow-auto">
        {fileDiff && fileDiff.hunks.length > 0 ? (
          <DiffWorkerPoolProvider>
            <FileDiff
              fileDiff={fileDiff}
              options={{
                collapsed: false,
                diffStyle: "unified",
                lineDiffType: "none",
                theme: diffThemeName,
                themeType: appearance,
                preferredHighlighter: PREFERRED_HIGHLIGHTER,
                unsafeCSS: diffThemeCss,
                disableFileHeader: true,
                onPostRender: (container, _instance, phase) => {
                  if (phase === "unmount" || revealedRef.current || !comparison.revealFirstChange) {
                    return;
                  }
                  const line = container.shadowRoot?.querySelector(
                    '[data-line][data-line-type="change-addition"], [data-line][data-line-type="change-deletion"]',
                  );
                  const viewport = scrollRef.current;
                  if (!line || !viewport) return;
                  revealedRef.current = true;
                  viewport.scrollTop +=
                    line.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
                },
              }}
            />
          </DiffWorkerPoolProvider>
        ) : (
          <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
            <span role="status">
              {resolution.kind === "pending" ? (
                <T>Loading changes…</T>
              ) : resolution.kind === "failed" ? (
                <T>Could not load changes.</T>
              ) : resolution.kind === "gone" ? (
                <T>This file no longer has changes.</T>
              ) : isDeleted ? (
                <T>File deleted. No text content to display.</T>
              ) : (
                <T>
                  This file has changes, but no text diff to display. Switch to Preview to view it.
                </T>
              )}
            </span>
            {resolution.kind === "failed" ? (
              <button
                type="button"
                className="underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                onClick={() => {
                  metadataQuery.refresh();
                  patchQuery.refresh();
                }}
              >
                <T>Retry</T>
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
