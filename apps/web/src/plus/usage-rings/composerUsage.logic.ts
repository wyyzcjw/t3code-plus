// E5 composer bottom-bar quota & live context/tok/s pure logic,
// 1:1 aligned with t3code-enhancer (`usage-rings-ui.mjs`).
import type { ServerProviderUsageWindow } from "@t3tools/contracts";
import type { LimitPoolWindow } from "@t3tools/shared/usageLimits";

export type ComposerQuotaWindow = ServerProviderUsageWindow | LimitPoolWindow;

export type PairedQuotaPool =
  | {
      readonly kind: "dual";
      readonly key: string;
      readonly title: string;
      readonly shortWindow: ComposerQuotaWindow;
      readonly longWindow: ComposerQuotaWindow;
    }
  | {
      readonly kind: "single";
      readonly key: string;
      readonly title: string;
      readonly window: ComposerQuotaWindow;
    };

export type QuotaWindowDurationKind = "short" | "long" | "month" | "unknown";

function windowDurationMinutes(window: ComposerQuotaWindow): number | null {
  const candidate = window as {
    readonly windowDurationMins?: unknown;
    readonly windowMinutes?: unknown;
    readonly windowDurationMinutes?: unknown;
    readonly durationMinutes?: unknown;
  };
  if (
    typeof candidate.windowDurationMins === "number" &&
    Number.isFinite(candidate.windowDurationMins)
  ) {
    return candidate.windowDurationMins;
  }
  if (typeof candidate.windowMinutes === "number" && Number.isFinite(candidate.windowMinutes)) {
    return candidate.windowMinutes;
  }
  if (
    typeof candidate.windowDurationMinutes === "number" &&
    Number.isFinite(candidate.windowDurationMinutes)
  ) {
    return candidate.windowDurationMinutes;
  }
  if (typeof candidate.durationMinutes === "number" && Number.isFinite(candidate.durationMinutes)) {
    return candidate.durationMinutes;
  }
  return null;
}

function classifyQuotaWindow(window: ComposerQuotaWindow): QuotaWindowDurationKind {
  const mins = windowDurationMinutes(window);
  if (mins !== null) {
    if (mins <= 24 * 60) return "short";
    if (mins <= 14 * 24 * 60) return "long";
    return "month";
  }
  const text = `${window.id} ${window.label}`.toLowerCase();
  if (/(?:5[- ]?hour|\b5h\b|session|hourly|\b1[- ]?h(?:our)?\b|short)/.test(text)) return "short";
  if (/(?:weekly|7[- ]?day|\b7d\b|long)/.test(text)) return "long";
  if (/(?:monthly|30[- ]?day|\b30d\b)/.test(text)) return "month";
  return "unknown";
}

export function formatQuotaWindowShortTag(
  window: ComposerQuotaWindow,
  labels: { readonly session: string; readonly short: string; readonly long: string },
): string {
  const mins = windowDurationMinutes(window);
  if (mins !== null && mins > 0) {
    if (mins % (24 * 60) === 0) return `${mins / (24 * 60)}d`;
    if (mins % 60 === 0) return `${mins / 60}h`;
    return `${mins}m`;
  }
  const text = `${window.id} ${window.label}`.toLowerCase();
  const hMatch = /\b(\d+)[- ]?h(?:ours?)?\b/.exec(text);
  if (hMatch) {
    const h = Number(hMatch[1]);
    return h === 24 ? "1d" : `${h}h`;
  }
  if (/\bhourly\b/.test(text)) return "1h";
  const dMatch = /\b(\d+)[- ]?d(?:ays?)?\b/.exec(text);
  if (dMatch) return `${Number(dMatch[1])}d`;
  if (/\bdaily\b/.test(text)) return "1d";
  if (/\bweekly\b/.test(text)) return "7d";
  if (/\bmonthly\b/.test(text)) return "30d";
  if (/\bsession\b/.test(text)) return labels.session;
  if (/\bshort\b/.test(text)) return labels.short;
  if (/\blong\b/.test(text)) return labels.long;
  return "";
}

export function baseQuotaWindowName(label: string, fallback = ""): string {
  const cleaned = label
    .replace(
      /\s*[·•\-–(]?\s*(?:\d+[- ]?hours?|\d+h|hourly|session|weekly|\d+[- ]?days?|\d+d|daily|monthly)\s*\)?/gi,
      "",
    )
    .replace(/\s*[·•\-–]+\s*$/g, "")
    .replace(/^\s*[·•\-–]+\s*/g, "")
    .trim();
  return cleaned || fallback;
}

