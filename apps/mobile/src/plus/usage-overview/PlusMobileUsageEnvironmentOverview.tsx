import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { UsageProviderKind, UsageSummary } from "@t3tools/contracts/usage";
import {
  buildPlusEnvironmentUsageRows,
  computeEnvironmentUsageShares,
} from "@t3tools/shared/plus/usageFilter";
import { formatCount, formatPercent, formatTokens, formatUsd } from "@t3tools/shared/usageFormat";
import { msg, part, plural, useGT, useMessages } from "gt-react-native";
import { View } from "react-native";

import { AppText as Text } from "../../components/ui/AppText";
import { SettingsSection } from "../../features/settings/components/SettingsSection";
import { useFormattingLocale } from "../../i18n/formattingLocale";
import { cn } from "../../lib/cn";

export function PlusMobileUsageEnvironmentOverview(props: {
  readonly selectedEnvironments: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly label: string;
    readonly summary: UsageSummary | null;
  }>;
  readonly hiddenProviders: ReadonlySet<UsageProviderKind>;
  readonly metric: "cost" | "tokens";
  readonly wide: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const locale = useFormattingLocale();

  const rows = buildPlusEnvironmentUsageRows(props.selectedEnvironments, props.hiddenProviders);
  const shares = computeEnvironmentUsageShares(rows, props.metric);
  if (shares.length < 2) return null;

  const rowById = new Map(rows.map((row) => [row.environmentId, row] as const));
  const cost = props.metric === "cost";

  return (
    <SettingsSection title={gt`By environment`}>
      <View className="gap-4 p-4">
        <View className="gap-2.5">
          <View className="h-2.5 w-full flex-row overflow-hidden rounded-full bg-surface-muted">
            {shares.map((entry) => {
              const row = rowById.get(entry.environmentId);
              return (
                <View
                  key={entry.environmentId}
                  style={{
                    flex: Math.max(0.02, entry.share),
                    backgroundColor: row?.color ?? "#2563eb",
                  }}
                />
              );
            })}
          </View>
          <View className="flex-row flex-wrap gap-x-4 gap-y-1.5">
            {shares.map((entry) => {
              const row = rowById.get(entry.environmentId);
              return (
                <View key={entry.environmentId} className="flex-row items-center gap-1.5">
                  <View
                    className="size-2 rounded-full"
                    style={{ backgroundColor: row?.color ?? "#2563eb" }}
                  />
                  <Text className="text-xs font-t3-medium text-foreground">{entry.label}</Text>
                  <Text className="text-xs tabular-nums text-foreground-muted">
                    {formatPercent(entry.share, undefined, locale)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        <View className="flex-row flex-wrap gap-y-4">
          {shares.map((entry, index) => {
            const row = rowById.get(entry.environmentId);
            const sessionsCount = row?.sessions ?? 0;
            const formattedSessions = formatCount(sessionsCount, locale);
            const sessions = m(
              msg`${plural({ count: sessionsCount }, { one: part`${{ formatted: formattedSessions }} session`, other: part`${{ formatted: formattedSessions }} sessions` })}`,
            );
            const amount = formatUsd(entry.costUsd, locale);
            const tokens = formatTokens(entry.totalTokens, locale);
            const share = formatPercent(entry.share, undefined, locale);
            return (
              <View
                key={entry.environmentId}
                className={cn(
                  "flex-row items-center gap-3",
                  props.wide ? (index % 2 === 0 ? "w-1/2 pr-4" : "w-1/2 pl-4") : "w-full",
                )}
              >
                <View
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: row?.color ?? "#2563eb" }}
                />
                <View className="min-w-0 flex-1 gap-0.5">
                  <Text className="text-base font-t3-medium text-foreground" numberOfLines={1}>
                    {entry.label}
                  </Text>
                  <Text className="text-sm tabular-nums text-foreground-muted">
                    {`${share} · ${sessions}`}
                  </Text>
                </View>
                <View className="max-w-[46%] items-end gap-0.5">
                  <Text className="text-base font-t3-medium tabular-nums text-foreground">
                    {cost ? amount : tokens}
                  </Text>
                  <Text className="text-sm tabular-nums text-foreground-muted">
                    {cost ? tokens : amount}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </SettingsSection>
  );
}
