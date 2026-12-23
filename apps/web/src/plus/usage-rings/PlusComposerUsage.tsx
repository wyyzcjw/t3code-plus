/**
 * E5 composer bottom-bar quota ring (left) and context + live tok/s ring (right),
 * 1:1 aligned with t3code-enhancer (`usage-rings-ui.mjs`).
 * Active only when `plus.usage.dataLayer` is on and `plus.usage.topbar === "rings"`.
 */
import { useAtomValue } from "@effect/atom-react";
import { resolveProvidersForCwd } from "@t3tools/client-runtime/providerSkills";
import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import {
  isToolLifecycleItemType,
  type EnvironmentId,
  type ProviderInstanceId,
  type ScopedThreadRef,
  type ServerProvider,
  type UsageLimitSourceSnapshots,
} from "@t3tools/contracts";
import { remainingPercent } from "@t3tools/shared/usageLimits";
import { formatDuration, limitsNotice } from "@t3tools/shared/usageLimitsCopy";
import { Link } from "@tanstack/react-router";
import { useGT, useMessages } from "gt-react";
import { ArrowRightIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import {
  nextPoolReset,
  resolveThreadDetailsLimits,
  resolveThreadHttpQuotas,
} from "../../components/chat/ThreadDetailsUsage.logic";
import { Popover, PopoverPopup, PopoverTrigger } from "../../components/ui/popover";
import { SharedTooltipTrigger } from "../../components/ui/shared-tooltip";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useEnvironmentSettings } from "../../hooks/useSettings";
import { useFormattingLocale } from "../../i18n/I18nProvider";
import { formatContextWindowTokens } from "../../lib/contextWindow";
import { cn } from "../../lib/utils";
import { appAtomRegistry } from "../../rpc/atomRegistry";
import { useQuietThreadProjection } from "../../state/entities";
import { serverEnvironment } from "../../state/server";
import { environmentThreadDetails } from "../../state/threads";
import { isPlusEnabled, resolvePlusValue } from "../registry";
import {
  SPEED_IDLE_THRESHOLD_MS,
  SPEED_STAT_INTERVAL_MS,
  aggregateCompletedTurns,
  baseQuotaWindowName,
  collectLiveTurnOutput,
  contextRingColor,
  createSpeedTracker,
  formatCacheHitRate,
  formatComposerContextPercent,
  formatComposerCost,
  formatQuotaWindowShortTag,
  formatSpeedValue,
  lastTurnOutputRate,
  pairUsageWindows,
  pairedPoolWindows,
  parseTimestampMs,
  quotaRingColor,
  sameSpeedReading,
  selectPrimaryQuotaForModel,
  updateSpeedTracker,
  type ComposerQuotaWindow,
  type LiveSpeedReading,
  type LiveTurnOutputSnapshot,
  type PairedQuotaPool,
  type SpeedMessageLike,
  type SpeedProviderTurnLike,
  type SpeedTurnItemLike,
} from "./composerUsage.logic";
import { resolveTopbarMode } from "./usageRings.logic";

const EMPTY_SOURCES: UsageLimitSourceSnapshots = [];

function PlusRingSvg(props: {
  readonly size: number;
  readonly outerPct: number | null;
  readonly innerPct?: number | null;
  readonly outerColor: string;
  readonly innerColor?: string;
  readonly stroke: number;
  readonly gap?: number | null;
  readonly trackOpacity?: number;
}) {
  const c = props.size / 2;
  const innerPct = props.innerPct ?? null;
  const dual = props.outerPct !== null && innerPct !== null;
  const pad = props.size <= 20 ? 0.3 : 0.5;
  const ringGap = props.gap ?? (props.size <= 20 ? 1.4 : 2.2);
  const rOut = Math.max(1, c - props.stroke / 2 - pad);
  const rIn = dual ? Math.max(2.6, rOut - props.stroke - ringGap) : rOut;
  const trackOpacity = props.trackOpacity ?? 0.16;

  const renderArc = (radius: number, pct: number, color: string) => {
    const clamped = Math.max(0, Math.min(100, pct));
    const circumference = 2 * Math.PI * radius;
    const dash = (clamped / 100) * circumference;
    return (
      <>
        <circle
          cx={c}
          cy={c}
          r={radius}
          fill="none"
          stroke={color}
          strokeOpacity={trackOpacity}
          strokeWidth={props.stroke}
        />
        {clamped > 0 ? (
          <circle
            cx={c}
            cy={c}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={props.stroke}
            strokeLinecap="round"
            strokeDasharray={`${dash.toFixed(2)} ${circumference.toFixed(2)}`}
            transform={`rotate(-90 ${c} ${c})`}
          />
        ) : null}
      </>
    );
  };

  return (
    <svg
      data-plus-ring="true"
      width={props.size}
      height={props.size}
      viewBox={`0 0 ${props.size} ${props.size}`}
      className="block shrink-0 overflow-visible"
      aria-hidden="true"
    >
      {props.outerPct !== null ? renderArc(rOut, props.outerPct, props.outerColor) : null}
      {innerPct !== null
        ? renderArc(dual ? rIn : rOut, innerPct, props.innerColor ?? props.outerColor)
        : null}
    </svg>
  );
}

