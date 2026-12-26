// E5 composer bottom-bar quota & live context/tok/s pure logic,
// 1:1 aligned with t3code-enhancer (`usage-rings-ui.mjs`).
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";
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
  if (rate <= 0) return null;
  const formatted = isLive
    ? rate.toLocaleString(locale, { maximumFractionDigits: rate >= 10 ? 0 : 1 })
    : rate.toLocaleString(locale, { maximumSignificantDigits: 3 });
  return "≈ " + formatted;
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
        readonly hasSubagents?: boolean;
        readonly localCommand?: boolean | undefined;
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
        readonly updatedAt?: unknown;
        readonly reasoningOutputTokens?: number | null | undefined;
        readonly usageStatus?: string | null | undefined;
        readonly inputTokens?: number | null | undefined;
        readonly outputTokens?: number | null | undefined;
        readonly cachedInputTokens?: number | null | undefined;
        readonly reasoningTokens?: number | null | undefined;
      }
    | null
    | undefined;
}

export interface LiveSpeedReading {
  readonly value: number;
  readonly active: boolean;
  readonly idle: boolean;
}

export function createSpeedTracker() {
  return {
    turnKey: null as string | null,
    lastAt: null as number | null,
    lastUsage: "",
    tokens: 0,
    ms: 0,
  };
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

const tools = [
  "command_execution",
  "dynamic_tool",
  "file_change",
  "web_search",
  "file_search",
  "subagent",
];
const blocking = new Set([
  ...tools,
  "approval_request",
  "user_input_request",
  "secret_request",
  "compaction",
]);
const model = new Set([...tools, "reasoning", "assistant_message", "proposed_plan", "todo_list"]);

function activeMs(items: readonly SpeedTurnItemLike[], start: number, end: number) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  const starts = items
    .filter((item) => model.has(item.type))
    .map((item) => parseTimestampMs(item.startedAt))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const waits: Array<readonly [number, number]> = [];
  let cursor = 0;
  for (const item of items) {
    if (!blocking.has(item.type)) continue;
    const from = parseTimestampMs(item.startedAt);
    const done = parseTimestampMs(item.completedAt);
    if (!Number.isFinite(from) || from >= end || done <= start) continue;
    // A later model action ends a background wait. Parallel calls in the same 500 ms batch do not.
    if (cursor > 0 && starts[cursor - 1]! > from + 500) cursor = 0;
    while (cursor < starts.length && starts[cursor]! <= from + 500) cursor++;
    const a = Math.max(start, from);
    const b = Math.min(end, Number.isFinite(done) ? done : end, starts[cursor] ?? end);
    if (b > a) waits.push([a, b]);
  }
  return end - start - mergeDurationMs(waits);
}

export function collectLiveTurnOutput(
  turns: readonly SpeedProviderTurnLike[],
  threadId: string | null,
  items: readonly SpeedTurnItemLike[],
) {
  const turn = turns.findLast(
    (t) =>
      !t.promptDropped &&
      isRunningStatus(t.status) &&
      (!threadId || !t.providerThreadId || t.providerThreadId === threadId),
  );
  return turn?.id ? { turn, items: items.filter((item) => item.providerTurnId === turn.id) } : null;
}

export function updateSpeedTracker(
  tracker: ReturnType<typeof createSpeedTracker>,
  snapshot: ReturnType<typeof collectLiveTurnOutput>,
): LiveSpeedReading | null {
  const key = snapshot?.turn.id ?? null;
  if (tracker.turnKey !== key) Object.assign(tracker, createSpeedTracker(), { turnKey: key });
  if (!snapshot) return null;
  const { turn, items } = snapshot;
  const usage = turn.tokenUsage;
  const total = turn.turnTokenUsage;
  if (
    total?.hasSubagents ||
    (total?.usageStatus && total.usageStatus !== "complete") ||
    items.some((item) => item.type === "subagent")
  )
    return null;
  const at = parseTimestampMs(usage?.updatedAt);
  const start = parseTimestampMs(turn.startedAt);
  if (
    !usage ||
    typeof usage.outputTokens !== "number" ||
    !Number.isFinite(usage.outputTokens) ||
    !(at >= start)
  )
    return null;
  const signature = [
    usage.inputTokens,
    usage.cachedInputTokens,
    usage.outputTokens,
    usage.reasoningOutputTokens,
  ].join("|");
  if (signature !== tracker.lastUsage && (tracker.lastAt === null || at > tracker.lastAt)) {
    // When subscribing mid-turn the first observed report can only establish a baseline.
    const from =
      tracker.lastAt ??
      (items.some((item) => blocking.has(item.type) && parseTimestampMs(item.completedAt) < at)
        ? null
        : start);
    if (from !== null && usage.outputTokens > 0) {
      const ms = activeMs(items, from, at);
      if (ms >= 300) {
        tracker.ms += ms;
        tracker.tokens += usage.outputTokens;
      }
    }
    tracker.lastAt = at;
    tracker.lastUsage = signature;
  }
  if (tracker.ms < 1000) return null;
  const active = items.some(
    (item) => (item.type === "assistant_message" || item.type === "reasoning") && item.streaming,
  );
  return { value: (tracker.tokens * 1000) / tracker.ms, active, idle: !active };
}

export function lastTurnOutputRate(
  turns: readonly SpeedProviderTurnLike[] | null | undefined,
  threadId: string | null | undefined,
  items: readonly SpeedTurnItemLike[] | null | undefined,
): number | null {
  if (!turns || !items) return null;
  let latest: SpeedProviderTurnLike | undefined;
  let end = -Infinity;
  for (const turn of turns) {
    if (
      turn.promptDropped ||
      (threadId && turn.providerThreadId && turn.providerThreadId !== threadId)
    )
      continue;
    if (isRunningStatus(turn.status)) return null;
    const at = parseTimestampMs(turn.completedAt);
    if (at > end) {
      latest = turn;
      end = at;
    }
  }
  const usage = latest?.turnTokenUsage;
  if (
    !latest?.id ||
    usage?.usageStatus !== "complete" ||
    usage.hasSubagents ||
    typeof usage.outputTokens !== "number"
  )
    return null;
  // The server reports main-agent output separately from otherUsage.
  if (usage.localCommand) return null;
  const tokens = usage.outputTokens;
  const matching = items.filter((item) => item.providerTurnId === latest.id);
  if (!matching.length || matching.some((item) => item.type === "subagent")) return null;
  const ms = activeMs(matching, parseTimestampMs(latest.startedAt), end);
  return Number.isFinite(tokens) && tokens > 0 && ms >= 1000 ? (tokens * 1000) / ms : null;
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