function quotaModelIds(window: ComposerQuotaWindow): ReadonlyArray<string> {
  const candidate = window as { readonly modelIds?: ReadonlyArray<string> };
  return Array.isArray(candidate.modelIds)
    ? candidate.modelIds.map((id) => String(id).trim().toLowerCase())
    : [];
}

export function pairedPoolWindows(item: PairedQuotaPool): ReadonlyArray<ComposerQuotaWindow> {
  return item.kind === "dual" ? [item.shortWindow, item.longWindow] : [item.window];
}

export function pairUsageWindows(
  windows: Iterable<ComposerQuotaWindow>,
  options?: { readonly forSelectedModel?: boolean; readonly fallbackTitle?: string },
): ReadonlyArray<PairedQuotaPool> {
  const forSelectedModel = options?.forSelectedModel === true;
  const fallbackTitle = options?.fallbackTitle ?? "";
  const groups = new Map<string, ComposerQuotaWindow[]>();
  for (const w of windows) {
    const base = baseQuotaWindowName(w.label, fallbackTitle);
    const list = groups.get(base);
    if (list) list.push(w);
    else groups.set(base, [w]);
  }
  const result: PairedQuotaPool[] = [];
  for (const [base, list] of groups) {
    const a = list[0];
    if (!a) continue;
    const b = list[1];
    const ca = classifyQuotaWindow(a);
    const cb = b ? classifyQuotaWindow(b) : "unknown";
    const aModels = forSelectedModel ? [] : quotaModelIds(a);
    const bModels = !b || forSelectedModel ? [] : quotaModelIds(b);
    const sameModels =
      aModels.every((id) => bModels.includes(id)) && bModels.every((id) => aModels.includes(id));
    if (
      list.length === 2 &&
      b &&
      sameModels &&
      ((ca === "short" && cb === "long") || (ca === "long" && cb === "short"))
    ) {
      const shortWindow = ca === "long" && cb === "short" ? b : a;
      const longWindow = ca === "long" && cb === "short" ? a : b;
      result.push({
        kind: "dual",
        key: `${shortWindow.id}:${longWindow.id}`,
        title: base,
        shortWindow,
        longWindow,
      });
    } else {
      for (const w of list) {
        result.push({ kind: "single", key: w.id, title: w.label || base, window: w });
      }
    }
  }
  return result;
}

const MODEL_FAMILIES: ReadonlyArray<RegExp> = [
  /^(claude|opus|sonnet|haiku|3p)$/,
  /^(gpt|codex|openai|o1|o3|o4|3p)$/,
  /^(gemini|neon|argon|carbon|hydrogen|flash)$/,
];

const MODEL_VARIANTS =
  /^(argon|neon|carbon|hydrogen|flash|opus|sonnet|haiku|spark|mini|nano|pro|ultra)$/;

