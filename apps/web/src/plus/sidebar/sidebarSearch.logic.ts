// E10 sidebar layout decisions, adapted from t3code-enhancer's
// sidebar-new-chat module. Upstream already ships a resident thread search
// with recent searches and thread groups; E10 only changes layout and
// presentation, never the search state machine or grouping.

export interface PlusSidebarSwitches {
  readonly sidebarSearch: boolean;
  readonly newChatBottom: boolean;
}

export interface PlusSidebarLayout {
  /** Prominent full-row search field + Plus recent-search panel. */
  readonly prominentSearch: boolean;
  /** New-thread icon stays in the header row (upstream position). */
  readonly headerNewThread: boolean;
  /** Full-width new-chat button pinned above the sidebar footer. */
  readonly bottomNewChat: boolean;
}

export function resolvePlusSidebarLayout(switches: PlusSidebarSwitches): PlusSidebarLayout {
  return {
    prominentSearch: switches.sidebarSearch,
    headerNewThread: !switches.newChatBottom,
    bottomNewChat: switches.newChatBottom,
  };
}

/** Recent searches shown in the Plus panel: trimmed, deduped, capped. */
export const PLUS_RECENT_SEARCH_LIMIT = 10;

export function visibleRecentSearches(
  queries: ReadonlyArray<string>,
  limit: number = PLUS_RECENT_SEARCH_LIMIT,
): ReadonlyArray<string> {
  const seen = new Set<string>();
  const visible: string[] = [];
  for (const query of queries) {
    const trimmed = query.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    visible.push(trimmed);
    if (visible.length >= limit) break;
  }
  return visible;
}

/** Remove one entry from recent searches; unknown entries are a no-op. */
export function removeRecentSearch(
  queries: ReadonlyArray<string>,
  query: string,
): ReadonlyArray<string> {
  const trimmed = query.trim();
  return queries.filter((previous) => previous.trim() !== trimmed);
}

/**
 * Whether the Plus recent panel replaces the thread list. Mirrors the
 * upstream rule (focused, empty query, has history) so keyboard handling in
 * the sidebar keeps one source of truth; the empty state is only rendered
 * inside the panel when history was just cleared.
 */
export function shouldShowRecentPanel(input: {
  readonly sidebarSearchEnabled: boolean;
  readonly searchFocused: boolean;
  readonly query: string;
  readonly recentCount: number;
}): boolean {
  return (
    input.sidebarSearchEnabled &&
    input.searchFocused &&
    input.query.trim().length === 0 &&
    input.recentCount > 0
  );
}
