# TPlus Code

> **Unofficial fork.** TPlus Code is an unofficial fork based on the T3 Code
> source code. It is **not affiliated with, endorsed by, or maintained by
> T3 Tools, Inc.** "T3 Code", "T3 Connect", and "T3 Tools" are trademarks of
> T3 Tools, Inc.; this project uses its own name, branding, and icons.
>
> **非官方分支。** TPlus Code 是基于 T3 Code 源码的非官方 fork，与
> T3 Tools, Inc. 无关联、未获其背书或维护。T3 Code / T3 Connect /
> T3 Tools 为 T3 Tools, Inc. 的商标；本项目使用自有名称、品牌与图标。

TPlus Code is a control plane for coding agents (Claude Code, Codex, OpenCode,
and other ACP agents) with a set of switchable enhancements on top of the
upstream baseline (v0.1.17). User-facing enhancements use `plus.*` settings. The Vanilla preset restores
upstream behavior. T6 provides development and CI checks only.

## Enhancements

Enhancements are organized into **E-group** (adapted from
`Barometer-2002/t3code-enhancer`), **T-group** (adapted from
`imetn/t4code`), and **Plus** additions.

### E-group (t3code-enhancer)

| ID  | Feature                                                        | Switch                                                                                           |
| --- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| E1  | Plus App light/dark theme                                      | `plus.theme.chatgpt`                                                                             |
| E2  | Telemetry off (privacy group)                                  | `plus.privacy.noTelemetry`                                                                       |
| E3  | Tray: close-to-tray, task notifications                        | `plus.workspace.tray`                                                                            |
| E4  | Composer, permissions, model picker and slider                 | `plus.composer.enhanced` (`plus.composer.thinkingSlider`)                                        |
| E5  | Composer usage rings & streaming tok/s                         | `plus.usage.topbar` (`plus.usage.dataLayer`)                                                     |
| E6  | Timeline folding + turn change card                            | `plus.chat.timelineFold`                                                                         |
| E7  | Inline diff in the timeline                                    | `plus.chat.inlineDiff`                                                                           |
| E8  | Files explorer sidebar (3 views)                               | `plus.workspace.filesExplorer`                                                                   |
| E9  | Launcher + floating panels (Beta, off by default)              | `plus.workspace.launcher` / `plus.workspace.floatingPanels`                                      |
| E10 | Sidebar search + new-chat layout & bottom pin                  | `plus.workspace.sidebarSearch` / `plus.workspace.newChatLayout` / `plus.workspace.newChatBottom` |
| E11 | By-account usage limits, weekly-reset recommendations & alerts | `plus.usage.byAccount`                                                                           |

### T-group (t4code)

| ID  | Feature                                                                                | Switch                                                                           |
| --- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| T1  | CJK `@`/`＠` mentions & full-width Markdown shortcuts                                  | `plus.composer.cjkInput`                                                         |
| T2  | Smart tables, expanded reading & PNG export reflow                                     | `plus.chat.smartTables`                                                          |
| T3  | Same-host plain-text draft sync (Beta, off by default)                                 | `plus.workspace.draftSync`                                                       |
| T4  | Sidebar machine filter chips, drag reorder & pending-first grouping                    | `plus.workspace.environmentChips`                                                |
| T5  | Selection citations across chat, diff, terminal & side chat                            | `plus.chat.unifiedCitations`                                                     |
| T6  | Upstream sync guard, wiring locks & branding/i18n checks                               | _(dev/CI only, no user switch)_                                                  |
| T7  | Command stall alerts (notify-only, Beta, off by default)                               | `plus.agent.stallWatchdog`                                                       |
| T8  | Mobile question cards preserving selections & notes                                    | `plus.mobile.enhancedQuestions`                                                  |
| T9  | Side chat grouping & collapsed read history                                            | `plus.chat.sideChatGrouping`                                                     |
| T10 | iOS Low Power Mode reduced glass & motion                                              | `plus.mobile.lowPowerMode`                                                       |
| T11 | Mobile thread grouping & sorting                                                       | `plus.mobile.threadGrouping`                                                     |
| T12 | Host Agent CLI installed & latest versions                                             | `plus.workspace.cliVersions`                                                     |
| T13 | Remember last visited settings section per device                                      | `plus.workspace.rememberSettings`                                                |
| T14 | Two-minute CPU and memory history and current disk usage in thread details             | `plus.workspace.machineLoad`                                                     |
| T15 | Context usage breakdown, compact action & MCP connectors                               | `plus.chat.contextInspector`                                                     |
| T16 | Usage account remarks/ordering/window visibility & model/harness split                 | `plus.usage.accountManagement`                                                   |
| T17 | Unified mobile environments, topology view & iOS `PingFang SC` CJK font                | `plus.mobile.unifiedEnvironments`                                                |
| T18 | Mobile stacked photo galleries, long-press block quotes & composer controls            | `plus.mobile.chatEnhancements`                                                   |
| T19 | Policy-flag cross-model recovery & Antigravity safe quota polling                      | `plus.agent.recoveryAndSafety`                                                   |
| T20 | Safe worktree cleanup preflight, mobile decision filter & optional sender note toggle  | `plus.workspace.safeThreadCleanup` (`plus.agent.hideSenderNote`, off by default) |
| T21 | Standalone composer citation rows, circled numbers & inline comment previews           | `plus.chat.citationRows`                                                         |
| T22 | Usage exclusive-from-All filters, per-environment breakdown & duplicate-source cleanup | `plus.usage.overviewEnhancements`                                                |
| T23 | Antigravity global MCP reuse & isolated title/suggestion helpers                       | `plus.agent.antigravityMcpReuse`                                                 |
| T24 | Custom provider instance order synced across clients                                   | `plus.workspace.providerOrder`                                                   |
| T25 | Multi-remote repository matching & hide upstream hosted prompt links                   | `plus.workspace.multiRemoteMatch` (`plus.workspace.hideHostedPromptLinks`)       |
| T26 | Assistant image citations with numbered badges & inline comments                       | `plus.chat.imageCitations`                                                       |
| T27 | Desktop frosted context menu & quick pop-out; mobile per-environment usage split       | `plus.workspace.frostedContextMenu` / `plus.usage.overviewEnhancements`          |
| T28 | Cross-provider custom favorite model order synced across clients                       | `plus.workspace.favoriteModelOrder`                                              |
| T29 | Working threads pinned to top in flat and folder views                                 | `plus.workspace.workingThreadsTop`                                               |
| T30 | iOS native quick photo sheet (recent photos, camera & files)                           | `plus.mobile.quickPhotoSheet`                                                    |
| T31 | Mobile reasoning-depth gesture slider                                                  | `plus.mobile.reasoningSlider`                                                    |
| T32 | Mobile `@` mention category preferences                                                | `plus.mobile.mentionPreferences`                                                 |
| T33 | Mobile environment cards and live host resources                                       | `plus.mobile.environmentTelemetry`                                               |
| T34 | Interactive mobile connection map                                                      | `plus.mobile.connectionMap`                                                      |
| T35 | iOS terminal input and menu appearance                                                 | `plus.mobile.nativeTerminal`                                                     |
| T36 | Multi-provider iOS usage widget                                                        | `plus.mobile.usageWidget`                                                        |
| T37 | Two-column usage limits and pace curves                                                | `plus.usage.compactLimits`                                                       |
| T38 | Magpie quota sources                                                                   | `plus.usage.magpie`                                                              |

