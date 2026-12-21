/**
 * E5 topbar usage: concentric 5h/7d rings or capsule, context, tok/s, load
 * rings and account badges, adapted from t3code-enhancer's usage-rings.
 * All numbers come from usePlusUsage; mode off / data layer off renders null.
 */
import { useAtomValue } from "@effect/atom-react";
import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import type { EnvironmentId, HostResourcesSnapshot } from "@t3tools/contracts";
import { AsyncResult, Atom } from "effect/reactivity";
import { part, plural, useGT } from "gt-react";
import { useState, useSyncExternalStore, type ReactNode } from "react";

import {
  percentOf,
  summarizeHostStorage,
} from "../../components/chat/ThreadDetailsMachineLoad.logic";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../../components/ui/tooltip";
import { useEnvironmentSettings } from "../../hooks/useSettings";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useFormattingLocale } from "../../i18n/I18nProvider";
import { formatBytes } from "../../lib/formatBytes";
import { cn } from "../../lib/utils";
import { environmentHostPressureAtom, environmentPresentations } from "../../state/presentation";
import { serverEnvironment } from "../../state/server";
import { isPlusEnabled, resolvePlusValue } from "../registry";
import { usePlusUsage } from "../usage";
import type {
  PlusQuotaWindow,
  PlusStreamingSample,
  PlusUsage,
  PlusUsageAccount,
} from "../usage/types";
import {
  appendStreamingSample,
  badgeAccentColor,
  formatCompactDuration,
  formatContextPercent,
  formatPercent,
  formatTokensPerSecond,
  loadTone,
  quotaSlots,
  quotaTone,
  resolveTopbarMode,
  ringGeometry,
  selectPrimaryAccount,
  shouldShowBadge,
  type PlusTopbarMode,
  type QuotaTone,
} from "./usageRings.logic";

export interface PlusUsageTopbarProps {
  readonly environmentId: EnvironmentId;
  /** Active provider driver, so the rings describe its account first. */
  readonly driver?: string | null | undefined;
  /** Active thread context snapshot, forwarded to the data layer. */
  readonly context?: ContextWindowSnapshot | null | undefined;
  /** Existing streaming state from the chat view; samples derive tok/s. */
  readonly streaming?:
    | {
        readonly isStreaming: boolean;
        readonly outputTokens: number | null;
        readonly updatedAt?: string | null | undefined;
      }
    | null
    | undefined;
}

function toneStroke(tone: QuotaTone): string {
  return tone === "exceeded"
    ? "var(--plus-color-danger)"
    : tone === "warning"
      ? "var(--warning)"
      : "var(--plus-color-accent)";
}

function toneTextClass(tone: QuotaTone): string | undefined {
  return tone === "exceeded"
    ? "text-error-foreground"
    : tone === "warning"
      ? "text-warning-foreground"
      : undefined;
}

function RingCircle(props: {
  readonly center: number;
  readonly size: number;
  readonly strokeWidth: number;
  readonly percent: number | null;
  readonly tone: QuotaTone;
}) {
  const geometry = ringGeometry(props);
  const circle = {
    cx: props.center,
    cy: props.center,
    r: geometry.radius,
    fill: "none",
    strokeWidth: props.strokeWidth,
  } as const;
  return (
    <>
      {/* Track in the border token so it survives dark mode. */}
      <circle {...circle} stroke="var(--plus-color-border)" />
      {props.percent !== null && props.percent > 0 ? (
        <circle
          {...circle}
          stroke={toneStroke(props.tone)}
          strokeLinecap="round"
          strokeDasharray={geometry.circumference}
          strokeDashoffset={geometry.dashOffset}
          transform={`rotate(-90 ${props.center} ${props.center})`}
        />
      ) : null}
    </>
  );
}

function AccountBadge(props: { readonly account: PlusUsageAccount; readonly corner?: boolean }) {
  const badge = props.account.badge;
  if (badge === null) return null;
  const accent = badgeAccentColor(props.account);
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-4 shrink-0 items-center justify-center rounded-full text-3xs leading-none font-semibold",
        props.corner && "absolute -top-1 -right-1 ring-2 ring-background",
      )}
      style={{
        backgroundColor: accent ?? "var(--plus-color-accent)",
        color: "var(--plus-color-accent-text)",
      }}
    >
      {badge.letter}
    </span>
  );
}

