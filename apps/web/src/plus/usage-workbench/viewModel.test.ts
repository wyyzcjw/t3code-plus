import { describe, expect, it } from "vite-plus/test";

import type { PlusUsage, PlusUsageAccount, PlusUsageCost } from "../usage/types";
import {
  accountLimitRows,
  badgeColor,
  costLabel,
  costSourceShares,
  dailyBars,
  modelCostRows,
  ringSeverity,
  showAccountComparison,
  tokenCategories,
  workbenchState,
} from "./viewModel";

const cost = (overrides: Partial<PlusUsageCost> = {}): PlusUsageCost => ({
  costUsd: 12.5,
  isEstimate: true,
  providerReportedShare: 0.2,
  modelPricedShare: 0.7,
  unpricedShare: 0.1,
  cacheSavingsUsd: 0,
  pricingStatus: "fresh",
  totalTokens: 1000,
  records: 10,
  sessions: 2,
  providers: [],
  models: [],
  ...overrides,
});

const usage = (overrides: Partial<PlusUsage> = {}): PlusUsage => ({
  status: "ready",
  switches: { dataLayer: true, multiAccountBadges: true, tokPerSecond: true },
  window: { input: {} as PlusUsage["window"]["input"], days: 7, timeZone: "Asia/Shanghai" },
  accounts: [],
  byDriver: [],
  cost: cost(),
  daily: [],
  forecast: null,
  context: { status: "unavailable" },
  streaming: { status: "idle", tokensPerSecond: null, source: "unavailable" },
  freshness: {
    readAt: "2026-12-20T00:00:00.000Z",
    limitsCheckedAt: null,
    ageMs: 0,
    isStale: false,
    isPending: false,
    isPartial: false,
    isRefreshing: false,
  },
  errors: [],
  merged: null,
  refresh: async () => {},
  ...overrides,
});

const account = (key: string): PlusUsageAccount => ({
  key,
  driver: "codex",
  displayName: key,
  email: undefined,
  plan: undefined,
  sourceLabel: null,
  environments: [],
  badge: { letter: "A", colorKey: "codex", index: 0 },
  windows: [],
  fiveHour: null,
  sevenDay: null,
  checkedAt: "2026-12-20T00:00:00.000Z",
  isStale: false,
});

describe("workbenchState", () => {
  it("explains disabled switches before any data state", () => {
    expect(workbenchState(false, usage())).toBe("disabled-workbench");
    expect(workbenchState(true, usage({ status: "disabled" }))).toBe("disabled-data-layer");
    expect(workbenchState(true, usage({ status: "pending" }))).toBe("pending");
    expect(workbenchState(true, usage({ status: "error" }))).toBe("error");
    expect(workbenchState(true, usage({ cost: null }))).toBe("empty");
    expect(workbenchState(true, usage())).toBe("ready");
  });
});

describe("cost labelling", () => {
  it("only provider-reported cost is shown without an estimate label", () => {
    expect(costLabel(cost({ isEstimate: false, unpricedShare: 0 }))).toBe("reported");
    expect(costLabel(cost({ unpricedShare: 0 }))).toBe("estimate");
    expect(costLabel(cost())).toBe("estimate-unpriced");
  });

  it("orders non-zero source shares largest first", () => {
    expect(costSourceShares(cost()).map((entry) => entry.kind)).toEqual([
      "modelPriced",
      "providerReported",
      "unpriced",
    ]);
    expect(costSourceShares(cost({ unpricedShare: 0 }))).toHaveLength(2);
  });

  it("maps fully unpriced models to null cost, never zero", () => {
    const rows = modelCostRows(
      cost({
        models: [
          {
            model: "priced",
            provider: "codex",
            costUsd: 3,
            totalTokens: 10,
            tokens: {
              uncachedInputTokens: 10,
              cachedInputTokens: 0,
              cacheCreationTokens: 0,
              outputTokens: 0,
              reasoningTokens: 0,
            },
            records: 2,
            unpricedRecords: 1,
            unpricedTokens: 5,
            costShare: 0.5,
            tokenShare: 0.5,
          },
          {
            model: "unknown",
            provider: "codex",
            costUsd: 0,
            totalTokens: 10,
            tokens: {
              uncachedInputTokens: 10,
              cachedInputTokens: 0,
              cacheCreationTokens: 0,
              outputTokens: 0,
              reasoningTokens: 0,
            },
            records: 2,
            unpricedRecords: 2,
            unpricedTokens: 10,
            costShare: 0,
            tokenShare: 0.5,
          },
        ],
      }),
    );
    expect(rows[0]).toMatchObject({ costUsd: 3, partiallyUnpriced: true });
    expect(rows[1]).toMatchObject({ costUsd: null, partiallyUnpriced: false });
  });
});

describe("dailyBars", () => {
  it("keeps zero days as zero-height slots and marks today", () => {
    const bars = dailyBars([
      { day: "2026-12-18", costUsd: 0, totalTokens: 0, byProvider: {} },
      { day: "2026-12-19", costUsd: 1, totalTokens: 50, byProvider: {} },
      { day: "2026-12-20", costUsd: 2, totalTokens: 100, byProvider: {} },
    ]);
    expect(bars.map((bar) => bar.heightRatio)).toEqual([0, 0.5, 1]);
    expect(bars.map((bar) => bar.isToday)).toEqual([false, false, true]);
  });
});

describe("tokenCategories", () => {
  it("drops empty categories and shares against the total", () => {
    const categories = tokenCategories({
      uncachedInputTokens: 60,
      cachedInputTokens: 0,
      cacheCreationTokens: 0,
      outputTokens: 40,
      reasoningTokens: 10,
      totalTokens: 100,
    } as Parameters<typeof tokenCategories>[0]);
    expect(categories.map((entry) => entry.kind)).toEqual(["uncachedInput", "output", "reasoning"]);
    expect(categories[0]?.share).toBeCloseTo(0.6);
    expect(tokenCategories(null)).toEqual([]);
  });
});

describe("accounts and rings", () => {
  it("hides comparison UI for a single account", () => {
    expect(showAccountComparison(usage({ accounts: [account("a")] }))).toBe(false);
    expect(showAccountComparison(usage({ accounts: [account("a"), account("b")] }))).toBe(true);
    expect(accountLimitRows(usage({ accounts: [account("a")] }))).toHaveLength(1);
  });

  it("resolves badge colors from accent values and driver ids", () => {
    expect(badgeColor("#123456")).toBe("#123456");
    expect(badgeColor("claudeAgent")).toBe("#d97757");
    expect(badgeColor("nope")).toBe("var(--plus-color-accent)");
  });

  it("escalates ring severity at 75 and 90 percent", () => {
    expect(ringSeverity(74)).toBe("ok");
    expect(ringSeverity(75)).toBe("warn");
    expect(ringSeverity(90)).toBe("danger");
  });
});
