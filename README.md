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
upstream baseline (v0.1.17). Every enhancement has an independent `plus.*`
switch; turning all of them off (the Vanilla preset) returns to upstream
behavior.

## Enhancements

| ID  | Feature                                           | Switch                                                          |
| --- | ------------------------------------------------- | --------------------------------------------------------------- |
| E1  | Plus App light/dark theme                         | `plus.theme.chatgpt`                                            |
| E2  | Telemetry off (privacy group)                     | `plus.privacy.noTelemetry`                                      |
| E3  | Tray: close-to-tray, task notifications           | `plus.workspace.tray`                                           |
| E4  | Composer, permissions, T4 model picker and slider | `plus.composer.enhanced`                                        |
| E5  | Composer usage rings & streaming tok/s            | `plus.usage.topbar`                                             |
| E6  | Timeline folding + turn change card               | `plus.chat.timelineFold`                                        |
| E7  | Inline diff in the timeline                       | `plus.chat.inlineDiff`                                          |
| E8  | Files explorer sidebar (3 views)                  | `plus.workspace.filesExplorer`                                  |
| E9  | Launcher + floating panels (Beta, off by default) | `plus.workspace.launcher` / `plus.workspace.floatingPanels`     |
| E10 | Sidebar search + new-chat pinned bottom           | `plus.workspace.sidebarSearch` / `plus.workspace.newChatBottom` |

Switches live in Settings → TPlus Code, grouped by pack, with
Full / Lite / Privacy / Theme / Vanilla presets. See
[docs/plus/README.md](docs/plus/README.md) for the full registry,
[docs/plus/ARCHITECTURE.md](docs/plus/ARCHITECTURE.md) for the extension
contract, and [docs/plus/SYNC.md](docs/plus/SYNC.md) for upstream sync.

On web and desktop, [choose a model and adjust reasoning](docs/user/composer.md#choose-a-model-and-adjust-reasoning)
in the same panel. To use the original picker while keeping the attachment
menu and permissions controls, turn off **T4 model picker and reasoning slider**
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
