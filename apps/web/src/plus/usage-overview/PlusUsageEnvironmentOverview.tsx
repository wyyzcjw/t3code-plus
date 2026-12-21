import type { EnvironmentUsageStatus } from "@t3tools/client-runtime/state/usage-selection";
import { USAGE_CONTRACT_VERSION, type UsageProviderKind } from "@t3tools/contracts";
import { computeEnvironmentUsageShares } from "@t3tools/shared/plus/usageFilter";
import { formatPercent, formatTokens, formatUsd } from "@t3tools/shared/usageFormat";
import { mergeUsage } from "@t3tools/shared/usageMerge";
import { T, useGT, useLocale } from "gt-react";

import { UsageShareBar } from "~/components/usage/UsageShareBar";
import { cn } from "~/lib/utils";

const ENVIRONMENT_PALETTE = [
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
  selectedEnvironments: readonly EnvironmentUsageStatus[],
  hiddenProviders: ReadonlySet<UsageProviderKind>,
): readonly PlusEnvironmentUsageRow[] {
  const rows: PlusEnvironmentUsageRow[] = [];
  for (const [index, environment] of selectedEnvironments.entries()) {
    if (environment.summary === null) continue;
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
    const single = mergeUsage(
      [
        {
          environmentId: environment.environmentId,
          label: environment.label,
          summary: filteredSummary,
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
      color: ENVIRONMENT_PALETTE[index % ENVIRONMENT_PALETTE.length]!,
    });
  }
  return rows;
}

export function PlusUsageEnvironmentShareBar({
  rows,
  metric,
}: {
  readonly rows: readonly PlusEnvironmentUsageRow[];
  readonly metric: "tokens" | "cost";
}) {
  const gt = useGT();
  const locale = useLocale();
  const shares = computeEnvironmentUsageShares(rows, metric);
  if (shares.length < 2) return null;

  const colorById = new Map(rows.map((row) => [row.environmentId, row.color] as const));
  const format = (value: number) =>
    metric === "tokens" ? formatTokens(value, locale) : formatUsd(value, locale);

  return (
    <div className="flex min-w-0 flex-col gap-1.5" data-plus-usage-env-share="true">
      <UsageShareBar
        label={metric === "tokens" ? gt`Tokens by environment` : gt`Cost by environment`}
        segments={shares.map((entry) => ({
          label: `${entry.label} (${formatPercent(entry.share, undefined, locale)})`,
          value: entry.value,
          color: colorById.get(entry.environmentId) ?? ENVIRONMENT_PALETTE[0],
        }))}
        format={format}
      />
    </div>
  );
}

export function PlusUsageEnvironmentBreakdownTable({
  rows,
  metric,
  loadingClassName,
}: {
  readonly rows: readonly PlusEnvironmentUsageRow[];
  readonly metric: "tokens" | "cost";
  readonly loadingClassName?: string;
}) {
  const locale = useLocale();
  const sorted = rows.toSorted((left, right) => {
    const diff =
      metric === "tokens" ? right.totalTokens - left.totalTokens : right.costUsd - left.costUsd;
    return diff !== 0 ? diff : left.label.localeCompare(right.label);
  });
  const total = sorted.reduce(
    (sum, row) => sum + (metric === "tokens" ? row.totalTokens : row.costUsd),
    0,
  );
  const peak = sorted.reduce(
    (max, row) => Math.max(max, metric === "tokens" ? row.totalTokens : row.costUsd),
    0,
  );

  return (
    <table className="w-full text-sm" data-plus-usage-env-table="true">
      <thead>
        <tr className="border-b border-border text-right text-xs text-muted-foreground">
          <th className="py-2 pr-3 pl-2 text-left font-normal">#</th>
          <th className="w-full py-2 text-left font-normal">
            <T>Environment</T>
          </th>
          <th className="py-2 pl-6 font-normal">
            <T>Cost</T>
          </th>
          <th className="hidden py-2 pl-6 font-normal sm:table-cell">
            <T context="column heading, percentage share">Share</T>
          </th>
          <th className="py-2 pr-2 pl-6 font-normal">
            <T>Tokens</T>
          </th>
        </tr>
      </thead>
      <tbody>
        {sorted.length === 0 ? (
          <tr>
            <td colSpan={5} className="py-6 text-center text-muted-foreground">
              <T>No activity in this window.</T>
            </td>
          </tr>
        ) : (
          sorted.map((row, index) => {
            const value = metric === "tokens" ? row.totalTokens : row.costUsd;
            const share = total > 0 ? value / total : 0;
            const hasBar = value > 0 && peak > 0;
            return (
              <tr
                key={row.environmentId}
                className="border-b border-border/50 text-right whitespace-nowrap text-muted-foreground tabular-nums transition-colors hover:bg-muted/50"
              >
                <td className="py-2.5 pr-3 pl-2 text-left text-xs">{index + 1}</td>
                <td className="py-2.5 text-left whitespace-normal">
                  <div className="flex items-center gap-2 text-foreground">
                    <span
                      aria-hidden
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: row.color }}
                    />
                    <span className="font-medium">{row.label}</span>
                  </div>
                  {hasBar ? (
                    <div aria-hidden className={cn("mt-1.5 h-0.5 max-w-48", loadingClassName)}>
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `max(0.5rem, ${(value / peak) * 100}%)`,
                          backgroundColor: row.color,
                        }}
                      />
                    </div>
                  ) : null}
                </td>
                <td className={cn("py-2.5 pl-6 text-foreground", loadingClassName)}>
                  {formatUsd(row.costUsd, locale)}
                </td>
                <td className={cn("hidden py-2.5 pl-6 sm:table-cell", loadingClassName)}>
                  {formatPercent(share, undefined, locale)}
                </td>
                <td className={cn("py-2.5 pr-2 pl-6 text-foreground", loadingClassName)}>
                  {formatTokens(row.totalTokens, locale)}
                </td>
              </tr>
            );
          })
        )}
      </tbody>
    </table>
  );
}