export function selectPrimaryQuotaForModel(
  windows: ReadonlyArray<ComposerQuotaWindow>,
  activeModel: string | null | undefined,
  fallbackTitle = "",
): PairedQuotaPool | null {
  const model = String(activeModel ?? "")
    .trim()
    .toLowerCase();
  if (!model || windows.length === 0) return null;
  const words = (text: string) => text.split(/[^a-z0-9]+/).filter(Boolean);
  const modelWords = words(model);
  const modelFamilies = MODEL_FAMILIES.filter((family) =>
    modelWords.some((word) => family.test(word)),
  );
  const priorities = new Map<ComposerQuotaWindow, number>();
  for (const window of windows) {
    const assignedModels = quotaModelIds(window);
    if (assignedModels.length > 0) {
      if (assignedModels.includes(model)) priorities.set(window, 4);
      continue;
    }
    const poolWords = words(`${window.label} ${window.id}`.toLowerCase());
    const poolFamilies = MODEL_FAMILIES.filter((family) =>
      poolWords.some((word) => family.test(word)),
    );
    const poolVariants = poolWords.filter((word) => MODEL_VARIANTS.test(word));
    const matchesFamily = poolFamilies.some((family) => modelFamilies.includes(family));
    const matchesVariant = poolVariants.some((word) => modelWords.includes(word));
    if (
      (poolFamilies.length > 0 && !matchesFamily) ||
      (poolVariants.length > 0 && !matchesVariant)
    ) {
      continue;
    }
    priorities.set(window, matchesVariant ? 3 : matchesFamily ? 2 : 1);
  }

  let winners: PairedQuotaPool[] = [];
  let best = 0;
  for (const item of pairUsageWindows(priorities.keys(), {
    forSelectedModel: true,
    fallbackTitle,
  })) {
    const priority = Math.max(
      ...pairedPoolWindows(item).map((window) => priorities.get(window) ?? 0),
    );
    const score = 2 * priority + Number(item.kind === "dual");
    if (score > best) {
      best = score;
      winners = [item];
    } else if (score === best) {
      winners.push(item);
    }
  }
  if (winners.length <= 1) return winners[0] ?? null;
  const firstWinner = winners[0]!;
  const name = baseQuotaWindowName(firstWinner.title, fallbackTitle);
  if (!winners.every((item) => baseQuotaWindowName(item.title, fallbackTitle) === name)) {
    return null;
  }
  return (
    winners.find(
      (item) => item.kind === "single" && classifyQuotaWindow(item.window) === "short",
    ) ??
    winners.find((item) => item.kind === "single" && classifyQuotaWindow(item.window) === "long") ??
    firstWinner
  );
}

export function quotaRingColor(leftPercent: number, isOuter: boolean): string {
  if (leftPercent <= 10) return "var(--plus-ring-danger)";
  if (leftPercent <= 20) return "var(--plus-ring-warning)";
  return isOuter ? "var(--plus-ring-outer)" : "var(--plus-ring-inner)";
}

export function contextRingColor(usedPercent: number): string {
  if (usedPercent >= 90) return "var(--plus-ring-danger)";
  if (usedPercent >= 80) return "var(--plus-ring-warning)";
  return "currentColor";
}

export function formatComposerContextPercent(percent: number | null | undefined): string | null {
  if (percent === null || percent === undefined || !Number.isFinite(percent)) return null;
  const clamped = Math.max(0, Math.min(100, percent));
  return `${clamped > 0 && clamped < 10 ? clamped.toFixed(1) : Math.round(clamped)}%`;
}

export function formatComposerCost(
  cost: { readonly amount: number; readonly currency?: string | null } | null | undefined,
): string | null {
  if (!cost || !Number.isFinite(cost.amount) || cost.amount <= 0) return null;
  const symbol = !cost.currency || cost.currency === "USD" ? "$" : `${cost.currency} `;
  const value = cost.amount < 1 ? cost.amount.toFixed(3) : cost.amount.toFixed(2);
  return `${symbol}${value}`;
}

export function formatCacheHitRate(
  cached: number | null | undefined,
  total: number | null | undefined,
): string | null {
  if (
    cached === null ||
    cached === undefined ||
    total === null ||
    total === undefined ||
    !Number.isFinite(cached) ||
    !Number.isFinite(total) ||
    total <= 0 ||
    cached < 0
  ) {
    return null;
  }
  const pct = Math.max(0, Math.min(100, (cached / total) * 100));
  return `${pct.toFixed(1)}%`;
}

export function formatSpeedValue(
  rate: number | null | undefined,
  locale: string | undefined,
  isLive = false,
): string | null {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return null;
  if (rate <= 0) return "0";
  if (isLive) {
    return rate >= 10
      ? Math.round(rate).toLocaleString(locale)
      : Number(rate.toFixed(1)).toLocaleString(locale);
  }
  return rate.toLocaleString(locale, { maximumSignificantDigits: 3 });
}

/**
 * Parse timestamps that may arrive as ISO strings, epoch numbers, Date, or
 * Effect `DateTime.Utc` objects (whose `epochMilliseconds` holds the epoch).
 */
