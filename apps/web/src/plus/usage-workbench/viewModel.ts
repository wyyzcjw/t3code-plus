// S3 usage workbench display mapping: pure functions over the Plus usage
// data layer (plus/usage). Information architecture follows stardust's usage
// workbench (cost / tokens / limits tabs); implementation and visuals are
// rewritten on Plus tokens. No data is recomputed here beyond presentation.
import { isModelCostUnknown, type MergedUsage } from "@t3tools/shared/usageMerge";

import { PROVIDER_PRESENTATION } from "../../components/usage/usageProviders";
import type {
  PlusQuotaWindow,
  PlusUsage,
  PlusUsageAccount,
  PlusUsageCost,
  PlusUsageDay,
} from "../usage/types";

/** Shown where a figure is unknown (e.g. unpriced model); never $0. */
export const UNPRICED_PLACEHOLDER = String.fromCharCode(0x2014);

export type WorkbenchTab = "cost" | "tokens" | "limits";

/** Page-level state: disabled explains itself instead of rendering data. */
export type WorkbenchState =
  | "disabled-workbench"
  | "disabled-data-layer"
  | "pending"
  | "error"
  | "empty"
  | "ready";

export function workbenchState(workbenchOn: boolean, usage: PlusUsage): WorkbenchState {
  if (!workbenchOn) return "disabled-workbench";
  if (usage.status === "disabled") return "disabled-data-layer";
  if (usage.status === "pending") return "pending";
  if (usage.status === "error") return "error";
  if (usage.cost === null && usage.accounts.length === 0) return "empty";
  return "ready";
}

/**
 * How the headline cost must be labelled. Provider-reported cost is shown
 * plainly; anything priced from model rates (or partly unpriced) is an
 * estimate and must say so, with the unpriced share called out separately.
 */
export type CostLabel = "reported" | "estimate" | "estimate-unpriced";

export function costLabel(cost: PlusUsageCost): CostLabel {
  if (!cost.isEstimate) return "reported";
  return cost.unpricedShare > 0 ? "estimate-unpriced" : "estimate";
}

export interface CostSourceShare {
  readonly kind: "providerReported" | "modelPriced" | "unpriced";
  readonly share: number;
}

/** Non-zero cost sources, largest first, for the provenance breakdown. */
export function costSourceShares(cost: PlusUsageCost): readonly CostSourceShare[] {
  const shares: CostSourceShare[] = [
    { kind: "providerReported", share: cost.providerReportedShare },
    { kind: "modelPriced", share: cost.modelPricedShare },
    { kind: "unpriced", share: cost.unpricedShare },
  ];
  return shares.filter((entry) => entry.share > 0).toSorted((a, b) => b.share - a.share);
}

export interface ModelCostRow {
  readonly model: string;
  readonly provider: string;
  /** Null when no record has a price: render "—", never $0. */
  readonly costUsd: number | null;
  readonly totalTokens: number;
  readonly costShare: number;
  readonly partiallyUnpriced: boolean;
}

export function modelCostRows(cost: PlusUsageCost): readonly ModelCostRow[] {
  return cost.models.map((model) => ({
    model: model.model,
    provider: model.provider,
    costUsd: isModelCostUnknown(model) ? null : model.costUsd,
    totalTokens: model.totalTokens,
    costShare: model.costShare,
    partiallyUnpriced: model.unpricedRecords > 0 && !isModelCostUnknown(model),
  }));
}

export interface TokenCategory {
  readonly kind: "uncachedInput" | "cachedInput" | "cacheCreation" | "output" | "reasoning";
  readonly tokens: number;
  readonly share: number;
}

/** Token split from the merged summary; reasoning is part of output upstream. */
export function tokenCategories(merged: MergedUsage | null): readonly TokenCategory[] {
  if (merged === null) return [];
  const entries: ReadonlyArray<readonly [TokenCategory["kind"], number]> = [
    ["uncachedInput", merged.uncachedInputTokens],
    ["cachedInput", merged.cachedInputTokens],
    ["cacheCreation", merged.cacheCreationTokens],
    ["output", merged.outputTokens],
    ["reasoning", merged.reasoningTokens],
  ];
  const total = merged.totalTokens;
  return entries
    .filter(([, tokens]) => tokens > 0)
    .map(([kind, tokens]) => ({ kind, tokens, share: total > 0 ? tokens / total : 0 }));
}

export interface DailyBar {
  readonly day: string;
  readonly totalTokens: number;
  readonly costUsd: number;
  /** 0..1 of the peak day; empty days stay 0 so the axis keeps its slot. */
  readonly heightRatio: number;
  readonly isToday: boolean;
}

/** Daily already arrives zero-filled from the data layer; only scale it. */
export function dailyBars(daily: readonly PlusUsageDay[]): readonly DailyBar[] {
  const peak = daily.reduce((max, day) => Math.max(max, day.totalTokens), 0);
  return daily.map((day, index) => ({
    day: day.day,
    totalTokens: day.totalTokens,
    costUsd: day.costUsd,
    heightRatio: peak > 0 ? day.totalTokens / peak : 0,
    isToday: index === daily.length - 1,
  }));
}

/**
 * Badge color for an account: the data layer's colorKey is either a provider
 * accent color or a driver id. Same resolution E5 corner badges must use, so
 * workbench and topbar stay same-color same-letter.
 */
export function badgeColor(colorKey: string): string {
  if (/^(#|rgb|hsl|oklch|var\()/.test(colorKey)) return colorKey;
  const presentation = Object.values(PROVIDER_PRESENTATION).find(
    (entry) => entry.driverKind === colorKey,
  );
  return presentation?.color ?? "var(--plus-color-accent)";
}

export interface AccountLimitRow {
  readonly account: PlusUsageAccount;
  readonly fiveHour: PlusQuotaWindow | null;
  readonly sevenDay: PlusQuotaWindow | null;
  /** Scoped/other windows beyond the two ring slots. */
  readonly extraWindows: readonly PlusQuotaWindow[];
}

export function accountLimitRows(usage: PlusUsage): readonly AccountLimitRow[] {
  return usage.accounts.map((account) => ({
    account,
    fiveHour: account.fiveHour,
    sevenDay: account.sevenDay,
    extraWindows: account.windows.filter(
      (window) => window !== account.fiveHour && window !== account.sevenDay,
    ),
  }));
}

/** Comparison UI only makes sense with more than one account. */
export function showAccountComparison(usage: PlusUsage): boolean {
  return usage.accounts.length > 1;
}

/** Ring severity from used percent; shared drawing rule with E5 rings. */
export function ringSeverity(usedPercent: number): "ok" | "warn" | "danger" {
  if (usedPercent >= 90) return "danger";
  if (usedPercent >= 75) return "warn";
  return "ok";
}

export interface FreshnessView {
  readonly readAt: string | null;
  readonly limitsCheckedAt: string | null;
  readonly isStale: boolean;
  readonly isPartial: boolean;
  readonly isRefreshing: boolean;
  readonly hasErrors: boolean;
}

export function freshnessView(usage: PlusUsage): FreshnessView {
  return {
    readAt: usage.freshness.readAt,
    limitsCheckedAt: usage.freshness.limitsCheckedAt,
    isStale: usage.freshness.isStale,
    isPartial: usage.freshness.isPartial,
    isRefreshing: usage.freshness.isRefreshing,
    hasErrors: usage.errors.length > 0,
  };
}