function formatResetDuration(
  window: ComposerQuotaWindow,
  nowMs: number,
  resolveMessage: ReturnType<typeof useMessages>,
): string | null {
  const resetMs =
    "resets" in window
      ? (nextPoolReset(window, nowMs)?.at ?? Number.NaN)
      : parseTimestampMs(window.resetsAt);
  if (!Number.isFinite(resetMs) || resetMs <= nowMs) return null;
  return formatDuration(resetMs - nowMs, resolveMessage);
}

function QuotaPopoverCard(props: {
  readonly paired: ReadonlyArray<PairedQuotaPool>;
  readonly activeQuota: PairedQuotaPool | null;
  readonly providerName: string;
  readonly nowMs: number;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const activeWindows = props.activeQuota ? pairedPoolWindows(props.activeQuota) : [];
  const tagLabels = {
    session: gt`Session`,
    short: gt`Short`,
    long: gt`Long`,
  };

  const renderWindowLine = (
    window: ComposerQuotaWindow,
    pct: number,
    color: string,
    tag: string,
  ) => {
    const duration = formatResetDuration(window, props.nowMs, m);
    return (
      <div className="flex items-center justify-between gap-2 text-xs leading-4 tabular-nums">
        <span className="inline-flex shrink-0 items-center gap-1 text-muted-foreground">
          <span
            className="inline-block size-1.5 rounded-full"
            style={{ backgroundColor: color }}
            aria-hidden="true"
          />
          {tag ? <span>{tag}</span> : null}
          <span className="font-medium text-foreground" style={pct <= 20 ? { color } : undefined}>
            {`${pct}%`}
          </span>
        </span>
        {duration ? (
          <span className="truncate text-xs leading-4 text-muted-foreground">
            {gt`Resets in ${{ duration }}`}
          </span>
        ) : null}
      </div>
    );
  };

  return (
    <div
      data-plus-quota-card="true"
      className="flex w-72 max-w-[calc(100vw-32px)] flex-col gap-2 p-2 text-sm leading-4.5 text-foreground"
    >
      <div className="flex min-h-6 items-center justify-between gap-2 px-2">
        <span className="text-sm leading-4.5 font-semibold text-foreground">{gt`Usage`}</span>
        <span className="truncate text-xs leading-4 text-muted-foreground">
          {props.providerName
            ? gt`${{ provider: props.providerName }} · Live quota`
            : gt`Live quota`}
        </span>
      </div>

      {props.paired.length > 0 ? (
        <div className="flex flex-col gap-1">
          {props.paired.map((item) => {
            const isActive = pairedPoolWindows(item).some((window) =>
              activeWindows.includes(window),
            );
            if (item.kind === "dual") {
              const shortPct = remainingPercent(item.shortWindow);
              const longPct = remainingPercent(item.longWindow);
              const shortCol = quotaRingColor(shortPct, false);
              const longCol = quotaRingColor(longPct, true);
              const shortTag = formatQuotaWindowShortTag(item.shortWindow, tagLabels);
              const longTag = formatQuotaWindowShortTag(item.longWindow, tagLabels);
              return (
                <Link
                  key={item.key}
                  to="/usage"
                  onClick={props.onClose}
                  className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left no-underline transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.095]"
                >
                  <PlusRingSvg
                    size={36}
                    outerPct={longPct}
                    innerPct={shortPct}
                    outerColor={longCol}
                    innerColor={shortCol}
                    stroke={3.2}
                    gap={2.0}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm leading-4.5 font-medium text-foreground">
                        {item.title}
                      </span>
                      {isActive ? (
                        <span
                          className="shrink-0 rounded-full px-1.5 py-px text-xs leading-4 font-medium"
                          style={{
                            backgroundColor: "var(--plus-speed-fast-bg)",
                            color: "var(--plus-speed-fast-fg)",
                          }}
                        >
                          {gt`Active`}
                        </span>
                      ) : null}
                    </div>
                    {renderWindowLine(item.shortWindow, shortPct, shortCol, shortTag)}
                    {renderWindowLine(item.longWindow, longPct, longCol, longTag)}
                  </div>
                </Link>
              );
            }

            const pct = remainingPercent(item.window);
            const col = quotaRingColor(pct, false);
            const duration = formatResetDuration(item.window, props.nowMs, m);
            return (
              <Link
                key={item.key}
                to="/usage"
                onClick={props.onClose}
                className="flex cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left no-underline transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.095]"
              >
                <span className="inline-flex w-9 shrink-0 items-center justify-center">
                  <PlusRingSvg size={32} outerPct={pct} outerColor={col} stroke={3.1} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <div className="flex items-center justify-between gap-2 text-sm leading-4.5">
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <span className="truncate font-medium text-foreground">{item.title}</span>
                      {isActive ? (
                        <span
                          className="shrink-0 rounded-full px-1.5 py-px text-xs leading-4 font-medium"
                          style={{
                            backgroundColor: "var(--plus-speed-fast-bg)",
                            color: "var(--plus-speed-fast-fg)",
                          }}
                        >
                          {gt`Active`}
                        </span>
                      ) : null}
                    </span>
                    <span
                      className="shrink-0 font-medium tabular-nums text-foreground"
                      style={pct <= 20 ? { color: col } : undefined}
                    >
                      {`${pct}%`}
                    </span>
                  </div>
                  {duration ? (
                    <span className="truncate text-xs leading-4 tabular-nums text-muted-foreground">
                      {gt`Resets in ${{ duration }}`}
                    </span>
                  ) : null}
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="px-2 text-xs text-muted-foreground">{gt`Unavailable`}</div>
      )}

      <div className="border-t border-border pt-2">
        <Link
          to="/usage"
          onClick={props.onClose}
          className="flex w-full cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs leading-4 font-medium text-muted-foreground no-underline transition-colors hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-white/[0.095]"
        >
          <span>{gt`View full usage`}</span>
          <ArrowRightIcon aria-hidden="true" className="size-3.5 shrink-0" />
        </Link>
      </div>
    </div>
  );
}

export interface PlusComposerQuotaRingProps {
  readonly environmentId: EnvironmentId;
  readonly providerInstanceId: ProviderInstanceId | null;
  readonly activeModel: string | null;
  readonly providers: ReadonlyArray<ServerProvider>;
  readonly cwd: string | null;
}

export function useComposerQuota(props: PlusComposerQuotaRingProps) {
  const gt = useGT();
  const m = useMessages();
  const nowMinute = useNowMinute();
  const nowMs = Date.parse(`${nowMinute}:00Z`);
  const serverConfig = useAtomValue(serverEnvironment.configValueAtom(props.environmentId));
  const sources = serverConfig?.usageLimitSources ?? EMPTY_SOURCES;
  const scopedProviders = resolveProvidersForCwd(props.providers, props.cwd);

  const resolved = resolveThreadDetailsLimits(
    props.providerInstanceId,
    props.activeModel,
    scopedProviders,
    sources,
    nowMs,
  );
  const httpQuotas = resolveThreadHttpQuotas(props.providerInstanceId, sources);
  const instanceLimits = resolved?.kind === "instance" ? resolved.limits : undefined;
  const unavailable = instanceLimits ? limitsNotice(instanceLimits, m) : null;
  const baseWindows: ReadonlyArray<ComposerQuotaWindow> =
    resolved?.kind === "pool"
      ? resolved.windows
      : unavailable !== null
        ? []
        : (instanceLimits?.windows ?? []);
  const windows: ReadonlyArray<ComposerQuotaWindow> = [
    ...baseWindows,
    ...httpQuotas.map((entry) => entry.window),
  ];

  const fallbackTitle = gt`Quota`;
  const paired = pairUsageWindows(windows, { fallbackTitle });
  return { paired, windows, unavailable, nowMs, scopedProviders, fallbackTitle };
}

function PlusComposerQuotaRingInner(props: PlusComposerQuotaRingProps) {
  const gt = useGT();
  const [open, setOpen] = useState(false);
  const { paired, windows, nowMs, scopedProviders, fallbackTitle } = useComposerQuota(props);
  if (paired.length === 0) return null;

  const modelQuota = selectPrimaryQuotaForModel(windows, props.activeModel, fallbackTitle);
  const primary =
    modelQuota ??
    paired.find(
      (item) => baseQuotaWindowName(item.title, fallbackTitle).toLowerCase() === "overall",
    ) ??
    (!props.activeModel && paired.length === 1 ? paired[0] : null) ??
    paired[0] ??
    null;

  const providerName =
    scopedProviders.find((entry) => entry.instanceId === props.providerInstanceId)?.displayName ??
    "";
  const isDual = primary?.kind === "dual";
  const primaryWindows = primary ? pairedPoolWindows(primary) : [];
  const shortPct = primaryWindows[0] ? remainingPercent(primaryWindows[0]) : null;
  const longPct = primary?.kind === "dual" ? remainingPercent(primary.longWindow) : null;
  const shortColor = shortPct === null ? "currentColor" : quotaRingColor(shortPct, false);
  const longColor = longPct !== null ? quotaRingColor(longPct, true) : shortColor;
  const displayPct = shortPct !== null && longPct !== null ? Math.min(shortPct, longPct) : shortPct;
  const textColor =
    displayPct !== null && displayPct <= 20 ? quotaRingColor(displayPct, false) : undefined;

  const ariaLabel =
    primary && shortPct !== null
      ? providerName
        ? gt`${{ provider: providerName }} · ${{ pool: primary.title }} ${{ pct: shortPct }}% remaining, hover for quota details`
        : gt`${{ pool: primary.title }} ${{ pct: shortPct }}% remaining, hover for quota details`
      : gt`View all quotas`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        openOnHover
        delay={80}
        closeDelay={160}
        render={
          <button
            type="button"
            onPointerDown={(event) => event.preventDefault()}
            data-plus-composer-quota-ring="true"
            aria-label={ariaLabel}
            className="inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-transparent px-2 text-sm leading-none font-medium tabular-nums text-foreground outline-none transition-colors hover:bg-foreground/[0.06] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-popup-open:bg-foreground/[0.06] dark:hover:bg-white/[0.095] dark:data-popup-open:bg-white/[0.095] @max-[426px]/composer-surface:gap-1 @max-[426px]/composer-surface:px-1"
          />
        }
      >
        {isDual ? (
          <PlusRingSvg
            size={16}
            outerPct={longPct}
            innerPct={shortPct}
            outerColor={longColor}
            innerColor={shortColor}
            stroke={1.8}
            gap={1.4}
          />
        ) : (
          <PlusRingSvg size={16} outerPct={shortPct} outerColor={shortColor} stroke={2.0} />
        )}
        <span
          className="leading-none @max-[426px]/composer-surface:hidden"
          style={textColor ? { color: textColor } : undefined}
        >
          {shortPct === null ? gt`Usage` : `${shortPct}%`}
        </span>
      </PopoverTrigger>
      <PopoverPopup side="top" align="start" sideOffset={10} padding="none" aria-label={gt`Usage`}>
        {open ? (
          <QuotaPopoverCard
            paired={paired}
            activeQuota={modelQuota}
            providerName={providerName}
            nowMs={nowMs}
            onClose={() => setOpen(false)}
          />
        ) : null}
      </PopoverPopup>
    </Popover>
  );
}

export function PlusComposerQuotaRing(props: PlusComposerQuotaRingProps) {
  const switches = useEnvironmentSettings(props.environmentId, (settings) => ({
    dataLayer: isPlusEnabled(settings.plus, "plus.usage.dataLayer"),
    topbar: resolvePlusValue(settings.plus, "plus.usage.topbar"),
  }));
  if (resolveTopbarMode(switches) !== "rings") return null;
  return <PlusComposerQuotaRingInner {...props} />;
}

function formatDurationMs(
  ms: number | null | undefined,
  gt: ReturnType<typeof useGT>,
): string | null {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) return null;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const sec = ms / 1000;
  if (sec < 60) {
    const seconds = sec < 10 ? sec.toFixed(1) : String(Math.round(sec));
    return gt`${{ seconds }}s`;
  }
  const minutes = Math.floor(sec / 60);
  const seconds = Math.round(sec % 60);
  return seconds > 0 ? gt`${{ minutes }}m ${{ seconds }}s` : gt`${{ minutes }}m`;
}

function StatRow(props: { readonly label: string; readonly value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 text-xs leading-4">
      <span className="text-muted-foreground">{props.label}</span>
      <span className="shrink-0 font-medium tabular-nums text-foreground">{props.value}</span>
    </div>
  );
}

interface ThreadStatsProjection {
  readonly runs: ReadonlyArray<{ readonly startedAt?: unknown; readonly completedAt?: unknown }>;
  readonly messages: ReadonlyArray<SpeedMessageLike>;
  readonly turnItems: ReadonlyArray<SpeedTurnItemLike>;
  readonly providerTurns: ReadonlyArray<SpeedProviderTurnLike>;
  readonly activeProviderThreadId: string | null;
}

function readLiveThreadProjection(threadRef: ScopedThreadRef | null): ThreadStatsProjection | null {
  if (!threadRef) return null;
  const scoped = appAtomRegistry.get(environmentThreadDetails.threadAtom(threadRef));
  const proj = scoped?.projection;
  if (!proj) return null;
  return {
    runs: proj.runs,
    messages: proj.messages,
    turnItems: proj.turnItems,
    providerTurns: proj.providerTurns,
    activeProviderThreadId: proj.thread.activeProviderThreadId ?? null,
  };
}

function ContextPopoverCard(props: {
  readonly usage: ContextWindowSnapshot | null;
  readonly stats: ThreadStatsProjection | null;
  readonly liveSpeed: LiveSpeedReading | null;
  readonly tokPerSecondEnabled: boolean;
}) {
  const gt = useGT();
  const locale = useFormattingLocale();
  const usage = props.usage;
  const stats = props.stats;

  const maxTokens =
    usage && typeof usage.maxTokens === "number" && usage.maxTokens > 0 ? usage.maxTokens : null;
  const pct =
    maxTokens !== null &&
    usage &&
    typeof usage.usedPercentage === "number" &&
    Number.isFinite(usage.usedPercentage)
      ? Math.max(0, Math.min(100, usage.usedPercentage))
      : null;
  const pctLabel = formatComposerContextPercent(pct);
  const threshold = usage?.autoCompactThreshold ?? null;
  const threshPct =
    maxTokens !== null && threshold !== null && threshold > 0 && threshold < maxTokens
      ? (threshold / maxTokens) * 100
      : null;
  const remaining =
    maxTokens !== null && usage && Number.isFinite(usage.usedTokens)
      ? Math.max(0, maxTokens - usage.usedTokens)
      : null;
  const toCompact =
    threshold !== null && threshold > 0 && usage && Number.isFinite(usage.usedTokens)
      ? Math.max(0, threshold - usage.usedTokens)
      : null;
  const barColor = pct !== null ? contextRingColor(pct) : "currentColor";

  const costStr = formatComposerCost(usage?.cost);
  const turnAgg = aggregateCompletedTurns(stats?.providerTurns, stats?.activeProviderThreadId);
  const hasTopCache =
    typeof usage?.cachedInputTokens === "number" &&
    Number.isFinite(usage.cachedInputTokens) &&
    typeof usage?.inputTokens === "number" &&
    Number.isFinite(usage.inputTokens);
  const hasTurnCache =
    typeof turnAgg?.cacheInput === "number" &&
    Number.isFinite(turnAgg.cacheInput) &&
    typeof turnAgg?.cacheRead === "number" &&
    Number.isFinite(turnAgg.cacheRead);
  const useTurnCache = hasTurnCache && (!hasTopCache || (turnAgg?.cacheTurns ?? 0) > 1);
  const avgCache = formatCacheHitRate(
    useTurnCache ? turnAgg?.cacheRead : hasTopCache ? usage?.cachedInputTokens : null,
    useTurnCache ? turnAgg?.cacheInput : hasTopCache ? usage?.inputTokens : null,
  );
  const lastCache = formatCacheHitRate(usage?.lastCachedInputTokens, usage?.lastInputTokens);

  const runs = stats?.runs ?? null;
  const messages = stats?.messages ?? null;
  const turnItems = stats?.turnItems ?? null;
  const lastRun = runs?.at(-1);
  const lastRunStart = parseTimestampMs(lastRun?.startedAt);
  const lastRunEnd = parseTimestampMs(lastRun?.completedAt);
  const lastRunMs =
    Number.isFinite(lastRunStart) && Number.isFinite(lastRunEnd) && lastRunEnd > lastRunStart
      ? lastRunEnd - lastRunStart
      : null;
  const durStr = formatDurationMs(usage?.durationMs ?? lastRunMs, gt);

  let toolCount: number | null = null;
  if (typeof usage?.toolUses === "number" && Number.isFinite(usage.toolUses)) {
    toolCount = usage.toolUses;
  } else if (turnItems) {
    let count = 0;
    for (const item of turnItems) {
      if (isToolLifecycleItemType(item.type)) count += 1;
    }
    toolCount = count;
  }

  const hasIO = usage?.inputTokens != null || usage?.outputTokens != null;
  const hasLastIO = usage?.lastInputTokens != null || usage?.lastOutputTokens != null;
  const hasTopTotalProcessed =
    typeof usage?.totalProcessedTokens === "number" &&
    Number.isFinite(usage.totalProcessedTokens) &&
    usage.totalProcessedTokens > 0;
  const hasTurnTotal =
    typeof turnAgg?.totalTokens === "number" && Number.isFinite(turnAgg.totalTokens);
  const totalTok = hasTopTotalProcessed
    ? usage!.totalProcessedTokens!
    : hasTurnTotal
      ? turnAgg!.totalTokens!
      : typeof usage?.inputTokens === "number" && typeof usage?.outputTokens === "number"
        ? usage.inputTokens + usage.outputTokens
        : null;
  const totalLabel =
    totalTok === null
      ? null
      : totalTok >= 1000 && totalTok < 1e6
        ? `${(totalTok / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })}k`
        : formatContextWindowTokens(totalTok, locale);

  const liveRate =
    props.tokPerSecondEnabled && props.liveSpeed && Number.isFinite(props.liveSpeed.value)
      ? props.liveSpeed.value
      : null;
  const isLive = liveRate !== null;
  const lastTurnRate =
    props.tokPerSecondEnabled && !isLive
      ? lastTurnOutputRate(stats?.providerTurns, stats?.activeProviderThreadId, turnItems, messages)
      : null;
  const displayRate = isLive ? liveRate : lastTurnRate;
  const speedValue = formatSpeedValue(displayRate, locale, isLive);

  const missingHint = gt`Not reported by current provider`;
  const speedTitle =
    speedValue === null
      ? missingHint
      : isLive
        ? gt`Average model output speed for the active turn (excludes TTFT and tool waits)`
        : gt`Average model output speed for the latest completed turn (excludes TTFT and tool waits)`;

  const activityParts: string[] = [];
  if (runs) {
    activityParts.push(gt`${{ count: runs.length.toLocaleString(locale) }} turns`);
  }
  if (toolCount !== null) {
    activityParts.push(gt`${{ count: toolCount.toLocaleString(locale) }} steps`);
  }

  const metrics: ReadonlyArray<{
    readonly key: string;
    readonly label: string;
    readonly value: string | null;
    readonly unit?: string | undefined;
    readonly tooltip?: string | undefined;
  }> = [
    {
      key: "activity",
      label: gt`Turns & steps`,
      value: activityParts.join(" · ") || null,
    },
    {
      key: "speed",
      label: isLive ? gt`Live output rate` : gt`Last turn output rate`,
      value: speedValue,
      unit: "tok/s",
      tooltip: speedTitle,
    },
    {
      key: "tokens",
      label: gt`Total tokens`,
      value: totalLabel,
      tooltip: totalTok !== null ? totalTok.toLocaleString(locale) : missingHint,
    },
    {
      key: "cache",
      label: gt`Avg cache hit`,
      value: avgCache,
      tooltip: avgCache === null ? missingHint : undefined,
    },
  ];

  return (
    <div
      data-plus-context-card="true"
      className="flex max-h-[min(500px,var(--available-height,calc(100vh-32px)))] w-72 max-w-[calc(100vw-32px)] flex-col gap-2 overflow-y-auto overscroll-contain p-2 text-sm leading-4.5 text-foreground"
    >
      <h3 className="m-0 px-2 py-0.75 text-sm leading-4.5 font-semibold text-foreground">
        {gt`Context & stats`}
      </h3>

      {usage ? (
        <div className="grid gap-2 rounded-lg border border-border bg-muted/70 p-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2.5">
            <span className="text-xs leading-4 text-muted-foreground">{gt`Context used`}</span>
            <span
              className="text-base leading-5 font-semibold tabular-nums"
              style={pct !== null && pct >= 80 ? { color: barColor } : undefined}
            >
              {pctLabel ?? formatContextWindowTokens(usage.usedTokens, locale)}
            </span>
          </div>
          {pct !== null ? (
            <div
              role="meter"
              aria-label={gt`Context used`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(pct)}
              className="relative h-[5px] overflow-hidden rounded-full bg-muted-foreground/22"
            >
              <div
                className="h-full rounded-[inherit]"
                style={{ width: `${pct}%`, backgroundColor: barColor }}
              />
              {threshPct !== null ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 w-px bg-foreground/60"
                  style={{ left: `${threshPct}%` }}
                />
              ) : null}
            </div>
          ) : null}
          {maxTokens !== null ? (
            <span className="text-xs leading-4 tabular-nums text-muted-foreground">
              {gt`${{ used: formatContextWindowTokens(usage.usedTokens, locale) }} / ${{ max: formatContextWindowTokens(maxTokens, locale) }} tokens`}
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-1.5">
        {metrics.map((metric) => {
          const cell = (
            <div
              data-metric={metric.key}
              data-missing={metric.value === null ? "true" : undefined}
              className="grid min-w-0 gap-0.75 rounded-lg border border-border bg-muted/35 p-2"
            >
              <span className="text-xs leading-4 text-muted-foreground">{metric.label}</span>
              <div
                className={cn(
                  "wrap-anywhere text-sm leading-4.5 font-semibold tabular-nums",
                  metric.value === null && "text-muted-foreground",
                )}
              >
                {metric.value ?? "-"}
                {metric.value !== null && metric.unit ? (
                  <span className="ms-0.75 text-xs leading-4 font-medium text-muted-foreground">
                    {metric.unit}
                  </span>
                ) : null}
              </div>
            </div>
          );
          return metric.tooltip ? (
            <SharedTooltipTrigger key={metric.key} render={cell} label={metric.tooltip} />
          ) : (
            <div key={metric.key} className="contents">
              {cell}
            </div>
          );
        })}
      </div>

      {costStr || lastCache || messages !== null || toCompact !== null ? (
        <div className="grid gap-0.75 border-t border-border px-2 pt-2">
          <span className="text-xs leading-4 font-semibold text-muted-foreground">{gt`Session`}</span>
          {costStr ? <StatRow label={gt`Estimated cost`} value={costStr} /> : null}
          {lastCache ? <StatRow label={gt`Last cache hit`} value={lastCache} /> : null}
          {messages !== null ? (
            <StatRow label={gt`Messages`} value={messages.length.toLocaleString(locale)} />
          ) : null}
          {threshold !== null && threshold > 0 && toCompact !== null ? (
            <StatRow
              label={gt`Auto-compact`}
              value={
                toCompact > 0
                  ? gt`${{ threshold: formatContextWindowTokens(threshold, locale) }} (${{ left: formatContextWindowTokens(toCompact, locale) }} left)`
                  : gt`${{ threshold: formatContextWindowTokens(threshold, locale) }} (reached)`
              }
            />
          ) : null}
        </div>
      ) : null}

      {durStr || hasLastIO ? (
        <div className="grid gap-0.75 border-t border-border px-2 pt-2">
          <span className="text-xs leading-4 font-semibold text-muted-foreground">{gt`Last turn`}</span>
          {durStr ? <StatRow label={gt`Turn duration`} value={durStr} /> : null}
          {hasLastIO ? (
            <StatRow
              label={gt`Input / output`}
              value={`${formatContextWindowTokens(usage?.lastInputTokens ?? 0, locale)} / ${formatContextWindowTokens(usage?.lastOutputTokens ?? 0, locale)}`}
            />
          ) : null}
        </div>
      ) : null}

      {usage ? (
        <div className="grid gap-0.75 border-t border-border px-2 pt-2">
          <span className="text-xs leading-4 font-semibold text-muted-foreground">{gt`Token details`}</span>
          {hasIO ? (
            <StatRow
              label={gt`Input / output`}
              value={`${formatContextWindowTokens(usage.inputTokens ?? 0, locale)} / ${formatContextWindowTokens(usage.outputTokens ?? 0, locale)}`}
            />
          ) : (
            <StatRow label={gt`Used`} value={usage.usedTokens.toLocaleString(locale)} />
          )}
          {usage.cachedInputTokens != null && usage.cachedInputTokens > 0 ? (
            <StatRow
              label={gt`Cached input`}
              value={formatContextWindowTokens(usage.cachedInputTokens, locale)}
            />
          ) : null}
          {usage.reasoningOutputTokens != null && usage.reasoningOutputTokens > 0 ? (
            <StatRow
              label={gt`Reasoning output`}
              value={formatContextWindowTokens(usage.reasoningOutputTokens, locale)}
            />
          ) : null}
          {maxTokens !== null && remaining !== null ? (
            <StatRow
              label={gt`Limit / remaining`}
              value={`${formatContextWindowTokens(maxTokens, locale)} / ${formatContextWindowTokens(remaining, locale)}`}
            />
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Isolated subscription to the unstripped `threadAtom(ref)` so live streaming
 * tok/s updates only this indicator without re-rendering ChatView or composer.
 */
function useIsolatedLiveSpeed(
  threadRef: ScopedThreadRef | null,
  enabled: boolean,
): LiveSpeedReading | null {
  const threadKey =
    enabled && threadRef ? `${threadRef.environmentId}\0${threadRef.threadId}` : null;
  const [state, setState] = useState<{
    readonly key: string;
    readonly speed: LiveSpeedReading;
  } | null>(null);
  const ctrlRef = useRef<{
    tracker: ReturnType<typeof createSpeedTracker>;
    lastSnapshot: LiveTurnOutputSnapshot | null;
    lastEmitted: LiveSpeedReading | null;
    lastEmitAt: number;
    throttleTimer: ReturnType<typeof setTimeout> | null;
    idleTimer: ReturnType<typeof setTimeout> | null;
  } | null>(null);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to external Effect-Atom live thread stream outside quietThreadAtom
  useEffect(() => {
    if (!enabled || !threadRef || !threadKey) return undefined;
    if (!ctrlRef.current) {
      ctrlRef.current = {
        tracker: createSpeedTracker(),
        lastSnapshot: null,
        lastEmitted: null,
        lastEmitAt: 0,
        throttleTimer: null,
        idleTimer: null,
      };
    }
    const ctrl = ctrlRef.current;
    let active = true;

    const clearTimers = () => {
      if (ctrl.throttleTimer !== null) {
        clearTimeout(ctrl.throttleTimer);
        ctrl.throttleTimer = null;
      }
      if (ctrl.idleTimer !== null) {
        clearTimeout(ctrl.idleTimer);
        ctrl.idleTimer = null;
      }
    };
    const resetTracker = () => {
      ctrl.tracker.turnKey = null;
      ctrl.tracker.measuredActiveMs = 0;
      ctrl.tracker.lastTokens = 0;
      ctrl.tracker.lastGrowthAt = 0;
      ctrl.lastSnapshot = null;
    };
    const commitSpeed = (nextSpeed: LiveSpeedReading | null, nowMs: number) => {
      if (!active) return;
      if (!nextSpeed) {
        clearTimers();
        ctrl.lastEmitted = null;
        ctrl.lastEmitAt = nowMs;
        setState((prev) => (prev === null ? prev : null));
        return;
      }
      if (!sameSpeedReading(ctrl.lastEmitted, nextSpeed)) {
        ctrl.lastEmitted = nextSpeed;
        ctrl.lastEmitAt = nowMs;
        setState({ key: threadKey, speed: nextSpeed });
      }
    };
    const scheduleIdleCheck = () => {
      if (!active || ctrl.idleTimer !== null) return;
      ctrl.idleTimer = setTimeout(() => {
        ctrl.idleTimer = null;
        if (!active || !ctrl.lastSnapshot) return;
        const tickNow = Date.now();
        const checked = updateSpeedTracker(ctrl.tracker, ctrl.lastSnapshot, tickNow);
        if (checked && checked.idle !== ctrl.lastEmitted?.idle) {
          commitSpeed(checked, tickNow);
        }
      }, SPEED_IDLE_THRESHOLD_MS + 100);
    };
    const emitSpeed = (nextSpeed: LiveSpeedReading | null, nowMs: number) => {
      if (!active) return;
      if (!nextSpeed) {
        commitSpeed(null, nowMs);
        return;
      }
      const prev = ctrl.lastEmitted;
      const transition = prev === null || prev.idle !== nextSpeed.idle;
      const elapsed = nowMs - ctrl.lastEmitAt;
      if (transition || elapsed >= SPEED_STAT_INTERVAL_MS) {
        if (ctrl.throttleTimer !== null) {
          clearTimeout(ctrl.throttleTimer);
          ctrl.throttleTimer = null;
        }
        commitSpeed(nextSpeed, nowMs);
      } else if (ctrl.throttleTimer === null) {
        const waitMs = Math.max(50, SPEED_STAT_INTERVAL_MS - elapsed);
        ctrl.throttleTimer = setTimeout(() => {
          ctrl.throttleTimer = null;
          if (!active) return;
          const flushNow = Date.now();
          const latest = updateSpeedTracker(ctrl.tracker, ctrl.lastSnapshot, flushNow);
          commitSpeed(latest, flushNow);
        }, waitMs);
      }
      if (!nextSpeed.idle) {
        if (ctrl.idleTimer !== null) {
          clearTimeout(ctrl.idleTimer);
          ctrl.idleTimer = null;
        }
        scheduleIdleCheck();
      }
    };

    resetTracker();
    ctrl.lastEmitted = null;
    ctrl.lastEmitAt = 0;

    const unsubscribe = appAtomRegistry.subscribe(
      environmentThreadDetails.threadAtom(threadRef),
      (atomValue) => {
        if (!active) return;
        const proj = atomValue?.projection ?? null;
        const snapshot = proj
          ? collectLiveTurnOutput(
              proj.providerTurns,
              proj.thread.activeProviderThreadId ?? null,
              proj.turnItems,
              proj.messages,
            )
          : null;
        ctrl.lastSnapshot = snapshot;
        const nowMs = Date.now();
        emitSpeed(updateSpeedTracker(ctrl.tracker, snapshot, nowMs), nowMs);
      },
      { immediate: true },
    );

    return () => {
      active = false;
      clearTimers();
      unsubscribe();
      resetTracker();
      ctrl.lastEmitted = null;
    };
  }, [enabled, threadRef, threadKey]);

  return threadKey !== null && state?.key === threadKey ? state.speed : null;
}

export interface PlusComposerContextRingProps {
  readonly environmentId: EnvironmentId;
  readonly routeKind: "server" | "draft";
  readonly routeThreadRef: ScopedThreadRef;
  readonly contextWindow: ContextWindowSnapshot | null;
}

function PlusComposerContextRingInner(
  props: PlusComposerContextRingProps & { readonly tokPerSecondEnabled: boolean },
) {
  const gt = useGT();
  const locale = useFormattingLocale();
  const [open, setOpen] = useState(false);
  const serverRef = props.routeKind === "server" ? props.routeThreadRef : null;
  const quietScoped = useQuietThreadProjection(serverRef);
  const liveSpeed = useIsolatedLiveSpeed(serverRef, props.tokPerSecondEnabled);

  const liveProj = open ? readLiveThreadProjection(serverRef) : null;
  const quietProj = quietScoped?.projection ?? null;
  const stats: ThreadStatsProjection | null = liveProj
    ? liveProj
    : quietProj
      ? {
          runs: quietProj.runs,
          messages: quietProj.messages,
          turnItems: quietProj.turnItems,
          providerTurns: quietProj.providerTurns,
          activeProviderThreadId: quietProj.thread.activeProviderThreadId ?? null,
        }
      : null;

  const liveRate =
    props.tokPerSecondEnabled && liveSpeed && Number.isFinite(liveSpeed.value)
      ? liveSpeed.value
      : null;
  const isLive = liveRate !== null;
  const liveIdle = liveSpeed ? liveSpeed.idle : false;
  const lastTurnRate =
    props.tokPerSecondEnabled && !isLive
      ? lastTurnOutputRate(
          stats?.providerTurns,
          stats?.activeProviderThreadId,
          stats?.turnItems,
          stats?.messages,
        )
      : null;
  const displayRate = isLive ? liveRate : lastTurnRate;
  const speedText =
    displayRate !== null && Number.isFinite(displayRate)
      ? formatSpeedValue(displayRate, locale, isLive)
      : null;

  const usage = props.contextWindow;
  if (!usage && speedText === null) return null;

  const maxTokens =
    usage && typeof usage.maxTokens === "number" && usage.maxTokens > 0 ? usage.maxTokens : null;
  const rawPct =
    usage &&
    maxTokens !== null &&
    typeof usage.usedPercentage === "number" &&
    Number.isFinite(usage.usedPercentage)
      ? Math.max(0, Math.min(100, usage.usedPercentage))
      : null;
  const pct = rawPct !== null ? Math.round(rawPct) : 0;
  const pctText = usage ? formatComposerContextPercent(rawPct) : null;
  const usedText = usage ? formatContextWindowTokens(usage.usedTokens, locale) : null;
  const costText = usage ? formatComposerCost(usage.cost) : null;
  const ctxSummary = usage ? [pctText ?? usedText, costText].filter(Boolean).join(" · ") : "";
  const speedLabel = speedText !== null ? gt`${{ speed: speedText }} tok/s` : "";
  const showLiveDot = isLive && !liveIdle;
  const ringColor = rawPct !== null ? contextRingColor(pct) : "currentColor";

  const ariaLabel =
    ctxSummary && speedLabel
      ? gt`Context ${{ summary: ctxSummary }}, ${{ speed: speedLabel }}, hover for details`
      : ctxSummary
        ? gt`Context ${{ summary: ctxSummary }}, hover for details`
        : speedLabel
          ? gt`${{ speed: speedLabel }}, hover for details`
          : gt`Context & stats`;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        openOnHover
        delay={80}
        closeDelay={160}
        render={
          <button
            type="button"
            onPointerDown={(event) => event.preventDefault()}
            data-plus-composer-context-ring="true"
            aria-label={ariaLabel}
            className="me-1 inline-flex h-7 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-transparent px-2 text-sm leading-none font-medium tabular-nums text-muted-foreground outline-none transition-colors hover:bg-foreground/[0.06] hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-popup-open:bg-foreground/[0.06] data-popup-open:text-foreground dark:hover:bg-white/[0.095] dark:data-popup-open:bg-white/[0.095] @max-[426px]/composer-surface:hidden"
          />
        }
      >
        {ctxSummary ? (
          <span
            className="leading-none @max-[496px]/composer-surface:hidden"
            style={rawPct !== null && pct >= 80 ? { color: ringColor } : undefined}
          >
            {ctxSummary}
          </span>
        ) : null}
        {ctxSummary && speedText !== null ? (
          <span
            aria-hidden="true"
            className="leading-none opacity-45 @max-[640px]/composer-surface:hidden"
          >
            ·
          </span>
        ) : null}
        {speedText !== null ? (
          <span
            data-idle={!showLiveDot ? "true" : undefined}
            className={cn(
              "inline-flex items-center gap-1 leading-none tabular-nums @max-[640px]/composer-surface:hidden",
              showLiveDot ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {showLiveDot ? (
              <span
                aria-hidden="true"
                className="size-[5px] shrink-0 rounded-full bg-(--plus-speed-dot)"
              />
            ) : null}
            {speedLabel}
          </span>
        ) : null}
        {usage ? (
          <PlusRingSvg
            size={16}
            outerPct={pct}
            outerColor={ringColor}
            stroke={2.0}
            trackOpacity={0.22}
          />
        ) : null}
      </PopoverTrigger>
      <PopoverPopup
        side="top"
        align="end"
        sideOffset={10}
        padding="none"
        aria-label={gt`Context & stats`}
      >
        {open ? (
          <ContextPopoverCard
            usage={usage}
            stats={stats}
            liveSpeed={liveSpeed}
            tokPerSecondEnabled={props.tokPerSecondEnabled}
          />
        ) : null}
      </PopoverPopup>
    </Popover>
  );
}

export function PlusComposerContextRing(props: PlusComposerContextRingProps) {
  const switches = useEnvironmentSettings(props.environmentId, (settings) => ({
    dataLayer: isPlusEnabled(settings.plus, "plus.usage.dataLayer"),
    topbar: resolvePlusValue(settings.plus, "plus.usage.topbar"),
    tokPerSecond: isPlusEnabled(settings.plus, "plus.usage.tokPerSecond"),
  }));
  if (resolveTopbarMode(switches) !== "rings") return null;
  return <PlusComposerContextRingInner {...props} tokPerSecondEnabled={switches.tokPerSecond} />;
}
