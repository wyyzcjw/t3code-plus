// E5 topbar rings: pure presentation logic over the Plus usage data layer.
// Adapted from t3code-enhancer's usage-rings; no fetching happens here.
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { HostPressureLevel } from "@t3tools/contracts/resourceTelemetry";

import type { PlusQuotaWindow, PlusStreamingSample, PlusUsageAccount } from "../usage/types";

export type PlusTopbarMode = "rings" | "off";

/**
 * The `plus.usage.topbar` decision. The data layer switch wins over the mode:
 * off (either one) renders nothing; any legacy/unknown value falls back to rings.
 */
export function resolveTopbarMode(input: {
  readonly dataLayer: boolean;
  readonly topbar: unknown;
}): PlusTopbarMode {
  if (!input.dataLayer) return "off";
  return input.topbar === "off" ? "off" : "rings";
}

export function clampPercent(percent: number | null | undefined): number | null {
  if (percent === null || percent === undefined || !Number.isFinite(percent)) return null;
  return Math.min(100, Math.max(0, percent));
}

/** Ring geometry for one SVG circle: radius, circumference and dash offset. */
export function ringGeometry(input: {
  readonly size: number;
  readonly strokeWidth: number;
  readonly percent: number | null | undefined;
}): {
  readonly center: number;
  readonly radius: number;
  readonly circumference: number;
  readonly dashOffset: number;
} {
  const center = input.size / 2;
  const radius = Math.max(0, center - input.strokeWidth / 2);
  const circumference = 2 * Math.PI * radius;
  const percent = clampPercent(input.percent) ?? 0;
  return {
    center,
    radius,
    circumference,
    dashOffset: circumference * (1 - percent / 100),
  };
}

/**
 * Quota tone: the accent color normally, a warning color only as the limit
 * approaches, danger once the window is exhausted. Never red/green good/bad.
 */
export type QuotaTone = "normal" | "warning" | "exceeded";

export const QUOTA_WARNING_PERCENT = 90;

export function quotaTone(usedPercent: number | null | undefined): QuotaTone {
  const percent = clampPercent(usedPercent);
  if (percent === null) return "normal";
  if (percent >= 100) return "exceeded";
  if (percent >= QUOTA_WARNING_PERCENT) return "warning";
  return "normal";
}

/** Machine-load tone from the upstream host-pressure level. */
export function loadTone(level: HostPressureLevel | undefined): QuotaTone {
  return level === "severe" ? "exceeded" : level === "elevated" ? "warning" : "normal";
}

/** "42%" for a quota percent, a dash when the provider reports none. */
export function formatPercent(percent: number | null | undefined, digits: 0 | 1 = 0): string {
  const clamped = clampPercent(percent);
  if (clamped === null) return "-";
  return `${clamped.toFixed(digits)}%`;
}

/** Context occupancy keeps one decimal while small, like the enhancer strip. */
export function formatContextPercent(percent: number | null | undefined): string {
  const clamped = clampPercent(percent);
  if (clamped === null) return "-";
  return formatPercent(clamped, clamped < 10 ? 1 : 0);
}

export function formatTokensPerSecond(value: number | null | undefined): string | null {
  if (value === null || value === undefined || !Number.isFinite(value) || value < 0) {
    return null;
  }
  return value >= 100 ? value.toFixed(0) : value.toFixed(1);
}

/** Compact duration for reset countdowns and data age: "13m", "2h 5m", "3d 4h". */
export function formatCompactDuration(ms: number | null | undefined): string | null {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) return null;
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "<1m";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
  }
  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  return restHours === 0 ? `${days}d` : `${days}d ${restHours}h`;
}

function worstUsedPercent(account: PlusUsageAccount): number {
  return Math.max(account.fiveHour?.usedPercent ?? -1, account.sevenDay?.usedPercent ?? -1);
}