### Plus

| ID   | Feature                                                                                              | Switch                                    |
| ---- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| Plus | Auto-expand task lists in the conversation                                                           | `plus.chat.expandTasks`                   |
| Plus | [Antigravity prompt suggestions](docs/user/composer.md#suggested-next-prompt) (Beta, off by default) | `plus.agent.antigravityPromptSuggestions` |

Switches live in Settings → TPlus Code, grouped by pack, with
Full / Lite / Privacy / Theme / Vanilla presets. Full uses the registry defaults,
so optional features such as Antigravity suggestions stay off. See
[docs/plus/README.md](docs/plus/README.md) for the full registry,
[docs/plus/ARCHITECTURE.md](docs/plus/ARCHITECTURE.md) for the extension
contract, and [docs/plus/SYNC.md](docs/plus/SYNC.md) for upstream sync.

On web and desktop, [choose a model and adjust reasoning](docs/user/composer.md#choose-a-model-and-adjust-reasoning)
from the composer. To use the original picker while keeping the attachment
menu and permissions controls, turn off **Thinking-depth slider**
in **Settings → TPlus Code**.

## For agents / 接手指南

接手本仓先读：[AGENTS.md](AGENTS.md) 的 TPlus Code 增补区（定位、商标
红线、开关纪律、发布与同步），再按需读
[docs/plus/PRODUCT.md](docs/plus/PRODUCT.md)（特性与开关）、
[docs/plus/DESIGN.md](docs/plus/DESIGN.md)（视觉令牌与组件纪律）、
[docs/plus/DEVELOPMENT.md](docs/plus/DEVELOPMENT.md)（环境、PR、CI、
已知坑）、[docs/plus/ARCHITECTURE.md](docs/plus/ARCHITECTURE.md) 与
[docs/plus/SYNC.md](docs/plus/SYNC.md)。

## Build from source

Requires Node 26 and pnpm 12.

```bash
pnpm install --frozen-lockfile
pnpm --filter @t3tools/web build   # web client
pnpm build:desktop                 # desktop app + server (Linux needs libsecret-1-dev)
```

## License and attribution

Source code is MIT licensed; see [LICENSE](LICENSE) and [NOTICE](NOTICE)
for copyright notices of the upstream project and the derivative projects
whose features were adapted. The MIT license covers source code only and
does not grant rights to T3 Tools, Inc.'s trademarks or branding; see
[TRADEMARK.md](TRADEMARK.md).

Attribution (plain-text, factual): this project is derived from the
source code at https://github.com/pingdotgg/t3code (MIT, T3 Tools Inc.),
with features adapted from https://github.com/Barometer-2002/t3code-enhancer
(MIT, Barometer-2002) and https://github.com/imetn/t4code (MIT).
