import { useFallbackPatch, useToolCallCwd } from "./useFallbackPatch";
/**
 * E7 inline diff card, adapted from t3code-enhancer's inline-diff module
 * (`inline-diff-ui.mjs`) as a source React component instead of DOM injection.
 */
import { getFiletypeFromFileName } from "@pierre/diffs/utils/getFiletypeFromFileName";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationV2TurnItem } from "@t3tools/contracts/orchestrationV2";
import { isHostPath, workspaceRelativeFilePath } from "@t3tools/shared/path";
import { useTurnItemDetail, type TurnItemDetailSource } from "../../state/queries";
import { T, useGT } from "gt-react";
import { ChevronDownIcon, PanelRightOpenIcon } from "lucide-react";
import { memo, type ReactNode, Suspense, use, useState } from "react";

import { MessageCopyButton } from "../../components/chat/MessageCopyButton";
import { RenderErrorBoundary } from "../../components/RenderErrorBoundary";
import { Button } from "../../components/ui/button";
import { useEnvironmentSettings } from "../../hooks/useSettings";
import { useRenderedAppearance } from "../../hooks/useTheme";
import { useFormattingLocale } from "../../i18n/I18nProvider";
import { useDiffThemeName } from "../../lib/diffRendering";
import { getSyntaxHighlighterPromise } from "../../lib/syntaxHighlighting";
import { toolCallDiff } from "../../lib/toolCallDiff";
import { cn } from "../../lib/utils";
import { isPlusEnabled } from "../registry";
import {
  INLINE_DIFF_INITIAL_ROWS,
  nextVisibleRowCount,
  parseUnifiedDiffRows,
  resolveInlineDiffOpenAction,
  resolveFallbackWorkspacePath,
  type InlineDiffRow,
} from "./inlineDiff.logic";

type FileChangeItem = Extract<OrchestrationV2TurnItem, { type: "file_change" }>;

/**
 * E7/E8 switch state for one environment. Settings live on the environment
 * (same `settings.plus` record the Plus settings page writes); the chat
 * timeline is outside SettingsScopeProvider, so it reads them here instead
 * of through useScopedSettings.
 */
export function useInlineDiffSettings(environmentId: EnvironmentId): {
  readonly inlineDiffEnabled: boolean;
  readonly filesExplorerEnabled: boolean;
} {
  const inlineDiffEnabled = useEnvironmentSettings(environmentId, (settings) =>
    isPlusEnabled(settings.plus, "plus.chat.inlineDiff"),
  );
  const filesExplorerEnabled = useEnvironmentSettings(environmentId, (settings) =>
    isPlusEnabled(settings.plus, "plus.workspace.filesExplorer"),
  );
  return { inlineDiffEnabled, filesExplorerEnabled };
}

export interface InlineDiffCardProps {
  readonly item: FileChangeItem;
  readonly detailTarget: NonNullable<Parameters<typeof useTurnItemDetail>[0]>;
  readonly detailSource?: TurnItemDetailSource | undefined;
  readonly workspaceRoot?: string | undefined;
  /** Detail fetch still in flight; the recorded diff may not be here yet. */
  readonly pending?: boolean | undefined;
  readonly filesExplorerEnabled: boolean;
  /**
   * E8 linkage seam: when the files explorer (E8) lands it registers this
   * handler and path clicks reveal the file in the sidebar. Until then it
   * stays undefined and clicks degrade to `onOpenToolDiff`.
   */
  readonly onRevealInFilesExplorer?: ((path: string) => void) | undefined;
  /** Upstream diff-panel open, the fallback when E8 is off or absent. */
  readonly onOpenToolDiff?: (() => void) | undefined;
}

const MAX_HIGHLIGHT_LINE_LENGTH = 1_000;

function rowBackground(kind: InlineDiffRow["kind"]): string | undefined {
  if (kind === "add") return "var(--plus-diff-add-bg)";
  if (kind === "del") return "var(--plus-diff-del-bg)";
  if (kind === "hunk") return "var(--plus-diff-hunk-bg)";
  return undefined;
}

