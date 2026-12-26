import type { ReactNode } from "react";
import { useGT, useMessages } from "gt-react";
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";
import {
  remainingPercent,
  type LimitPool,
  type LimitAccount,
  type LimitPresentations,
} from "@t3tools/shared/usageLimits";
import {
  unhiddenLimitAccount,
  type PlusUsageDisplayPreferences,
  type PlusUsageCardPreference,
} from "@t3tools/shared/plus/usageModelPresentation";
import { formatResetsIn } from "@t3tools/shared/usageLimitsCopy";
import { providerClients } from "../../components/settings/providerDriverMeta";

// Failed sources can retain their last successful windows. Keep the native error notice but never recommend stale data.
export function accountPresentations(presentations: LimitPresentations): LimitPresentations {
  return new Map(
    Array.from(presentations, ([id, presentation]) => {
      const config = presentation.serverConfig;
      if (!config?.usageLimitSources?.some((source) => source.error))
        return [id, presentation] as const;
      return [
        id,
        {
          ...presentation,
          serverConfig: {
            ...config,
            usageLimitSources: config.usageLimitSources.filter((source) => !source.error),
          },
        },
      ] as const;
    }),
  );
}

function primary(account: LimitAccount, kind: "session" | "weekly") {
  const windows = account.limits.windows.filter(
    (w) =>
      w.kind === kind &&
      (w.windowDurationMins == null || w.windowDurationMins === (kind === "session" ? 300 : 10080)),
  );
  const generic = (w: ServerProviderUsageWindow) => /^(session|weekly)$/i.test(w.label);
  if (account.driver === "antigravity")
    return (
      windows.find((w) => /^gemini-/i.test(w.id) || /^gemini\b/i.test(w.label)) ??
      windows.find(generic)
    );
  const common = windows.filter((w) => !w.modelIds?.length && !w.providerIds?.length);
  return (
    common.find((w) => /^(weekly|session|five_hour|seven_day)$/i.test(w.id)) ??
    common.find(generic) ??
    (account.driver === "claudeAgent" ? undefined : common[0])
  );
}

function accountRow(account: LimitAccount) {
  const session = primary(account, "session");
  const week = primary(account, "weekly");
  const extra = account.limits.windows.filter((w) => w !== session && w !== week);
  return { account, session, week, extra };
}

function summarizeAccounts(
  pool: LimitPool,
  now: number,
  card: PlusUsageCardPreference | undefined,
) {
  const rows = pool.accounts.map(accountRow);
  const recommendationRows = card
    ? rows.flatMap((row) => {
        const account = unhiddenLimitAccount(row.account, card);
        return !account ? [] : [account === row.account ? row : accountRow(account)];
      })
    : rows;
  const candidates = recommendationRows.filter(
    ({ account, session, week }) =>
      !account.limits.unavailable &&
      !account.limits.needsUsageAccess &&
      session &&
      week &&
      session.usedPercent < 100 &&
      week.usedPercent < 90 &&
      Date.parse(week.resetsAt ?? "") > now &&
      (!session.resetsAt || Date.parse(session.resetsAt) > now),
  );
  candidates.sort(
    (a, b) =>
      Date.parse(a.week!.resetsAt!) - Date.parse(b.week!.resetsAt!) ||
      a.week!.usedPercent - b.week!.usedPercent,
  );
  const picked = recommendationRows.length > 1 ? candidates[0] : undefined;
  const single = recommendationRows.length === 1 ? recommendationRows[0] : undefined;
  const representative =
    single &&
    !single.account.limits.unavailable &&
    !single.account.limits.needsUsageAccess &&
    (single.session || single.week) &&
    [single.session, single.week].every(
      (w) => !w || (w.usedPercent < 100 && (!w.resetsAt || Date.parse(w.resetsAt) > now)),
    )
      ? single
      : picked;
  return { rows, picked, representative };
}

function WindowBar({
  window,
  label,
  now,
  color,
  small = false,
}: {
  window: ServerProviderUsageWindow | undefined;
  label: string;
  now: number;
  color: string;
  small?: boolean;
}) {
  const m = useMessages();
  const gt = useGT();
  const pct = window ? remainingPercent(window) : null;
  const low = pct !== null && pct < 15;
  return (
    <div className="min-w-0 text-xs text-muted-foreground">
      <div className="flex items-baseline justify-between gap-1">
        <span>{label}</span>
        <strong className={low ? "text-destructive" : "text-foreground"}>
          <span className={small ? "text-sm" : "text-xl"}>{pct === null ? "–" : pct + "%"}</span>
        </strong>
      </div>
      {window && (
        <>
          <div
            className={
              small
                ? "my-1 h-1 overflow-hidden rounded-full bg-secondary"
                : "my-1 h-1.5 overflow-hidden rounded-full bg-secondary"
            }
          >
            <div
              className="h-full rounded-full"
              style={{ width: pct + "%", backgroundColor: low ? "var(--destructive)" : color }}
            />
          </div>
          {formatResetsIn(window, now, m) ?? gt`Reset time unknown`}
        </>
      )}
    </div>
  );
}

