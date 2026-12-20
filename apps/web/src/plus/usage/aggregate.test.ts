import { describe, expect, it } from "vite-plus/test";

import type { LimitAccount } from "@t3tools/shared/usageLimits";
import type { DailyTotals } from "@t3tools/shared/usageMerge";

import {
  buildPlusUsageWindow,
  dayInTimeZone,
  deriveTokensPerSecond,
  fillDailyTimeline,
  forecastBurnDown,
  freshnessOf,
  normalizeAccounts,
  normalizeQuotaWindow,
  normalizeStreaming,
  plusUsageDays,
  quotaSlot,
  worstWindow,
} from "./aggregate";

const NOW = Date.parse("2026-12-20T16:30:00.000Z"); // 2026-12-21 00:30 Asia/Shanghai

describe("plus usage window", () => {
  it("uses Asia/Shanghai day boundaries", () => {
    expect(dayInTimeZone(NOW, "Asia/Shanghai")).toBe("2026-12-21");
    expect(dayInTimeZone(NOW, "UTC")).toBe("2026-12-20");
    expect(plusUsageDays(7, "Asia/Shanghai", NOW)).toEqual([
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
      "2026-12-21",
    ]);
    const window = buildPlusUsageWindow({ days: 7, timeZone: "Asia/Shanghai", now: NOW });
    expect(window.sinceDay).toBe("2026-12-15");
    expect(window.untilDay).toBe("2026-12-21");
    expect(window.timeZone).toBe("Asia/Shanghai");
    expect(window.resolution).toBe("day");
  });
});

describe("quota window normalization", () => {
  it("maps provider window shapes onto fiveHour/sevenDay slots", () => {
    expect(quotaSlot({ id: "five_hour", kind: "session", windowDurationMins: 300 })).toBe(
      "fiveHour",
    );
    expect(quotaSlot({ id: "primary", kind: "session", windowDurationMins: 300 })).toBe("fiveHour");
    expect(quotaSlot({ id: "secondary", kind: "weekly", windowDurationMins: 10_080 })).toBe(
      "sevenDay",
    );
    expect(quotaSlot({ id: "3p-weekly", kind: "weekly" })).toBe("sevenDay");
    expect(quotaSlot({ id: "seven_day_opus", kind: "weekly" })).toBe("sevenDay");
    expect(quotaSlot({ id: "monthly_spend", kind: "monthly" })).toBe("monthly");
    expect(quotaSlot({ id: "totalPercentUsed", kind: "other" })).toBe("other");
  });

  it("clamps percent, derives remaining and reset countdown", () => {
    const window = normalizeQuotaWindow(
      {
        id: "five_hour",
        kind: "session",
        label: "Session",
        usedPercent: 42,
        resetsAt: "2026-12-20T18:30:00.000Z",
        windowDurationMins: 300,
      },
      NOW,
    );
    expect(window.slot).toBe("fiveHour");
    expect(window.remainingPercent).toBe(58);
    expect(window.resetsInMs).toBe(2 * 60 * 60_000);
    expect(window.scoped).toBe(false);

    const past = normalizeQuotaWindow(
      {
        id: "x",
        kind: "other",
        label: "X",
        usedPercent: 140,
        resetsAt: "2026-12-20T00:00:00.000Z",
      },
      NOW,
    );
    expect(past.usedPercent).toBe(100);
    expect(past.resetsInMs).toBeNull();
  });

  it("worst window skips model-scoped windows", () => {
    const windows = [
      normalizeQuotaWindow(
        { id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: 30 },
        NOW,
      ),
      normalizeQuotaWindow(
        { id: "seven_day_opus", kind: "weekly", label: "Opus", usedPercent: 95 },
        NOW,
      ),
    ];
    expect(windows[1]?.scoped).toBe(true);
    expect(worstWindow(windows, "sevenDay")?.id).toBe("seven_day");
    expect(worstWindow(windows, "fiveHour")).toBeNull();
  });
});

function account(overrides: Partial<LimitAccount>): LimitAccount {
  return {
    key: "env:claude",
    driver: "claudeAgent" as LimitAccount["driver"],
    displayName: null,
    email: "a@example.com",
    plan: undefined,
    accentColor: undefined,
    environments: [],
    sourceLabel: null,
    redeem: null,
    limits: {
      checkedAt: "2026-12-20T16:25:00.000Z",
      windows: [
        { id: "five_hour", kind: "session", label: "Session", usedPercent: 10 },
        { id: "seven_day", kind: "weekly", label: "Weekly", usedPercent: 20 },
      ],
    },
    ...overrides,
  };
}

