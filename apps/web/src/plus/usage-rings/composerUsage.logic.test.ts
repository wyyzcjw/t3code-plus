import { describe, expect, it } from "vite-plus/test";
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";

import {
  aggregateCompletedTurns,
  createSpeedTracker,
  collectLiveTurnOutput,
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

  it("merges overlapping wait ranges", () => {
    expect(
      mergeDurationMs([
        [100, 400],
        [300, 700],
        [900, 1000],
      ]),
    ).toBe(700);
  });

  it("parses DateTime.Utc-like epochMilliseconds objects and ISO strings", () => {
    expect(parseTimestampMs({ epochMilliseconds: 1_700_000_000_000 })).toBe(1_700_000_000_000);
    expect(parseTimestampMs("2026-12-21T00:00:00.000Z")).toBe(
      Date.parse("2026-12-21T00:00:00.000Z"),
    );
  });

  it("includes first-token time and deducts overlapping waits without subtracting otherUsage twice", () => {
    const turn = {
      id: "a",
      startedAt: 0,
      completedAt: 6000,
      status: "completed",
      turnTokenUsage: {
        usageStatus: "complete",
        outputTokens: 120,
        otherUsage: { outputTokens: 10 },
      },
    };
    const items = [
      { providerTurnId: "a", type: "command_execution", startedAt: 1000, completedAt: 5000 },
      { providerTurnId: "a", type: "approval_request", startedAt: 1200, completedAt: 2500 },
      { providerTurnId: "a", type: "assistant_message", startedAt: 3000 },
    ];
    expect(lastTurnOutputRate([turn], null, items)).toBe(30);
    for (const usage of [
      null,
      { ...turn.turnTokenUsage, hasSubagents: true },
      { ...turn.turnTokenUsage, usageStatus: "partial" },
    ]) {
      expect(
        lastTurnOutputRate(
          [turn, { ...turn, completedAt: 7000, turnTokenUsage: usage }],
          null,
          items,
        ),
      ).toBeNull();
    }
  });

  it("counts each live usage report once and resets across turns", () => {
    const tracker = createSpeedTracker();
    const read = (id: string, outputTokens: number, updatedAt: number) =>
      updateSpeedTracker(
        tracker,
        collectLiveTurnOutput(
          [{ id, status: "running", startedAt: 0, tokenUsage: { outputTokens, updatedAt } }],
          null,
          [],
        ),
      );
    expect(read("a", 60, 2000)?.value).toBe(30);
    read("a", 60, 2000);
    expect(read("a", 20, 4000)?.value).toBe(20);
    expect(read("b", 10, 500)).toBeNull();
  });

  it("formats context percent, speed, cost, cache rate, and completed turn totals", () => {
    expect(formatComposerContextPercent(3.54)).toBe("3.5%");
    expect(formatComposerContextPercent(41.2)).toBe("41%");
    expect(formatSpeedValue(41.42, "en-US", false)).toBe("≈ 41.4");
    expect(formatSpeedValue(41.42, "en-US", true)).toBe("≈ 41");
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
});