function QuotaRings(props: { readonly account: PlusUsageAccount; readonly showBadge: boolean }) {
  const slots = quotaSlots(props.account);
  const fiveHour = slots[0]!.window;
  const sevenDay = slots[1]!.window;
  const centerWindow = fiveHour ?? sevenDay;
  return (
    <span className="flex items-center gap-2">
      <span className="relative block size-[38px] shrink-0">
        <svg width={38} height={38} viewBox="0 0 38 38" aria-hidden>
          <RingCircle
            center={19}
            size={38}
            strokeWidth={3.5}
            percent={sevenDay?.usedPercent ?? null}
            tone={quotaTone(sevenDay?.usedPercent)}
          />
          <RingCircle
            center={19}
            size={27}
            strokeWidth={3.5}
            percent={fiveHour?.usedPercent ?? null}
            tone={quotaTone(fiveHour?.usedPercent)}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-3xs leading-none font-medium text-foreground tabular-nums">
          {formatPercent(centerWindow?.usedPercent)}
        </span>
        {props.showBadge ? <AccountBadge account={props.account} corner /> : null}
      </span>
      <span className="flex flex-col gap-0.5 text-3xs leading-3.25 tabular-nums max-[1100px]:hidden">
        {slots.map((slot) => (
          <span key={slot.slot} className="flex items-baseline gap-1 whitespace-nowrap">
            <span className="text-muted-foreground">{slot.label}</span>
            <span
              className={cn(
                "font-medium text-foreground",
                toneTextClass(quotaTone(slot.window?.usedPercent)),
              )}
            >
              {formatPercent(slot.window?.usedPercent)}
            </span>
          </span>
        ))}
      </span>
    </span>
  );
}

function QuotaCapsule(props: { readonly account: PlusUsageAccount; readonly showBadge: boolean }) {
  return (
    <span
      className="flex h-8 items-center gap-2 border px-3 text-xs tabular-nums"
      style={{
        borderRadius: "var(--plus-radius-pill)",
        borderColor: "var(--plus-color-border)",
        backgroundColor: "var(--plus-color-surface)",
      }}
    >
      {props.showBadge ? <AccountBadge account={props.account} /> : null}
      {quotaSlots(props.account).map((slot, index) => (
        <span key={slot.slot} className="flex items-baseline gap-1 whitespace-nowrap">
          {index > 0 ? (
            <span aria-hidden className="mr-1 text-muted-foreground">
              ·
            </span>
          ) : null}
          <span className="text-muted-foreground">{slot.label}</span>
          <span
            className={cn(
              "font-medium text-foreground",
              toneTextClass(quotaTone(slot.window?.usedPercent)),
            )}
          >
            {formatPercent(slot.window?.usedPercent)}
          </span>
        </span>
      ))}
    </span>
  );
}

function ContextRing(props: { readonly percent: number | null }) {
  const gt = useGT();
  return (
    <span className="flex flex-col items-center gap-0.5 max-[900px]:hidden">
      <span className="relative block size-[30px] shrink-0">
        <svg width={30} height={30} viewBox="0 0 30 30" aria-hidden>
          <RingCircle
            center={15}
            size={30}
            strokeWidth={3}
            percent={props.percent}
            tone={quotaTone(props.percent)}
          />
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-3xs leading-none font-medium text-foreground tabular-nums">
          {formatContextPercent(props.percent)}
        </span>
      </span>
      <span className="max-w-12 truncate text-3xs leading-none text-muted-foreground">
        {gt({ context: "context window row label" })`Context`}
      </span>
    </span>
  );
}

