export const PLUS_PROVIDER_ORDER_STORAGE_KEY = "plus.workspace.providerOrder.list";
const EMPTY_PROVIDER_ORDER: ReadonlyArray<string> = [];

export function readProviderInstanceOrder(
  plus: Readonly<Record<string, unknown>> | null | undefined,
): ReadonlyArray<string> {
  const raw = plus?.[PLUS_PROVIDER_ORDER_STORAGE_KEY];
  if (!Array.isArray(raw)) return EMPTY_PROVIDER_ORDER;
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== "string") continue;
    const trimmed = entry.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }
  return result.length > 0 ? result : EMPTY_PROVIDER_ORDER;
}

export function isPlusProviderOrderEnabled(
  plus: Readonly<Record<string, unknown>> | null | undefined,
): boolean {
  return plus?.["plus.workspace.providerOrder"] !== false;
}

export function sortByProviderInstanceOrder<T>(
  items: ReadonlyArray<T>,
  getId: (item: T) => string,
  order: ReadonlyArray<string>,
): ReadonlyArray<T> {
  if (order.length === 0 || items.length <= 1) return items;
  const rank = new Map(order.map((id, index) => [id, index] as const));
  return items
    .map((item, index) => ({
      item,
      index,
      rank: rank.get(getId(item)) ?? Number.MAX_SAFE_INTEGER,
    }))
    .sort((left, right) => left.rank - right.rank || left.index - right.index)
    .map((entry) => entry.item);
}

export function moveProviderInstanceOrder(
  visibleIds: ReadonlyArray<string>,
  storedOrder: ReadonlyArray<string>,
  instanceId: string,
  direction: "up" | "down",
): ReadonlyArray<string> {
  const orderedVisible = [...sortByProviderInstanceOrder(visibleIds, (id) => id, storedOrder)];
  const currentIndex = orderedVisible.indexOf(instanceId);
  if (currentIndex === -1) return orderedVisible;
  const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;
  if (targetIndex < 0 || targetIndex >= orderedVisible.length) return orderedVisible;
  const swapped = [...orderedVisible];
  const [moved] = swapped.splice(currentIndex, 1);
  if (moved !== undefined) {
    swapped.splice(targetIndex, 0, moved);
  }
  const visibleSet = new Set(swapped);
  const trailingHidden = storedOrder.filter((id) => !visibleSet.has(id));
  return [...swapped, ...trailingHidden];
}