export function parseTimestampMs(value: unknown): number {
  if (value === null || value === undefined) return Number.NaN;
  if (typeof value === "number") return Number.isFinite(value) ? value : Number.NaN;
  if (typeof value === "string") return Date.parse(value);
  if (typeof value === "object") {
    const obj = value as {
      readonly epochMilliseconds?: unknown;
      readonly epochMillis?: unknown;
      readonly getTime?: () => number;
      readonly toJSON?: () => unknown;
    };
    if (typeof obj.epochMilliseconds === "number" && Number.isFinite(obj.epochMilliseconds)) {
      return obj.epochMilliseconds;
    }
    if (typeof obj.epochMillis === "number" && Number.isFinite(obj.epochMillis)) {
      return obj.epochMillis;
    }
    if (typeof obj.getTime === "function") {
      const ms = obj.getTime();
      if (Number.isFinite(ms)) return ms;
    }
    if (typeof obj.toJSON === "function") {
      const json = obj.toJSON();
      if (typeof json === "string") return Date.parse(json);
      if (typeof json === "number" && Number.isFinite(json)) return json;
    }
  }
  return Number.NaN;
}

function maxTimestampMs(...values: ReadonlyArray<unknown>): number {
  let best = Number.NEGATIVE_INFINITY;
  for (const value of values) {
    if (value === null || value === undefined) continue;
    const ms = parseTimestampMs(value);
    if (Number.isFinite(ms) && ms > best) best = ms;
  }
  return best > Number.NEGATIVE_INFINITY ? best : Number.NaN;
}

function isRunningStatus(status: unknown): boolean {
  if (typeof status !== "string") return false;
  const normalized = status.toLowerCase();
  return (
    normalized === "running" ||
    normalized === "inprogress" ||
    normalized === "in_progress" ||
    normalized === "streaming" ||
    normalized === "pending"
  );
}

/** Lightweight monotonic token estimator for live streaming tok/s across providers. */
export function estimateOutputTokens(text: string): number {
  if (!text) return 0;
  let tokens = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const low = text.charCodeAt(i + 1);
      if (low >= 0xdc00 && low <= 0xdfff) {
        tokens += 1.5;
        i += 1;
        continue;
      }
    }
    if (
      (code >= 0x3000 && code <= 0x30ff) ||
      (code >= 0x3400 && code <= 0x9fff) ||
      (code >= 0xac00 && code <= 0xd7af) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xff01 && code <= 0xff60)
    ) {
      tokens += 0.75;
    } else if (code <= 0x7f) {
      tokens += 0.25;
    } else {
      tokens += 0.6;
    }
  }
  return tokens;
}

export function mergeDurationMs(ranges: Array<readonly [number, number]>): number {
  if (ranges.length === 0) return 0;
  ranges.sort((a, b) => a[0] - b[0]);
  let total = 0;
  const first = ranges[0]!;
  let curStart = first[0];
  let curEnd = first[1];
  for (let i = 1; i < ranges.length; i += 1) {
    const entry = ranges[i]!;
    if (entry[0] <= curEnd) {
      if (entry[1] > curEnd) curEnd = entry[1];
    } else {
      total += curEnd - curStart;
      curStart = entry[0];
      curEnd = entry[1];
    }
  }
  return total + (curEnd - curStart);
}

export interface SpeedTurnItemLike {
  readonly type: string;
  readonly providerTurnId?: string | null | undefined;
  readonly providerThreadId?: string | null | undefined;
  readonly messageId?: string | null | undefined;
  readonly text?: string | null | undefined;
  readonly markdown?: string | null | undefined;
  readonly textOmitted?: boolean | undefined;
  readonly streaming?: boolean | undefined;
  readonly status?: string | null | undefined;
  readonly startedAt?: unknown;
  readonly updatedAt?: unknown;
  readonly completedAt?: unknown;
}

export interface SpeedMessageLike {
  readonly id: string;
  readonly text?: string | null | undefined;
  readonly streaming?: boolean | undefined;
  readonly updatedAt?: unknown;
}

export interface SpeedProviderTurnLike {
  readonly id?: string | null | undefined;
  readonly providerThreadId?: string | null | undefined;
  readonly status?: string | null | undefined;
  readonly promptDropped?: boolean | undefined;
  readonly startedAt?: unknown;
  readonly completedAt?: unknown;
  readonly turnTokenUsage?:
    | {
        readonly usageStatus?: string | null | undefined;
        readonly inputTokens?: number | null | undefined;
        readonly outputTokens?: number | null | undefined;
        readonly cachedInputTokens?: number | null | undefined;
        readonly reasoningTokens?: number | null | undefined;
      }
    | null
    | undefined;
  readonly tokenUsage?:
    | {
        readonly usageStatus?: string | null | undefined;
        readonly inputTokens?: number | null | undefined;
        readonly outputTokens?: number | null | undefined;
        readonly cachedInputTokens?: number | null | undefined;
        readonly reasoningTokens?: number | null | undefined;
      }
    | null
    | undefined;
}