function formatTimestamp(iso: string | null, locale: string | undefined): string | null {
  if (iso === null) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Intl.DateTimeFormat(locale, {
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(ms));
}

function StatsRow(props: { readonly label: ReactNode; readonly children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className="shrink-0 text-muted-foreground">{props.label}</span>
      <span className="text-end text-foreground tabular-nums">{props.children}</span>
    </div>
  );
}

function WindowStats(props: {
  readonly label: string;
  readonly window: PlusQuotaWindow | null;
  readonly nowMs: number;
}) {
  const gt = useGT();
  const locale = useFormattingLocale();
  const window = props.window;
  if (window === null) {
    return <StatsRow label={props.label}>{gt`No data`}</StatsRow>;
  }
  const resetsAt = formatTimestamp(window.resetsAt, locale);
  const countdown = formatCompactDuration(
    window.resetsAt === null ? window.resetsInMs : Date.parse(window.resetsAt) - props.nowMs,
  );
  return (
    <div className="flex flex-col gap-0.5">
      <StatsRow label={props.label}>
        <span className={toneTextClass(quotaTone(window.usedPercent))}>
          {gt`${{ used: formatPercent(window.usedPercent) }} used · ${{
            remaining: formatPercent(window.remainingPercent),
          }} remaining`}
        </span>
      </StatsRow>
      {resetsAt !== null ? (
        <div className="text-end text-muted-foreground tabular-nums">
          {countdown !== null
            ? gt`Resets ${{ time: resetsAt }} (in ${{ countdown }})`
            : gt`Resets ${{ time: resetsAt }}`}
        </div>
      ) : null}
    </div>
  );
}

function StatsCard(props: {
  readonly usage: PlusUsage;
  readonly primary: PlusUsageAccount | null;
  readonly nowMs: number;
}) {
  const gt = useGT();
  const locale = useFormattingLocale();
  const { usage, primary } = props;
  const others = usage.accounts.filter((account) => account.key !== primary?.key);
  const updatedAt = formatTimestamp(
    usage.freshness.limitsCheckedAt ?? primary?.checkedAt ?? null,
    locale,
  );
  const stale = usage.freshness.isStale || (primary?.isStale ?? false);
  const speed =
    usage.streaming.status === "streaming"
      ? formatTokensPerSecond(usage.streaming.tokensPerSecond)
      : null;
  return (
    <div className="flex w-64 flex-col gap-1.5 py-0.5">
      <div className="flex items-baseline justify-between gap-4">
        <span className="min-w-0 truncate font-medium text-foreground">
          {primary?.displayName ?? primary?.email ?? primary?.driver ?? gt`Usage`}
        </span>
        {primary?.plan ? (
          <span className="shrink-0 text-muted-foreground">{primary.plan}</span>
        ) : null}
      </div>
      {primary !== null ? (
        <>
          <WindowStats
            label={gt({ context: "quota window label" })`5h`}
            window={primary.fiveHour}
            nowMs={props.nowMs}
          />
          <WindowStats
            label={gt({ context: "quota window label" })`7d`}
            window={primary.sevenDay}
            nowMs={props.nowMs}
          />
        </>
      ) : (
        <div className="text-muted-foreground">{gt`No quota data yet`}</div>
      )}
      {others.length > 0 ? (
        <div className="flex flex-col gap-0.5 border-t border-border/60 pt-1.5">
          {others.map((account) => (
            <StatsRow
              key={account.key}
              label={
                <span className="flex items-center gap-1.5">
                  {account.badge !== null ? <AccountBadge account={account} /> : null}
                  <span className="max-w-28 truncate">
                    {account.displayName ?? account.email ?? account.driver}
                  </span>
                </span>
              }
            >
              {gt`5h ${{ fiveHour: formatPercent(account.fiveHour?.usedPercent) }} · 7d ${{
                sevenDay: formatPercent(account.sevenDay?.usedPercent),
              }}`}
            </StatsRow>
          ))}
        </div>
      ) : null}
      {usage.context.status === "ready" ? (
        <div className="flex flex-col gap-0.5 border-t border-border/60 pt-1.5">
          <StatsRow label={gt({ context: "context window row label" })`Context`}>
            {formatContextPercent(usage.context.usedPercent)}
          </StatsRow>
          <div className="text-end text-muted-foreground tabular-nums">
            {usage.context.maxTokens !== null
              ? gt`${{ used: usage.context.usedTokens.toLocaleString(locale) }} / ${{
                  max: usage.context.maxTokens.toLocaleString(locale),
                }} tokens`
              : gt`${{ used: usage.context.usedTokens.toLocaleString(locale) }} tokens`}
          </div>
        </div>
      ) : null}
      {speed !== null ? <StatsRow label={gt`Streaming`}>{gt`${{ speed }} tok/s`}</StatsRow> : null}
      <div className="flex items-baseline justify-between gap-4 border-t border-border/60 pt-1.5 text-muted-foreground">
        <span>
          {updatedAt !== null ? gt`Updated ${{ time: updatedAt }}` : gt`Not updated yet`}
          {stale ? <span className="text-warning-foreground"> · {gt`Stale data`}</span> : null}
          {usage.freshness.isRefreshing ? <> · {gt`Refreshing`}</> : null}
        </span>
        <span className="shrink-0">{gt`Click to refresh`}</span>
      </div>
    </div>
  );
}

const IDLE_HOST_RESOURCES_ATOM = Atom.make(
  AsyncResult.initial<HostResourcesSnapshot, never>(),
).pipe(Atom.withLabel("plus-usage-rings:machine-load:idle"));

function subscribeDocumentVisibility(onStoreChange: () => void): () => void {
  if (typeof document === "undefined") return () => {};
  document.addEventListener("visibilitychange", onStoreChange);
  return () => document.removeEventListener("visibilitychange", onStoreChange);
}

function readDocumentVisible(): boolean {
  return typeof document === "undefined" || document.visibilityState !== "hidden";
}

const readServerDocumentVisible = () => true;

/**
 * CPU / memory / disk rings over the details panel's live host-resources
 * source; subscribed only while loadRings is on, hidden while disconnected.
 */
function MachineLoadRings(props: { readonly environmentId: EnvironmentId }) {
  const gt = useGT();
  const documentVisible = useSyncExternalStore(
    subscribeDocumentVisibility,
    readDocumentVisible,
    readServerDocumentVisible,
  );
  const result = useAtomValue(
    documentVisible
      ? serverEnvironment.liveHostResources({ environmentId: props.environmentId, input: {} })
      : IDLE_HOST_RESOURCES_ATOM,
  );
  const pressure = useAtomValue(environmentHostPressureAtom, (pressures) =>
    pressures.get(props.environmentId),
  );
  const connected = useAtomValue(
    environmentPresentations.presentationsAtom,
    (presentations) => presentations.get(props.environmentId)?.connection.phase === "connected",
  );
  const sample = result._tag === "Success" ? result.value : null;
  if (!connected || sample === null) return null;

  const usedMemory = sample.totalMemoryBytes - sample.availableMemoryBytes;
  const storage = summarizeHostStorage(sample);
  const rings = [
    {
      key: "cpu",
      label: gt({ context: "machine load row label" })`CPU`,
      percent: sample.cpuUtilization === null ? null : percentOf(sample.cpuUtilization),
      tone: loadTone(pressure?.cpu),
      detail:
        sample.cpuUtilization === null
          ? gt`Unavailable`
          : gt`${plural(
              { count: sample.cpuCount },
              {
                one: part`${{ count: sample.cpuCount }} CPU`,
                other: part`${{ count: sample.cpuCount }} CPUs`,
              },
            )}`,
    },
    {
      key: "memory",
      label: gt({ context: "machine load row label" })`Memory`,
      percent: sample.totalMemoryBytes > 0 ? percentOf(usedMemory / sample.totalMemoryBytes) : null,
      tone: loadTone(pressure?.memory),
      detail: gt`${{ used: formatBytes(usedMemory) }} / ${{
        total: formatBytes(sample.totalMemoryBytes),
      }}`,
    },
    ...(storage !== null
      ? [
          {
            key: "disk",
            label: gt({ context: "machine load row label" })`Disk`,
            percent: storage.primary.usedPercent,
            tone: loadTone(pressure?.disk),
            detail: gt`${{ used: formatBytes(storage.primary.usedBytes) }} / ${{
              total: formatBytes(storage.primary.totalBytes),
            }}`,
          },
        ]
      : []),
  ];
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <div
            tabIndex={0}
            aria-label={gt`Machine load`}
            className="flex items-center gap-2 rounded-lg px-1 py-0.5 outline-none [-webkit-app-region:no-drag] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring max-[900px]:hidden"
          />
        }
      >
        {rings.map((ring) => (
          <span key={ring.key} className="flex flex-col items-center gap-0.5">
            <span className="relative block size-[30px] shrink-0">
              <svg width={30} height={30} viewBox="0 0 30 30" aria-hidden>
                <RingCircle
                  center={15}
                  size={30}
                  strokeWidth={3}
                  percent={ring.percent}
                  tone={ring.tone}
                />
              </svg>
              <span
                className={cn(
                  "absolute inset-0 flex items-center justify-center text-3xs leading-none font-medium text-foreground tabular-nums",
                  toneTextClass(ring.tone),
                )}
              >
                {formatPercent(ring.percent)}
              </span>
            </span>
            <span className="max-w-12 truncate text-3xs leading-none text-muted-foreground">
              {ring.label}
            </span>
          </span>
        ))}
      </TooltipTrigger>
      <TooltipPopup side="bottom" align="end">
        <div className="flex w-56 flex-col gap-1 py-0.5">
          <div className="font-medium text-foreground">{gt`Machine load`}</div>
          {rings.map((ring) => (
            <StatsRow key={ring.key} label={ring.label}>
              {formatPercent(ring.percent)} · {ring.detail}
            </StatsRow>
          ))}
        </div>
      </TooltipPopup>
    </Tooltip>
  );
}