describe("account normalization", () => {
  it("assigns badge letter/color/index and slot windows", () => {
    const accounts = normalizeAccounts(
      [account({}), account({ key: "env:claude-2", email: "b@example.com", accentColor: "#f00" })],
      { now: NOW, staleAfterMs: 600_000, badges: true },
    );
    expect(accounts[0]?.badge).toEqual({ letter: "A", colorKey: "claudeAgent", index: 0 });
    expect(accounts[1]?.badge).toEqual({ letter: "B", colorKey: "#f00", index: 1 });
    expect(accounts[0]?.fiveHour?.usedPercent).toBe(10);
    expect(accounts[0]?.sevenDay?.usedPercent).toBe(20);
    expect(accounts[0]?.isStale).toBe(false);
  });

  it("badges off yields null badge but keeps accounts; old checks are stale", () => {
    const accounts = normalizeAccounts(
      [
        account({
          limits: { checkedAt: "2026-12-20T10:00:00.000Z", windows: [] },
        }),
      ],
      { now: NOW, staleAfterMs: 600_000, badges: false },
    );
    expect(accounts[0]?.badge).toBeNull();
    expect(accounts[0]?.isStale).toBe(true);
    expect(accounts[0]?.fiveHour).toBeNull();
  });
});

describe("daily timeline", () => {
  it("fills empty days with zeros", () => {
    const daily: DailyTotals[] = [
      {
        day: "2026-12-20",
        costUsd: 3.5,
        totalTokens: 1000,
        byProvider: new Map([["claude", { costUsd: 3.5, totalTokens: 1000 }]]),
      },
    ];
    const filled = fillDailyTimeline(daily, plusUsageDays(7, "Asia/Shanghai", NOW));
    expect(filled).toHaveLength(7);
    expect(filled[0]).toEqual({ day: "2026-12-15", costUsd: 0, totalTokens: 0, byProvider: {} });
    expect(filled[5]?.costUsd).toBe(3.5);
    expect(filled[5]?.byProvider.claude?.totalTokens).toBe(1000);
    expect(filled[6]?.day).toBe("2026-12-21");
  });
});

describe("burn forecast", () => {
  it("projects the next 7 days from the complete-day mean with an interval", () => {
    const forecast = forecastBurnDown([
      { costUsd: 10, totalTokens: 100 },
      { costUsd: 20, totalTokens: 200 },
      { costUsd: 30, totalTokens: 300 },
    ]);
    expect(forecast?.basedOnDays).toBe(3);
    expect(forecast?.meanDailyCostUsd).toBe(20);
    expect(forecast?.projected7dCostUsd.expected).toBe(140);
    expect(forecast?.projected7dCostUsd.low).toBeLessThan(140);
    expect(forecast?.projected7dCostUsd.high).toBeGreaterThan(140);
    expect(forecast?.projected7dTokens.expected).toBe(1400);
  });

  it("is null without a complete day and never projects negative", () => {
    expect(forecastBurnDown([])).toBeNull();
    const forecast = forecastBurnDown([
      { costUsd: 0, totalTokens: 0 },
      { costUsd: 100, totalTokens: 10 },
    ]);
    expect(forecast?.projected7dCostUsd.low).toBe(0);
  });
});

describe("freshness", () => {
  it("marks missing or old readAt as stale", () => {
    expect(freshnessOf({ readAt: null, now: NOW, staleAfterMs: 600_000 })).toEqual({
      ageMs: null,
      isStale: true,
    });
    expect(
      freshnessOf({ readAt: "2026-12-20T16:25:00.000Z", now: NOW, staleAfterMs: 600_000 }),
    ).toEqual({ ageMs: 300_000, isStale: false });
    expect(
      freshnessOf({ readAt: "2026-12-20T16:00:00.000Z", now: NOW, staleAfterMs: 600_000 }).isStale,
    ).toBe(true);
  });
});

describe("streaming tok/s", () => {
  it("derives speed from cumulative samples", () => {
    expect(
      deriveTokensPerSecond([
        { atMs: 1000, outputTokens: 50 },
        { atMs: 3000, outputTokens: 250 },
      ]),
    ).toBe(100);
    expect(deriveTokensPerSecond([{ atMs: 1000, outputTokens: 50 }])).toBeNull();
    expect(
      deriveTokensPerSecond([
        { atMs: 1000, outputTokens: 50 },
        { atMs: 1000, outputTokens: 60 },
      ]),
    ).toBeNull();
  });

  it("prefers reported speed and labels the source", () => {
    expect(normalizeStreaming({ isStreaming: true, tokensPerSecond: 42 })).toEqual({
      status: "streaming",
      tokensPerSecond: 42,
      source: "reported",
    });
    expect(
      normalizeStreaming({
        isStreaming: true,
        samples: [
          { atMs: 0, outputTokens: 0 },
          { atMs: 2000, outputTokens: 100 },
        ],
      }),
    ).toEqual({ status: "streaming", tokensPerSecond: 50, source: "derived" });
    expect(normalizeStreaming(null)).toEqual({
      status: "idle",
      tokensPerSecond: null,
      source: "unavailable",
    });
  });
});