export const SPEED_STAT_INTERVAL_MS = 1000;
const SPEED_PAUSE_GAP_MS = 2500;
export const SPEED_IDLE_THRESHOLD_MS = 1800;
const SPEED_FIRST_FRAME_MS = 250;
// Providers that deliver whole blocks at once (ACP) would otherwise read as
// thousands of tok/s; a burst is charged at least the time this rate needs.
const SPEED_MAX_BURST_TOKENS_PER_SEC = 500;

function burstFloorMs(tokens: number): number {
  return (tokens * 1000) / SPEED_MAX_BURST_TOKENS_PER_SEC;
}

function firstFrameFloorMs(tokens: number): number {
  return Math.max(SPEED_FIRST_FRAME_MS, burstFloorMs(tokens));
}

export interface OutputItemStats {
  readonly totalTokens: number;
  readonly activeMs: number;
  readonly timedMs: number;
  readonly hasReasoningItem: boolean;
  readonly latestUpdatedAt: number;
  readonly anyStreaming: boolean;
  readonly fallbackRate: number | null;
}

export interface LiveTurnOutputSnapshot extends OutputItemStats {
  readonly turnKey: string;
  readonly latestActivityAt: number;
}

export interface SpeedTracker {
  turnKey: string | null;
  measuredActiveMs: number;
  lastTokens: number;
  lastGrowthAt: number;
}

export interface LiveSpeedReading {
  readonly value: number;
  readonly active: boolean;
  readonly idle: boolean;
}

export function createSpeedTracker(): SpeedTracker {
  return { turnKey: null, measuredActiveMs: 0, lastTokens: 0, lastGrowthAt: 0 };
}

export function sameSpeedReading(
  left: LiveSpeedReading | null,
  right: LiveSpeedReading | null,
): boolean {
  if (left === right) return true;
  if (!left || !right) return false;
  return (
    left.idle === right.idle &&
    left.active === right.active &&
    Math.round(left.value * 10) === Math.round(right.value * 10)
  );
}

function collectOutputItemStats(
  turnItems: ReadonlyArray<SpeedTurnItemLike> | null | undefined,
  messages: ReadonlyArray<SpeedMessageLike> | null | undefined,
  matchFn: (item: SpeedTurnItemLike) => boolean,
  minFirstFrameMs = 0,
): OutputItemStats {
  if (!turnItems || turnItems.length === 0) {
    return {
      totalTokens: 0,
      activeMs: 0,
      timedMs: 0,
      hasReasoningItem: false,
      latestUpdatedAt: Number.NaN,
      anyStreaming: false,
      fallbackRate: null,
    };
  }
  const isOutputItem = (item: SpeedTurnItemLike) =>
    (item.type === "assistant_message" ||
      item.type === "reasoning" ||
      item.type === "proposed_plan") &&
    matchFn(item);

  let messagesById: Map<string, SpeedMessageLike> | null = null;
  if (messages && messages.length > 0) {
    let needed: Set<string> | null = null;
    for (const item of turnItems) {
      if (item.messageId && isOutputItem(item)) {
        if (!needed) needed = new Set();
        needed.add(item.messageId);
      }
    }
    if (needed) {
      messagesById = new Map();
      for (const msg of messages) {
        if (needed.has(msg.id)) messagesById.set(msg.id, msg);
      }
    }
  }

  const ranges: Array<readonly [number, number]> = [];
  let totalTokens = 0;
  let latestUpdatedAt = Number.NEGATIVE_INFINITY;
  let anyStreaming = false;
  let hasReasoningItem = false;

  for (const item of turnItems) {
    if (!isOutputItem(item)) continue;
    let text = "";
    let msg: SpeedMessageLike | undefined;
    if (item.type === "proposed_plan") {
      text =
        typeof item.markdown === "string" && item.markdown.length > 0
          ? item.markdown
          : typeof item.text === "string"
            ? item.text
            : "";
    } else {
      msg = item.messageId && messagesById ? messagesById.get(item.messageId) : undefined;
      const itemText = typeof item.text === "string" ? item.text : "";
      const msgText = typeof msg?.text === "string" ? msg.text : "";
      text = item.textOmitted
        ? msgText || itemText
        : msgText.length > itemText.length
          ? msgText
          : itemText;
    }
    if (!text) continue;
    if (item.type === "reasoning") hasReasoningItem = true;
    totalTokens += estimateOutputTokens(text);
    if (item.streaming === true || msg?.streaming === true || isRunningStatus(item.status)) {
      anyStreaming = true;
    }
    const endMs = maxTimestampMs(msg?.updatedAt, item.completedAt, item.updatedAt);
    const startMs = parseTimestampMs(item.startedAt);
    if (Number.isFinite(endMs)) {
      if (endMs > latestUpdatedAt) latestUpdatedAt = endMs;
      if (Number.isFinite(startMs) && endMs >= startMs) {
        ranges.push([startMs, endMs]);
      }
    }
  }

  const timedMs = mergeDurationMs(ranges);
  const activeMs =
    totalTokens > 0 && timedMs <= 0 && minFirstFrameMs > 0 ? minFirstFrameMs : timedMs;
  const fallbackRate =
    totalTokens > 0 && activeMs > 0
      ? (totalTokens * 1000) / Math.max(activeMs, burstFloorMs(totalTokens))
      : null;
  return {
    totalTokens,
    activeMs,
    timedMs,
    hasReasoningItem,
    latestUpdatedAt: latestUpdatedAt > Number.NEGATIVE_INFINITY ? latestUpdatedAt : Number.NaN,
    anyStreaming,
    fallbackRate,
  };
}

