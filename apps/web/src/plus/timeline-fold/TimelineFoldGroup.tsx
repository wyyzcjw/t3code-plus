// Plus E6 same-file fold group, after t3code-enhancer's timeline module:
// consecutive same-file reads/writes collapse to one summary row and
// expanding reveals the original entries. Theme tokens only, no hard-coded
// colors.
import { useGT, plural, part } from "gt-react";
import { ChevronDownIcon, ChevronRightIcon, FileDiffIcon, FileSearchIcon } from "lucide-react";
import { memo, useState, type ReactNode } from "react";

import { DiffStatLabel } from "../../components/chat/DiffStatLabel";
import { SimpleWorkEntryRow } from "../../components/chat/TimelineWorkEntryRow";
import type { WorkLogEntry } from "../../session-logic";
import { aggregateEditStats, formatReadRanges, type TimelineFoldItem } from "./foldLogic";

export type FileFoldGroup = Extract<TimelineFoldItem<WorkLogEntry>, { type: "file-group" }>;

/**
 * S5 nesting contract: when step cards (plus.chat.stepCards) are on, the S5
 * module passes `renderEntry` so each entry inside a fold group renders as a
 * step card; with only E6 on, entries render as the upstream work rows.
 * S5 alone never touches this component, so its flat rendering is unaffected.
 */
export interface TimelineFoldRenderEntry {
  (entry: WorkLogEntry): ReactNode;
}

export const TimelineFoldGroup = memo(function TimelineFoldGroup({
  group,
  workspaceRoot,
  renderEntry,
}: {
  group: FileFoldGroup;
  workspaceRoot: string | undefined;
  renderEntry?: TimelineFoldRenderEntry | undefined;
}) {
  const gt = useGT();
  const [expanded, setExpanded] = useState(false);
  // React Compiler memoizes these derivations on `group` identity.
  const readRanges = group.readCount > 0 ? formatReadRanges(group.entries) : null;
  const editStats =
    group.editCount > 0
      ? aggregateEditStats(group.entries.filter((_, index) => group.kinds[index] === "edit"))
      : null;
  const Chevron = expanded ? ChevronDownIcon : ChevronRightIcon;
  const Icon = group.editCount > 0 ? FileDiffIcon : FileSearchIcon;
  const counts = [
    group.readCount > 0
      ? gt`${plural({ count: group.readCount }, { one: part`read ${{ count: group.readCount }} time`, other: part`read ${{ count: group.readCount }} times` })}`
      : null,
    group.editCount > 0
      ? gt`${plural({ count: group.editCount }, { one: part`edited ${{ count: group.editCount }} time`, other: part`edited ${{ count: group.editCount }} times` })}`
      : null,
  ]
    .filter((value) => value !== null)
    .join(" · ");

  return (
    <div data-plus-timeline-fold={group.key}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-label={gt`${{ path: group.displayPath }}, ${{ counts }}`}
        onClick={() => setExpanded((value) => !value)}
        className="flex min-h-6 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md text-left text-sm leading-relaxed text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
      >
        <span className="flex size-4 shrink-0 items-center justify-center text-icon-muted">
          <Icon aria-hidden className="block size-4 shrink-0 stroke-2" />
        </span>
        <span className="min-w-0 truncate">
          <span className="text-secondary-label">{group.displayPath}</span>
          <span className="tabular-nums"> · {counts}</span>
          {readRanges ? <span className="tabular-nums"> · {readRanges}</span> : null}
        </span>
        {editStats ? (
          <DiffStatLabel
            additions={editStats.additions}
            deletions={editStats.deletions}
            layout="inline"
            className="ms-auto shrink-0 text-xs"
          />
        ) : null}
        <Chevron aria-hidden className="size-3.5 shrink-0" />
      </button>
      {expanded ? (
        <div className="ms-2 border-s border-border ps-3">
          {group.entries.map((entry) =>
            renderEntry ? (
              <div key={entry.id}>{renderEntry(entry)}</div>
            ) : (
              <SimpleWorkEntryRow key={entry.id} workEntry={entry} workspaceRoot={workspaceRoot} />
            ),
          )}
        </div>
      ) : null}
    </div>
  );
});
