// Plus usage data layer (E5 + S3 shared): normalized shapes over the
// upstream usage summary (cost/tokens) and provider usage limits (quota
// windows). Consumers (topbar rings/capsule, workbench) render these only;
// all aggregation lives in aggregate.ts so it stays unit-testable.
import type { EnvironmentId, UsageProviderKind, UsageSummaryInput } from "@t3tools/contracts";
import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import type { MergedUsage, ModelTotals, ProviderTotals } from "@t3tools/shared/usageMerge";

/** Quota window slot the topbar/workbench key on, normalized across providers. */
export type PlusQuotaSlot = "fiveHour" | "sevenDay" | "monthly" | "other";

export interface PlusQuotaWindow {
  /** Upstream window id, e.g. "five_hour", "primary", "3p-weekly". */
  readonly id: string;
  readonly slot: PlusQuotaSlot;
  readonly label: string;
  readonly usedPercent: number;
  readonly remainingPercent: number;
  readonly resetsAt: string | null;
  /** Milliseconds until reset at aggregation time; null when unknown or past. */
  readonly resetsInMs: number | null;
  readonly windowDurationMins: number | null;
  /** Model/provider-scoped windows only block their own models. */
  readonly scoped: boolean;
  readonly modelIds: readonly string[] | null;
}

export interface PlusAccountBadge {
  /** Single uppercase letter for the multi-account corner badge. */
  readonly letter: string;
  /** Stable color key: provider accent color when set, else the driver id. */
  readonly colorKey: string;
  /** Position among accounts of the same driver, for telling duplicates apart. */
  readonly index: number;
}

export interface PlusUsageAccount {
  readonly key: string;
  readonly driver: string;
  readonly displayName: string | null;
  readonly email: string | undefined;
  readonly plan: string | undefined;
  readonly sourceLabel: string | null;
  readonly environments: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly label: string;
  }>;
  readonly badge: PlusAccountBadge | null;
  readonly windows: readonly PlusQuotaWindow[];
  /** Worst unscoped window per slot (highest usedPercent), for rings/capsule. */
  readonly fiveHour: PlusQuotaWindow | null;
  readonly sevenDay: PlusQuotaWindow | null;
  readonly checkedAt: string;
  readonly isStale: boolean;
}

export interface PlusUsageDriverGroup {
  readonly driver: string;
  readonly accounts: readonly PlusUsageAccount[];
  /** Worst account window per slot across the group. */
  readonly fiveHour: PlusQuotaWindow | null;
  readonly sevenDay: PlusQuotaWindow | null;
}

export interface PlusUsageCost {
  readonly costUsd: number;
  /** True unless every priced record was provider-reported. Display as estimate. */
  readonly isEstimate: boolean;
  readonly providerReportedShare: number;
  readonly modelPricedShare: number;
  /** Share of records/tokens with no price; costUsd understates by this much. */
  readonly unpricedShare: number;
  readonly cacheSavingsUsd: number;
  readonly pricingStatus: "fresh" | "cached" | "unavailable" | null;
  readonly totalTokens: number;
  readonly records: number;
  readonly sessions: number;
  readonly providers: readonly ProviderTotals[];
  readonly models: readonly ModelTotals[];
}

export interface PlusUsageDay {
  /** Calendar day (YYYY-MM-DD) in the aggregation time zone. */
  readonly day: string;
  readonly costUsd: number;
  readonly totalTokens: number;
  readonly byProvider: Readonly<
    Partial<Record<UsageProviderKind, { readonly costUsd: number; readonly totalTokens: number }>>
  >;
}

export interface PlusBurnForecast {
  /** Complete days the mean is based on (today's partial day excluded). */
  readonly basedOnDays: number;
  readonly meanDailyCostUsd: number;
  readonly meanDailyTokens: number;
  /** Next-7-days projection interval: mean +/- one standard deviation, x7. */
  readonly projected7dCostUsd: {
    readonly low: number;
    readonly expected: number;
    readonly high: number;
  };
  readonly projected7dTokens: {
    readonly low: number;
    readonly expected: number;
    readonly high: number;
  };
}