export function AccountLimits({
  pools,
  revealedPreferences,
  now,
  multiple,
  renderName,
  barColor,
}: {
  pools: readonly LimitPool[];
  revealedPreferences?: PlusUsageDisplayPreferences | undefined;
  now: number;
  multiple: boolean;
  renderName: (account: LimitAccount) => ReactNode;
  barColor: (driver: LimitPool["driver"]) => string;
}) {
  const gt = useGT();
  const m = useMessages();
  const groups = pools.map((pool) => ({
    ...summarizeAccounts(pool, now, revealedPreferences?.cards?.[pool.driver]),
    driver: pool.driver,
    label: providerClients.get(pool.driver)?.label ?? pool.driver,
    color: pool.driver === "codex" ? "var(--success)" : barColor(pool.driver),
  }));
  return (
    <div className="@container/accounts min-w-0 space-y-3 text-sm tabular-nums wrap-anywhere">
      <div className="mb-4 grid gap-2.5 @min-[541px]/accounts:grid-cols-3">
        {groups.map(({ driver, label, color, representative: row }) => {
          const pct = row?.session ? remainingPercent(row.session) : null;
          const low = pct !== null && pct < 15;
          const tone = low ? "var(--destructive)" : color;
          return (
            <div
              key={driver}
              className="flex min-h-20 min-w-0 items-center gap-3 rounded-2xl p-3.5 text-xs text-muted-foreground"
              style={{ backgroundColor: `color-mix(in srgb, ${tone} 12%, transparent)` }}
            >
              {pct !== null && (
                <span
                  aria-label={gt`5h remaining`}
                  role="img"
                  className="grid size-13 shrink-0 place-items-center rounded-full"
                  style={{
                    background: `conic-gradient(${tone} ${pct}%, color-mix(in srgb, ${tone} 22%, transparent) 0)`,
                  }}
                >
                  <strong className="grid size-10 place-items-center rounded-full bg-background text-sm text-foreground">
                    {pct}%
                  </strong>
                </span>
              )}
              <div className="min-w-0">
                {label}
                {low && <> · {gt`Running low`}</>}
                <div className="flex min-w-0 text-base font-semibold text-foreground">
                  {row ? renderName(row.account) : gt`No recommendation`}
                </div>
                {low && row?.session ? (
                  (formatResetsIn(row.session, now, m) ?? gt`Reset time unknown`)
                ) : row?.week ? (
                  <>
                    {gt`7d remaining`} · {remainingPercent(row.week)}%
                  </>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      {groups.map(({ driver, label, color, rows, picked }) => (
        <section key={driver} className="overflow-hidden rounded-2xl border">
          <h2 className="flex items-center gap-2 px-4 py-2.5 font-semibold">
            <span className="size-2 rounded-full" style={{ backgroundColor: color }} />
            {label}
            <span className="text-xs font-normal text-muted-foreground">({rows.length})</span>
          </h2>
          {rows.map((row) => {
            const { account, session, week, extra } = row;
            return (
              <div
                key={account.key}
                className="grid grid-cols-2 items-start gap-x-6 gap-y-2.5 border-t px-4 py-3 @min-[541px]/accounts:grid-cols-[120px_1fr_1fr]"
                style={{
                  backgroundColor:
                    picked?.account.key === account.key
                      ? `color-mix(in srgb, ${color} 7%, transparent)`
                      : undefined,
                }}
              >
                <div className="col-span-full min-w-0 self-center @min-[541px]/accounts:col-span-1">
                  <div className="flex text-sm font-semibold">{renderName(account)}</div>
                  {picked?.account.key === account.key && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <span className="size-1.5 rounded-full" style={{ backgroundColor: color }} />
                      {gt`Recommended`}
                    </div>
                  )}
                  <div className="text-xs text-muted-foreground">
                    {account.sourceLabel ??
                      (multiple ? account.environments.map((e) => e.label).join(" · ") : null)}
                  </div>
                </div>
                <WindowBar window={session} label={gt`5h remaining`} now={now} color={color} />
                <WindowBar window={week} label={gt`7d remaining`} now={now} color={color} />
                {extra.length > 0 && (
                  <div className="col-span-full grid grid-cols-2 gap-x-6 gap-y-2 @min-[541px]/accounts:col-start-2">
                    {extra.map((w) => (
                      <WindowBar
                        key={w.kind + ":" + w.id}
                        window={w}
                        label={w.label}
                        now={now}
                        color={color}
                        small
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