export function collectLiveTurnOutput(
  providerTurns: ReadonlyArray<SpeedProviderTurnLike> | null | undefined,
  activeProviderThreadId: string | null | undefined,
  turnItems: ReadonlyArray<SpeedTurnItemLike> | null | undefined,
  messages: ReadonlyArray<SpeedMessageLike> | null | undefined,
): LiveTurnOutputSnapshot | null {
  if (!providerTurns || providerTurns.length === 0) return null;
  let runningTurn: SpeedProviderTurnLike | undefined;
  for (let i = providerTurns.length - 1; i >= 0; i -= 1) {
    const candidate = providerTurns[i];
    if (
      candidate &&
      !candidate.promptDropped &&
      isRunningStatus(candidate.status) &&
      (activeProviderThreadId == null || candidate.providerThreadId === activeProviderThreadId)
    ) {
      runningTurn = candidate;
      break;
    }
  }
  if (!runningTurn) {
    for (let i = providerTurns.length - 1; i >= 0; i -= 1) {
      const candidate = providerTurns[i];
      if (candidate && !candidate.promptDropped && isRunningStatus(candidate.status)) {
        runningTurn = candidate;
        break;
      }
    }
  }
  if (!runningTurn) return null;

  const turnId = runningTurn.id ?? null;
  const turnThreadId = runningTurn.providerThreadId ?? activeProviderThreadId ?? null;
  const hasTurnIdItems =
    Boolean(turnId) && Boolean(turnItems?.some((item) => item.providerTurnId === turnId));
  const matchFn = hasTurnIdItems
    ? (item: SpeedTurnItemLike) => item.providerTurnId === turnId
    : (item: SpeedTurnItemLike) =>
        (item.providerTurnId == null || (turnId !== null && item.providerTurnId === turnId)) &&
        (turnThreadId === null || !item.providerThreadId || item.providerThreadId === turnThreadId);

  let latestActivityAt = Number.NEGATIVE_INFINITY;
  for (const item of turnItems ?? []) {
    if (!matchFn(item)) continue;
    const t = maxTimestampMs(item.completedAt, item.updatedAt, item.startedAt);
    if (Number.isFinite(t) && t > latestActivityAt) latestActivityAt = t;
  }

  const stats = collectOutputItemStats(turnItems, messages, matchFn, SPEED_FIRST_FRAME_MS);
  const startStamp = parseTimestampMs(runningTurn.startedAt);
  return {
    turnKey:
      turnId ||
      `${runningTurn.providerThreadId ?? ""}:${Number.isFinite(startStamp) ? startStamp : ""}`,
    latestActivityAt: latestActivityAt > Number.NEGATIVE_INFINITY ? latestActivityAt : Number.NaN,
    ...stats,
  };
}

/**
 * Cumulative active output speed (tok/s) for a running turn, excluding TTFT
 * and tool waits. Preserves the running average during tool pauses without
 * dropping to 0.
 */