/**
 * The account the topbar rings describe: prefer the active thread's driver,
 * then an account seen on the thread's environment, then the most consumed.
 * Accounts without either quota window never win over one that has data.
 */
export function selectPrimaryAccount(
  accounts: readonly PlusUsageAccount[],
  input: {
    readonly driver?: string | null | undefined;
    readonly environmentId?: EnvironmentId | null | undefined;
  } = {},
): PlusUsageAccount | null {
  const withWindows = accounts.filter(
    (account) => account.fiveHour !== null || account.sevenDay !== null,
  );
  const pool = withWindows.length > 0 ? withWindows : accounts;
  if (pool.length === 0) return null;
  const score = (account: PlusUsageAccount): number =>
    (input.driver && account.driver === input.driver ? 4 : 0) +
    (input.environmentId &&
    account.environments.some((entry) => entry.environmentId === input.environmentId)
      ? 2
      : 0) +
    (account.fiveHour !== null || account.sevenDay !== null ? 1 : 0);
  return [...pool].sort(
    (a, b) => score(b) - score(a) || worstUsedPercent(b) - worstUsedPercent(a),
  )[0]!;
}

/**
 * Corner badges only earn their space when accounts need telling apart: the
 * same driver has several accounts, or the account carries an accent color
 * (colorKey differs from the driver id). The data layer already nulls the
 * badge when `plus.usage.multiAccountBadges` is off.
 */
export function shouldShowBadge(
  account: PlusUsageAccount,
  accounts: readonly PlusUsageAccount[],
): boolean {
  if (account.badge === null) return false;
  if (account.badge.colorKey !== account.driver) return true;
  return accounts.filter((entry) => entry.driver === account.driver).length > 1;
}

/** A provider accent color when colorKey holds one, else null (use accent). */
export function badgeAccentColor(account: PlusUsageAccount): string | null {
  const colorKey = account.badge?.colorKey;
  if (!colorKey || colorKey === account.driver) return null;
  return /^(#|rgb\(|rgba\(|hsl\(|hsla\(|oklch\(|var\()/.test(colorKey) ? colorKey : null;
}

/** Samples kept for the derived tok/s: a rolling window, newest last. */
export const STREAMING_SAMPLE_WINDOW_MS = 30_000;
export const STREAMING_MAX_SAMPLES = 60;

/**
 * Append one cumulative output-token sample. A counter reset (new turn) or a
 * non-advancing clock restarts the window instead of deriving a bogus speed;
 * idle clears it so the next stream starts clean.
 */
export function appendStreamingSample(
  samples: readonly PlusStreamingSample[],
  sample: PlusStreamingSample | null,
  isStreaming: boolean,
): readonly PlusStreamingSample[] {
  if (!isStreaming) return samples.length === 0 ? samples : [];
  if (sample === null || !Number.isFinite(sample.atMs) || sample.outputTokens < 0) {
    return samples;
  }
  const last = samples[samples.length - 1];
  if (last && (sample.atMs < last.atMs || sample.outputTokens < last.outputTokens)) {
    return [sample];
  }
  if (last && sample.atMs === last.atMs) {
    return sample.outputTokens === last.outputTokens ? samples : [...samples.slice(0, -1), sample];
  }
  if (last && sample.outputTokens === last.outputTokens) return samples;
  const next = [...samples, sample].filter(
    (entry) => sample.atMs - entry.atMs <= STREAMING_SAMPLE_WINDOW_MS,
  );
  return next.slice(-STREAMING_MAX_SAMPLES);
}

/** The two quota windows the rings key on, in display order. */
export function quotaSlots(account: PlusUsageAccount | null): ReadonlyArray<{
  readonly slot: "fiveHour" | "sevenDay";
  readonly label: "5h" | "7d";
  readonly window: PlusQuotaWindow | null;
}> {
  return [
    { slot: "fiveHour", label: "5h", window: account?.fiveHour ?? null },
    { slot: "sevenDay", label: "7d", window: account?.sevenDay ?? null },
  ];
}
