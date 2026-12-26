/** E8 three-section head above the upstream all-files tree; enhancer `T3FilesChangesLayout` rewrite. `t3e-fe-*` hooks are styled by the E1 theme, token classes underneath cover E1-off. */
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { T, useGT } from "gt-react";
import { ChevronRightIcon, FileIcon, ListChecksIcon, PinIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useDiffPanelStore } from "../../diffPanelStore";
import { cn } from "../../lib/utils";
import { isPreviewFileSurface, rightPanelHostRef, useRightPanelStore } from "../../rightPanelStore";
import { useEnvironmentQuery } from "../../state/query";
import { reviewEnvironment } from "../../state/review";
import { vcsEnvironment } from "../../state/vcs";
import { keepChangedFile, openChangedFile } from "./comparisonStore";
import {
  buildChangedFileTree,
  collectDirPaths,
  isWorkspaceRepoRoot,
  mergeChangedFiles,
  normalizeRelPath,
  type ChangedFile,
  type ChangedTreeNode,
} from "./filesExplorer.logic";

export interface ExpandAllSignal {
  readonly expanded: boolean;
  readonly nonce: number;
}

const sectionHeaderClass =
  "t3e-fe-sec-hdr flex h-7 w-full min-w-0 shrink-0 items-center gap-1.5 rounded-(--plus-radius-control) px-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";
const chevronClass = "t3e-fe-chev size-3.5 shrink-0 transition-transform";

function ChangedFileRow(props: {
  readonly file: ChangedFile;
  readonly name: string;
  readonly depth: number;
  readonly threadRef: ScopedThreadRef;
  readonly isActive: boolean;
}) {
  const gt = useGT();
  const { file } = props;
  const tabMode = useRightPanelStore((state) => {
    const pane = state.byThreadKey[scopedThreadKey(rightPanelHostRef(props.threadRef))];
    const surface = pane?.surfaces.find((entry) => entry.id === `file:${file.path}`);
    return surface && isPreviewFileSurface(surface) ? "preview" : surface ? "kept" : null;
  });
  const isPreview = props.isActive && tabMode === "preview";
  const badgeLabel =
    file.kind === "new"
      ? gt`New file. Jump to first change`
      : file.kind === "deleted"
        ? gt`Deleted file. Jump to first change`
        : file.kind === "renamed"
          ? gt`Renamed file. Jump to first change`
          : gt`Modified file. Jump to first change`;
  return (
    <div
      className={cn(
        "t3e-fe-file-row flex h-7 w-full min-w-0 shrink-0 items-center gap-1 rounded-(--plus-radius-control) pr-1 transition-colors hover:bg-accent",
        props.isActive && "is-active bg-accent",
      )}
      style={{ paddingLeft: `${10 + props.depth * 14}px` }}
    >
      <button
        type="button"
        aria-label={file.path}
        aria-current={props.isActive ? "true" : undefined}
        className="flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-(--plus-radius-control) text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        onClick={(event) => {
          if (event.detail <= 1) openChangedFile(props.threadRef, file.path);
        }}
        onDoubleClick={() => keepChangedFile(props.threadRef, file.path)}
      >
        <FileIcon
          className="t3e-fe-file-icon size-3.5 shrink-0 text-muted-foreground"
          aria-hidden="true"
        />
        <span
          className={cn(
            "t3e-fe-file-name min-w-0 flex-1 truncate text-(length:--plus-label-size) leading-5",
            file.kind === "new" && "is-add text-diff-addition-foreground",
            file.kind === "deleted" && "is-del text-diff-deletion-foreground",
            file.kind === "modified" && "is-mod text-(--plus-accent)",
            isPreview && "italic",
          )}
        >
          {props.name}
        </span>
      </button>
      {props.isActive && tabMode !== null ? (
        <button
          type="button"
          aria-label={isPreview ? gt`Keep file tab` : gt`File tab kept`}
          aria-pressed={!isPreview}
          className={cn(
            "flex size-5 shrink-0 items-center justify-center rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
            isPreview
              ? "text-muted-foreground hover:bg-accent hover:text-foreground"
              : "text-foreground",
          )}
          onClick={() => {
            if (isPreview) keepChangedFile(props.threadRef, file.path);
          }}
        >
          <PinIcon className={cn("size-3", !isPreview && "fill-current")} aria-hidden="true" />
        </button>
      ) : null}
      <button
        type="button"
        aria-label={badgeLabel}
        className={cn(
          "t3e-fe-badge flex size-[18px] shrink-0 items-center justify-center rounded text-2xs leading-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          file.kind === "new" && "is-add text-diff-addition-foreground",
          file.kind === "deleted" && "is-del text-diff-deletion-foreground",
          file.kind !== "new" && file.kind !== "deleted" && "is-mod text-warning",
        )}
        onClick={() => openChangedFile(props.threadRef, file.path, { revealFirstChange: true })}
      >
        <span aria-hidden="true">
          {file.kind === "new" ? (
            "+"
          ) : file.kind === "deleted" ? (
            "−"
          ) : (
            <span className="block size-1 rounded-full bg-current" />
          )}
        </span>
      </button>
    </div>
  );
}

