export type PlusMentionCategoryMode = "always" | "search-only" | "off";
export type PlusMentionModelMode = "all" | "favorites" | "search-only" | "off";

export interface PlusMentionMenuSettings {
  readonly threads: PlusMentionCategoryMode;
  readonly machines: PlusMentionCategoryMode;
  readonly models: PlusMentionModelMode;
  readonly files: PlusMentionCategoryMode;
}

export const DEFAULT_PLUS_MOBILE_MENTION_MENU: PlusMentionMenuSettings = {
  threads: "always",
  machines: "always",
  models: "favorites",
  files: "search-only",
};

const VALID_CATEGORY_MODES = new Set<string>(["always", "search-only", "off"]);
const VALID_MODEL_MODES = new Set<string>(["all", "favorites", "search-only", "off"]);

function parseCategoryMode(
  value: unknown,
  fallback: PlusMentionCategoryMode,
): PlusMentionCategoryMode {
  return typeof value === "string" && VALID_CATEGORY_MODES.has(value)
    ? (value as PlusMentionCategoryMode)
    : fallback;
}

function parseModelMode(value: unknown, fallback: PlusMentionModelMode): PlusMentionModelMode {
  return typeof value === "string" && VALID_MODEL_MODES.has(value)
    ? (value as PlusMentionModelMode)
    : fallback;
}

export function normalizePlusMentionMenuSettings(raw: unknown): PlusMentionMenuSettings {
  if (typeof raw !== "object" || raw === null) {
    return DEFAULT_PLUS_MOBILE_MENTION_MENU;
  }
  const record = raw as Record<string, unknown>;
  return {
    threads: parseCategoryMode(record.threads, DEFAULT_PLUS_MOBILE_MENTION_MENU.threads),
    machines: parseCategoryMode(record.machines, DEFAULT_PLUS_MOBILE_MENTION_MENU.machines),
    models: parseModelMode(record.models, DEFAULT_PLUS_MOBILE_MENTION_MENU.models),
    files: parseCategoryMode(record.files, DEFAULT_PLUS_MOBILE_MENTION_MENU.files),
  };
}

export function shouldIncludeMentionCategory(
  mode: PlusMentionCategoryMode,
  query: string,
): boolean {
  if (mode === "off") return false;
  if (mode === "always") return true;
  return query.trim().length > 0;
}

export function resolveMentionFileQuery(
  mode: PlusMentionCategoryMode,
  query: string | null,
): string | null {
  if (query === null || mode === "off") return null;
  if (mode === "search-only" && query.trim().length === 0) return null;
  return query;
}

export function filterMentionModels<T>(input: {
  readonly items: ReadonlyArray<T>;
  readonly mode: PlusMentionModelMode;
  readonly query: string;
  readonly getModelKey: (item: T) => string;
  readonly favoriteKeys: ReadonlySet<string>;
}): T[] {
  const { items, mode, query, getModelKey, favoriteKeys } = input;
  if (mode === "off") return [];
  const hasQuery = query.trim().length > 0;
  if (!hasQuery) {
    if (mode === "search-only") return [];
    if (mode === "favorites") {
      return items.filter((item) => favoriteKeys.has(getModelKey(item)));
    }
    return [...items];
  }
  // When searching, keep all matching models with favorites promoted first.
  const favs: T[] = [];
  const rest: T[] = [];
  for (const item of items) {
    if (favoriteKeys.has(getModelKey(item))) favs.push(item);
    else rest.push(item);
  }
  return [...favs, ...rest];
}
