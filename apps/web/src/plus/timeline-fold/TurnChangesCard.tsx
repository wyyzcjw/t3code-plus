// Plus E6 per-turn file-change card, after t3code-enhancer's timeline
// module. Data is the upstream checkpoint summary, so totals match the turn
// diff; file clicks delegate to the upstream turn-diff open (E8 can take
// over the same callback).
import { useGT, plural, part } from "gt-react";
import { ChevronDownIcon, ChevronRightIcon, FileDiffIcon } from "lucide-react";
import { memo, useState } from "react";

import { DiffStatLabel } from "../../components/chat/DiffStatLabel";
import type { TurnDiffSummary } from "../../types";
import { summarizeTurnChanges } from "./foldLogic";

export const TurnChangesCard = memo(function TurnChangesCard({
  summary,
  onOpenFile,
}: {
  summary: TurnDiffSummary;
  /** Upstream open for one changed file; absent renders rows as plain text. */
  onOpenFile?: ((filePath: string) => void) | undefined;
}) {
  const gt = useGT();
  const [expanded, setExpanded] = useState(false);
  const totals = summarizeTurnChanges(summary);
  if (totals.fileCount === 0) return null;
  const Chevron = expanded ? ChevronDownIcon : ChevronRightIcon;

  return (
    <div
      data-plus-turn-changes={summary.runId}
      className="mt-2 overflow-hidden rounded-xl border border-border bg-card text-sm"
      style={{ borderRadius: "var(--plus-radius-card, 12px)" }}
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
      >
        <FileDiffIcon aria-hidden className="size-4 shrink-0 stroke-2 text-icon-muted" />
        <span className="min-w-0 flex-1 truncate tabular-nums">
          {gt`${plural({ count: totals.fileCount }, { one: part`${{ count: totals.fileCount }} file changed this turn`, other: part`${{ count: totals.fileCount }} files changed this turn` })}`}
        </span>
        <DiffStatLabel
          additions={totals.additions}
          deletions={totals.deletions}
          layout="inline"
          className="shrink-0 text-xs"
        />
        <Chevron aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
      </button>
      {expanded ? (
        <ul className="border-t border-border">
          {summary.files.map((file) => {
            const row = (
              <>
                <span className="min-w-0 flex-1 truncate">{file.path}</span>
                <DiffStatLabel
                  additions={file.additions}
                  deletions={file.deletions}
                  layout="inline"
                  className="shrink-0 text-xs"
                />
              </>
            );
            return (
              <li key={file.path}>
                {onOpenFile ? (
                  <button
                    type="button"
                    onClick={() => onOpenFile(file.path)}
                    aria-label={gt`Open diff for ${{ path: file.path }}`}
                    className="flex w-full cursor-pointer items-center gap-2 px-3 py-1.5 text-left transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
                  >
                    {row}
                  </button>
                ) : (
                  <div className="flex items-center gap-2 px-3 py-1.5">{row}</div>
                )}
              </li>
            );
          })}
          {totals.truncated ? (
            <li className="px-3 py-1.5 text-xs text-muted-foreground tabular-nums">
              {gt`${plural({ count: totals.fileCount - summary.files.length }, { one: part`and ${{ count: totals.fileCount - summary.files.length }} more file`, other: part`and ${{ count: totals.fileCount - summary.files.length }} more files` })}`}
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
});