function DiffRowView(props: { readonly row: InlineDiffRow; readonly children: ReactNode }) {
  const { row } = props;
  if (row.kind === "file") {
    return (
      <div className="bg-muted/30 px-2 py-1 font-sans text-2xs font-medium text-foreground">
        {row.text}
      </div>
    );
  }
  if (row.kind === "hunk") {
    return (
      <div
        className="px-2 py-0.5 text-muted-foreground italic"
        style={{ backgroundColor: rowBackground(row.kind) }}
        aria-hidden="true"
      >
        {row.text ? `··· ${row.text}` : "···"}
      </div>
    );
  }
  return (
    <div
      className={cn(
        "grid min-w-max grid-cols-[36px_14px_1fr] border-l-(length:--plus-diff-stripe) border-transparent",
        row.kind === "add" && "border-l-(--plus-diff-add)",
        row.kind === "del" && "border-l-(--plus-error)",
      )}
      style={{ backgroundColor: rowBackground(row.kind) }}
    >
      <span aria-hidden="true" className="pr-2 text-right text-muted-foreground/70 select-none">
        {row.newLine ?? row.oldLine ?? ""}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "text-center select-none",
          row.kind === "add" && "text-diff-addition-foreground",
          row.kind === "del" && "text-diff-deletion-foreground",
          row.kind === "ctx" && "text-muted-foreground/50",
        )}
      >
        {row.sign}
      </span>
      <span className="pr-3 whitespace-pre">
        <span className="sr-only">
          {row.kind === "add" ? "+ " : row.kind === "del" ? "- " : ""}
        </span>
        {props.children}
      </span>
    </div>
  );
}

function PlainRows(props: { readonly rows: ReadonlyArray<InlineDiffRow> }) {
  return props.rows.map((row) => (
    <DiffRowView key={row.id} row={row}>
      {row.text || " "}
    </DiffRowView>
  ));
}

/** Tokenizes the visible rows as one block so lexer state carries across lines. */
function HighlightedRows(props: {
  readonly rows: ReadonlyArray<InlineDiffRow>;
  readonly language: string;
}) {
  const themeName = useDiffThemeName(useRenderedAppearance());
  const highlighter = use(getSyntaxHighlighterPromise(props.language));
  const codeRows = props.rows.filter((row) => row.kind !== "file" && row.kind !== "hunk");
  const { tokens } = highlighter.codeToTokens(codeRows.map((row) => row.text).join("\n"), {
    lang: props.language,
    theme: themeName,
  });
  if (tokens.length !== codeRows.length) return <PlainRows rows={props.rows} />;
  return props.rows.map((row) => {
    if (row.kind === "file" || row.kind === "hunk" || row.codeIndex === null) {
      return (
        <DiffRowView key={row.id} row={row}>
          {row.text}
        </DiffRowView>
      );
    }
    const lineTokens = tokens[row.codeIndex]!;
    return (
      <DiffRowView key={row.id} row={row}>
        {lineTokens.length === 0
          ? " "
          : lineTokens.map((token) => (
              <span key={token.offset} style={{ color: token.color }}>
                {token.content}
              </span>
            ))}
      </DiffRowView>
    );
  });
}

function DiffBody(props: {
  readonly rows: ReadonlyArray<InlineDiffRow>;
  readonly fallbackPath: string;
}) {
  const language = getFiletypeFromFileName(
    props.rows.find((row) => row.kind === "file")?.filePath ?? props.fallbackPath,
  );
  const highlightable =
    language !== "text" && props.rows.every((row) => row.text.length <= MAX_HIGHLIGHT_LINE_LENGTH);
  const plain = <PlainRows rows={props.rows} />;
  return (
    <div className="max-h-[min(19rem,40dvh)] overflow-auto font-mono text-(length:--font-size-code,12px) leading-4.75 text-foreground select-text">
      {highlightable ? (
        <RenderErrorBoundary fallback={plain}>
          <Suspense fallback={plain}>
            <HighlightedRows rows={props.rows} language={language} />
          </Suspense>
        </RenderErrorBoundary>
      ) : (
        plain
      )}
    </div>
  );
}

