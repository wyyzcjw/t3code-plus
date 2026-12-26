import { openUsageLimits } from "../../components/usage/usagePagePreferences";
import { Tooltip, TooltipTrigger, TooltipPopup } from "../../components/ui/tooltip";
import { Popover, PopoverTrigger, PopoverPopup } from "../../components/ui/popover";
import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import * as Arr from "effect/Array";
import { remainingPercent } from "@t3tools/shared/usageLimits";
import { Link } from "@tanstack/react-router";
import { useGT, useMessages } from "gt-react";
import { PlusRingSvg, formatResetDuration, ContextPopoverCard } from "./PlusComposerUsage";
import {
  formatQuotaWindowShortTag,
  pairUsageWindows,
  quotaRingColor,
  type ComposerQuotaWindow,
} from "./composerUsage.logic";

export function DetailQuotaRings({
  rows,
  now,
}: {
  now: number;
  rows: ReadonlyArray<{ window: ComposerQuotaWindow; accountLabel: string | undefined }>;
}) {
  const gt = useGT();
  const m = useMessages();
  const labels = { session: gt`Session`, short: gt`Short`, long: gt`Long` };
  const groups = Object.entries(Arr.groupBy(rows, (r) => r.accountLabel ?? ""));
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {groups.map(([account, group]) =>
        pairUsageWindows(
          group.map((r) => r.window),
          { fallbackTitle: gt`Quota` },
        ).map((item) => {
          const short = item.kind === "dual" ? item.shortWindow : item.window;
          const long = item.kind === "dual" ? item.longWindow : null;
          const pct = remainingPercent(short);
          const outer = long ? remainingPercent(long) : pct;
          return (
            <Tooltip key={JSON.stringify([account, item.key])}>
              <TooltipTrigger
                render={
                  <Link
                    to="/usage"
                    onClick={openUsageLimits}
                    data-plus-detail-ring=""
                    className="flex min-w-0 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-foreground/[0.06]"
                  />
                }
              >
                <PlusRingSvg
                  size={32}
                  stroke={3.2}
                  outerPct={outer}
                  outerColor={quotaRingColor(outer, !!long)}
                  innerPct={long ? pct : null}
                  innerColor={quotaRingColor(pct, false)}
                />
                {!long ? (
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-2 text-(length:--plus-label-size)">
                    <span className="truncate">
                      {account ? [account, item.title].join(" · ") : item.title}
                    </span>
                    <span
                      className="font-medium tabular-nums"
                      style={pct <= 20 ? { color: quotaRingColor(pct, false) } : undefined}
                    >
                      {pct}%
                    </span>
                  </span>
                ) : (
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-(length:--plus-label-size) font-medium">
                      {account ? [account, item.title].join(" · ") : item.title}
                    </span>
                    <span className="flex flex-wrap gap-x-3 text-xs text-muted-foreground tabular-nums">
                      {[short, long].map((w, i) => {
                        if (!w) return null;
                        const value = remainingPercent(w),
                          color = quotaRingColor(value, i === 1);
                        return (
                          <span key={w.id} className="inline-flex items-center gap-1">
                            <span
                              className="size-1.5 rounded-full"
                              style={{ backgroundColor: color }}
                            />
                            {formatQuotaWindowShortTag(w, labels)}{" "}
                            <span style={value <= 20 ? { color } : undefined}>{value}%</span>
                          </span>
                        );
                      })}
                    </span>
                  </span>
                )}
              </TooltipTrigger>
              <TooltipPopup side="left" sideOffset={14}>
                {[short, long].map((w) => {
                  if (!w) return null;
                  const duration = formatResetDuration(w, now, m);
                  return (
                    <div key={w.id}>
                      {w.label} · {remainingPercent(w)}% {duration && gt`Resets in ${{ duration }}`}
                    </div>
                  );
                })}
                <span className="text-muted-foreground">{gt`Open usage`}</span>
              </TooltipPopup>
            </Tooltip>
          );
        }),
      )}
    </div>
  );
}

export function DetailContextRing({ used, tokens }: { used: number; tokens: string }) {
  const gt = useGT();
  const color =
    used > 85
      ? "var(--plus-ring-danger)"
      : used >= 75
        ? "var(--plus-ring-warning)"
        : "var(--plus-picker-accent,var(--primary))";
  return (
    <span data-plus-detail-ring="" className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
      <PlusRingSvg size={32} stroke={3.2} outerPct={used} outerColor={color} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-(length:--plus-label-size) font-medium">{gt({
          context: "context window row label",
        })`Context`}</span>
        <span className="truncate text-xs text-muted-foreground tabular-nums">{tokens}</span>
      </span>
      <span
        className="text-(length:--plus-label-size) font-medium tabular-nums"
        style={used >= 75 ? { color } : undefined}
      >
        {used}%
      </span>
    </span>
  );
}

export function DetailContextPopover({
  usage,
  used,
  tokens,
}: {
  usage: ContextWindowSnapshot;
  used: number;
  tokens: string;
}) {
  const gt = useGT();
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={80}
        closeDelay={160}
        render={
          <button
            type="button"
            className="flex w-full cursor-pointer rounded-lg px-2 py-1.5 hover:bg-foreground/[0.06]"
          />
        }
      >
        <DetailContextRing used={used} tokens={tokens} />
      </PopoverTrigger>
      <PopoverPopup
        side="left"
        align="center"
        sideOffset={12}
        padding="none"
        aria-label={gt`Context & stats`}
      >
        <ContextPopoverCard
          usage={usage}
          stats={null}
          liveSpeed={null}
          tokPerSecondEnabled={false}
        />
      </PopoverPopup>
    </Popover>
  );
}
