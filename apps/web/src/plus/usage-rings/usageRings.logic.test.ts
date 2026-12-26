import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import type { PlusQuotaWindow, PlusUsageAccount } from "../usage/types";
import {
  appendStreamingSample,
  badgeAccentColor,
  formatCompactDuration,
  formatContextPercent,
  formatPercent,
  formatTokensPerSecond,
  loadTone,
  quotaTone,
  resolveTopbarMode,
  ringGeometry,
  selectPrimaryAccount,
  shouldShowBadge,
} from "./usageRings.logic";

function window(usedPercent: number): PlusQuotaWindow {
  return {
    id: "five_hour",
    slot: "fiveHour",
    label: "5h",
    usedPercent,
    remainingPercent: 100 - usedPercent,
    resetsAt: null,
    resetsInMs: null,
    windowDurationMins: 300,
    scoped: false,
    modelIds: null,
  };
}

function account(partial: Partial<PlusUsageAccount>): PlusUsageAccount {
  return {
    key: "k",
    driver: "codex",
    displayName: null,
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
    ...partial,
  };
}

describe("topbar mode decision", () => {
  it("defaults to rings, off is explicit, legacy values fall back to rings", () => {
    expect(resolveTopbarMode({ dataLayer: true, topbar: "rings" })).toBe("rings");
    expect(resolveTopbarMode({ dataLayer: true, topbar: "capsule" })).toBe("rings");
    expect(resolveTopbarMode({ dataLayer: true, topbar: "off" })).toBe("off");
    expect(resolveTopbarMode({ dataLayer: true, topbar: undefined })).toBe("rings");
    expect(resolveTopbarMode({ dataLayer: true, topbar: "both" })).toBe("rings");
  });

  it("data layer off hides the topbar whatever the mode", () => {
    expect(resolveTopbarMode({ dataLayer: false, topbar: "rings" })).toBe("off");
    expect(resolveTopbarMode({ dataLayer: false, topbar: "off" })).toBe("off");
  });
});

describe("ring geometry", () => {
  it("empty, half and full percents map onto the dash offset", () => {
    const empty = ringGeometry({ size: 38, strokeWidth: 3.5, percent: 0 });
    expect(empty.center).toBe(19);
    expect(empty.radius).toBeCloseTo(17.25);
    expect(empty.dashOffset).toBeCloseTo(empty.circumference);
    const half = ringGeometry({ size: 38, strokeWidth: 3.5, percent: 50 });
    expect(half.dashOffset).toBeCloseTo(half.circumference / 2);
    const full = ringGeometry({ size: 38, strokeWidth: 3.5, percent: 100 });
    expect(full.dashOffset).toBeCloseTo(0);
  });

  it("clamps out-of-range and missing percents", () => {
    expect(ringGeometry({ size: 38, strokeWidth: 3, percent: 140 }).dashOffset).toBe(0);
    const missing = ringGeometry({ size: 38, strokeWidth: 3, percent: null });
    expect(missing.dashOffset).toBeCloseTo(missing.circumference);
    expect(ringGeometry({ size: 38, strokeWidth: 3, percent: Number.NaN }).dashOffset).toBeCloseTo(
      missing.circumference,
    );
  });
});

describe("quota tone (over-limit判定)", () => {
  it("accent normally, warning near the limit, danger once exhausted", () => {
    expect(quotaTone(0)).toBe("normal");
    expect(quotaTone(89.9)).toBe("normal");
    expect(quotaTone(90)).toBe("warning");
    expect(quotaTone(99.9)).toBe("warning");
    expect(quotaTone(100)).toBe("exceeded");
    expect(quotaTone(120)).toBe("exceeded");
    expect(quotaTone(null)).toBe("normal");
  });

  it("machine load follows host pressure", () => {
    expect(loadTone(undefined)).toBe("normal");
    expect(loadTone("none")).toBe("normal");
    expect(loadTone("elevated")).toBe("warning");
    expect(loadTone("severe")).toBe("exceeded");
  });
});

