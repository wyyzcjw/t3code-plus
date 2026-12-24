# Plus usage rings (E5 composer bottom bar & topbar)

Composer bottom-bar and topbar quota/context/speed display adapted 1:1 from
t3code-enhancer's `usage-rings` module (`usage-rings-ui.mjs`) as source React
components instead of DOM injection.

## Switches

- `plus.usage.topbar`:
  - `rings` (default, E5 1:1): mounts `PlusComposerQuotaRing` (5h/7d concentric
    dual ring + 288px usage popover) in the composer footer left slot and
    `PlusComposerContextRing` (context % · live/last-turn `tok/s` + 288px stats
    popover) in the composer footer right slot before the model picker. The
    header `PlusUsageTopbar` deduplicates itself and only renders opt-in
    `MachineLoadRings` when `plus.usage.loadRings` is on.
    Thread details share the same quota and context rings. Optional load
    cards share the live resources query with the header and T14 history.
  - `off` restores the native detail rows or the separately enabled T14/T15 views.
- `plus.usage.dataLayer` off hides all E5 surfaces and issues no request or
  live subscription.
- `plus.usage.tokPerSecond` (default on): live streaming speed via an isolated
  `appAtomRegistry.subscribe(environmentThreadDetails.threadAtom(ref))`
  subscription inside `PlusComposerContextRing` (never re-rendering `ChatView`)
  plus completed last-turn output rate.
- `plus.usage.loadRings` (default off): CPU / memory / disk rings over the
  upstream `liveHostResources` source; hides while disconnected.
- `plus.usage.multiAccountBadges` (default on): corner letter badge for
  multi-account disambiguation.

## Wiring

- `ChatComposer` renders `PlusComposerQuotaRing` in its left footer slot and
  `PlusComposerContextRing` immediately before `ComposerControlsBar`.
- `ChatView` passes `plusContextWindow={activeContextWindow}` to `ChatComposer`
  and mounts `PlusUsageTopbar` in `ChatHeader.trailing`.
