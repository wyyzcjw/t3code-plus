import { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  USAGE_CONTRACT_VERSION,
  UsageDay,
  type UsageProviderKind,
  type UsageSummary,
} from "@t3tools/contracts/usage";
import { describe, expect, it } from "vite-plus/test";

import {
  expandAssistantCitationsForProvider,
  parseAssistantCitationHref,
  serializeAssistantCitation,
} from "../assistantCitations.ts";
import {
  favoriteModelOrderKey,
  isPlusFavoriteModelOrderEnabled,
  moveFavoriteModelOrder,
  PLUS_FAVORITE_MODEL_ORDER_STORAGE_KEY,
  readFavoriteModelOrder,
  reorderFavoriteModelOrder,
  sortByFavoriteModelOrder,
} from "./favoriteModelOrder.ts";
import {
  buildAssistantImageCitation,
  formatAssistantImageBadge,
  isAssistantImageCitation,
  parseAssistantImageCitation,
} from "./imageCitations.ts";
import { buildPlusEnvironmentUsageRows, computeEnvironmentUsageShares } from "./usageFilter.ts";

describe("T26 assistant image citations", () => {
  it("builds, parses, and round-trips assistant image citations without breaking wire contracts", () => {
    const citation = buildAssistantImageCitation({
      environmentId: EnvironmentId.make("env-1"),
      threadId: ThreadId.make("thread-1"),
      messageId: MessageId.make("msg-1"),
      label: "dashboard.png",
      ordinal: 2,
      reference: "docs/dashboard.png",
      comment: "Make the chart bars wider",
    });

    expect(isAssistantImageCitation(citation)).toBe(true);
    expect(parseAssistantImageCitation(citation)).toEqual({
      ordinal: 2,
      label: "dashboard.png",
      reference: "docs/dashboard.png",
    });
    expect(formatAssistantImageBadge(2)).toBe("②");

    const markdown = serializeAssistantCitation(citation);
    const match = /\((t3-citation:[^)]+)\)/.exec(markdown);
    expect(match?.[1]).toBeTruthy();
    const parsed = parseAssistantCitationHref(match![1]!);
    expect(parsed).toEqual(citation);

    const expanded = expandAssistantCitationsForProvider(`Please update ${markdown}`);
    expect(expanded).toContain("[Image #2] dashboard.png | docs/dashboard.png");
    expect(expanded).toContain("Make the chart bars wider");
  });

  it("ignores ordinary text citations", () => {
    expect(parseAssistantImageCitation({ text: "Regular quoted paragraph" })).toBeNull();
    expect(isAssistantImageCitation({ text: "Regular quoted paragraph" })).toBe(false);
  });
});

describe("T27 shared multi-environment usage breakdown", () => {
  const makeSummary = (
    hostId: string,
    provider: UsageProviderKind,
    tokens: number,
    costUsd: number,
    sessions: number,
  ): UsageSummary => ({
    contractVersion: USAGE_CONTRACT_VERSION,
    readAt: "2026-12-22T00:00:00.000Z",
    sinceDay: UsageDay.make("2026-12-01"),
    untilDay: UsageDay.make("2026-12-22"),
    timeZone: "UTC",
    sources: [
      {
        fingerprint: {
          hostId,
          provider,
          resolvedHomePath: `/home/${hostId}/.${provider}`,
          volumeId: `vol-${hostId}`,
        },
        status: "ok",
        scannedFiles: 1,
        skippedFiles: 0,
        malformedRecords: 0,
        distinctSessions: sessions,
        message: null,
      },
    ],
    buckets: [
      {
        day: UsageDay.make("2026-12-22"),
        provider,
        model: "gpt-5.4",
        totals: {
          uncachedInputTokens: tokens,
          cachedInputTokens: 0,
          cacheCreationTokens: 0,
          outputTokens: 0,
          reasoningTokens: 0,
        },
        costUsd,
        cacheSavingsUsd: 0,
        costSource: "modelPriced",
        records: sessions,
        unpricedRecords: 0,
        sessions,
      },
    ],
    pricing: { status: "fresh", source: "litellm", fetchedAt: null, knownModels: 10 },
    scanDurationMs: 1,
  });

  it("computes per-environment rows and shares across 2+ machines while respecting provider filters", () => {
    const envs = [
      {
        environmentId: EnvironmentId.make("mac-studio"),
        label: "Mac Studio",
        summary: makeSummary("mac-studio", "codex", 3000, 3.0, 4),
      },
      {
        environmentId: EnvironmentId.make("linux-box"),
        label: "Linux Box",
        summary: makeSummary("linux-box", "claude", 1000, 1.0, 2),
      },
    ];

    const rows = buildPlusEnvironmentUsageRows(envs, new Set());
    expect(rows).toHaveLength(2);
    const shares = computeEnvironmentUsageShares(rows, "cost");
    expect(shares.map((s) => [s.environmentId, s.share])).toEqual([
      ["mac-studio", 0.75],
      ["linux-box", 0.25],
    ]);

    const filteredRows = buildPlusEnvironmentUsageRows(
      envs,
      new Set<UsageProviderKind>(["claude"]),
    );
    expect(filteredRows).toHaveLength(1);
    expect(computeEnvironmentUsageShares(filteredRows, "cost")).toEqual([]);
  });
});

describe("T28 cross-provider favorite model ordering", () => {
  it("reads, sorts, moves, and drag-reorders favorites while preserving hidden keys", () => {
    const plus = {
      "plus.workspace.favoriteModelOrder": true,
      [PLUS_FAVORITE_MODEL_ORDER_STORAGE_KEY]: [
        "claudeAgent:claude-opus-4-6",
        "codex:gpt-5.4",
        "cursor:composer-1",
      ],
    };

    expect(isPlusFavoriteModelOrderEnabled(plus)).toBe(true);
    expect(isPlusFavoriteModelOrderEnabled({ "plus.workspace.favoriteModelOrder": false })).toBe(
      false,
    );

    const order = readFavoriteModelOrder(plus);
    expect(order).toEqual(["claudeAgent:claude-opus-4-6", "codex:gpt-5.4", "cursor:composer-1"]);

    const models = [
      { provider: "codex", model: "gpt-5.4" },
      { provider: "antigravity", model: "gemini-3-pro" },
      { provider: "claudeAgent", model: "claude-opus-4-6" },
    ];
    const sorted = sortByFavoriteModelOrder(
      models,
      (item) => favoriteModelOrderKey(item.provider, item.model),
      order,
    );
    expect(sorted.map((item) => favoriteModelOrderKey(item.provider, item.model))).toEqual([
      "claudeAgent:claude-opus-4-6",
      "codex:gpt-5.4",
      "antigravity:gemini-3-pro",
    ]);

    const moved = moveFavoriteModelOrder(
      ["claudeAgent:claude-opus-4-6", "codex:gpt-5.4"],
      order,
      "codex:gpt-5.4",
      "up",
    );
    expect(moved).toEqual(["codex:gpt-5.4", "claudeAgent:claude-opus-4-6", "cursor:composer-1"]);

    const dragged = reorderFavoriteModelOrder(
      ["claudeAgent:claude-opus-4-6", "codex:gpt-5.4", "antigravity:gemini-3-pro"],
      order,
      "antigravity:gemini-3-pro",
      "claudeAgent:claude-opus-4-6",
    );
    expect(dragged).toEqual([
      "antigravity:gemini-3-pro",
      "claudeAgent:claude-opus-4-6",
      "codex:gpt-5.4",
      "cursor:composer-1",
    ]);
  });
});
