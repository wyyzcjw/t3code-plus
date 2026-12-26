import type { ContextWindowSnapshot } from "@t3tools/client-runtime/state/context-window";
import type { McpGatewayServer } from "@t3tools/contracts/provider";

export type PlusContextSegmentTone =
  | "uncachedInput"
  | "cachedInput"
  | "output"
  | "reasoning"
  | "otherUsed"
  | "free";

export interface PlusContextSegment {
  readonly id: PlusContextSegmentTone;
  readonly tokens: number;
  readonly percentOfMax: number | null;
  readonly barWidthPercent: number;
}

export interface PlusContextBreakdownView {
  readonly hasMeasuredSegments: boolean;
  readonly usedTokens: number;
  readonly maxTokens: number | null;
  readonly remainingTokens: number | null;
  readonly usedPercent: number | null;
  readonly autoCompactThreshold: number | null;
  readonly autoCompactTickPercent: number | null;
  readonly tokensUntilAutoCompact: number | null;
  readonly toolUses: number | null;
  readonly barSegments: ReadonlyArray<PlusContextSegment>;
  readonly detailRows: ReadonlyArray<PlusContextSegment>;
}

export function buildPlusContextView(usage: ContextWindowSnapshot): PlusContextBreakdownView {
  const maxTokens = usage.maxTokens != null && usage.maxTokens > 0 ? usage.maxTokens : null;
  const usedTokens = Math.max(0, usage.usedTokens);
  const usedPercent =
    maxTokens !== null && usage.usedPercentage !== null
      ? Math.round(Math.max(0, Math.min(100, usage.usedPercentage)))
      : maxTokens !== null
        ? Math.round(Math.max(0, Math.min(100, (usedTokens / maxTokens) * 100)))
        : null;

  const autoCompactEnabled = usage.compactsAutomatically !== false;
  const autoCompactThreshold =
    autoCompactEnabled && usage.autoCompactThreshold != null && usage.autoCompactThreshold > 0
      ? usage.autoCompactThreshold
      : null;
  const autoCompactTickPercent =
    maxTokens !== null && autoCompactThreshold !== null && autoCompactThreshold < maxTokens
      ? (autoCompactThreshold / maxTokens) * 100
      : null;
  const tokensUntilAutoCompact =
    autoCompactThreshold !== null ? Math.max(0, autoCompactThreshold - usedTokens) : null;

  const hasAnyTokenCategory =
    usage.inputTokens !== null ||
    usage.cachedInputTokens !== null ||
    usage.outputTokens !== null ||
    usage.reasoningOutputTokens !== null;

  const cachedInput = Math.max(0, usage.cachedInputTokens ?? 0);
  const rawInput = Math.max(0, usage.inputTokens ?? 0);
  const uncachedInput = rawInput >= cachedInput ? rawInput - cachedInput : rawInput;
  const reasoning = Math.max(0, usage.reasoningOutputTokens ?? 0);
  const rawOutput = Math.max(0, usage.outputTokens ?? 0);
  const plainOutput = rawOutput >= reasoning ? rawOutput - reasoning : rawOutput;

  const rawParts: Array<{ readonly id: PlusContextSegmentTone; readonly tokens: number }> = [];
  if (hasAnyTokenCategory) {
    if (uncachedInput > 0) rawParts.push({ id: "uncachedInput", tokens: uncachedInput });
    if (cachedInput > 0) rawParts.push({ id: "cachedInput", tokens: cachedInput });
    if (plainOutput > 0) rawParts.push({ id: "output", tokens: plainOutput });
    if (reasoning > 0) rawParts.push({ id: "reasoning", tokens: reasoning });
  }

  const measuredSum = rawParts.reduce((sum, part) => sum + part.tokens, 0);
  // Only synthesize an unattributed remainder when measured parts explain part of a smaller
  // active context window snapshot; cumulative turn totals can exceed current window occupancy.
  const denominator = maxTokens ?? Math.max(usedTokens, measuredSum);
  const scaleToOccupied =
    hasAnyTokenCategory && measuredSum > 0 && usedTokens > 0 ? usedTokens / measuredSum : 1;

  const barSegments: PlusContextSegment[] = rawParts.map((part) => {
    const occupied = Math.round(part.tokens * scaleToOccupied);
    const ratio = denominator > 0 ? (occupied / denominator) * 100 : 0;
    return {
      id: part.id,
      tokens: part.tokens,
      percentOfMax: maxTokens !== null ? Math.round(ratio * 10) / 10 : null,
      barWidthPercent: Math.max(0, Math.min(100, ratio)),
    };
  });

  const barTotal = barSegments.reduce((sum, seg) => sum + seg.barWidthPercent, 0);
  const clampedBarSegments =
    barTotal > 100
      ? barSegments.map((seg) => ({
          ...seg,
          barWidthPercent: (seg.barWidthPercent / barTotal) * 100,
        }))
      : barSegments;

  const remainingTokens =
    usage.remainingTokens ??
    (maxTokens !== null ? Math.max(0, Math.round(maxTokens - usedTokens)) : null);

  const detailRows: PlusContextSegment[] = [...clampedBarSegments];
  if (remainingTokens !== null && remainingTokens > 0 && maxTokens !== null) {
    detailRows.push({
      id: "free",
      tokens: remainingTokens,
      percentOfMax: Math.round((remainingTokens / maxTokens) * 1000) / 10,
      barWidthPercent: 0,
    });
  }

  return {
    hasMeasuredSegments: clampedBarSegments.length > 0,
    usedTokens,
    maxTokens,
    remainingTokens,
    usedPercent,
    autoCompactThreshold,
    autoCompactTickPercent,
    tokensUntilAutoCompact,
    toolUses: usage.toolUses ?? null,
    barSegments: clampedBarSegments,
    detailRows,
  };
}

export type ConnectorHealthState = "connected" | "needs-sign-in" | "unreachable" | "turned-off";

export function classifyConnectorHealth(server: McpGatewayServer): ConnectorHealthState {
  if (server.unavailable === "turned-off") return "turned-off";
  if (server.signIn === "unreachable" || server.unavailable === "insecure-address") {
    return "unreachable";
  }
  if (server.signIn === "signed-out") return "needs-sign-in";
  return "connected";
}

export function summarizeGatewayConnectors(servers: ReadonlyArray<McpGatewayServer>) {
  let connected = 0;
  let needsSignIn = 0;
  let unreachable = 0;
  let turnedOff = 0;
  for (const server of servers) {
    switch (classifyConnectorHealth(server)) {
      case "connected":
        connected += 1;
        break;
      case "needs-sign-in":
        needsSignIn += 1;
        break;
      case "unreachable":
        unreachable += 1;
        break;
      case "turned-off":
        turnedOff += 1;
        break;
    }
  }
  return {
    total: servers.length,
    connected,
    needsSignIn,
    unreachable,
    turnedOff,
    attentionCount: needsSignIn + unreachable,
  };
}