function ChangedTreeNodes(props: {
  readonly nodes: ReadonlyArray<ChangedTreeNode>;
  readonly depth: number;
  readonly isSearching: boolean;
  readonly collapsedDirs: ReadonlySet<string>;
  readonly onToggleDir: (path: string) => void;
  readonly threadRef: ScopedThreadRef;
  readonly selectedPath: string;
}) {
  return props.nodes.map((node) => {
    if (node.kind === "dir") {
      const isOpen = props.isSearching || !props.collapsedDirs.has(node.path);
      return (
        <div key={`d:${node.path}`} className="flex min-w-0 flex-col">
          <button
            type="button"
            aria-expanded={isOpen}
            aria-label={node.path}
            className="t3e-fe-dir-row flex h-7 w-full min-w-0 shrink-0 items-center gap-1.5 rounded-(--plus-radius-control) pr-1 text-left text-(length:--plus-label-size) leading-5 text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            style={{ paddingLeft: `${10 + props.depth * 14}px` }}
            onClick={() => props.onToggleDir(node.path)}
          >
            <ChevronRightIcon
              className={cn(chevronClass, isOpen && "is-open rotate-90")}
              aria-hidden="true"
            />
            <span className="t3e-fe-trunc min-w-0 flex-1 truncate">{node.name}</span>
            <span
              className="t3e-fe-dot size-[5px] shrink-0 rounded-full bg-(--plus-accent)"
              aria-hidden="true"
            />
          </button>
          {isOpen ? (
            <ChangedTreeNodes {...props} nodes={node.children} depth={props.depth + 1} />
          ) : null}
        </div>
      );
    }
    return (
      <ChangedFileRow
        key={`f:${node.path}`}
        file={node.file}
        name={node.name}
        depth={props.depth}
        threadRef={props.threadRef}
        isActive={props.selectedPath === node.path}
      />
    );
  });
}

