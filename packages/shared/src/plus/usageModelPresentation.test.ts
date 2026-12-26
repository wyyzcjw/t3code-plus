import type { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { describe, expect, it } from "vite-plus/test";

import { applyPlusSettingsPatch } from "./usageDisplayPatch.ts";
import type { LimitAccount } from "../usageLimits.ts";
import {
  applyPlusLimitPreferences,
  restoreHiddenPlusUsagePatch,
  PLUS_USAGE_DISPLAY_PREFS_KEY,
  readPlusUsageDisplayPrefs,
  parseUsageModelDisplay,
} from "./usageModelPresentation.ts";

describe("usageModelPresentation", () => {
  it("separates routing prefixes from normalized model family names", () => {
    expect(parseUsageModelDisplay("openrouter/anthropic.claude-sonnet-4-6[1m]")).toEqual({
      displayName: "Claude Sonnet 4.6 (1M)",
      routePrefix: "openrouter/anthropic",
      vendorFamily: "claude",
    });
    expect(parseUsageModelDisplay("kiro/claude-opus-5.5")).toEqual({
      displayName: "Claude Opus 5.5",
      routePrefix: "kiro",
      vendorFamily: "claude",
    });
    expect(parseUsageModelDisplay("gemini-4-carbon-high")).toEqual({
      displayName: "Gemini 4 Carbon High",
      routePrefix: null,
      vendorFamily: "gemini",
    });
  });

  it("applies aliases, hides empty window pools, and preserves aliases when clearing hidden items", () => {
    const accounts: LimitAccount[] = [
      {
        key: "acc-1",
        driver: "claudeAgent" as ProviderDriverKind,
        displayName: "work@example.com",
        email: "work@example.com",
        plan: "Max",
        accentColor: undefined,
        environments: [],
        sourceLabel: null,
        redeem: null,
        limits: {
          checkedAt: "2026-12-21T10:00:00.000Z",
          windows: [
            {
              id: "5h",
              kind: "session",
              label: "5h",
              usedPercent: 40,
              resetsAt: "2026-12-21T15:00:00.000Z",
            },
          ],
        },
      },
    ];
    const prefs = {
      cards: {
        claudeAgent: {
          accounts: {
            "acc-1": {
              alias: "Team Max",
              hiddenWindows: ["session:5h"],
            },
          },
        },
      },
    };

    const hiddenResult = applyPlusLimitPreferences(
      accounts,
      Date.parse("2026-12-21T10:00:00Z"),
      prefs,
      false,
    );
    expect(hiddenResult.visiblePools).toHaveLength(0);
    expect(hiddenResult.hiddenPoolCount).toBe(1);

    const shownResult = applyPlusLimitPreferences(
      accounts,
      Date.parse("2026-12-21T10:00:00Z"),
      prefs,
      true,
    );
    expect(shownResult.visiblePools[0]?.accounts[0]?.displayName).toBe("Team Max");

    const patch = restoreHiddenPlusUsagePatch(prefs);
    expect(patch).toEqual({
      cards: { claudeAgent: { accounts: { "acc-1": { hiddenWindows: null } } } },
    });
    const current = { [PLUS_USAGE_DISPLAY_PREFS_KEY]: prefs };
    const concurrent = applyPlusSettingsPatch(current, {
      [PLUS_USAGE_DISPLAY_PREFS_KEY]: {
        cards: { claudeAgent: { accounts: { "acc-1": { alias: "updated elsewhere" } } } },
      },
    });
    const cleared = readPlusUsageDisplayPrefs(
      applyPlusSettingsPatch(concurrent, { [PLUS_USAGE_DISPLAY_PREFS_KEY]: patch }),
    );
    expect(cleared.cards?.claudeAgent?.accounts?.["acc-1"]).toEqual({ alias: "updated elsewhere" });
  });
});
