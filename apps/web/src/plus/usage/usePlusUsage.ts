// Plus usage data layer hook (E5 + S3): useUsage cost/tokens plus
// collectLimitAccounts quota windows, one normalized shape. Switches read
// primary settings.plus (outside SettingsScopeProvider here). Data layer
// off issues no usage request and returns the empty "disabled" shape.
import { useAtomValue } from "@effect/atom-react";
import { collectLimitAccounts } from "@t3tools/shared/usageLimits";

import { usePrimarySettings } from "../../hooks/useSettings";
import { environmentPresentations } from "../../state/presentation";
import { useUsage } from "../../state/usage";
import { isPlusEnabled } from "../registry";
import {
  buildPlusUsageWindow,
  fillDailyTimeline,
  forecastBurnDown,
  freshnessOf,
  groupAccountsByDriver,
  newestTimestamp,
  normalizeAccounts,
  normalizeContext,
  normalizeStreaming,
  plusUsageDays,
  plusUsageTimeZone,
  summarizeCost,
  PLUS_USAGE_DEFAULT_DAYS,
  PLUS_USAGE_DEFAULT_STALE_MS,
} from "./aggregate";
import type { PlusUsage, PlusUsageCost, UsePlusUsageOptions } from "./types";

const PRICING_RANK = { fresh: 0, cached: 1, unavailable: 2 } as const;

export function usePlusUsage(options: UsePlusUsageOptions = {}): PlusUsage {
  const switches = usePrimarySettings((settings) => ({
    dataLayer: isPlusEnabled(settings.plus, "plus.usage.dataLayer"),
    multiAccountBadges: isPlusEnabled(settings.plus, "plus.usage.multiAccountBadges"),
    tokPerSecond: isPlusEnabled(settings.plus, "plus.usage.tokPerSecond"),
  }));
  const days = Math.max(1, Math.floor(options.days ?? PLUS_USAGE_DEFAULT_DAYS));
  const timeZone = plusUsageTimeZone(options.timeZone);
  // oxlint-disable-next-line react/purity -- Countdowns and staleness sample the clock per render; data pushes drive re-renders.
  const now = options.now ?? Date.now();
  const staleAfterMs = options.staleAfterMs ?? PLUS_USAGE_DEFAULT_STALE_MS;
  const input = buildPlusUsageWindow({ days, timeZone, now });

  const usage = useUsage(input, options.selectedEnvironmentIds ?? null, options.hiddenProviders, {
    enabled: switches.dataLayer,
  });
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);

  const window = { input, days, timeZone };
  if (!switches.dataLayer) {
    return {
      status: "disabled",
      switches,
      window,
      accounts: [],
      byDriver: [],
      cost: null,
      daily: [],
      forecast: null,
      context: { status: "disabled" },
      streaming: { status: "disabled" },
      freshness: {
        readAt: null,
        limitsCheckedAt: null,
        ageMs: null,
        isStale: false,
        isPending: false,
        isPartial: false,
        isRefreshing: false,
      },
      errors: [],
      merged: null,
      refresh: async () => {},
    };
  }

  const accounts = normalizeAccounts(collectLimitAccounts(presentations), {
    now,
    staleAfterMs,
    badges: switches.multiAccountBadges,
  });
  const shown = usage.shown;
  const merged = shown?.merged ?? null;
  const summaries = (shown?.environments ?? usage.selectedEnvironments).flatMap((environment) =>
    environment.summary ? [environment.summary] : [],
  );
  const pricingStatus = summaries.reduce<PlusUsageCost["pricingStatus"]>(
    (worst, summary) =>
      worst === null || PRICING_RANK[summary.pricing.status] > PRICING_RANK[worst]
        ? summary.pricing.status
        : worst,
    null,
  );
  const daily = fillDailyTimeline(merged?.daily ?? [], plusUsageDays(days, timeZone, now));
  const readAt = newestTimestamp(summaries.map((summary) => summary.readAt));
  const { ageMs, isStale } = freshnessOf({ readAt, now, staleAfterMs });
  const errors = usage.selectedEnvironments.flatMap((environment) =>
    environment.error ? [environment.error] : [],
  );
  const status = usage.isPending
    ? "pending"
    : merged === null && errors.length > 0
      ? "error"
      : usage.isPartial
        ? "partial"
        : "ready";

  return {
    status,
    switches,
    window,
    accounts,
    byDriver: groupAccountsByDriver(accounts),
    cost: merged ? summarizeCost(merged, pricingStatus) : null,
    daily,
    // Today is partial; the forecast bases on the complete days before it.
    forecast: forecastBurnDown(daily.slice(0, -1)),
    context: normalizeContext(options.context),
    streaming: switches.tokPerSecond
      ? normalizeStreaming(options.streaming)
      : { status: "disabled" },
    freshness: {
      readAt,
      limitsCheckedAt: newestTimestamp(accounts.map((account) => account.checkedAt)),
      ageMs,
      isStale,
      isPending: usage.isPending,
      isPartial: usage.isPartial,
      isRefreshing: summaries.some((summary) =>
        summary.sources.some((source) => source.refreshing === true),
      ),
    },
    errors,
    merged,
    refresh: () => usage.refresh(),
  };
}
