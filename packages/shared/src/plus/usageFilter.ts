export function toggleExclusiveFromAll<T>(
  current: ReadonlySet<T> | null,
  item: T,
  allItems: ReadonlyArray<T>,
): ReadonlySet<T> | null {
  if (allItems.length <= 1) return null;
  if (current === null) {
    return new Set([item]);
  }
  const next = new Set(current);
  if (next.has(item)) {
    next.delete(item);
  } else {
    next.add(item);
  }
  if (next.size === 0 || next.size >= allItems.length) {
    return null;
  }
  return next;
}

export function isExclusiveFilterItemChecked<T>(current: ReadonlySet<T> | null, item: T): boolean {
  return current !== null && current.has(item);
}

export function toggleExclusiveProviderFilter<T>(
  hiddenProviders: ReadonlySet<T>,
  provider: T,
  allProviders: ReadonlyArray<T>,
): ReadonlyArray<T> {
  if (allProviders.length <= 1) return [];
  const allVisible = hiddenProviders.size === 0;
  const selected = allVisible
    ? null
    : new Set(allProviders.filter((candidate) => !hiddenProviders.has(candidate)));
  const nextSelected = toggleExclusiveFromAll(selected, provider, allProviders);
  if (nextSelected === null) return [];
  return allProviders.filter((candidate) => !nextSelected.has(candidate));
}

export interface EnvironmentUsageShareEntry {
  readonly environmentId: string;
  readonly label: string;
  readonly totalTokens: number;
  readonly costUsd: number;
  readonly value: number;
  readonly share: number;
}

export function computeEnvironmentUsageShares(
  environments: ReadonlyArray<{
    readonly environmentId: string;
    readonly label: string;
    readonly totalTokens: number;
    readonly costUsd: number;
  }>,
  metric: "tokens" | "cost",
): ReadonlyArray<EnvironmentUsageShareEntry> {
  const contributing = environments
    .map((entry) => ({
      ...entry,
      value: metric === "tokens" ? entry.totalTokens : entry.costUsd,
    }))
    .filter((entry) => entry.value > 0);
  if (contributing.length < 2) return [];
  const total = contributing.reduce((sum, entry) => sum + entry.value, 0);
  if (total <= 0) return [];
  return [...contributing]
    .sort((left, right) => right.value - left.value || left.label.localeCompare(right.label))
    .map((entry) => ({
      ...entry,
      share: entry.value / total,
    }));
}