export type PlusContextUsage =
  | {
      readonly status: "ready";
      readonly usedTokens: number;
      readonly maxTokens: number | null;
      readonly usedPercent: number | null;
      readonly remainingTokens: number | null;
      readonly updatedAt: string;
    }
  | { readonly status: "unavailable" }
  | { readonly status: "disabled" };

export interface PlusStreamingSample {
  readonly atMs: number;
  readonly outputTokens: number;
}

export interface PlusStreamingInput {
  readonly isStreaming: boolean;
  /** Provider-reported speed when the caller has one. */
  readonly tokensPerSecond?: number | null;
  /** Cumulative output-token samples to derive speed from. */
  readonly samples?: readonly PlusStreamingSample[];
}

export type PlusStreamingUsage =
  | {
      readonly status: "streaming" | "idle";
      readonly tokensPerSecond: number | null;
      readonly source: "reported" | "derived" | "unavailable";
    }
  | { readonly status: "disabled" };

export interface PlusUsageFreshness {
  /** Newest usage-summary readAt across environments; null before any answer. */
  readonly readAt: string | null;
  /** Newest provider-limits checkedAt across accounts. */
  readonly limitsCheckedAt: string | null;
  readonly ageMs: number | null;
  readonly isStale: boolean;
  readonly isPending: boolean;
  readonly isPartial: boolean;
  /** A background rescan is running; shown data is the previous scan. */
  readonly isRefreshing: boolean;
}

export interface PlusUsageSwitches {
  readonly dataLayer: boolean;
  readonly multiAccountBadges: boolean;
  readonly tokPerSecond: boolean;
}

export type PlusUsageStatus = "disabled" | "pending" | "ready" | "partial" | "error";

export interface PlusUsage {
  readonly status: PlusUsageStatus;
  readonly switches: PlusUsageSwitches;
  readonly window: {
    readonly input: UsageSummaryInput;
    readonly days: number;
    readonly timeZone: string;
  };
  readonly accounts: readonly PlusUsageAccount[];
  readonly byDriver: readonly PlusUsageDriverGroup[];
  readonly cost: PlusUsageCost | null;
  /** Exactly `window.days` entries ending today, empty days filled with 0. */
  readonly daily: readonly PlusUsageDay[];
  readonly forecast: PlusBurnForecast | null;
  readonly context: PlusContextUsage;
  readonly streaming: PlusStreamingUsage;
  readonly freshness: PlusUsageFreshness;
  readonly errors: readonly string[];
  /** Escape hatch for workbench detail views; null while disabled/pending. */
  readonly merged: MergedUsage | null;
  /** No-op while the data layer is disabled. */
  readonly refresh: () => Promise<void>;
}

export interface UsePlusUsageOptions {
  /** Timeline length in days. Default 7. */
  readonly days?: number;
  /** IANA zone for day boundaries. Default: the client's local zone. */
  readonly timeZone?: string;
  /** Aggregation instant; injectable for tests. Default: now. */
  readonly now?: number;
  /** Age after which data counts as stale. Default 10 minutes. */
  readonly staleAfterMs?: number;
  readonly selectedEnvironmentIds?: ReadonlySet<EnvironmentId> | null;
  readonly hiddenProviders?: ReadonlySet<UsageProviderKind>;
  /**
   * Active thread's context snapshot, from the caller's thread state
   * (deriveLatestContextWindowSnapshot). The data layer has no thread of
   * its own, so without this the context slot reports "unavailable".
   */
  readonly context?: ContextWindowSnapshot | null;
  /** Streaming state from the caller; omitted reports speed unavailable. */
  readonly streaming?: PlusStreamingInput | null;
}
