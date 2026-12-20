# Plus usage rings (E5 topbar)

Topbar quota display over the shared usage data layer (`../usage`): every
number comes from `usePlusUsage`, so the rings, the capsule and the S3
workbench agree at the same instant. Adapted from t3code-enhancer's
`usage-rings` module (concentric 5h/7d rings, context occupancy, streaming
tok/s, machine-load rings, multi-account badges) as source React components
instead of DOM injection.

## Switches

- `plus.usage.topbar`: `rings` (default, concentric outer 7d / inner 5h) /
  `capsule` (5h/7d percentages in a pill) / `off`.
- `plus.usage.dataLayer` off hides the topbar entirely and issues no request.
- `plus.usage.tokPerSecond` (default on): streaming speed, derived by the
  data layer from cumulative output-token samples the caller forwards.
- `plus.usage.loadRings` (default off): CPU / memory / disk rings over the
  upstream `liveHostResources` source the thread details panel uses; the
  polling subscription exists only while the switch is on, and the rings
  hide while the environment is disconnected.
- `plus.usage.multiAccountBadges` (default on): corner letter badge, shown
  only when same-driver accounts need telling apart or an account carries an
  accent color.

Switches are read from the thread environment's `settings.plus` record.
Hovering (or focusing) the topbar item opens the stats card: per-window
used/remaining, reset time and countdown, other accounts, context tokens,
streaming speed, update time and stale state. Clicking refreshes.

## Wiring

`ChatView` renders `<PlusUsageTopbar>` into the `ChatHeader` trailing slot,
passing the active driver, the `ContextWindowSnapshot`
(`deriveLatestContextWindowSnapshot`) as `context`, and the existing
streaming state (`phase` + cumulative `outputTokens`) as `streaming`; both
are forwarded to `usePlusUsage` options. No other upstream surface changes.
