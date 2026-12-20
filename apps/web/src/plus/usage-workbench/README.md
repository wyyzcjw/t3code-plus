# Plus usage workbench (S3)

Three tabs — cost, tokens, limits — over the shared Plus usage data layer
(`plus/usage`, `usePlusUsage`). Information architecture follows the
stardust usage workbench (zds-xiaoxin/stardust, copied/rewritten with the
owner's permission for this private fork); visuals are redone on Plus
tokens, no stardust styling or cleanup page.

Relation to upstream `UsagePage` (`/usage`): upstream stays the detailed
breakdown (hourly charts, price overrides, model dialog, access reads).
The workbench is the at-a-glance view: estimate provenance and source
shares, unpriced models as "—" (never $0), 7-day token timeline with
zero-filled empty days, multi-account 5h/7d quota rings with resets, and a
burn-forecast interval. Both read the same upstream usage summary, so
figures agree; the workbench adds no collection of its own.

Switches: `plus.usage.workbench` (default on, depends on
`plus.usage.dataLayer`). Either off removes the sidebar entry entirely;
the route then explains which switch is off instead of showing data.

`QuotaRings` / `AccountBadge` / `badgeColor` are the shared drawing for
E5 topbar rings and corner badges: same account, same letter, same color.
