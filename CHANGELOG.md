# Changelog

All notable changes to TPlus Code (formerly Tcode-Plus) are documented here.
TPlus Code is an unofficial fork based on the T3 Code source code and is not
affiliated with or endorsed by T3 Tools, Inc. Versions are named
`v<upstream-stable>-plus.<n>`.

## v0.1.18-plus.2 — 2026-12-26

This release includes the changes since the last published build, v0.1.17-plus.7.

- **iOS usage widget**. Fixed an Xcode build failure by declaring the widget configuration options at compile time. The earlier v0.1.18-plus.1 tag remains available for reference and had no published binaries.
- **Upstream stable v0.1.18**. Use GitHub Copilot as a built-in provider, explore your 2026 usage across computers, open file links in an editing dialog, and pass masked values with `/secret`. Windows and Linux source builds use the upstream Keep running in tray setting.
- **Worktree safety**. Removing a worktree no longer waits on its own lock. Normal cleanup preserves detached checkouts and active Git operations, and checks for threads that still use the folder.
- **Chat and navigation**. Pin working threads above projects, quote assistant images, reorder favorite models across providers, and open desktop threads in separate windows. Existing threads keep their position while you edit a draft. Optional Antigravity follow-up suggestions run separately and use additional quota.
- **Mobile controls**. Pick recent photos from the iOS half-sheet, adjust reasoning depth with a gesture, choose which categories appear in `@` suggestions, and compare usage across environments. Mobile builds no longer receive upstream OTA updates.
- **Distribution**. Both clients are unsigned. On Apple silicon Macs, right-click and choose Open for Gatekeeper, then download the new DMG manually for updates. Re-sign the iOS IPA before sideloading. No Windows or Linux packages are included.

- **Usage limits by account (E11, `plus.usage.byAccount`)**. View per-account 5-hour and weekly quotas in Usage → Limits alongside compact and standard views, with weekly-reset recommendations, 15% low-quota alerts, and a collapsible original view.

- **Composer, details rings, diff fallback & tray (E3–E7)**. Updated the E4 reasoning slider with `∞` Persistent mode, spring motion, hover hints, and account/model-scoped reset protection; switched E5 `tok/s` to reported output tokens excluding tool/wait time and added compact quota, context, and optional load rings in thread details (preserving T14/T15); added E7 fallback to same-path turn checkpoints and working-tree diffs when tool calls omit patches; added Traditional Chinese tray menus and notifications (E3); aligned expanded tool rails in the Plus App theme (E1).

- **Usage limits (T37–T38)**. Switch between standard and compact cards with local pace curves. Add Magpie under Settings → Providers → Usage providers using `auto` on the server or an explicit gateway URL. Automatic reads use cached quotas. Choose Refresh limits for a fresh reading.

- **Mobile (T33–T36)**. View live CPU, memory and disk usage in Environments and inspect routes and peer links on the connection map. iOS terminal menus follow the theme and switching terminals resets input. The usage widget supports multiple providers, quota periods and appearances. On device, sign the app and extension with a shared App Group.

- **Composer (E4)**. Web and desktop again show the reasoning level next to the model name. Adjust the slider or click the model name in the popup to switch models.

- **New chat (E10)**. On web and desktop, open the ellipsis beside the project name to choose a branch or start a new worktree.

- **Machine load (T14)**. Thread details on web and desktop now show up to 24 CPU and memory readings from the last two minutes alongside current disk usage.

## v0.1.17-plus.9 — 2026-12-23

Hardening and bug-fix release addressing security, streaming accuracy, cross-surface parity, and CI/release reliability.

### Critical & runtime fixes

- **Mobile OTA & identity isolation**: Disabled upstream Expo EAS OTA updates and removed the upstream Apple Team ID from `apps/mobile/app.config.ts`, replaced remaining upstream `"T3 Code"` permission and widget copy, updated macOS desktop packaging `appId` (`com.wyyzcjw.tpluscode`) and TCC descriptions, and added anti-regression checks in `plus:check-branding`.
- **Streaming `tok/s` accuracy**: Separated per-delta burst capping from the first-frame floor in `composerUsage.logic.ts` so smooth streaming is no longer artificially under-reported, while capping block-delivered spikes both live and on completed turns.
- **Mobile `@` mention favorites (`T32`)**: Resolved server-backed and alias-normalized model favorites on both `apps/mobile` and `apps/mobile-nitro` so default `"favorites"` mode lists favorite models properly.
- **Safe worktree cleanup (`T20`)**: Prevented fail-open automatic worktree deletion when preflight inspection fails, gated `plus.thread.inspectCleanup` on the server switch, included archived side-chats/subagents in cascade detection, and replaced prefix-based scratch matching with `isScratchProject` + `path.resolve`.
- **Privacy & Antigravity reliability (`E2`, `T23`)**: Resolved relay tracing config lazily in `relayTracing.ts` so disabling `plus.privacy.noTelemetry` restores upstream tracing; serialized `prepareAntigravityHelperProfile` per profile with atomic `mcp_config.json` writes to eliminate concurrent symlink races; unified Antigravity settings reads through `ProviderHost`.

