// S3 usage workbench: cost / tokens / limits tabs over the Plus usage data
// layer. Incremental to upstream UsagePage (/usage, detailed breakdowns and
// price overrides stay there); this page is the at-a-glance three-tab view
// with estimate provenance, freshness and multi-account quota rings.
import { useState } from "react";
import { T, useGT, useLocale, Var } from "gt-react";
import { RefreshCwIcon } from "lucide-react";
import {
  formatCount,
  formatDateTimeShort,
  formatDayShort,
  formatPercent,
  formatTokens,
  formatUsd,
} from "@t3tools/shared/usageFormat";

import { PROVIDER_PRESENTATION } from "../../components/usage/usageProviders";
import { Button } from "../../components/ui/button";
import { usePrimarySettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { isPlusEnabled } from "../registry";
import { usePlusUsage } from "../usage/usePlusUsage";
import type { PlusQuotaWindow, PlusUsage } from "../usage/types";
import { AccountBadge, QuotaRings } from "./QuotaRings";
import {
  accountLimitRows,
  costLabel,
  costSourceShares,
  dailyBars,
  freshnessView,
  modelCostRows,
  showAccountComparison,
  tokenCategories,
  UNPRICED_PLACEHOLDER,
  workbenchState,
  type WorkbenchTab,
} from "./viewModel";

const cardClass = "rounded-xl border border-border bg-card p-4 shadow-sm";
const mutedClass = "text-xs text-muted-foreground";
const numClass = "tabular-nums";

function providerLabel(provider: string): string {
  const presentation = Object.entries(PROVIDER_PRESENTATION).find(([key]) => key === provider);
  return presentation?.[1].label ?? provider;
}

function providerColor(provider: string): string {
  const presentation = Object.entries(PROVIDER_PRESENTATION).find(([key]) => key === provider);
  return presentation?.[1].color ?? "var(--plus-color-accent)";
}

function FreshnessBar({ usage }: { readonly usage: PlusUsage }) {
  const gt = useGT();
  const locale = useLocale();
  const fresh = freshnessView(usage);
  const timeZone = usage.window.timeZone;
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1", mutedClass)}>
      {fresh.readAt ? (
        <span className={numClass}>
          {gt`Usage data updated ${{ time: formatDateTimeShort(fresh.readAt, timeZone, true, locale) }}`}
        </span>
      ) : null}
      {fresh.limitsCheckedAt ? (
        <span className={numClass}>
          {gt`Limits checked ${{ time: formatDateTimeShort(fresh.limitsCheckedAt, timeZone, true, locale) }}`}
        </span>
      ) : null}
      <span>{gt`Time zone ${{ timeZone }}`}</span>
      {fresh.isRefreshing ? (
        <span>{gt`Rescanning… shown figures are from the previous scan`}</span>
      ) : null}
      {fresh.isStale ? (
        <span className="font-medium text-warning">
          {gt`Data may be stale; figures below are the last successful read, not live`}
        </span>
      ) : null}
      {fresh.isPartial || fresh.hasErrors ? (
        <span className="font-medium text-warning">
          {gt`Some environments failed to report; totals may be incomplete`}
        </span>
      ) : null}
    </div>
  );
}

