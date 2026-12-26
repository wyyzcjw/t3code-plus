// Pure aggregation for the Plus usage data layer. No React, no fetching:
// every function takes upstream shapes (usage summary merge, limit accounts)
// plus an explicit `now`, so E5 rendering and these tests share one path.
import { UsageDay, type UsageSummaryInput } from "@t3tools/contracts/usage";
import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import type { LimitAccount } from "@t3tools/shared/usageLimits";
import type { DailyTotals, MergedUsage } from "@t3tools/shared/usageMerge";

import type {
  PlusAccountBadge,
  PlusBurnForecast,
  PlusContextUsage,
  PlusQuotaSlot,
  PlusQuotaWindow,
  PlusStreamingInput,
  PlusStreamingSample,
  PlusStreamingUsage,
  PlusUsageAccount,
  PlusUsageCost,
  PlusUsageDay,
  PlusUsageDriverGroup,
} from "./types";

export const PLUS_USAGE_DEFAULT_DAYS = 7;
export const PLUS_USAGE_DEFAULT_STALE_MS = 10 * 60_000;

const FIVE_HOUR_MINS = 300;
const SEVEN_DAY_MINS = 10_080;

/** Local IANA zone; the user's day boundary (Asia/Shanghai on their machines). */
export function plusUsageTimeZone(explicit?: string): string {
  if (explicit) return explicit;
  // oxlint-disable-next-line t3code/no-untranslated-copy -- IANA time zone id, not copy.
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Shanghai";
}

/** Calendar day (YYYY-MM-DD) of an instant in a zone; en-CA formats ISO-like. */
export function dayInTimeZone(atMs: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(atMs));
}

/** Shift a YYYY-MM-DD day by whole calendar days (UTC math on the date part). */
export function shiftDay(day: string, deltaDays: number): string {
  const [year = 0, month = 1, dayOfMonth = 1] = day.split("-").map(Number);
  const shifted = new Date(Date.UTC(year, month - 1, dayOfMonth + deltaDays));
  return shifted.toISOString().slice(0, 10);
}

/** The `days` calendar days ending today in `timeZone`, oldest first. */
export function plusUsageDays(days: number, timeZone: string, now: number): readonly string[] {
  const today = dayInTimeZone(now, timeZone);
  return Array.from({ length: days }, (_, index) => shiftDay(today, index - (days - 1)));
}

export function buildPlusUsageWindow(input: {
  readonly days: number;
  readonly timeZone: string;
  readonly now: number;
}): UsageSummaryInput {
  const days = plusUsageDays(input.days, input.timeZone, input.now);
  return {
    sinceDay: UsageDay.make(days[0] ?? dayInTimeZone(input.now, input.timeZone)),
    untilDay: UsageDay.make(days[days.length - 1] ?? dayInTimeZone(input.now, input.timeZone)),
    timeZone: input.timeZone,
    resolution: "day",
  };
}

interface RawWindow {
  readonly id: string;
  readonly kind: "session" | "weekly" | "monthly" | "other";
  readonly label: string;
  readonly usedPercent: number;
  readonly resetsAt?: string | undefined;
  readonly windowDurationMins?: number | undefined;
  readonly modelIds?: readonly string[] | undefined;
  readonly providerIds?: readonly string[] | undefined;
}

export function quotaSlot(
  window: Pick<RawWindow, "id" | "kind" | "windowDurationMins">,
): PlusQuotaSlot {
  if (window.windowDurationMins === FIVE_HOUR_MINS) return "fiveHour";
  if (window.windowDurationMins === SEVEN_DAY_MINS) return "sevenDay";
  if (window.id === "five_hour" || window.id === "5h" || window.id.endsWith("-5h")) {
    return "fiveHour";
  }
  if (
    window.id === "seven_day" ||
    window.id.startsWith("seven_day_") ||
    window.id === "weekly" ||
    window.id.endsWith("-weekly")
  ) {
    return "sevenDay";
  }
  switch (window.kind) {
    case "session":
      return "fiveHour";
    case "weekly":
      return "sevenDay";
    case "monthly":
      return "monthly";
    default:
      return "other";
  }
}