### UI, cross-surface parity, and maintenance

- **Composer, citations, and floating panels**: Added `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard navigation to the T4 reasoning slider, switched speed tier classification to `serviceTierSpeed`, hardened `FloatingDeck` drag cleanup/ARIA/`Alt+S` input guards, and migrated selection citation toolbars to `ownerDocument`/`defaultView` for popped-out windows.
- **Cross-surface parity**: Wired `T24` custom provider order into the upstream web model picker and Mobile-Nitro; added a `Show hidden` / `Hide filtered` reverse-state toggle for `T16` in Mobile-Nitro; deduplicated shared physical usage sources in per-environment `T22`/`T27` breakdowns; reconciled optimistic mobile environment preference overrides; self-healed corrupted `T3` draft JSON files; preserved `0o600` permissions on `PlusTray` settings writes.
- **CI, watch workflow, and docs**: Removed the obfuscated issue-creation script and `issues: write` permission from `plus-ci.yml`, deduplicated `plus-upstream-watch.yml` to a single audit call that surfaces API errors, and synchronized `AGENTS.md`, `NOTICE`, and `docs/plus/README.md`.
- **Distribution note**: Releases remain unsigned (macOS arm64 `.dmg`/`.zip` requires Gatekeeper right-click open and manual update install; iOS `.ipa` requires self-signing/sideloading; no Windows/Linux packages).

## v0.1.17-plus.8 — 2026-12-23

- **Model picker on web and desktop (E4)**. The T4 Code picker replaces the previous two-view panel. Search models, switch providers, open favorites and adjust reasoning without leaving the panel. The picker remembers the last tab separately for each environment. Turn off **T4 model picker and reasoning slider** in **Settings → TPlus Code** to restore the original picker. Existing switch preferences carry over.

- **Antigravity prompt suggestions (Beta)**. Enable [both suggestion settings](docs/user/composer.md#suggested-next-prompt) to predict a follow-up in a separate session. Predictions prefer Hydrogen Low and skip simple acknowledgments. Each prediction uses extra quota.

### Chat and sidebar

- **Drafts in existing threads (web and desktop)**. Editing or clearing an unsent reply now keeps the thread in its original position within the project. A pen icon marks the draft when you switch threads.

- **Working threads pinned to top (`T29`, `plus.workspace.workingThreadsTop`)**. On web, desktop and both mobile clients, the expanded **Working** section appears below pinned threads in flat and project views. In the web and desktop project view, thread titles and machine labels in **Working** now line up with those in the project folders below. Flat view keeps its existing spacing.
- **Assistant image citations (`T26`, `plus.chat.imageCitations`)**: Add numbered citation badges and right-click/long-press quoting on assistant images, wired into standalone citation rows, inline comment popovers, jump-back highlighting, and unified image citation cards across Web, Mobile, and Mobile-Nitro.

### Workspace, usage, and desktop

- **Frosted context menu & quick pop-out (`T27`, `plus.workspace.frostedContextMenu`)**: Render the frosted DOM context menu with icons on desktop sidebar thread menus and allow direct thread pop-out windows without enabling Labs.
- **Mobile per-environment usage split (`T27`, `plus.usage.overviewEnhancements`)**: Show per-environment usage share bars and environment breakdowns on both Mobile and Mobile-Nitro when 2+ environments report usage.
- **Custom favorite model order (`T28`, `plus.workspace.favoriteModelOrder`)**: Reorder favorite models across providers in Settings → Providers and sync that order across Web, E4, and mobile model pickers.
- **iOS native quick photo sheet, reasoning slider, and `@` mention preferences (`T30`–`T32`)**: Added a native Swift Telegram-style recent-photos sheet for the iOS composer `+` button (`plus.mobile.quickPhotoSheet`), a zero-repaint gesture reasoning-depth slider in mobile model settings (`plus.mobile.reasoningSlider`), and per-category `@` mention menu controls across Mobile and Mobile-Nitro (`plus.mobile.mentionPreferences`).

### Release and maintenance

- **Atomic release & automatic cleanup**: Build all macOS arm64 and unsigned iOS IPA artifacts before publishing a GitHub Release, then automatically prune older `v*-plus.*` releases and tags once the new release assets and `SHA256SUMS` are verified.
- **Dual-source workflow & guards**: Added machine-readable baseline tracking (`docs/plus/baselines.json`), dual-source upstream/reference auditing, automated i18n parity and branding checks, and expanded wiring locks.
- **Distribution note**: Releases remain unsigned (macOS arm64 `.dmg`/`.zip` requires Gatekeeper right-click open and manual update install; iOS `.ipa` requires self-signing/sideloading).

## v0.1.17-plus.7 — 2026-12-22

Tcode-Plus is now **TPlus Code**. This release keeps the upstream v0.1.17 base and removes the Stardust integrations. The Vanilla preset keeps Plus enhancements off.

### Chat and file review

- Type `@` or `＠` directly after Chinese, Japanese or Korean text. Full-width Markdown shortcuts also work in the composer. The send button keeps its solid background.
- Quote selections, images and individual lines in chats and side chats. Numbered citation rows let you preview inline comments. Expand tables for reading or export them as PNGs.
- Repeated file operations collapse into a summary. Expand a turn to review changed files and line counts. Inline diffs now load missing patch details on demand and open the corresponding file or the standard diff viewer.
- In the file sidebar, click to preview and double-click to keep a tab. Switching files preserves pinned tabs. The launcher adapts to two, three or four columns. Floating panels dock when the window narrows and stay docked when it widens.

### Workspace and agents

- Search from the sidebar, revisit recent queries and filter threads by machine. Group side chats, match repositories across multiple Git remotes and check worktree state before deleting a thread.
- Inspect context usage, manage MCP connectors, view host load and CLI versions, and break down usage by account, environment, model family or harness. Reorder provider instances across clients.
- Antigravity can reuse global MCP configuration while keeping title and suggestion requests isolated. Fixed text generation availability reporting for these requests.
- Plain-text draft sync and command stall reminders are opt-in. Drafts stay within the same thread on the same host. Reminders never stop or retry commands. Floating panels also remain off by default.

### Mobile and distribution

- Mobile adds grouped threads, a pending-decision filter, a unified machine list, stacked image galleries and long-press quotes. Question forms retain selections and notes. On iOS, Low Power Mode reduces animation and glass effects.
- This release targets Apple silicon Macs and iOS only. Windows and Linux packages are unavailable. Cloud sign-in and iOS push notifications have not been verified on devices.

## v0.1.17-plus.6 — 2026-12-21

Polish E4 unified model trigger and effort popover to match `t3code-enhancer` 1:1:

- **Speed bolt color, shape, and icon spacing**: Replaced the `ComposerControl` wrapper on `PlusUnifiedModelControls` with a dedicated trigger button (32px height, 10px radius, 11px horizontal padding, `text-foreground` contrast, neutral hover/open fill) and custom sharp bolt/reset SVGs (`PlusFastBoltIcon`, `PlusResetArcIcon`), fixing muted gray bolt color, collapsed bolt-to-provider spacing, and `svg.lucide` stroke/size overrides under the Plus App theme.
- **Full model name & compact speed radios**: Restored full model names (`getDisplayModelName`) on the trigger, accent-colored active checkmarks in the model list, and 25px compact speed segmented radios that override the Plus App theme's generic popover radio sizing.

## v0.1.17-plus.5 — 2026-12-21

1:1 composer & usage alignment with `t3code-enhancer`, plus Tcode-Plus brand polish:

- **E4 Unified model / effort / speed popover**: `PlusUnifiedModelControls` with 288px dual-view card, 30px capsule thinking-depth slider (static blue-violet max-effort highlight, zero continuous repaint), 2×2 reorderable harness grid, colored Fast / Ultrafast speed tiers, and one-click reset.
- **E4 Left-bar persistent permissions & `+` trigger**: Moved `PlusResidentPermissions` to the composer footer left slot as a 30px rounded pill (amber warning tone on full-access) with a 288px approval popover and high-permission escalation confirmation; aligned `+` to a 30×30 circular button; deduplicated right-side mode controls.
- **E5 Bottom-bar quota ring & context / live `tok/s`**: Moved E5 `rings` mode to the composer footer — 5h/7d concentric quota dual-ring on the left (`PlusComposerQuotaRing`) and context occupancy + active/last-turn `tok/s` ring on the right (`PlusComposerContextRing`) with isolated `threadAtom` streaming subscription (no `ChatView` re-renders) and 288px hover cards. Topbar no longer duplicates rings/context/`tok/s` in E5 `rings` mode while preserving S3 `capsule` mode and zero-residue switch fallback.
- **Brand & appearance polish**: Unified `T+` mark and `Tcode-Plus` wordmark across web and mobile surfaces; removed redundant sidebar-artwork theme restrictions.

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
