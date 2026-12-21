// Plus E6 per-turn file-change card, after t3code-enhancer's timeline
// module. Data is the upstream checkpoint summary, so totals match the turn
// diff; file clicks delegate to the upstream turn-diff open (E8 can take
// over the same callback).
import { useGT, plural, part } from "gt-react";
import { ChevronDownIcon, ChevronRightIcon } from "lucide-react";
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
      className="mt-2 overflow-hidden rounded-lg border border-(--plus-line-soft) text-sm"
    >
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
        className="flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
      >
        <Chevron aria-hidden className="size-[1em] shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate tabular-nums">
          {gt`${plural({ count: totals.fileCount }, { one: part`${{ count: totals.fileCount }} file changed this turn`, other: part`${{ count: totals.fileCount }} files changed this turn` })}`}
        </span>
        <DiffStatLabel
          additions={totals.additions}
          deletions={totals.deletions}
          layout="inline"
          className="shrink-0 text-xs"
        />
      </button>
      {expanded ? (
        <ul className="max-h-64 overflow-auto border-t border-(--plus-line-soft) p-1">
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
                    className="flex w-full cursor-pointer items-center gap-2 px-2 py-1.5 text-left transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
                  >
                    {row}
                  </button>
                ) : (
                  <div className="flex items-center gap-2 px-2 py-1.5">{row}</div>
                )}
              </li>
            );
          })}
          {totals.truncated ? (
            <li className="px-2 py-1.5 text-xs text-muted-foreground tabular-nums">
              {gt`${plural({ count: totals.fileCount - summary.files.length }, { one: part`and ${{ count: totals.fileCount - summary.files.length }} more file`, other: part`and ${{ count: totals.fileCount - summary.files.length }} more files` })}`}
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
});
