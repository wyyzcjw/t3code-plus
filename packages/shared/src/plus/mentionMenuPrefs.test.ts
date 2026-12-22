import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_PLUS_MOBILE_MENTION_MENU,
  filterMentionModels,
  normalizePlusMentionMenuSettings,
  resolveMentionFileQuery,
  shouldIncludeMentionCategory,
} from "./mentionMenuPrefs.ts";

describe("mentionMenuPrefs", () => {
  it("normalizes unknown or partial settings to safe mobile defaults", () => {
    expect(normalizePlusMentionMenuSettings(null)).toEqual(DEFAULT_PLUS_MOBILE_MENTION_MENU);
    expect(
      normalizePlusMentionMenuSettings({
        threads: "off",
        machines: "bogus",
        models: "all",
        files: "always",
      }),
    ).toEqual({
      threads: "off",
      machines: "always",
      models: "all",
      files: "always",
    });
  });

  it("gates category visibility and file scanning by mode and query", () => {
    expect(shouldIncludeMentionCategory("always", "")).toBe(true);
    expect(shouldIncludeMentionCategory("search-only", "")).toBe(false);
    expect(shouldIncludeMentionCategory("search-only", "foo")).toBe(true);
    expect(shouldIncludeMentionCategory("off", "foo")).toBe(false);

    expect(resolveMentionFileQuery("off", "src")).toBeNull();
    expect(resolveMentionFileQuery("search-only", "")).toBeNull();
    expect(resolveMentionFileQuery("search-only", "  ")).toBeNull();
    expect(resolveMentionFileQuery("search-only", "src/")).toBe("src/");
    expect(resolveMentionFileQuery("always", "")).toBe("");
  });

  it("filters models by favorites when empty and promotes favorites first while searching", () => {
    const items = [
      { key: "p1:m1", name: "Model 1" },
      { key: "p1:m2", name: "Model 2" },
      { key: "p2:m3", name: "Model 3" },
    ];
    const favoriteKeys = new Set(["p2:m3"]);

    expect(
      filterMentionModels({
        items,
        mode: "off",
        query: "m",
        getModelKey: (item) => item.key,
        favoriteKeys,
      }),
    ).toEqual([]);

    expect(
      filterMentionModels({
        items,
        mode: "favorites",
        query: "",
        getModelKey: (item) => item.key,
        favoriteKeys,
      }).map((item) => item.key),
    ).toEqual(["p2:m3"]);

    expect(
      filterMentionModels({
        items,
        mode: "favorites",
        query: "m",
        getModelKey: (item) => item.key,
        favoriteKeys,
      }).map((item) => item.key),
    ).toEqual(["p2:m3", "p1:m1", "p1:m2"]);

    expect(
      filterMentionModels({
        items,
        mode: "search-only",
        query: "",
        getModelKey: (item) => item.key,
        favoriteKeys,
      }),
    ).toEqual([]);
  });
});
