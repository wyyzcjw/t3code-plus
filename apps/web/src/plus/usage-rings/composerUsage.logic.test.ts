import { describe, expect, it } from "vite-plus/test";
import type { ServerProviderUsageWindow } from "@t3tools/contracts";

import {
  aggregateCompletedTurns,
  createSpeedTracker,
  estimateOutputTokens,
  formatCacheHitRate,
  formatComposerContextPercent,
  formatComposerCost,
  formatSpeedValue,
  lastTurnOutputRate,
  mergeDurationMs,
  pairUsageWindows,
  parseTimestampMs,
  selectPrimaryQuotaForModel,
  updateSpeedTracker,
} from "./composerUsage.logic";

function win(overrides: Partial<ServerProviderUsageWindow>): ServerProviderUsageWindow {
  return {
    id: "w1",
    kind: "session",
    label: "Session (5h)",
    usedPercent: 30,
    windowDurationMins: 300,
    ...overrides,
  };
}

describe("composerUsage.logic", () => {
  it("pairs 5h and 7d windows of the same pool into one dual ring", () => {
    const shortW = win({ id: "claude-5h", label: "Claude · 5h", windowDurationMins: 300 });
    const longW = win({
      id: "claude-7d",
      kind: "weekly",
      label: "Claude · 7d",
      windowDurationMins: 10080,
    });
    const paired = pairUsageWindows([longW, shortW]);
    expect(paired).toHaveLength(1);
    expect(paired[0]?.kind).toBe("dual");
    if (paired[0]?.kind === "dual") {
      expect(paired[0].title).toBe("Claude");
      expect(paired[0].shortWindow.id).toBe("claude-5h");
      expect(paired[0].longWindow.id).toBe("claude-7d");
    }
  });

  it("selects the quota pool matching the active model", () => {
    const gemini5h = win({
      id: "gem-5h",
      label: "Gemini Neon · 5h",
      windowDurationMins: 300,
    });
    const gemini7d = win({
      id: "gem-7d",
      kind: "weekly",
      label: "Gemini Neon · 7d",
      windowDurationMins: 10080,
    });
    const claude5h = win({
      id: "cla-5h",
      label: "Claude Sonnet · 5h",
      windowDurationMins: 300,
    });
    const picked = selectPrimaryQuotaForModel([claude5h, gemini5h, gemini7d], "gemini-4-neon");
    expect(picked?.kind).toBe("dual");
    expect(picked?.title).toBe("Gemini Neon");
  });

  it("merges overlapping active output ranges and estimates CJK/ASCII tokens", () => {
    expect(
      mergeDurationMs([
        [100, 400],
        [300, 700],
        [900, 1000],
      ]),
    ).toBe(700);
    expect(estimateOutputTokens("hello world!")).toBeCloseTo(3, 5);
    expect(estimateOutputTokens("你好世界")).toBeCloseTo(3, 5);
  });

  it("parses DateTime.Utc-like epochMilliseconds objects and ISO strings", () => {
    expect(parseTimestampMs({ epochMilliseconds: 1_700_000_000_000 })).toBe(1_700_000_000_000);
    expect(parseTimestampMs("2026-12-21T00:00:00.000Z")).toBe(
      Date.parse("2026-12-21T00:00:00.000Z"),
    );
  });

  it("computes active output speed excluding tool waits and completed turn rate", () => {
    const tracker = createSpeedTracker();
    const first = updateSpeedTracker(
      tracker,
      {
        turnKey: "turn-1",
        totalTokens: 50,
        activeMs: 1000,
        timedMs: 1000,
        hasReasoningItem: false,
        latestUpdatedAt: 10_000,
        latestActivityAt: 10_000,
        anyStreaming: true,
        fallbackRate: 50,
      },
      10_000,
    );
    expect(first?.value).toBeCloseTo(50, 1);
    expect(first?.idle).toBe(false);

    // 5s tool wait then more tokens should not drag the average down by 5s.
    const resumed = updateSpeedTracker(
      tracker,
      {
        turnKey: "turn-1",
        totalTokens: 75,
        activeMs: 1250,
        timedMs: 1250,
        hasReasoningItem: false,
        latestUpdatedAt: 15_000,
        latestActivityAt: 15_000,
        anyStreaming: true,
        fallbackRate: 60,
      },
      15_000,
    );
    expect(resumed?.value).toBeCloseTo(60, 1);

    const completed = lastTurnOutputRate(
      [
        {
          id: "t1",
          status: "completed",
          startedAt: 0,
          completedAt: 10_000,
          turnTokenUsage: { usageStatus: "complete", outputTokens: 207 },
        },
      ],
      null,
      [
        {
          type: "assistant_message",
          providerTurnId: "t1",
          text: "hello",
          startedAt: 2_000,
          completedAt: 7_000,
        },
      ],
      [],
    );
    expect(completed).toBeCloseTo(41.4, 2);
  });

  it("formats context percent, speed, cost, cache rate, and completed turn totals", () => {
    expect(formatComposerContextPercent(3.54)).toBe("3.5%");
    expect(formatComposerContextPercent(41.2)).toBe("41%");
    expect(formatSpeedValue(41.42, "en-US", false)).toBe("41.4");
    expect(formatSpeedValue(41.42, "en-US", true)).toBe("41");
    expect(formatComposerCost({ amount: 0.042, currency: "USD" })).toBe("$0.042");
    expect(formatCacheHitRate(800, 1000)).toBe("80.0%");

    const agg = aggregateCompletedTurns(
      [
        {
          status: "completed",
          turnTokenUsage: {
            usageStatus: "complete",
            inputTokens: 1000,
            outputTokens: 200,
            cachedInputTokens: 600,
          },
        },
        {
          status: "completed",
          turnTokenUsage: {
            usageStatus: "complete",
            inputTokens: 500,
            outputTokens: 100,
            cachedInputTokens: 300,
          },
        },
      ],
      null,
    );
    expect(agg?.totalTokens).toBe(1800);
    expect(agg?.cacheInput).toBe(1500);
    expect(agg?.cacheRead).toBe(900);
  });

  it("preserves smooth 50ms streaming speed while capping block bursts live and after completion", () => {
    const smooth = createSpeedTracker();
    let reading = null;
    for (let i = 1; i <= 20; i += 1) {
      const now = 10_000 + i * 50;
      reading = updateSpeedTracker(
        smooth,
        {
          turnKey: "turn-smooth",
          totalTokens: i * 4,
          activeMs: i * 50,
          timedMs: i * 50,
          hasReasoningItem: false,
          latestUpdatedAt: now,
          latestActivityAt: now,
          anyStreaming: true,
          fallbackRate: 80,
        },
        now,
      );
    }
    expect(reading?.value).toBeGreaterThan(60);
    expect(reading?.value).toBeLessThanOrEqual(85);

    const burst = createSpeedTracker();
    const burstFirst = updateSpeedTracker(
      burst,
      {
        turnKey: "turn-burst",
        totalTokens: 10,
        activeMs: 250,
        timedMs: 0,
        hasReasoningItem: false,
        latestUpdatedAt: 20_000,
        latestActivityAt: 20_000,
        anyStreaming: true,
        fallbackRate: 40,
      },
      20_000,
    );
    expect(burstFirst?.value).toBeLessThanOrEqual(500);
    const burstSameMs = updateSpeedTracker(
      burst,
      {
        turnKey: "turn-burst",
        totalTokens: 1010,
        activeMs: 250,
        timedMs: 5,
        hasReasoningItem: false,
        latestUpdatedAt: 20_000,
        latestActivityAt: 20_000,
        anyStreaming: true,
        fallbackRate: 500,
      },
      20_000,
    );
    expect(burstSameMs?.value).toBeLessThanOrEqual(500);

    const completedBurst = lastTurnOutputRate(
      [
        {
          id: "t-burst",
          status: "completed",
          startedAt: 0,
          completedAt: 10,
          turnTokenUsage: { usageStatus: "complete", outputTokens: 1000 },
        },
      ],
      null,
      [
        {
          type: "assistant_message",
          providerTurnId: "t-burst",
          text: "block",
          startedAt: 0,
          completedAt: 10,
        },
      ],
      [],
    );
    expect(completedBurst).toBeLessThanOrEqual(500);
  });
});
