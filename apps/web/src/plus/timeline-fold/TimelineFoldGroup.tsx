// Plus E6 same-file fold group, after t3code-enhancer's timeline module:
// consecutive same-file reads/writes collapse to one summary row and
// expanding reveals the original entries. Theme tokens only, no hard-coded
// colors.
import { fileBasename } from "@t3tools/shared/path";
import { useGT, plural, part } from "gt-react";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  EyeIcon,
  SquarePenIcon,
} from "lucide-react";
import { memo, useState, type ReactNode } from "react";

import { DiffStatLabel } from "../../components/chat/DiffStatLabel";
import { SimpleWorkEntryRow } from "../../components/chat/TimelineWorkEntryRow";
import { workEntryDisplayIndicatesToolFailure, type WorkLogEntry } from "../../session-logic";
import { aggregateEditStats, formatReadRanges, type TimelineFoldItem } from "./foldLogic";

export type FileFoldGroup = Extract<TimelineFoldItem<WorkLogEntry>, { type: "file-group" }>;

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
  const failed = group.entries.some(workEntryDisplayIndicatesToolFailure);
  const Icon = failed ? CircleAlertIcon : group.editCount > 0 ? SquarePenIcon : EyeIcon;
  const root = workspaceRoot ? fileBasename(workspaceRoot) : "";
  const displayPath =
    root && group.displayPath.startsWith(root + "/")
      ? group.displayPath.slice(root.length + 1)
      : group.displayPath;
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
        aria-label={gt`${{ path: displayPath }}, ${{ counts }}`}
        onClick={() => setExpanded((value) => !value)}
        className="flex min-h-6 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md text-left text-sm leading-relaxed text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/70"
      >
        <span className="flex size-4 shrink-0 items-center justify-center text-icon-muted">
          <Icon aria-hidden className={failed ? "size-4 text-destructive" : "size-4"} />
        </span>
        <span className="min-w-0 truncate">
          <span className={failed ? "font-medium text-destructive" : "text-foreground/80"}>
            {displayPath}
          </span>
          <span className="tabular-nums"> · {counts}</span>
          {readRanges ? <span className="tabular-nums"> · {readRanges}</span> : null}
        </span>
        {editStats ? (
          <DiffStatLabel
            additions={editStats.additions}
            deletions={editStats.deletions}
            layout="inline"
            className="shrink-0 text-xs"
          />
        ) : null}
        <Chevron aria-hidden className="ms-auto size-3 shrink-0 text-icon-muted/70" />
      </button>
      {expanded ? (
        <div
          data-tool-group-scroll
          className="ms-2 flex min-w-0 flex-col gap-1 border-s border-border ps-3"
        >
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