export function updateSpeedTracker(
  tracker: SpeedTracker,
  liveSnapshot: LiveTurnOutputSnapshot | null,
  nowMs: number,
): LiveSpeedReading | null {
  if (!liveSnapshot || liveSnapshot.totalTokens <= 0) {
    tracker.turnKey = null;
    tracker.measuredActiveMs = 0;
    tracker.lastTokens = 0;
    tracker.lastGrowthAt = 0;
    return null;
  }
  const serverTextAt = liveSnapshot.latestUpdatedAt;
  const serverClock =
    Number.isFinite(liveSnapshot.latestActivityAt) &&
    !(liveSnapshot.latestActivityAt <= serverTextAt)
      ? liveSnapshot.latestActivityAt
      : serverTextAt;
  const useWallClock = !(Number.isFinite(serverClock) && Math.abs(nowMs - serverClock) > 60_000);
  const clockNow = useWallClock ? nowMs : serverClock;

  if (tracker.turnKey !== liveSnapshot.turnKey || liveSnapshot.totalTokens < tracker.lastTokens) {
    const stalePaused =
      Number.isFinite(serverTextAt) &&
      clockNow - serverTextAt >= SPEED_IDLE_THRESHOLD_MS &&
      !liveSnapshot.anyStreaming;
    tracker.turnKey = liveSnapshot.turnKey;
    tracker.measuredActiveMs = Math.max(
      firstFrameFloorMs(liveSnapshot.totalTokens),
      liveSnapshot.activeMs || 0,
    );
    tracker.lastTokens = liveSnapshot.totalTokens;
    tracker.lastGrowthAt = stalePaused ? serverTextAt : clockNow;
  } else if (liveSnapshot.totalTokens > tracker.lastTokens) {
    const dt = clockNow - tracker.lastGrowthAt;
    const deltaTokens = liveSnapshot.totalTokens - tracker.lastTokens;
    if (dt > SPEED_PAUSE_GAP_MS) {
      tracker.measuredActiveMs += firstFrameFloorMs(deltaTokens);
    } else {
      tracker.measuredActiveMs += Math.max(Math.max(0, dt), burstFloorMs(deltaTokens));
    }
    tracker.lastTokens = liveSnapshot.totalTokens;
    tracker.lastGrowthAt = clockNow;
  }

  const activeMs = Math.max(
    SPEED_FIRST_FRAME_MS,
    liveSnapshot.timedMs > 0 ? liveSnapshot.timedMs : 0,
    tracker.measuredActiveMs,
  );
  const value = Math.max(0, (tracker.lastTokens * 1000) / activeMs);
  const idle =
    !liveSnapshot.anyStreaming && clockNow - tracker.lastGrowthAt >= SPEED_IDLE_THRESHOLD_MS;
  return { value, active: !idle && value > 0, idle };
}