describe("percent and speed formatting", () => {
  it("formats quota, context and tok/s values", () => {
    expect(formatPercent(41.6)).toBe("42%");
    expect(formatPercent(null)).toBe("-");
    expect(formatContextPercent(3.54)).toBe("3.5%");
    expect(formatContextPercent(42.4)).toBe("42%");
    expect(formatTokensPerSecond(61.74)).toBe("61.7");
    expect(formatTokensPerSecond(240)).toBe("240");
    expect(formatTokensPerSecond(null)).toBeNull();
  });

  it("formats reset countdowns compactly", () => {
    expect(formatCompactDuration(30_000)).toBe("<1m");
    expect(formatCompactDuration(13 * 60_000)).toBe("13m");
    expect(formatCompactDuration(125 * 60_000)).toBe("2h 5m");
    expect(formatCompactDuration(3 * 24 * 60 * 60_000)).toBe("3d");
    expect(formatCompactDuration(null)).toBeNull();
  });
});

describe("primary account selection", () => {
  const envA = EnvironmentId.make("env-a");
  const claude = account({
    key: "claude",
    driver: "claudeAgent",
    fiveHour: window(80),
    environments: [{ environmentId: envA, label: "A" }],
  });
  const codex = account({ key: "codex", driver: "codex", fiveHour: window(10) });
  const empty = account({ key: "empty", driver: "codex" });

  it("prefers the active driver over the most consumed account", () => {
    expect(selectPrimaryAccount([claude, codex], { driver: "codex" })?.key).toBe("codex");
    expect(selectPrimaryAccount([claude, codex])?.key).toBe("claude");
  });

  it("prefers an account on the thread environment, skips windowless ones", () => {
    expect(selectPrimaryAccount([codex, claude], { environmentId: envA })?.key).toBe("claude");
    expect(selectPrimaryAccount([empty, codex], { driver: "codex" })?.key).toBe("codex");
    expect(selectPrimaryAccount([])).toBeNull();
  });
});

describe("multi-account badge", () => {
  it("shows only when accounts need telling apart", () => {
    const one = account({ key: "one" });
    const two = account({ key: "two", badge: { letter: "B", colorKey: "codex", index: 1 } });
    expect(shouldShowBadge(one, [one])).toBe(false);
    expect(shouldShowBadge(one, [one, two])).toBe(true);
    const accented = account({
      key: "accented",
      badge: { letter: "A", colorKey: "#7c3aed", index: 0 },
    });
    expect(shouldShowBadge(accented, [accented])).toBe(true);
    expect(badgeAccentColor(accented)).toBe("#7c3aed");
    expect(badgeAccentColor(one)).toBeNull();
    const disabled = account({ key: "off", badge: null });
    expect(shouldShowBadge(disabled, [disabled, two])).toBe(false);
  });
});

describe("streaming samples", () => {
  it("accumulates, resets on counter restart, clears when idle", () => {
    let samples = appendStreamingSample([], { atMs: 0, outputTokens: 100 }, true);
    samples = appendStreamingSample(samples, { atMs: 1_000, outputTokens: 160 }, true);
    expect(samples).toHaveLength(2);
    // Same cumulative count (tool pause) does not dilute the derived speed.
    samples = appendStreamingSample(samples, { atMs: 5_000, outputTokens: 160 }, true);
    expect(samples).toHaveLength(2);
    // New turn: the counter restarts.
    samples = appendStreamingSample(samples, { atMs: 6_000, outputTokens: 20 }, true);
    expect(samples).toEqual([{ atMs: 6_000, outputTokens: 20 }]);
    expect(appendStreamingSample(samples, null, false)).toEqual([]);
  });

  it("keeps only the rolling window", () => {
    let samples = appendStreamingSample([], { atMs: 0, outputTokens: 0 }, true);
    samples = appendStreamingSample(samples, { atMs: 31_000, outputTokens: 310 }, true);
    expect(samples).toEqual([{ atMs: 31_000, outputTokens: 310 }]);
  });
});