export function normalizeQuotaWindow(window: RawWindow, now: number): PlusQuotaWindow {
  const resetsAt = window.resetsAt ?? null;
  const resetsMs = resetsAt === null ? Number.NaN : Date.parse(resetsAt);
  const usedPercent = Math.min(100, Math.max(0, window.usedPercent));
  return {
    id: window.id,
    slot: quotaSlot(window),
    label: window.label,
    usedPercent,
    remainingPercent: 100 - usedPercent,
    resetsAt,
    resetsInMs: Number.isFinite(resetsMs) && resetsMs > now ? resetsMs - now : null,
    windowDurationMins: window.windowDurationMins ?? null,
    scoped:
      (window.modelIds !== undefined && window.modelIds.length > 0) ||
      (window.providerIds !== undefined && window.providerIds.length > 0) ||
      window.id.startsWith("seven_day_"),
    modelIds: window.modelIds ?? null,
  };
}

/** Worst (highest usedPercent) unscoped window of a slot; ties reset sooner. */
export function worstWindow(
  windows: readonly PlusQuotaWindow[],
  slot: PlusQuotaSlot,
): PlusQuotaWindow | null {
  let worst: PlusQuotaWindow | null = null;
  for (const window of windows) {
    if (window.slot !== slot || window.scoped) continue;
    if (
      worst === null ||
      window.usedPercent > worst.usedPercent ||
      (window.usedPercent === worst.usedPercent &&
        (window.resetsInMs ?? Number.POSITIVE_INFINITY) <
          (worst.resetsInMs ?? Number.POSITIVE_INFINITY))
    ) {
      worst = window;
    }
  }
  return worst;
}

export function accountBadge(
  account: Pick<LimitAccount, "driver" | "displayName" | "email" | "accentColor">,
  index: number,
): PlusAccountBadge {
  const name = account.displayName ?? account.email ?? account.driver;
  const letter = (name.match(/[A-Za-z0-9]/)?.[0] ?? "?").toUpperCase();
  return { letter, colorKey: account.accentColor ?? account.driver, index };
}

export function normalizeAccounts(
  accounts: readonly LimitAccount[],
  input: { readonly now: number; readonly staleAfterMs: number; readonly badges: boolean },
): readonly PlusUsageAccount[] {
  const indexByDriver = new Map<string, number>();
  return accounts.map((account) => {
    const index = indexByDriver.get(account.driver) ?? 0;
    indexByDriver.set(account.driver, index + 1);
    const windows = account.limits.windows.map((window) => normalizeQuotaWindow(window, input.now));
    const checkedMs = Date.parse(account.limits.checkedAt);
    return {
      key: account.key,
      driver: account.driver,
      displayName: account.displayName,
      email: account.email,
      plan: account.plan,
      sourceLabel: account.sourceLabel,
      environments: account.environments,
      badge: input.badges ? accountBadge(account, index) : null,
      windows,
      fiveHour: worstWindow(windows, "fiveHour"),
      sevenDay: worstWindow(windows, "sevenDay"),
      checkedAt: account.limits.checkedAt,
      isStale: !Number.isFinite(checkedMs) || input.now - checkedMs > input.staleAfterMs,
    };
  });
}

export function groupAccountsByDriver(
  accounts: readonly PlusUsageAccount[],
): readonly PlusUsageDriverGroup[] {
  const byDriver = new Map<string, PlusUsageAccount[]>();
  for (const account of accounts) {
    const list = byDriver.get(account.driver);
    if (list) list.push(account);
    else byDriver.set(account.driver, [account]);
  }
  return [...byDriver].map(([driver, members]) => ({
    driver,
    accounts: members,
    fiveHour: worstWindow(
      members.flatMap((account) => (account.fiveHour ? [account.fiveHour] : [])),
      "fiveHour",
    ),
    sevenDay: worstWindow(
      members.flatMap((account) => (account.sevenDay ? [account.sevenDay] : [])),
      "sevenDay",
    ),
  }));
}

export function summarizeCost(
  merged: MergedUsage,
  pricingStatus: PlusUsageCost["pricingStatus"],
): PlusUsageCost {
  const { costQuality } = merged;
  return {
    costUsd: merged.costUsd,
    isEstimate: costQuality.unpricedShare > 0 || costQuality.modelPricedShare > 0,
    providerReportedShare: costQuality.providerReportedShare,
    modelPricedShare: costQuality.modelPricedShare,
    unpricedShare: costQuality.unpricedShare,
    cacheSavingsUsd: costQuality.cacheSavingsUsd,
    pricingStatus,
    totalTokens: merged.totalTokens,
    records: merged.records,
    sessions: merged.sessions,
    providers: merged.providers,
    models: merged.models,
  };
}

