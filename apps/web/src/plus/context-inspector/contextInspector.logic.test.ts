import type { McpGatewayServer } from "@t3tools/contracts/provider";
import type { McpServerName } from "@t3tools/contracts/agentTools";
import { describe, expect, it } from "vite-plus/test";

import {
  buildPlusContextView,
  classifyConnectorHealth,
  summarizeGatewayConnectors,
} from "./contextInspector.logic";

const serverName = (value: string) => value as McpServerName;

describe("contextInspector.logic", () => {
  it("clamps segment bar widths to 100% when cumulative turn tokens exceed active window size", () => {
    const view = buildPlusContextView({
      usedTokens: 150_000,
      maxTokens: 200_000,
      remainingTokens: 50_000,
      usedPercentage: 75,
      remainingPercentage: 25,
      updatedAt: "2026-12-21T10:00:00.000Z",
      inputTokens: 400_000,
      cachedInputTokens: 300_000,
      outputTokens: 60_000,
      reasoningOutputTokens: 20_000,
      autoCompactThreshold: 180_000,
      compactsAutomatically: true,
      toolUses: 14,
    });

    expect(view.hasMeasuredSegments).toBe(true);
    const totalBarWidth = view.barSegments.reduce((sum, seg) => sum + seg.barWidthPercent, 0);
    expect(totalBarWidth).toBeLessThanOrEqual(100);
    expect(totalBarWidth).toBeCloseTo(75, 0);
    expect(view.tokensUntilAutoCompact).toBe(30_000);
    expect(view.detailRows.at(-1)?.id).toBe("free");
  });

  it("summarizes gateway connector health states accurately", () => {
    const servers: McpGatewayServer[] = [
      { name: serverName("github"), summary: "", signIn: "signed-in" },
      { name: serverName("linear"), summary: "", signIn: "signed-out" },
      { name: serverName("sentry"), summary: "", signIn: "unreachable" },
      { name: serverName("local"), summary: "", signIn: "no-sign-in", unavailable: "turned-off" },
    ];

    expect(servers.map(classifyConnectorHealth)).toEqual([
      "connected",
      "needs-sign-in",
      "unreachable",
      "turned-off",
    ]);
    expect(summarizeGatewayConnectors(servers)).toEqual({
      total: 4,
      connected: 1,
      needsSignIn: 1,
      unreachable: 1,
      turnedOff: 1,
      attentionCount: 2,
    });
  });
});
