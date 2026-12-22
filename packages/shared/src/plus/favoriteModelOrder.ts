export const PLUS_FAVORITE_MODEL_ORDER_STORAGE_KEY = "plus.workspace.favoriteModelOrder.list";

export function favoriteModelOrderKey(provider: string, model: string): string {
  return `${provider}:${model}`;
}

export function isPlusFavoriteModelOrderEnabled(
  plus: Readonly<Record<string, unknown>> | null | undefined,
): boolean {
  return plus?.["plus.workspace.favoriteModelOrder"] !== false;
}

const EMPTY_FAVORITE_MODEL_ORDER: ReadonlyArray<string> = [];

export function readFavoriteModelOrder(
  plus: Readonly<Record<string, unknown>> | null | undefined,
): ReadonlyArray<string> {
  const raw = plus?.[PLUS_FAVORITE_MODEL_ORDER_STORAGE_KEY];
  if (!Array.isArray(raw)) return EMPTY_FAVORITE_MODEL_ORDER;
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result.length > 0 ? result : EMPTY_FAVORITE_MODEL_ORDER;
}

export function sortByFavoriteModelOrder<T>(
  items: ReadonlyArray<T>,
  getKey: (item: T) => string,
  order: ReadonlyArray<string>,
): ReadonlyArray<T> {
  if (order.length === 0 || items.length <= 1) return items;
  const rank = new Map(order.map((key, index) => [key, index] as const));
  return items
    .map((item, index) => ({
      item,
      index,
      rank: rank.get(getKey(item)) ?? Number.MAX_SAFE_INTEGER,
    }))
    .sort((left, right) => left.rank - right.rank || left.index - right.index)
    .map((entry) => entry.item);
}

export function moveFavoriteModelOrder(
  visibleKeys: ReadonlyArray<string>,
  storedOrder: ReadonlyArray<string>,
  targetKey: string,
  direction: "up" | "down",
): ReadonlyArray<string> {
  const orderedVisible = [...sortByFavoriteModelOrder(visibleKeys, (key) => key, storedOrder)];
  const currentIndex = orderedVisible.indexOf(targetKey);
  if (currentIndex === -1) return orderedVisible;
  const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
  if (targetIndex < 0 || targetIndex >= orderedVisible.length) return orderedVisible;
  const swapped = [...orderedVisible];
  const [moved] = swapped.splice(currentIndex, 1);
  if (moved !== undefined) {
    swapped.splice(targetIndex, 0, moved);
  }
  const visibleSet = new Set(swapped);
  const trailingHidden = storedOrder.filter((key) => !visibleSet.has(key));
  return [...swapped, ...trailingHidden];
}

export function reorderFavoriteModelOrder(
  visibleKeys: ReadonlyArray<string>,
  storedOrder: ReadonlyArray<string>,
  fromKey: string,
  toKey: string,
): ReadonlyArray<string> {
  if (fromKey === toKey) return storedOrder;
  const orderedVisible = [...sortByFavoriteModelOrder(visibleKeys, (key) => key, storedOrder)];
  const fromIndex = orderedVisible.indexOf(fromKey);
  const toIndex = orderedVisible.indexOf(toKey);
  if (fromIndex === -1 || toIndex === -1) return orderedVisible;
  const next = [...orderedVisible];
  const [moved] = next.splice(fromIndex, 1);
  if (moved !== undefined) {
    next.splice(toIndex, 0, moved);
  }
  const visibleSet = new Set(next);
  const trailingHidden = storedOrder.filter((key) => !visibleSet.has(key));
  return [...next, ...trailingHidden];
}
