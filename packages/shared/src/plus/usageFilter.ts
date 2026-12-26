import {
  USAGE_CONTRACT_VERSION,
  type UsageProviderKind,
  type UsageSummary,
} from "@t3tools/contracts/usage";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { mergeUsage, sourceIdentity } from "../usageMerge.ts";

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

export const PLUS_ENVIRONMENT_USAGE_PALETTE = [
  "#2563eb",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#f97316",
] as const;

export interface PlusEnvironmentUsageRow {
  readonly environmentId: string;
  readonly label: string;
  readonly totalTokens: number;
  readonly costUsd: number;
  readonly sessions: number;
  readonly color: string;
}

export function buildPlusEnvironmentUsageRows(
  environments: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly label: string;
    readonly summary: UsageSummary | null;
  }>,
  hiddenProviders: ReadonlySet<UsageProviderKind>,
): ReadonlyArray<PlusEnvironmentUsageRow> {
  const prepared = environments
    .map((environment, index) => {
      if (environment.summary === null) return null;
      const filteredSummary =
        hiddenProviders.size === 0
          ? environment.summary
          : {
              ...environment.summary,
              sources: environment.summary.sources.filter(
                (source) => !hiddenProviders.has(source.fingerprint.provider),
              ),
              buckets: environment.summary.buckets.filter(
                (bucket) => !hiddenProviders.has(bucket.provider),
              ),
            };
      return { environment, index, filteredSummary };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const sourceKey = sourceIdentity(
    prepared.flatMap((entry) => entry.filteredSummary.sources.map((source) => source.fingerprint)),
  );
  const claimedSourceKeys = new Set<string>();
  const rows: PlusEnvironmentUsageRow[] = [];

  for (const { environment, index, filteredSummary } of prepared) {
    const providerSourceCounts = new Map<UsageProviderKind, number>();
    for (const source of filteredSummary.sources) {
      providerSourceCounts.set(
        source.fingerprint.provider,
        (providerSourceCounts.get(source.fingerprint.provider) ?? 0) + 1,
      );
    }
    const keptSources = [];
    const keptSourcePathsByProvider = new Map<UsageProviderKind, Set<string>>();
    const excludedProvidersWithSingleSource = new Set<UsageProviderKind>();
    for (const source of filteredSummary.sources) {
      const key = sourceKey(source.fingerprint);
      if (claimedSourceKeys.has(key)) {
        if ((providerSourceCounts.get(source.fingerprint.provider) ?? 0) === 1) {
          excludedProvidersWithSingleSource.add(source.fingerprint.provider);
        }
        continue;
      }
      claimedSourceKeys.add(key);
      keptSources.push(source);
      const paths = keptSourcePathsByProvider.get(source.fingerprint.provider) ?? new Set<string>();
      paths.add(source.fingerprint.resolvedHomePath);
      keptSourcePathsByProvider.set(source.fingerprint.provider, paths);
    }
    const dedupedSummary =
      keptSources.length === filteredSummary.sources.length
        ? filteredSummary
        : {
            ...filteredSummary,
            sources: keptSources,
            buckets: filteredSummary.buckets.filter((bucket) => {
              if (bucket.sourcePath !== undefined) {
                return (
                  keptSourcePathsByProvider.get(bucket.provider)?.has(bucket.sourcePath) ?? false
                );
              }
              return !excludedProvidersWithSingleSource.has(bucket.provider);
            }),
          };
    const single = mergeUsage(
      [
        {
          environmentId: environment.environmentId,
          label: environment.label,
          summary: dedupedSummary,
        },
      ],
      USAGE_CONTRACT_VERSION,
    );
    if (single.totalTokens <= 0 && single.costUsd <= 0) continue;
    rows.push({
      environmentId: environment.environmentId,
      label: environment.label,
      totalTokens: single.totalTokens,
      costUsd: single.costUsd,
      sessions: single.sessions,
      color:
        PLUS_ENVIRONMENT_USAGE_PALETTE[index % PLUS_ENVIRONMENT_USAGE_PALETTE.length] ?? "#2563eb",
    });
  }
  return rows;
}
