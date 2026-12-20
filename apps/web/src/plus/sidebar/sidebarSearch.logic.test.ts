import { describe, expect, it } from "vite-plus/test";

import {
  removeRecentSearch,
  resolvePlusSidebarLayout,
  shouldShowRecentPanel,
  visibleRecentSearches,
} from "./sidebarSearch.logic";

describe("resolvePlusSidebarLayout", () => {
  it("both off is the upstream sidebar", () => {
    expect(resolvePlusSidebarLayout({ sidebarSearch: false, newChatBottom: false })).toEqual({
      prominentSearch: false,
      headerNewThread: true,
      bottomNewChat: false,
    });
  });

  it("search only keeps the header new-thread icon", () => {
    expect(resolvePlusSidebarLayout({ sidebarSearch: true, newChatBottom: false })).toEqual({
      prominentSearch: true,
      headerNewThread: true,
      bottomNewChat: false,
    });
  });

  it("bottom only moves new chat out of the header", () => {
    expect(resolvePlusSidebarLayout({ sidebarSearch: false, newChatBottom: true })).toEqual({
      prominentSearch: false,
      headerNewThread: false,
      bottomNewChat: true,
    });
  });

  it("both on combines prominent search with the pinned button", () => {
    expect(resolvePlusSidebarLayout({ sidebarSearch: true, newChatBottom: true })).toEqual({
      prominentSearch: true,
      headerNewThread: false,
      bottomNewChat: true,
    });
  });
});

describe("visibleRecentSearches", () => {
  it("trims, drops blanks and dedupes keeping first occurrence", () => {
    expect(visibleRecentSearches([" alpha ", "", "beta", "alpha", "  "])).toEqual([
      "alpha",
      "beta",
    ]);
  });

  it("caps at the limit", () => {
    const queries = Array.from({ length: 15 }, (_, index) => `q${index}`);
    expect(visibleRecentSearches(queries)).toHaveLength(10);
    expect(visibleRecentSearches(queries, 3)).toEqual(["q0", "q1", "q2"]);
  });
});

describe("removeRecentSearch", () => {
  it("removes only the matching entry", () => {
    expect(removeRecentSearch(["a", "b", "c"], "b")).toEqual(["a", "c"]);
  });

  it("matches after trimming and ignores unknown entries", () => {
    expect(removeRecentSearch(["a", " b "], "b")).toEqual(["a"]);
    expect(removeRecentSearch(["a"], "missing")).toEqual(["a"]);
  });
});

describe("shouldShowRecentPanel", () => {
  const base = { sidebarSearchEnabled: true, searchFocused: true, query: "", recentCount: 2 };

  it("shows when focused with an empty query and history", () => {
    expect(shouldShowRecentPanel(base)).toBe(true);
    expect(shouldShowRecentPanel({ ...base, query: "  " })).toBe(true);
  });

  it("hides while typing, unfocused, empty history or switch off", () => {
    expect(shouldShowRecentPanel({ ...base, query: "x" })).toBe(false);
    expect(shouldShowRecentPanel({ ...base, searchFocused: false })).toBe(false);
    expect(shouldShowRecentPanel({ ...base, recentCount: 0 })).toBe(false);
    expect(shouldShowRecentPanel({ ...base, sidebarSearchEnabled: false })).toBe(false);
  });
});