export function ChangedFilesSections(props: {
  readonly environmentId: EnvironmentId;
  readonly cwd: string;
  readonly threadRef: ScopedThreadRef;
  readonly searchQuery: string;
  readonly selectedPath: string | null;
  readonly expandAllSignal: ExpandAllSignal | null;
  readonly allFilesOpen: boolean;
  readonly onToggleAllFiles: () => void;
}) {
  const gt = useGT();
  const [changesOpen, setChangesOpen] = useState(true);
  const [collapsedDirs, setCollapsedDirs] = useState<ReadonlySet<string>>(new Set());
  const statusQuery = useEnvironmentQuery(
    vcsEnvironment.status({
      environmentId: props.environmentId,
      input: { cwd: props.cwd, omitWorkingTreeFiles: false },
    }),
  );
  const status = statusQuery.data;
  const isRepo = status ? status.isRepo : null;
  const workingFiles = status?.workingTree.files ?? [];
  const branchBaseRef = status?.branchChanges?.baseRef ?? null;
  const previewInput = {
    cwd: props.cwd,
    metadataOnly: true,
    ignoreWhitespace: false,
    ...(branchBaseRef ? { baseRef: branchBaseRef } : {}),
  };
  const previewQuery = useEnvironmentQuery(
    isRepo === true
      ? reviewEnvironment.diffPreview({
          environmentId: props.environmentId,
          input: previewInput,
        })
      : null,
  );
  const sources = previewQuery.data?.sources ?? [];
  // The metadata preview does not follow working-tree edits by itself;
  // refresh it when the status stream reports different files/totals.
  const statusKey = `${workingFiles
    .map((file) => `${file.path}:${file.insertions}:${file.deletions}`)
    .join("|")}|${status?.branchChanges?.insertions}:${status?.branchChanges?.deletions}`;
  const refreshPreview = previewQuery.refresh;
  const lastStatusKey = useRef<string | null>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- refreshes the review metadata query when the vcs status stream reports new changes
  useEffect(() => {
    if (lastStatusKey.current === null) {
      lastStatusKey.current = statusKey;
      return;
    }
    if (lastStatusKey.current !== statusKey) {
      lastStatusKey.current = statusKey;
      refreshPreview();
    }
  }, [statusKey, refreshPreview]);

  const changedFiles = mergeChangedFiles({ workingFiles, sources });
  const isSearching = props.searchQuery.trim().length > 0;
  const treeNodes = changesOpen ? buildChangedFileTree(changedFiles, props.searchQuery) : [];

  // The upstream expand/collapse-all button drives both trees together.
  const expandSignal = props.expandAllSignal;
  const [seenExpandNonce, setSeenExpandNonce] = useState(0);
  if (expandSignal && expandSignal.nonce !== seenExpandNonce) {
    setSeenExpandNonce(expandSignal.nonce);
    if (expandSignal.expanded) {
      setChangesOpen(true);
      setCollapsedDirs(new Set());
    } else {
      setCollapsedDirs(
        new Set(collectDirPaths(buildChangedFileTree(changedFiles, props.searchQuery))),
      );
    }
  }

  // Non-repository workspaces fall back to the plain all-files tree.
  if (isRepo === false) return null;
  if (status && !isWorkspaceRepoRoot(props.cwd, status.workingTree.rootPath)) return null;

  const loading =
    statusQuery.isPending || (isRepo === true && previewQuery.isPending && !previewQuery.data);
  const failed = statusQuery.error ?? previewQuery.error;
  const openAllChanges = () => {
    useDiffPanelStore
      .getState()
      .selectGitScope(props.threadRef, workingFiles.length > 0 ? "unstaged" : "branch");
    useRightPanelStore.getState().open(props.threadRef, "diff");
  };

  return (
    <>
      <div className="t3e-fe-changes-wrap flex shrink-0 flex-col gap-0.5 border-b border-border/60 px-2 pt-1.5 pb-1">
        <button
          type="button"
          aria-label={gt`Open all changes`}
          className="t3e-fe-all-changes-btn flex h-7 w-full min-w-0 items-center gap-1.5 rounded-(--plus-radius-control) px-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          onClick={openAllChanges}
        >
          <ListChecksIcon
            className="t3e-fe-icon size-3.5 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <span className="t3e-fe-trunc min-w-0 flex-1 truncate">
            <T>All changes</T>
          </span>
          <span className="t3e-fe-count shrink-0 font-mono text-2xs text-muted-foreground tabular-nums">
            {changedFiles.length}
          </span>
        </button>
        <div className="t3e-fe-section flex min-h-0 min-w-0 flex-col">
          <button
            type="button"
            aria-expanded={changesOpen}
            className={sectionHeaderClass}
            onClick={() => setChangesOpen((value) => !value)}
          >
            <ChevronRightIcon
              className={cn(chevronClass, changesOpen && "is-open rotate-90")}
              aria-hidden="true"
            />
            <span className="t3e-fe-trunc min-w-0 flex-1 truncate">
              <T>Changed files</T>
            </span>
            {changedFiles.length > 0 ? (
              <span
                className="t3e-fe-dot size-[5px] shrink-0 rounded-full bg-(--plus-accent)"
                aria-hidden="true"
              />
            ) : null}
          </button>
          {changesOpen ? (
            <div className="t3e-fe-changed-list flex max-h-[min(19rem,42dvh)] min-w-0 flex-col gap-0.5 overflow-x-hidden overflow-y-auto pr-0 pb-1">
              {loading && changedFiles.length === 0 ? (
                <div
                  role="status"
                  className="t3e-fe-empty px-2.5 py-1 text-xs text-muted-foreground"
                >
                  <T>Loading changes…</T>
                </div>
              ) : failed && changedFiles.length === 0 ? (
                <div role="alert" className="t3e-fe-empty px-2.5 py-1 text-xs text-destructive">
                  <T>Could not load changes.</T>{" "}
                  <button
                    type="button"
                    className="underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    onClick={() => {
                      statusQuery.refresh();
                      previewQuery.refresh();
                    }}
                  >
                    <T>Retry</T>
                  </button>
                </div>
              ) : treeNodes.length > 0 ? (
                <ChangedTreeNodes
                  nodes={treeNodes}
                  depth={0}
                  isSearching={isSearching}
                  collapsedDirs={collapsedDirs}
                  onToggleDir={(path) =>
                    setCollapsedDirs((current) => {
                      const next = new Set(current);
                      if (next.has(path)) next.delete(path);
                      else next.add(path);
                      return next;
                    })
                  }
                  threadRef={props.threadRef}
                  selectedPath={props.selectedPath ? normalizeRelPath(props.selectedPath) : ""}
                />
              ) : (
                <div
                  role="status"
                  className="t3e-fe-empty px-2.5 py-1 text-xs text-muted-foreground"
                >
                  {isSearching ? <T>No matching changed files.</T> : <T>No changed files.</T>}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
      <button
        type="button"
        aria-expanded={props.allFilesOpen}
        className={cn(sectionHeaderClass, "t3e-fe-all-files-hdr mx-2 mt-1 w-[calc(100%-1rem)]")}
        onClick={props.onToggleAllFiles}
      >
        <ChevronRightIcon
          className={cn(chevronClass, props.allFilesOpen && "is-open rotate-90")}
          aria-hidden="true"
        />
        <span className="t3e-fe-trunc min-w-0 flex-1 truncate">
          <T>All files</T>
        </span>
      </button>
    </>
  );
}
