# Changelog

All notable changes to Tcode-Plus are documented here. Tcode-Plus is an
unofficial fork based on the T3 Code source code and is not affiliated with
or endorsed by T3 Tools, Inc. Versions are named
`v<upstream-stable>-plus.<n>`.

## v0.1.17-plus.4 — 2026-12-21

Crash fix: opening a draft or thread on a machine with usage history still
hit React error #301 (too many re-renders). `useUsage` compared its
retained `lastAnswered.window` by object identity while `usePlusUsage`
(used by the Plus top-bar usage rings and usage workbench) builds a fresh
`UsageSummaryInput` on each render, looping forever once any environment
answered with a usage summary. `useUsage` now compares by canonical
`windowKey` instead of object identity.

## v0.1.17-plus.3 — 2026-12-21

Crash fix: opening a draft could hit React error #301 (too many
re-renders). `usePanelPresence` adjusted retained panel state during render
by object identity, so a caller passing a fresh inline object could loop
forever; it now captures the committed open value in a layout effect. The
machine-load rings also no longer adjust state during render. The app now
reports its real version (`0.1.17-plus.3`) instead of the previous manifest
version.

## v0.1.17-plus.2 — 2026-12-21

Same code as v0.1.17-plus.1, now with prebuilt desktop clients attached to
the GitHub Release: macOS arm64 `.dmg` and an unsigned iOS `.ipa`
(bundle id `com.wyyzcjw.tcodeplus`), plus `SHA256SUMS`. Builds are
unsigned; see the release notes for Gatekeeper first-launch steps and
IPA re-signing (AltStore / SideStore / own developer certificate).

## v0.1.17-plus.1 — 2026-12-21

First Tcode-Plus release, based on upstream stable **v0.1.17**
(pingdotgg/t3code). Every enhancement has an independent `plus.*` switch in
Settings → Tcode-Plus (Full / Lite / Privacy / Theme / Vanilla presets);
turning all switches off returns to upstream behavior.

### Enhancements

Features adapted from Barometer-2002/t3code-enhancer (E) and
zds-xiaoxin/stardust (S), rewritten as source modules with minimal wiring:

| ID  | Feature                                           | Switch                                                          |
| --- | ------------------------------------------------- | --------------------------------------------------------------- |
| E1  | Plus App light/dark theme                         | `plus.theme.chatgpt`                                            |
| E2  | Telemetry off (privacy group)                     | `plus.privacy.noTelemetry`                                      |
| E3  | Tray: close-to-tray, task notifications           | `plus.workspace.tray`                                           |
| E4  | Composer: context menu, permissions, effort/speed | `plus.composer.enhanced`                                        |
| E5  | Top-bar usage rings / capsule, tok/s              | `plus.usage.topbar`                                             |
| E6  | Timeline folding + turn change card               | `plus.chat.timelineFold`                                        |
| E7  | Inline diff in the timeline                       | `plus.chat.inlineDiff`                                          |
| E8  | Files explorer sidebar (3 views)                  | `plus.workspace.filesExplorer`                                  |
| E9  | Launcher + floating panels (Beta, off by default) | `plus.workspace.launcher` / `plus.workspace.floatingPanels`     |
| E10 | Sidebar search + new-chat pinned bottom           | `plus.workspace.sidebarSearch` / `plus.workspace.newChatBottom` |
| S3  | Usage workbench (cost / tokens / limits)          | `plus.usage.workbench`                                          |
| S5  | Task step cards                                   | `plus.chat.stepCards`                                           |

E5 and S3 share one usage data layer (`plus.usage.dataLayer`), so the
top-bar and workbench numbers come from the same source. E6 and S5 are
designed to compose (step cards nest inside folded groups) and also work
independently.

### Branding and compliance

- Renamed to **Tcode-Plus** with its own wordmark and icons; unofficial-fork
  notices in the README, app, and marketing footer.
- `NOTICE` lists the MIT copyright holders of the upstream project and the
  two derivative projects whose features were adapted. The MIT license
  covers source code only, not T3 Tools, Inc.'s trademarks
  (see `TRADEMARK.md`).
- Mobile display names (Expo app variants, Nitro iOS/Android) are Tcode-Plus.
- The in-app "install on another computer" commands are labelled as
  installing the upstream official `t3` CLI, not Tcode-Plus.

### CI

- `plus-ci.yml` is this repository's gate (check / test / web+server+desktop
  build on GitHub-hosted runners).
- The upstream `ci.yml` requires Blacksmith runners that are not available
  here, so it is manual-dispatch only in this repository.

### Known limitations / not yet verified

- No prebuilt binaries are attached to this release; build from source
  (Node 26, pnpm 12; Linux desktop builds need `libsecret-1-dev`).
- UI screenshots and on-device interaction (tray behavior per platform,
  E6+S5 combination, E5/S3 same-source spot check, E2 zero-egress packet
  capture) have not been verified on real hardware yet.
- The marketing site under `apps/marketing` still contains unreviewed
  upstream copy and must not be deployed as-is.
- Internal identifiers (`@t3tools/*` package names, bundle IDs, env vars)
  intentionally keep their upstream names for sync compatibility; they are
  not user-facing branding.
