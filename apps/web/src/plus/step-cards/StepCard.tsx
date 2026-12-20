// T3 Code Plus S5 step card, adapted from stardust (zds-xiaoxin/stardust),
// visuals rebuilt on Plus tokens. E6 fold groups nest it via `nested`
// (flatter surface) + the `children` detail slot; expansion is controllable.
import { formatDuration } from "@t3tools/shared/orchestrationTimingCopy";
import { msg, useGT, useMessages } from "gt-react";
import {
  CheckIcon,
  ChevronRightIcon,
  CircleSlashIcon,
  LoaderCircleIcon,
  TerminalIcon,
  XIcon,
} from "lucide-react";
import { useId, useState, type ReactNode } from "react";

import { cn } from "../../lib/utils";
import { describeCommand } from "./describeCommand";

export type StepCardStatus = "running" | "success" | "failed" | "declined" | "stopped" | "idle";

export interface StepCardProps {
  /** Raw terminal command, shown verbatim (mono, smaller) when expanded. */
  readonly command: string;
  /**
   * Provider-supplied human description when the agent gave one; otherwise
   * the rule-based description from describeCommand is used.
   */
  readonly description?: string | undefined;
  readonly status: StepCardStatus;
  /** Wall-clock duration; rendered only when the data exists. */
  readonly durationMs?: number | undefined;
  /** Output line count; rendered only when output was actually present. */
  readonly outputLineCount?: number | undefined;
  /** Non-zero exit code, shown next to the failed state. */
  readonly exitCode?: number | undefined;
  /** Inside an E6 fold group: flatter surface so the three layers read apart. */
  readonly nested?: boolean | undefined;
  readonly defaultExpanded?: boolean | undefined;
  readonly expanded?: boolean | undefined;
  readonly onExpandedChange?: ((expanded: boolean) => void) | undefined;
  /**
   * Hide the card's own raw-command strip when the expanded detail already
   * shows the command (e.g. the upstream command inspector).
   */
  readonly hideCommandOnExpand?: boolean | undefined;
  /** Trailing slot, e.g. the timeline timestamp. */
  readonly trailing?: ReactNode;
  /** Expanded detail slot (command output panel, inspector, …). */
  readonly children?: ReactNode;
  readonly className?: string | undefined;
}

function StatusIcon({ status }: { readonly status: StepCardStatus }) {
  const gt = useGT();
  const label =
    status === "running"
      ? gt`Running`
      : status === "success"
        ? gt`Succeeded`
        : status === "failed"
          ? gt`Failed`
          : status === "declined"
            ? gt`Declined`
            : status === "stopped"
              ? gt`Stopped`
              : gt`Idle`;
  const className = "size-4 shrink-0";
  const icon =
    status === "running" ? (
      <LoaderCircleIcon
        aria-hidden
        className={cn(className, "text-(--plus-color-accent) motion-safe:animate-spin")}
        strokeWidth={1.5}
      />
    ) : status === "success" ? (
      <CheckIcon
        aria-hidden
        className={cn(className, "text-(--plus-color-accent)")}
        strokeWidth={1.65}
      />
    ) : status === "failed" ? (
      <XIcon
        aria-hidden
        className={cn(className, "text-(--plus-color-danger)")}
        strokeWidth={1.65}
      />
    ) : status === "declined" || status === "stopped" ? (
      <CircleSlashIcon
        aria-hidden
        className={cn(className, "text-(--plus-color-text-muted)")}
        strokeWidth={1.5}
      />
    ) : (
      <TerminalIcon
        aria-hidden
        className={cn(className, "text-(--plus-color-text-muted)")}
        strokeWidth={1.5}
      />
    );
  return (
    <span role="img" aria-label={label} className="flex shrink-0 items-center">
      {icon}
    </span>
  );
}

export function StepCard(props: StepCardProps) {
  const gt = useGT();
  const m = useMessages();
  const detailId = useId();
  const [uncontrolledExpanded, setUncontrolledExpanded] = useState(props.defaultExpanded ?? false);
  const expanded = props.expanded ?? uncontrolledExpanded;
  const toggle = () => {
    const next = !expanded;
    if (props.expanded === undefined) setUncontrolledExpanded(next);
    props.onExpandedChange?.(next);
  };

  const description = props.description?.trim() || describeCommand(props.command, m);
  const meta: string[] = [];
  if (props.durationMs !== undefined && Number.isFinite(props.durationMs)) {
    meta.push(formatDuration(props.durationMs, m));
  }
  if (props.outputLineCount !== undefined && props.outputLineCount > 0) {
    meta.push(m(msg`${{ count: props.outputLineCount }} output lines`));
  }
  if (props.exitCode !== undefined && props.exitCode !== 0) {
    meta.push(gt`exit ${{ exitCode: props.exitCode }}`);
  }

  return (
    <div
      data-plus-step-card=""
      data-status={props.status}
      className={cn(
        "min-w-0 overflow-hidden border border-(--plus-color-border) bg-(--plus-color-surface) text-(--plus-color-text)",
        "rounded-(--plus-radius-card)",
        props.nested ? "shadow-none" : "shadow-(--plus-shadow-1)",
        props.className,
      )}
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={detailId}
        onClick={toggle}
        className={cn(
          "flex w-full min-w-0 items-center gap-2 text-left",
          props.nested ? "px-2.5 py-1.5" : "px-3 py-2",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
          "transition-colors duration-(--plus-motion-duration) ease-(--plus-motion-easing) motion-reduce:transition-none",
          "hover:bg-(--muted)/40",
        )}
      >
        <StatusIcon status={props.status} />
        <span className="min-w-0 flex-1 truncate text-sm leading-relaxed">{description}</span>
        {meta.length > 0 ? (
          <span className="shrink-0 text-xs whitespace-nowrap text-(--plus-color-text-muted) tabular-nums">
            {meta.join(" · ")}
          </span>
        ) : null}
        {props.trailing}
        <ChevronRightIcon
          aria-hidden
          strokeWidth={1.5}
          className={cn(
            "size-3.5 shrink-0 text-(--plus-color-text-muted)",
            "transition-transform duration-(--plus-motion-duration) ease-(--plus-motion-easing) motion-reduce:transition-none",
            expanded && "rotate-90",
          )}
        />
      </button>
      {expanded ? (
        <div id={detailId} className="border-t border-(--plus-color-border)">
          {props.hideCommandOnExpand ? null : (
            <div
              className={cn(
                "flex items-baseline gap-2 bg-(--muted)/40 font-mono whitespace-pre-wrap wrap-anywhere select-text",
                "text-(length:--font-size-code,var(--text-xs)) text-(--plus-color-text)",
                props.nested ? "px-2.5 py-1.5" : "px-3 py-2",
              )}
            >
              <span aria-hidden className="shrink-0 text-(--plus-color-text-muted) select-none">
                $
              </span>
              <span className="min-w-0">{props.command.trim()}</span>
            </div>
          )}
          {props.children ? (
            <div className={props.nested ? "px-2.5 py-2" : "px-3 py-2"}>{props.children}</div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
