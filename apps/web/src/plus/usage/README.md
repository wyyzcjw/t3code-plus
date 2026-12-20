# Plus usage data layer (E5 + S3)

One web-side aggregation layer over existing upstream data. No new server
collection: cost/tokens come from `useUsage` (usage summary merge), quota
windows from `collectLimitAccounts` over environment presentations.

## API

```ts
const usage = usePlusUsage({
  days: 7, // timeline length, default 7
  timeZone: "Asia/Shanghai", // day boundaries, default client local zone
  context: activeContextWindow, // optional thread snapshot passthrough
  streaming: { isStreaming, samples }, // optional tok/s source
});
```

`PlusUsage` fields:

- `status`: `disabled | pending | ready | partial | error`. Disabled means
  `plus.usage.dataLayer` is off: no usage request was issued, render nothing.
- `accounts`: every limit account (multi-provider, multi-account), each with
  normalized `windows`, worst unscoped `fiveHour` / `sevenDay` slot, and a
  corner `badge` (`letter` + `colorKey` + same-driver `index`; null when
  `plus.usage.multiAccountBadges` is off).
- `byDriver`: accounts grouped by driver with group-worst slots, for rings.
- `cost`: `costUsd` with `isEstimate`, provider-reported / model-priced /
  unpriced shares, pricing status, token totals, provider/model breakdowns.
  Null until a summary answers.
- `daily`: exactly `days` entries ending today in `timeZone`, empty days 0.
- `forecast`: next-7-days burn interval from the mean of complete days
  (today excluded), or null with no complete day.
- `context`: normalized thread context occupancy, `unavailable` when the
  caller passes no snapshot (the layer owns no thread), `disabled` when off.
- `streaming`: tok/s `reported` by caller, `derived` from cumulative
  samples, or `unavailable`; `disabled` when `plus.usage.tokPerSecond` off.
- `freshness`: `readAt`, `limitsCheckedAt`, `ageMs`, `isStale` (default
  10 min), `isPending`, `isPartial`, `isRefreshing`.
- `merged`: upstream `MergedUsage` escape hatch for workbench detail.
- `refresh()`: re-read summaries; no-op while disabled.

Pure helpers (`aggregate.ts`) are exported for reuse and unit-tested in
`aggregate.test.ts`: window normalization, daily fill, burn forecast,
staleness, tok/s derivation.