export function lastTurnOutputRate(
  providerTurns: ReadonlyArray<SpeedProviderTurnLike> | null | undefined,
  activeProviderThreadId: string | null | undefined,
  turnItems: ReadonlyArray<SpeedTurnItemLike> | null | undefined,
  messages: ReadonlyArray<SpeedMessageLike> | null | undefined,
): number | null {
  if (!providerTurns || providerTurns.length === 0) return null;
  let latestRate: number | null = null;
  let completedAt = Number.NEGATIVE_INFINITY;
  let latestFinished: SpeedProviderTurnLike | null = null;
  let latestFinishedAt = Number.NEGATIVE_INFINITY;

  for (const turn of providerTurns) {
    if (
      turn.promptDropped ||
      isRunningStatus(turn.status) ||
      (activeProviderThreadId &&
        turn.providerThreadId &&
        turn.providerThreadId !== activeProviderThreadId)
    ) {
      continue;
    }
    const end = parseTimestampMs(turn.completedAt);
    if (Number.isFinite(end) && end > latestFinishedAt) {
      latestFinished = turn;
      latestFinishedAt = end;
    }
    const start = parseTimestampMs(turn.startedAt);
    const elapsedSeconds =
      Number.isFinite(end) && Number.isFinite(start) ? (end - start) / 1000 : Number.NaN;
    const output = turn.turnTokenUsage;
    if (
      output?.usageStatus !== "complete" ||
      typeof output.outputTokens !== "number" ||
      !Number.isFinite(output.outputTokens) ||
      output.outputTokens < 0 ||
      !Number.isFinite(elapsedSeconds) ||
      elapsedSeconds <= 0
    ) {
      continue;
    }
    if (end > completedAt) {
      const turnFloorSeconds = burstFloorMs(output.outputTokens) / 1000;
      let rate = output.outputTokens / Math.max(elapsedSeconds, turnFloorSeconds);
      if (turn.id && turnItems) {
        const itemStats = collectOutputItemStats(
          turnItems,
          messages,
          (item) => item.providerTurnId === turn.id,
          0,
        );
        if (itemStats.timedMs > 0) {
          const untimedReasoning =
            !itemStats.hasReasoningItem &&
            typeof output.reasoningTokens === "number" &&
            Number.isFinite(output.reasoningTokens) &&
            output.reasoningTokens > 0 &&
            output.outputTokens > output.reasoningTokens
              ? output.reasoningTokens
              : 0;
          const effectiveTokens = output.outputTokens - untimedReasoning;
          if (effectiveTokens > 0) {
            const effectiveMs = Math.max(itemStats.timedMs, burstFloorMs(effectiveTokens));
            rate = (effectiveTokens * 1000) / effectiveMs;
          }
        }
      }
      latestRate = rate;
      completedAt = end;
    }
  }

  if (latestRate !== null) return latestRate;
  if (latestFinished?.id && turnItems) {
    const textStats = collectOutputItemStats(
      turnItems,
      messages,
      (item) => item.providerTurnId === latestFinished.id,
      0,
    );
    if (textStats.fallbackRate !== null) return textStats.fallbackRate;
  }
  return null;
}

export interface CompletedTurnAggregate {
  readonly completedTurns: number;
  readonly ioTurns: number;
  readonly cacheTurns: number;
  readonly ioPartial: boolean;
  readonly cachePartial: boolean;
  readonly totalTokens: number | null;
  readonly cacheInput: number | null;
  readonly cacheRead: number | null;
}

export function aggregateCompletedTurns(
  providerTurns: ReadonlyArray<SpeedProviderTurnLike> | null | undefined,
  activeProviderThreadId: string | null | undefined,
): CompletedTurnAggregate | null {
  if (!providerTurns) return null;
  let completedTurns = 0;
  let ioInput = 0;
  let ioOutput = 0;
  let ioTurns = 0;
  let cacheInput = 0;
  let cacheRead = 0;
  let cacheTurns = 0;

  for (const turn of providerTurns) {
    if (
      activeProviderThreadId &&
      turn.providerThreadId &&
      turn.providerThreadId !== activeProviderThreadId
    ) {
      continue;
    }
    if (turn.promptDropped === true) continue;
    const status = typeof turn.status === "string" ? turn.status.toLowerCase() : "";
    if (status && status !== "completed") continue;
    completedTurns += 1;
    const tu = turn.turnTokenUsage ?? turn.tokenUsage;
    if (!tu || (tu.usageStatus && tu.usageStatus !== "complete")) continue;
    const hasIn =
      typeof tu.inputTokens === "number" && Number.isFinite(tu.inputTokens) && tu.inputTokens >= 0;
    const hasOut =
      typeof tu.outputTokens === "number" &&
      Number.isFinite(tu.outputTokens) &&
      tu.outputTokens >= 0;
    const hasCached =
      typeof tu.cachedInputTokens === "number" &&
      Number.isFinite(tu.cachedInputTokens) &&
      tu.cachedInputTokens >= 0;
    if (hasIn && hasOut) {
      ioInput += tu.inputTokens!;
      ioOutput += tu.outputTokens!;
      ioTurns += 1;
    }
    if (hasIn && hasCached) {
      cacheInput += tu.inputTokens!;
      cacheRead += tu.cachedInputTokens!;
      cacheTurns += 1;
    }
  }

  return {
    completedTurns,
    ioTurns,
    cacheTurns,
    ioPartial: ioTurns > 0 && ioTurns < completedTurns,
    cachePartial: cacheTurns > 0 && cacheTurns < completedTurns,
    totalTokens: ioTurns > 0 ? ioInput + ioOutput : null,
    cacheInput: cacheTurns > 0 ? cacheInput : null,
    cacheRead: cacheTurns > 0 ? cacheRead : null,
  };
}
