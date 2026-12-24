import { describe, expect, it } from "vite-plus/test";
import {
  applyPlusSettingsPatch,
  PLUS_USAGE_DISPLAY_PREFS_KEY as key,
} from "./usageDisplayPatch.ts";

describe("Plus usage display patches", () => {
  it("merges edits from two views to different accounts, fields and switches", () => {
    const initial = { "plus.future.thing": "unknown" };
    const alias = { [key]: { cards: { desk: { accounts: { a: { alias: "one" } } } } } };
    const visibility = {
      [key]: { cards: { desk: { accounts: { a: { hidden: true }, b: { alias: "two" } } } } },
    };
    const expected = {
      ...initial,
      [key]: {
        cards: {
          desk: {
            accounts: {
              a: { alias: "one", hidden: true },
              b: { alias: "two" },
            },
          },
        },
      },
      "plus.theme.chatgpt": false,
    };
    const toggle = { "plus.theme.chatgpt": false };
    for (const patches of [
      [alias, toggle, visibility],
      [visibility, toggle, alias],
    ]) {
      expect(patches.reduce<Record<string, unknown>>(applyPlusSettingsPatch, initial)).toEqual(
        expected,
      );
    }
  });

  it("replaces, rather than concatenating, arrays and makes same-field conflicts last-write-wins", () => {
    const initial = {
      [key]: {
        providerOrder: ["a", "b"],
        cards: {
          desk: {
            accounts: {
              a: {
                alias: "before",
                hiddenWindows: ["week", "day"],
              },
            },
          },
        },
      },
    };
    const updated = applyPlusSettingsPatch(initial, {
      [key]: {
        providerOrder: ["b"],
        cards: {
          desk: {
            accounts: {
              a: {
                alias: "after",
                hiddenWindows: ["day"],
              },
            },
          },
        },
      },
    });
    expect(updated[key]).toEqual({
      providerOrder: ["b"],
      cards: {
        desk: {
          accounts: {
            a: {
              alias: "after",
              hiddenWindows: ["day"],
            },
          },
        },
      },
    });
  });

  it("clears leaves and empty account entries; resetting a provider leaves other providers and keys intact", () => {
    const initial = {
      other: true,
      [key]: {
        cards: {
          desk: { accounts: { a: { alias: "old", hidden: true }, b: { hidden: true } } },
          other: { futurePref: { x: 1 } },
        },
      },
    };
    const cleaned = applyPlusSettingsPatch(initial, {
      [key]: { cards: { desk: { accounts: { a: { alias: null }, b: { hidden: null } } } } },
    });
    expect(cleaned[key]).toEqual({
      cards: { desk: { accounts: { a: { hidden: true } } }, other: { futurePref: { x: 1 } } },
    });
    expect(applyPlusSettingsPatch(cleaned, { [key]: { cards: { desk: null } } })).toEqual({
      other: true,
      [key]: { cards: { other: { futurePref: { x: 1 } } } },
    });
    expect(
      applyPlusSettingsPatch(cleaned, { [key]: { cards: { desk: null, other: null } } }),
    ).toEqual({ other: true });
  });
});