function CostTab({ usage }: { readonly usage: PlusUsage }) {
  const gt = useGT();
  const locale = useLocale();
  const cost = usage.cost;
  if (cost === null) {
    return (
      <p className={mutedClass}>{gt`No cost data yet. Refresh after some usage is recorded.`}</p>
    );
  }
  const label = costLabel(cost);
  const sourceText = {
    providerReported: gt`Provider-reported`,
    modelPriced: gt`Priced from model rates`,
    unpriced: gt`No known price`,
  } as const;
  return (
    <div className="flex flex-col gap-4">
      <section className={cardClass}>
        <p className={mutedClass}>
          {gt`Last ${{ days: usage.window.days }} days`}
          {label === "reported" ? ` · ${gt`provider-reported cost`}` : ` · ${gt`estimated cost`}`}
        </p>
        <p className={cn("text-4xl font-semibold", numClass)}>{formatUsd(cost.costUsd, locale)}</p>
        {label !== "reported" ? (
          <p className={cn("mt-1", mutedClass)}>
            {gt`Estimate: records without a provider-reported cost are priced from model rates, so this is not a bill.`}
          </p>
        ) : null}
        {label === "estimate-unpriced" ? (
          <p className={cn("mt-1 font-medium text-warning", mutedClass)}>
            {gt`${{ share: formatPercent(cost.unpricedShare, 1, locale) }} of usage has no known price and is excluded, so the real cost is higher.`}
          </p>
        ) : null}
        <dl className="mt-3 flex flex-col gap-1">
          {costSourceShares(cost).map((entry) => (
            <div key={entry.kind} className="flex items-center justify-between gap-3 text-sm">
              <dt className="text-muted-foreground">{sourceText[entry.kind]}</dt>
              <dd className={numClass}>{formatPercent(entry.share, 1, locale)}</dd>
            </div>
          ))}
          {cost.cacheSavingsUsd > 0 ? (
            <div className="flex items-center justify-between gap-3 text-sm">
              <dt className="text-muted-foreground">{gt`Cache savings`}</dt>
              <dd className={numClass}>{formatUsd(cost.cacheSavingsUsd, locale)}</dd>
            </div>
          ) : null}
          {cost.pricingStatus !== null && cost.pricingStatus !== "fresh" ? (
            <p className={mutedClass}>
              {cost.pricingStatus === "cached"
                ? gt`Model prices come from a cached table and may lag current rates.`
                : gt`Model price table is unavailable; unpriced usage cannot be estimated.`}
            </p>
          ) : null}
        </dl>
      </section>

      <section className={cardClass}>
        <h2 className="mb-2 text-sm font-semibold">{gt`By provider`}</h2>
        {cost.providers.length === 0 ? (
          <p className={mutedClass}>{gt`No provider usage in this window.`}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {cost.providers.map((provider) => (
              <li key={provider.provider} className="flex items-center gap-3 text-sm">
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: providerColor(provider.provider) }}
                />
                <span className="min-w-0 flex-1 truncate">{providerLabel(provider.provider)}</span>
                <span className={cn(mutedClass, numClass)}>
                  {formatTokens(provider.totalTokens, locale)} tok
                </span>
                <span className={cn("w-24 text-right", numClass)}>
                  {formatUsd(provider.costUsd, locale)}
                </span>
                <span className={cn("w-16 text-right", mutedClass, numClass)}>
                  {formatPercent(provider.costShare, 1, locale)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={cardClass}>
        <h2 className="mb-2 text-sm font-semibold">{gt`By model`}</h2>
        {cost.models.length === 0 ? (
          <p className={mutedClass}>{gt`No model usage in this window.`}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {modelCostRows(cost).map((row) => (
              <li key={`${row.provider}:${row.model}`} className="flex items-center gap-3 text-sm">
                <span className="min-w-0 flex-1 truncate">
                  {row.model}
                  <span className={cn("ml-2", mutedClass)}>{providerLabel(row.provider)}</span>
                  {row.partiallyUnpriced ? (
                    <span className={cn("ml-2 text-warning", mutedClass)}>
                      {gt`partly unpriced`}
                    </span>
                  ) : null}
                </span>
                <span className={cn(mutedClass, numClass)}>
                  {formatTokens(row.totalTokens, locale)} tok
                </span>
                <span className={cn("w-24 text-right", numClass)}>
                  {row.costUsd === null ? UNPRICED_PLACEHOLDER : formatUsd(row.costUsd, locale)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className={cn("mt-2", mutedClass)}>
          {gt`The dash means no price is known for that model; it is not $0.`}
        </p>
      </section>
    </div>
  );
}

function TokensTab({ usage }: { readonly usage: PlusUsage }) {
  const gt = useGT();
  const locale = useLocale();
  const cost = usage.cost;
  const categories = tokenCategories(usage.merged);
  const bars = dailyBars(usage.daily);
  const categoryText = {
    uncachedInput: gt`Uncached input`,
    cachedInput: gt`Cached input`,
    cacheCreation: gt`Cache creation`,
    output: gt`Output`,
    reasoning: gt`of which reasoning`,
  } as const;
  return (
    <div className="flex flex-col gap-4">
      <section className={cardClass}>
        <p className={mutedClass}>{gt`Total tokens, last ${{ days: usage.window.days }} days`}</p>
        <p className={cn("text-4xl font-semibold", numClass)}>
          {cost ? formatTokens(cost.totalTokens, locale) : UNPRICED_PLACEHOLDER}
        </p>
        {cost ? (
          <p className={cn("mt-1", mutedClass, numClass)}>
            {gt`${{ records: formatCount(cost.records, locale) }} records · ${{ sessions: formatCount(cost.sessions, locale) }} sessions`}
          </p>
        ) : null}
        {categories.length > 0 ? (
          <dl className="mt-3 flex flex-col gap-1">
            {categories.map((category) => (
              <div key={category.kind} className="flex items-center justify-between gap-3 text-sm">
                <dt className="text-muted-foreground">{categoryText[category.kind]}</dt>
                <dd className={numClass}>
                  {formatTokens(category.tokens, locale)}
                  <span className={cn("ml-2", mutedClass)}>
                    {formatPercent(category.share, 1, locale)}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className={cn("mt-2", mutedClass)}>{gt`No token data yet.`}</p>
        )}
      </section>

      <section className={cardClass}>
        <h2 className="mb-1 text-sm font-semibold">{gt`Daily tokens`}</h2>
        <p className={cn("mb-3", mutedClass)}>
          {gt`Calendar days in ${{ timeZone: usage.window.timeZone }}; empty days show as zero.`}
        </p>
        <div className="flex h-36 items-end gap-2" role="img" aria-label={gt`Daily token chart`}>
          {bars.map((bar) => (
            <div key={bar.day} className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <span className={cn(mutedClass, numClass)}>
                {bar.totalTokens > 0 ? formatTokens(bar.totalTokens, locale) : "0"}
              </span>
              <div
                className={cn("w-full rounded-t-lg", bar.isToday ? "bg-primary" : "bg-primary/55")}
                style={{
                  height: `${Math.max(bar.heightRatio * 96, bar.totalTokens > 0 ? 4 : 2)}px`,
                }}
              />
              <span className={cn(mutedClass, numClass)}>
                {bar.isToday ? gt`Today` : formatDayShort(bar.day, locale)}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function WindowLine({ window }: { readonly window: PlusQuotaWindow }) {
  const gt = useGT();
  const locale = useLocale();
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-sm">
      <span className="text-muted-foreground">
        {window.label}
        {window.scoped ? <span className={cn("ml-2", mutedClass)}>{gt`model-scoped`}</span> : null}
      </span>
      <span className={numClass}>
        {gt`${{ used: Math.round(window.usedPercent) }}% used`}
        {window.resetsAt ? (
          <span className={cn("ml-2", mutedClass)}>
            {gt`resets ${{ time: formatDateTimeShort(window.resetsAt, undefined, true, locale) }}`}
          </span>
        ) : null}
      </span>
    </div>
  );
}

function LimitsTab({ usage }: { readonly usage: PlusUsage }) {
  const gt = useGT();
  const locale = useLocale();
  const rows = accountLimitRows(usage);
  const forecast = usage.forecast;
  return (
    <div className="flex flex-col gap-4">
      {rows.length === 0 ? (
        <section className={cardClass}>
          <p className={mutedClass}>
            {gt`No provider limit accounts reported. Connect a provider with quota windows to see 5-hour and 7-day limits here.`}
          </p>
        </section>
      ) : (
        rows.map(({ account, fiveHour, sevenDay, extraWindows }) => (
          <section key={account.key} className={cardClass}>
            <div className="flex items-start gap-4">
              <QuotaRings fiveHour={fiveHour} sevenDay={sevenDay} />
              <div className="min-w-0 flex-1">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  {account.badge && showAccountComparison(usage) ? (
                    <AccountBadge badge={account.badge} />
                  ) : null}
                  <span className="truncate">
                    {account.displayName ?? account.email ?? account.driver}
                  </span>
                  {account.plan ? <span className={mutedClass}>{account.plan}</span> : null}
                  {account.isStale ? (
                    <span className={cn("font-medium text-warning", mutedClass)}>{gt`stale`}</span>
                  ) : null}
                </h2>
                <p className={cn("mb-2", mutedClass, numClass)}>
                  {gt`Outer ring 5-hour · inner ring 7-day · checked ${{ time: formatDateTimeShort(account.checkedAt, usage.window.timeZone, true, locale) }}`}
                </p>
                <div className="flex flex-col gap-1">
                  {fiveHour ? <WindowLine window={fiveHour} /> : null}
                  {sevenDay ? <WindowLine window={sevenDay} /> : null}
                  {extraWindows.map((window) => (
                    <WindowLine key={window.id} window={window} />
                  ))}
                  {account.windows.length === 0 ? (
                    <p className={mutedClass}>{gt`This account reported no quota windows.`}</p>
                  ) : null}
                </div>
              </div>
            </div>
          </section>
        ))
      )}

      <section className={cardClass}>
        <h2 className="mb-1 text-sm font-semibold">{gt`Burn forecast`}</h2>
        {forecast ? (
          <>
            <p className={cn("text-sm", numClass)}>
              {gt`Next 7 days: ${{ low: formatUsd(forecast.projected7dCostUsd.low, locale) }} – ${{ high: formatUsd(forecast.projected7dCostUsd.high, locale) }} (expected ${{ expected: formatUsd(forecast.projected7dCostUsd.expected, locale) }}), about ${{ tokens: formatTokens(forecast.projected7dTokens.expected, locale) }} tokens`}
            </p>
            <p className={cn("mt-1", mutedClass)}>
              <T>
                Based on the mean of the last <Var>{forecast.basedOnDays}</Var> complete days (today
                excluded), shown as a range of mean ± one standard deviation: a trend, not a quote.
              </T>
            </p>
          </>
        ) : (
          <p className={mutedClass}>
            {gt`Not enough complete days yet to forecast. Check back after a full day of usage.`}
          </p>
        )}
      </section>
    </div>
  );
}

export function UsageWorkbenchPage() {
  const gt = useGT();
  const workbenchOn = usePrimarySettings((settings) =>
    isPlusEnabled(settings.plus, "plus.usage.workbench"),
  );
  const usage = usePlusUsage({ days: 7 });
  const [tab, setTab] = useState<WorkbenchTab>("cost");
  const state = workbenchState(workbenchOn, usage);
  const tabs: ReadonlyArray<{ readonly id: WorkbenchTab; readonly label: string }> = [
    { id: "cost", label: gt`Cost` },
    { id: "tokens", label: gt`Tokens` },
    { id: "limits", label: gt`Limits` },
  ];

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 overflow-y-auto p-4 sm:p-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{gt`Usage workbench`}</h1>
          <FreshnessBar usage={usage} />
        </div>
        {state === "ready" || state === "empty" || state === "error" ? (
          <Button
            variant="outline"
            size="sm"
            disabled={usage.freshness.isRefreshing}
            onClick={() => void usage.refresh()}
          >
            <RefreshCwIcon aria-hidden />
            {gt`Refresh`}
          </Button>
        ) : null}
      </header>

      {state === "disabled-workbench" || state === "disabled-data-layer" ? (
        <section className={cardClass}>
          <p className="text-sm">
            {state === "disabled-workbench"
              ? gt`The usage workbench is turned off. Enable “Usage workbench” under Settings → T3 Code Plus to use this page.`
              : gt`The usage data layer is turned off, so the workbench has nothing to show and collects nothing. Enable “Usage data layer” under Settings → T3 Code Plus.`}
          </p>
        </section>
      ) : state === "pending" ? (
        <section className={cardClass} aria-busy>
          <p className={mutedClass}>{gt`Loading usage…`}</p>
          <div className="mt-3 flex flex-col gap-2" aria-hidden>
            {[0, 1, 2].map((row) => (
              <div key={row} className="h-4 rounded-lg bg-border opacity-50" />
            ))}
          </div>
        </section>
      ) : state === "error" ? (
        <section className={cardClass}>
          <p className="text-sm font-medium text-destructive">{gt`Usage collection failed.`}</p>
          {usage.errors.map((error) => (
            <p key={error} className={cn("mt-1 break-words", mutedClass)}>
              {error}
            </p>
          ))}
          <p className={cn("mt-2", mutedClass)}>
            {gt`No figures are shown rather than stale ones. Try Refresh.`}
          </p>
        </section>
      ) : (
        <>
          <div
            role="tablist"
            aria-label={gt`Usage workbench tabs`}
            className="flex gap-1 rounded-xl border border-border bg-card p-1"
          >
            {tabs.map((entry) => (
              <button
                key={entry.id}
                role="tab"
                aria-selected={tab === entry.id}
                onClick={() => setTab(entry.id)}
                className={cn(
                  "min-h-10 flex-1 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                  tab === entry.id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {entry.label}
              </button>
            ))}
          </div>
          {state === "empty" ? (
            <section className={cardClass}>
              <p className={mutedClass}>
                {gt`Nothing recorded yet in this window. Cost, tokens and limits will appear here once usage is collected.`}
              </p>
            </section>
          ) : tab === "cost" ? (
            <CostTab usage={usage} />
          ) : tab === "tokens" ? (
            <TokensTab usage={usage} />
          ) : (
            <LimitsTab usage={usage} />
          )}
        </>
      )}
    </main>
  );
}