/** Exactly the requested calendar days, oldest first, empty days as zeros. */
export function fillDailyTimeline(
  daily: readonly DailyTotals[],
  days: readonly string[],
): readonly PlusUsageDay[] {
  const byDay = new Map(daily.map((entry) => [entry.day, entry] as const));
  return days.map((day) => {
    const entry = byDay.get(day);
    if (!entry) return { day, costUsd: 0, totalTokens: 0, byProvider: {} };
    return {
      day,
      costUsd: entry.costUsd,
      totalTokens: entry.totalTokens,
      byProvider: Object.fromEntries(entry.byProvider),
    };
  });
}

function meanAndStd(values: readonly number[]): { mean: number; std: number } {
  if (values.length === 0) return { mean: 0, std: 0 };
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length;
  return { mean, std: Math.sqrt(variance) };
}

/**
 * Burn forecast from the recent complete days: next 7 days at the mean daily
 * rate, interval mean +/- one standard deviation. Today's partial day is the
 * caller's to exclude (the hook does); null with no complete day to base on.
 */
export function forecastBurnDown(
  completeDays: readonly Pick<PlusUsageDay, "costUsd" | "totalTokens">[],
): PlusBurnForecast | null {
  if (completeDays.length === 0) return null;
  const cost = meanAndStd(completeDays.map((day) => day.costUsd));
  const tokens = meanAndStd(completeDays.map((day) => day.totalTokens));
  const project = ({ mean, std }: { mean: number; std: number }) => ({
    low: Math.max(0, mean - std) * 7,
    expected: mean * 7,
    high: (mean + std) * 7,
  });
  return {
    basedOnDays: completeDays.length,
    meanDailyCostUsd: cost.mean,
    meanDailyTokens: tokens.mean,
    projected7dCostUsd: project(cost),
    projected7dTokens: project(tokens),
  };
}

export function normalizeContext(
  snapshot: ContextWindowSnapshot | null | undefined,
): PlusContextUsage {
  if (!snapshot) return { status: "unavailable" };
  return {
    status: "ready",
    usedTokens: snapshot.usedTokens,
    maxTokens: snapshot.maxTokens ?? null,
    usedPercent: snapshot.usedPercentage,
    remainingTokens: snapshot.remainingTokens,
    updatedAt: snapshot.updatedAt,
  };
}

/** Tokens/second between the first and last cumulative samples; null if flat. */
export function deriveTokensPerSecond(samples: readonly PlusStreamingSample[]): number | null {
  if (samples.length < 2) return null;
  const sorted = [...samples].sort((a, b) => a.atMs - b.atMs);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  if (!first || !last) return null;
  const elapsedMs = last.atMs - first.atMs;
  const tokens = last.outputTokens - first.outputTokens;
  if (elapsedMs <= 0 || tokens < 0) return null;
  return tokens / (elapsedMs / 1000);
}

export function normalizeStreaming(
  input: PlusStreamingInput | null | undefined,
): PlusStreamingUsage {
  if (!input) {
    return { status: "idle", tokensPerSecond: null, source: "unavailable" };
  }
  const status = input.isStreaming ? "streaming" : "idle";
  if (typeof input.tokensPerSecond === "number" && Number.isFinite(input.tokensPerSecond)) {
    return { status, tokensPerSecond: input.tokensPerSecond, source: "reported" };
  }
  const derived = input.samples ? deriveTokensPerSecond(input.samples) : null;
  if (derived !== null) return { status, tokensPerSecond: derived, source: "derived" };
  return { status, tokensPerSecond: null, source: "unavailable" };
}

export function freshnessOf(input: {
  readonly readAt: string | null;
  readonly now: number;
  readonly staleAfterMs: number;
}): { readonly ageMs: number | null; readonly isStale: boolean } {
  const readMs = input.readAt === null ? Number.NaN : Date.parse(input.readAt);
  if (!Number.isFinite(readMs)) return { ageMs: null, isStale: true };
  const ageMs = Math.max(0, input.now - readMs);
  return { ageMs, isStale: ageMs > input.staleAfterMs };
}

/** Newest ISO timestamp of a list, or null when none parse. */
export function newestTimestamp(values: readonly (string | null | undefined)[]): string | null {
  let newest: string | null = null;
  let newestMs = Number.NEGATIVE_INFINITY;
  for (const value of values) {
    if (!value) continue;
    const ms = Date.parse(value);
    if (Number.isFinite(ms) && ms > newestMs) {
      newest = value;
      newestMs = ms;
    }
  }
  return newest;
}