export const InlineDiffCard = memo(function InlineDiffCard(props: InlineDiffCardProps) {
  const gt = useGT();
  const formatCount = new Intl.NumberFormat(useFormattingLocale()).format;
  const [expanded, setExpanded] = useState(false);
  const [visibleCount, setVisibleCount] = useState(INLINE_DIFF_INITIAL_ROWS);
  const wire = props.item;
  const needsDetail =
    expanded && !wire.diffStr && wire.oldStr === undefined && wire.newStr === undefined;
  const detail = useTurnItemDetail(needsDetail ? props.detailTarget : null, props.detailSource);
  const item = detail.data?.item?.type === "file_change" ? detail.data.item : wire;
  const loadingDetail = props.pending || (needsDetail && detail.isPending);

  // Offline/demo sources supply their own workspace and must never read the live checkout.
  const liveCwd = useToolCallCwd(props.detailSource ? null : props.detailTarget);
  const workspaceRoot = props.detailSource ? props.workspaceRoot : liveCwd;

  // Parse only after the user expands: a collapsed card costs the timeline
  // nothing beyond the header, however large the recorded patch is.
  const recorded = expanded
    ? (() => {
        const diff = toolCallDiff(item, workspaceRoot);
        return {
          ...parseUnifiedDiffRows(diff.patch),
          patch: diff.patch,
          content: diff.content,
          truncated: diff.truncated,
        };
      })()
    : null;

  const fallback = useFallbackPatch(
    recorded && !recorded.rowCount && !recorded.isBinary && !loadingDetail && !props.detailSource
      ? { ...props.detailTarget, item, cwd: workspaceRoot }
      : null,
  );
  const pending = loadingDetail || fallback.pending;
  const parsed =
    recorded && fallback.patch
      ? {
          ...recorded,
          ...parseUnifiedDiffRows(fallback.patch),
          patch: fallback.patch,
          truncated: fallback.truncated,
        }
      : recorded;
  const rawPath = item.changes?.length === 1 ? item.changes[0]!.path : item.fileName;
  const displayPath = workspaceRelativeFilePath(rawPath, workspaceRoot) ?? rawPath;
  const additions = item.additions ?? (parsed?.rows.length ? parsed.additions : undefined);
  const deletions = item.deletions ?? (parsed?.rows.length ? parsed.deletions : undefined);
  const openAction = resolveInlineDiffOpenAction({
    filesExplorerEnabled: props.filesExplorerEnabled,
    hasFilesReveal: !isHostPath(displayPath) && props.onRevealInFilesExplorer !== undefined,
    hasUpstreamOpen: props.onOpenToolDiff !== undefined,
  });
  const openPath = () => {
    if (openAction === "files-explorer") props.onRevealInFilesExplorer?.(displayPath);
    else if (openAction === "upstream-diff") props.onOpenToolDiff?.();
  };

  const totalRows = parsed?.rowCount ?? 0;
  const visibleRows = parsed
    ? parsed.rows.slice(0, visibleCount).map((row) => {
        if (!fallback.patch || row.kind !== "file" || !row.filePath) return row;
        const path = resolveFallbackWorkspacePath(
          row.filePath,
          workspaceRoot,
          fallback.repositoryRoot,
        );
        return path === null ? row : { ...row, text: path, filePath: path };
      })
    : [];
  const hideFileHeader =
    parsed?.filePaths.length === 1 &&
    visibleRows[0]?.filePath === displayPath &&
    visibleRows.length > 1;
  const hiddenRows = (parsed?.rows.length ?? 0) - visibleRows.length;

  return (
    <div
      className="mt-1 mb-1.5 min-w-0 overflow-hidden rounded-(--plus-radius-diff) border border-border bg-(--plus-surface)"
      data-plus-inline-diff=""
    >
      <div className="flex min-w-0 items-center gap-2 bg-(--plus-card) py-1.75 pe-2.5 ps-3">
        <button
          type="button"
          aria-expanded={expanded}
          aria-label={expanded ? gt`Hide inline diff` : gt`Show inline diff`}
          className="flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          onClick={() => setExpanded((value) => !value)}
        >
          <ChevronDownIcon
            className={cn("size-3.5 transition-transform", !expanded && "-rotate-90")}
            aria-hidden="true"
          />
        </button>
        {openAction === "none" ? (
          <span className="min-w-0 truncate font-mono text-xs text-foreground">{displayPath}</span>
        ) : (
          <button
            type="button"
            className="min-w-0 truncate rounded-md text-left font-mono text-xs text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            onClick={openPath}
          >
            {displayPath}
            <span className="sr-only">
              {" "}
              {openAction === "files-explorer" ? gt`Open in files explorer` : gt`Open diff`}
            </span>
          </button>
        )}
        {additions !== undefined || deletions !== undefined ? (
          <span
            role="group"
            aria-label={gt`${{ additions: additions ?? 0 }} additions, ${{ deletions: deletions ?? 0 }} deletions`}
            className="shrink-0 font-mono text-xs tabular-nums"
          >
            <span aria-hidden="true" className="text-diff-addition-foreground">
              +{formatCount(additions ?? 0)}
            </span>{" "}
            <span aria-hidden="true" className="text-diff-deletion-foreground">
              -{formatCount(deletions ?? 0)}
            </span>
          </span>
        ) : null}
        <span className="flex-1" />
        {parsed?.patch ? (
          <MessageCopyButton text={parsed.patch} label={gt`Copy`} variant="ghost" size="icon-xs" />
        ) : null}
        {props.onOpenToolDiff && openAction !== "upstream-diff" ? (
          <Button
            aria-label={gt`Open diff`}
            size="icon-xs"
            variant="ghost-muted"
            className="shrink-0"
            onClick={props.onOpenToolDiff}
          >
            <PanelRightOpenIcon aria-hidden className="size-3.5" />
          </Button>
        ) : null}
      </div>

      {expanded && parsed ? (
        <div className="border-t border-border/60">
          {fallback.source && (
            <div className="px-2 py-1 text-2xs text-muted-foreground">
              {fallback.source === "turn" ? gt`Turn diff` : gt`Uncommitted changes`}
            </div>
          )}
          {pending && parsed.rows.length === 0 ? (
            <div className="px-2 py-1.5 text-xs text-muted-foreground italic">
              <T>Loading output…</T>
            </div>
          ) : parsed.rows.length > 0 ? (
            <DiffBody
              rows={hideFileHeader ? visibleRows.slice(1) : visibleRows}
              fallbackPath={displayPath}
            />
          ) : parsed.content.length > 0 ? (
            <div className="max-h-[min(19rem,40dvh)] space-y-2 overflow-auto px-2 py-1.5">
              {parsed.content.map((entry) => (
                <div key={entry.label}>
                  <div className="pb-0.5 text-2xs font-medium text-muted-foreground">
                    {entry.label}
                  </div>
                  <pre className="font-mono text-(length:--font-size-code,var(--text-2xs)) leading-relaxed whitespace-pre-wrap break-words text-foreground select-text">
                    {entry.text}
                  </pre>
                </div>
              ))}
            </div>
          ) : (
            <div className="px-2 py-1.5 text-xs text-muted-foreground italic">
              {parsed.isBinary ? gt`Binary file changed.` : gt`No recorded diff for this edit.`}
            </div>
          )}

          {parsed.isBinary && parsed.rows.length > 0 ? (
            <div className="border-t border-border/60 px-2 py-1 text-2xs text-muted-foreground">
              {gt`Binary file changed.`}
            </div>
          ) : null}
          {parsed.truncated ? (
            <div className="border-t border-border/60 px-2 py-1 text-2xs text-muted-foreground">
              {gt`The recorded diff was truncated for transport.`}
            </div>
          ) : null}
          {hiddenRows > 0 ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-border/60 px-2 py-1">
              <span className="text-2xs text-muted-foreground tabular-nums">
                {formatCount(visibleRows.length)} / {formatCount(totalRows)}{" "}
                {gt`Large diff truncated here; open the diff panel for the full change.`}
              </span>
              <Button
                size="xs"
                variant="outline"
                onClick={() =>
                  setVisibleCount((current) => nextVisibleRowCount(current, parsed.rows.length))
                }
              >
                {gt`Show more`}
              </Button>
              {visibleCount > INLINE_DIFF_INITIAL_ROWS ? (
                <Button
                  size="xs"
                  variant="ghost"
                  onClick={() => setVisibleCount(INLINE_DIFF_INITIAL_ROWS)}
                >
                  <T>Show less</T>
                </Button>
              ) : null}
            </div>
          ) : visibleCount > INLINE_DIFF_INITIAL_ROWS && totalRows > INLINE_DIFF_INITIAL_ROWS ? (
            <div className="border-t border-border/60 px-2 py-1">
              <Button
                size="xs"
                variant="ghost"
                onClick={() => setVisibleCount(INLINE_DIFF_INITIAL_ROWS)}
              >
                <T>Show less</T>
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
});