function PlusUsageTopbarInner(
  props: PlusUsageTopbarProps & {
    readonly mode: Exclude<PlusTopbarMode, "off">;
    readonly loadRings: boolean;
  },
) {
  const gt = useGT();
  const nowMinute = useNowMinute();
  const nowMs = Date.parse(`${nowMinute}:00Z`);
  const isStreaming = props.streaming?.isStreaming ?? false;
  const outputTokens = props.streaming?.outputTokens ?? null;
  const updatedAt = props.streaming?.updatedAt ?? null;
  // Accumulate cumulative output-token reports into the samples the data
  // layer derives tok/s from; adjusted during render when a report lands.
  // The key is built from report values, so a stable report terminates.
  const sampleKey = `${isStreaming}|${outputTokens}|${updatedAt}`;
  const [sampleState, setSampleState] = useState<{
    readonly key: string;
    readonly samples: readonly PlusStreamingSample[];
  }>({ key: "", samples: [] });
  if (sampleState.key !== sampleKey) {
    const atMs = updatedAt === null ? Number.NaN : Date.parse(updatedAt);
    setSampleState({
      key: sampleKey,
      samples: appendStreamingSample(
        sampleState.samples,
        outputTokens === null ? null : { atMs: Number.isFinite(atMs) ? atMs : nowMs, outputTokens },
        isStreaming,
      ),
    });
  }
  const samples = sampleState.samples;

  const usage = usePlusUsage({
    context: props.context ?? null,
    streaming: { isStreaming, samples },
  });
  if (usage.status === "disabled") return null;

  const primary = selectPrimaryAccount(usage.accounts, {
    driver: props.driver,
    environmentId: props.environmentId,
  });
  const hasQuota = primary !== null && (primary.fiveHour !== null || primary.sevenDay !== null);
  const contextPercent = usage.context.status === "ready" ? usage.context.usedPercent : null;
  const speed =
    usage.streaming.status === "streaming"
      ? formatTokensPerSecond(usage.streaming.tokensPerSecond)
      : null;
  const showBadge = primary !== null && shouldShowBadge(primary, usage.accounts);
  const stale = usage.freshness.isStale || (primary?.isStale ?? false);

  if (!hasQuota && contextPercent === null && speed === null && !props.loadRings) {
    return null;
  }

  return (
    <div className="flex shrink-0 items-center gap-2" data-plus-usage-topbar={props.mode}>
      {hasQuota || contextPercent !== null || speed !== null ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                aria-label={gt`Usage limits`}
                onClick={() => void usage.refresh()}
                className="relative flex items-center gap-2.5 rounded-lg px-1.5 py-1 outline-none [-webkit-app-region:no-drag] hover:bg-black/[0.035] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring dark:hover:bg-white/[0.08]"
              />
            }
          >
            {hasQuota && primary !== null ? (
              props.mode === "capsule" ? (
                <QuotaCapsule account={primary} showBadge={showBadge} />
              ) : (
                <QuotaRings account={primary} showBadge={showBadge} />
              )
            ) : null}
            {contextPercent !== null ? <ContextRing percent={contextPercent} /> : null}
            {speed !== null ? (
              <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums max-[900px]:hidden">
                {gt`${{ speed }} tok/s`}
              </span>
            ) : null}
            {stale ? (
              <span
                aria-hidden
                className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-warning"
              />
            ) : null}
          </TooltipTrigger>
          <TooltipPopup side="bottom" align="end">
            <StatsCard usage={usage} primary={primary} nowMs={nowMs} />
          </TooltipPopup>
        </Tooltip>
      ) : null}
      {props.loadRings ? <MachineLoadRings environmentId={props.environmentId} /> : null}
    </div>
  );
}

export function PlusUsageTopbar(props: PlusUsageTopbarProps) {
  const switches = useEnvironmentSettings(props.environmentId, (settings) => ({
    dataLayer: isPlusEnabled(settings.plus, "plus.usage.dataLayer"),
    topbar: resolvePlusValue(settings.plus, "plus.usage.topbar"),
    loadRings: isPlusEnabled(settings.plus, "plus.usage.loadRings"),
  }));
  const mode = resolveTopbarMode(switches);
  if (mode === "off") return null;
  // In E5 rings mode, quota + context + tok/s live in the composer footer (1:1
  // with t3code-enhancer); the topbar only hosts opt-in machine-load rings.
  if (mode === "rings") {
    return switches.loadRings ? (
      <div className="flex shrink-0 items-center gap-2" data-plus-usage-topbar="rings">
        <MachineLoadRings environmentId={props.environmentId} />
      </div>
    ) : null;
  }
  return <PlusUsageTopbarInner {...props} mode={mode} loadRings={switches.loadRings} />;
}
