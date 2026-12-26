import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { UsageProviderKind, UsageSummary } from "@t3tools/contracts/usage";
import {
  buildPlusEnvironmentUsageRows,
  computeEnvironmentUsageShares,
} from "@t3tools/shared/plus/usageFilter";
import { formatCount, formatPercent, formatTokens, formatUsd } from "@t3tools/shared/usageFormat";
import { msg, part, plural } from "gt-i18n";
import { Text, View } from "nitro-ui-renderer";

import { useFormattingLocale, useMessages } from "../../i18n/messages.ts";
import { useTheme } from "../../ui/theme.ts";

export function PlusNitroUsageEnvironmentOverview(props: {
  readonly selectedEnvironments: ReadonlyArray<{
    readonly environmentId: EnvironmentId;
    readonly label: string;
    readonly summary: UsageSummary | null;
  }>;
  readonly hiddenProviders: ReadonlySet<UsageProviderKind>;
  readonly metric: "cost" | "tokens";
}) {
  const theme = useTheme();
  const m = useMessages();
  const locale = useFormattingLocale();

  const rows = buildPlusEnvironmentUsageRows(props.selectedEnvironments, props.hiddenProviders);
  const shares = computeEnvironmentUsageShares(rows, props.metric);
  if (shares.length < 2) return null;

  const rowById = new Map(rows.map((row) => [row.environmentId, row] as const));
  const cost = props.metric === "cost";

  return (
    <View layout={{ gap: 8, paddingTop: 12 }}>
      <Text fontSize={15} color={theme.secondary} layout={{ paddingLeft: 20 }}>
        {m(msg("By environment"))}
      </Text>
      <View
        layout={{ overflow: "hidden", gap: 16, padding: 16 }}
        style={{ background: theme.groupedCard, cornerRadius: 24, cornerCurve: "continuous" }}
      >
        <View layout={{ gap: 10 }}>
          <View
            layout={{ flexDirection: "row", height: 10, overflow: "hidden" }}
            style={{ background: theme.separator, cornerRadius: 5 }}
          >
            {shares.map((entry) => {
              const row = rowById.get(entry.environmentId);
              return (
                <View
                  key={entry.environmentId}
                  layout={{ flex: Math.max(0.02, entry.share) }}
                  style={{ background: row?.color ?? "#2563eb" }}
                />
              );
            })}
          </View>
          <View layout={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
            {shares.map((entry) => {
              const row = rowById.get(entry.environmentId);
              return (
                <View
                  key={entry.environmentId}
                  layout={{ flexDirection: "row", alignItems: "center", gap: 6 }}
                >
                  <View
                    layout={{ width: 8, height: 8 }}
                    style={{ background: row?.color ?? "#2563eb", cornerRadius: 4 }}
                  />
                  <Text fontSize={12} fontWeight="medium" color={theme.foreground}>
                    {entry.label}
                  </Text>
                  <Text fontSize={12} color={theme.secondary}>
                    {formatPercent(entry.share, undefined, locale)}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        <View layout={{ gap: 12 }}>
          {shares.map((entry) => {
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
                layout={{ flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                <View
                  layout={{ width: 10, height: 10 }}
                  style={{ background: row?.color ?? "#2563eb", cornerRadius: 5 }}
                />
                <View layout={{ flex: 1, gap: 2 }}>
                  <Text fontSize={15} color={theme.foreground} numberOfLines={1}>
                    {entry.label}
                  </Text>
                  <Text fontSize={12} color={theme.secondary} numberOfLines={1}>
                    {`${share} · ${sessions}`}
                  </Text>
                </View>
                <View layout={{ alignItems: "flex-end", gap: 2 }}>
                  <Text fontSize={15} fontWeight="medium" color={theme.foreground}>
                    {cost ? amount : tokens}
                  </Text>
                  <Text fontSize={12} color={theme.secondary}>
                    {cost ? tokens : amount}
                  </Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}
