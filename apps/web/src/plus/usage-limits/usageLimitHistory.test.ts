import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProvider } from "@t3tools/contracts/server";
import { collectLimitAccounts, collectLimitPools } from "@t3tools/shared/usageLimits";
import { describe, expect, it } from "vite-plus/test";

import { appendLimitHistory, buildPaceCurveModel, historyKey } from "./usageLimitHistory";

function makePool(usedPercent: number, resetsAt: string, windowDurationMins: number) {
  const checkedAt = "2026-11-26T12:00:00.000Z";
  const provider: ServerProvider = {
    instanceId: ProviderInstanceId.make("claude-main"),
    driver: ProviderDriverKind.make("claudeAgent"),
    displayName: "Claude",
    enabled: true,
    installed: true,
    version: "1.0.0",
    status: "ready",
    auth: { status: "authenticated" },
    checkedAt,
    models: [],
    slashCommands: [],
    skills: [],
    usageLimits: {
      checkedAt,
      windows: [
        {
          id: "weekly",
          kind: "weekly",
          label: "Weekly",
          usedPercent,
          resetsAt,
          windowDurationMins,
        },
      ],
    },
  };
  const presentations = new Map([
    [
      EnvironmentId.make("env-1"),
      {
        entry: { target: { label: "Desk" } },
        serverConfig: { providers: [provider] },
      },
    ],
  ]);
  const now = Date.parse(checkedAt);
  return {
    now,
    pools: collectLimitPools(collectLimitAccounts(presentations), now),
  };
}

describe("usageLimitHistory", () => {
  it("projects early depletion when burning faster than even pace", () => {
    // 1000-minute window, 500 minutes elapsed (50% time left), but 80% used (20% remaining)
    const { now, pools } = makePool(80, "2026-11-26T20:20:00.000Z", 1000);
    const window = pools[0]!.windows[0]!;
    const model = buildPaceCurveModel(window, undefined, now);

    expect(model).not.toBeNull();
    expect(model?.remainingPercent).toBe(20);
    expect(model?.paceRemainingPercent).toBe(50);
    expect(model?.paceDeltaPercent).toBe(-30);
    expect(model?.depletesAtMs).not.toBeNull();
    expect(model!.depletesAtMs!).toBeLessThan(model!.resetsAtMs);
    expect(model?.projectedEnd.y).toBe(0);
  });

  it("requires every account to share the same active clock before forecasting a pool", () => {
    const { now, pools } = makePool(80, "2026-11-26T20:20:00Z", 1000);
    const window = pools[0]!.windows[0]!;
    const member = window.members[0]!;
    for (const resetsAt of ["2026-11-26T18:20:00Z", undefined]) {
      const other = { ...member, window: { ...member.window, resetsAt } };
      for (const members of [
        [member, other],
        [other, member],
      ]) {
        expect(buildPaceCurveModel({ ...window, members }, [], now)).toBeNull();
      }
    }
    const aligned = { ...window, members: [member, member] };
    expect(buildPaceCurveModel(aligned, [], now)?.depletesAtMs).not.toBeNull();
  });

  it("projects headroom to reset when under pace and preserves recorded samples", () => {
    // 1000-minute window, 500 minutes elapsed (50% time left), 20% used (80% remaining)
    const { now, pools } = makePool(20, "2026-11-26T20:20:00.000Z", 1000);
    const window = pools[0]!.windows[0]!;
    const history = appendLimitHistory(
      { [historyKey(pools[0]!, window)]: [{ at: now - 150 * 60_000, remaining: 90 }] },
      pools,
      now,
    );
    const model = buildPaceCurveModel(window, history[historyKey(pools[0]!, window)], now);

    expect(model).not.toBeNull();
    expect(model?.paceDeltaPercent).toBe(30);
    expect(model?.depletesAtMs).toBeNull();
    expect(model?.projectedEnd).toEqual({ x: 1, y: 60 });
    expect(model?.actualPoints).toHaveLength(3);
  });
});

it("samples unchanged quotas at most once per ten minutes and bounds local history", () => {
  const { now, pools } = makePool(20, "2026-11-26T20:20:00.000Z", 1000);
  const key = historyKey(pools[0]!, pools[0]!.windows[0]!);
  let store = appendLimitHistory({}, pools, now);
  expect(appendLimitHistory(store, pools, now + 599999)).toBe(store);
  for (let i = 1; i <= 125; i++) store = appendLimitHistory(store, pools, now + i * 600000);
  expect(store[key]).toHaveLength(120);
  expect(appendLimitHistory(store, [], now + 10 * 86400000)).toEqual({});
});
