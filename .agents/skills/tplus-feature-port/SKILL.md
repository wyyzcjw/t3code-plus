---
name: tplus-feature-port
description: Audit, design, implement, verify, and persist a new Plus enhancement or feature ported from Barometer-2002/t3code-enhancer (E-group) or imetn/t4code (T-group) into TPlus Code, following switch isolation, 1:1 visual/behavioral fidelity, multi-surface parity, i18n key-order preservation, lock guards, and 3-commit grouping. Use when porting a feature from t4code or t3code-enhancer or adding a new switch-gated TPlus Code feature.
---

# TPlus Code 特性引入与多端落地（自动化接手标准作业）

本 Skill 规范任何接手本仓库的 Agent 从 `Barometer-2002/t3code-enhancer`（E 组）或 `imetn/t4code`（T 组）移植特性，或实现新的 TPlus Code 自有特性。

上位规范：[AGENTS.md](../../../AGENTS.md)（Plus 增补区）、[docs/plus/PRODUCT.md](../../../docs/plus/PRODUCT.md)、[docs/plus/ARCHITECTURE.md](../../../docs/plus/ARCHITECTURE.md)、[docs/plus/DESIGN.md](../../../docs/plus/DESIGN.md)、[docs/plus/DEVELOPMENT.md](../../../docs/plus/DEVELOPMENT.md)、[docs/plus/README.md](../../../docs/plus/README.md)。

---

## Step 1 · 合规边界与 1:1 源码调研

1. **先查 [docs/plus/baselines.json](../../../docs/plus/baselines.json)**：
   - 确认来源不在 `excludedRepos`（严禁引入 `zds-xiaoxin/stardust` S 组及 A 组其他衍生仓库）。
   - 核对 `rejectedPatterns`（禁止无开关硬改、禁止默认切私有 Relay、禁止品牌邻近命名、禁止未经批准引入大型独立子系统如完整看板/待办/主动机器人套件）与 `deferredItems`。
2. **1:1 源码核对**：
   - 对 `imetn/t4code`（fork 仓 GitHub code search 常为空）使用 `gh api repos/imetn/t4code/contents/<path>` 与 `gh api repos/imetn/t4code/commits?path=<path>` 拉取完整上下文，重点检查**边界交互与伴生修复 commit**（例如 T29 同时依赖 `Sidebar.tsx`、`Sidebar.logic.ts` 与 `Sidebar.drag.ts` 的拖拽修正）。
   - 对照本仓现有实现，剔除已覆盖部分，明确本次增量与冲突面。

---

## Step 2 · 开关设计与模块隔离

1. **在 [apps/web/src/plus/registry.ts](../../../apps/web/src/plus/registry.ts) 注册 `plus.*` 开关**：
   - 命名：`plus.<pack>.<feature>`，语义正向（开 = 启用增强，关 = 100% 退回上游原版零残留）。
   - `defaultValue`：常规成熟特性设为 `true`（进入 `Full` 预设）；有外部副作用或实验性特性设为 `false` 并标 `beta: true`（如 T3、T7、E9 浮窗）。`Vanilla` 预设必须全部关闭。
   - 如为子开关，配置 `parentId`（注意设置页缩进子行需 `ps-8 sm:ps-8`）。
2. **独立模块 + 最小上游接线**：
   - 逻辑与 UI 放入独立目录：`apps/web/src/plus/<feature>/`、`apps/server/src/plus/<feature>/`、`apps/desktop/src/plus/<feature>/`、`apps/mobile/src/plus/<feature>/`、`apps/mobile-nitro/src/plus/<feature>/`；跨端纯函数放 `packages/shared/src/plus/` 或 `packages/client-runtime/src/plus/`。
   - **独立持久化**：若特性需要本地存储（如 T29 `tplus:sidebar:working-top-expanded`）或服务端数据，必须使用独立键/独立目录，禁止修改上游既有 schema 或污染上游原生存储键。
   - **读开关方式**：
     - Web：`usePlusFlag(envId, "plus.xxx")` 或读取 `settings.plus` + `isPlusEnabled`，**禁止**使用 `useScopedSettings()`（Provider 外抛错）。
     - Mobile (`apps/mobile`)：`useMobileFlag("plus.xxx", envId)`。
     - Mobile-Nitro (`apps/mobile-nitro`)：`useNitroPlusFlag(envId, "plus.xxx")` / `useAnyNitroPlusFlag("plus.xxx", true)`。

---

## Step 3 · 全端覆盖与代码红线检查

修改代码时逐项核对以下工程不变量：

- **全端决策**：Web/Desktop、`apps/mobile`、`apps/mobile-nitro`、Server、Contracts、Command Palette、Keybindings、Reverse States（有进有出）。即使某端不适用也要明确决策。
- **`localApi.ts` 零静态运行时依赖**：`apps/web/src/localApi.ts` 禁止顶层静态导入任何依赖 `state/server.ts` / `connection/catalog.ts` 的模块，必须用异步 `await import(...)` 懒加载。
- **Hermes 兼容**：`packages/shared/`、`packages/client-runtime/`、`apps/mobile*` 禁止使用 `.toSorted()` 等 ES2023 方法（`t3code/no-hermes-unsupported-apis`），改用 `[...arr].sort(...)`。
- **样式与性能红线**：
  - 禁止原始 Tailwind 调色板（`shadcn/no-raw-colors`），仅用上游主题 CSS 变量与语义色令牌。
  - 禁止原生 `title=` 提示（`t3code/no-native-title-tooltip`），禁止英文文案中的全角破折号 em-dash（`t3code/no-em-dash-copy`）。
  - 禁止持续重绘动画；流式高频统计必须隔离订阅，不得把 `ChatView` 主视图切到高频 `threadAtom`。
  - 禁止在 `ComposerPrimaryActions.tsx` 恢复 `StageBackdropButtonArt` 或 `!bg-transparent`。
  - 禁止 patch `apps/mobile/deps/react-native-enriched-markdown-*.tgz`。
- **测试导入**：单测统一从 `"vite-plus/test"` 导入，禁止从 `"vitest"` 导入。

---

## Step 4 · i18n、锁表与规范文档同步落盘

1. **i18n 增量同步（严禁重排键序与刷回品牌）**：
   ```bash
   node scripts/plus-i18n-sync.ts --diff
   ```
   - 仅将输出的增量新键**按原键序追加到文件末尾**，补齐全部 11 份译文（`de/en/es/fr/ja/ko/pl/pt-BR/ru/sv/zh.json`）。
   - 严禁运行并提交未过滤的 `gt generate` 全量覆盖，严禁 `sorted(data.items())` 重排已有键。
   - 运行校验：
     ```bash
     node scripts/plus-i18n-sync.ts --check
     ```
2. **接线锁表**：在 [scripts/plus-guard.ts](../../../scripts/plus-guard.ts) 的 `wiring` 中登记新开关 ID 及关键上游接线锚点，防止后续同步上游时静默丢失。
3. **规范文档同步落盘**（确认即落盘，不留债）：
   - [docs/plus/README.md](../../../docs/plus/README.md)：在 E/T 组特性注册表补齐新编号、开关、模块与风险行。
   - [docs/plus/PRODUCT.md](../../../docs/plus/PRODUCT.md)：更新顶部特性范围与开关表。
   - [docs/plus/ARCHITECTURE.md](../../../docs/plus/ARCHITECTURE.md)：补充开关实现边界与存储说明。
   - [docs/plus/DESIGN.md](../../../docs/plus/DESIGN.md)：补充交互、布局与回退视觉约定。
   - [docs/plus/DEVELOPMENT.md](../../../docs/plus/DEVELOPMENT.md)：记录新增已知坑与联调要点。
   - [docs/plus/SYNC.md](../../../docs/plus/SYNC.md)：添加上游同步防回归复核项。
   - [docs/plus/baselines.json](../../../docs/plus/baselines.json)：将新特性编号加入 `sources.<group>.features`（必要时更新 `commitSha`）。
   - [AGENTS.md](../../../AGENTS.md)：更新 Plus 增补区特性摘要与强约束规则。

---

## Step 5 · 自动化验证与实机验收

1. **格式、静态检查与守卫**（必须走 `vp run check`，禁止裸 `vp check`/`vp lint`）：
   ```bash
   vp fmt <changed-files>
   vp run check <changed-files>
   vp run plus:check-locks
   vp run plus:check-branding
   node scripts/plus-i18n-sync.ts --check
   ```
2. **定向单测、浏览器测试与 React Compiler 覆盖**：
   ```bash
   vp test run <new-and-affected-tests> scripts/plus-guard.test.ts apps/web/src/plus/registry.test.ts
   vp test run apps/web/src/reactCompilerCoverage.test.ts apps/mobile/src/reactCompilerCoverage.test.ts
   ```
3. **实机浏览器验收（Web/Desktop UI 必做）**：
   - 按 [test-t3-app](../test-t3-app/SKILL.md) 启动独立隔离实例，**务必显式覆写 `T3CODE_HOME`** 避免污染宿主实机数据：
     ```bash
     mkdir -p "$PWD/.t3/<feature>-verify" && env T3CODE_HOME="$PWD/.t3/<feature>-verify" vp run dev
     ```
   - 用免费 `Replay (dev)`（`window.t3dev.replay("showcase")` 或 `"bench-stream"`）驱动真实交互；通过 `preview_open` / `preview_snapshot` / `preview_evaluate` 实际目视检查亮/暗模式效果、窄窗适配，并在 `/settings/plus` 关闭开关或切到 `Vanilla` 验证零残留回退。
   - 验收完毕用 `t3_preview_close` 关闭预览标签并用任务管理器停止自启的 dev server（禁止 `pkill -f`）。

---

## Step 6 · 三段式分组提交规范

经用户确认需要提交时，使用统一身份 `wyyzcjw <wyyzcjw@users.noreply.github.com>` 按**模块 / 接线 / 测试与文档**三组拆分提交，确保后续可整体干净 `revert`：

1. **Commit 1（模块）**：`feat(plus): add T<N> <short-name> switch and helper module`
   - 仅含 `registry.ts` 与 `plus/<feature>/`（或 `packages/*/src/plus/`）独立模块。
2. **Commit 2（接线）**：`feat(plus): wire T<N> <short-name> into web, mobile, and mobile-nitro`
   - 仅含上游文件的最小接线改动。
3. **Commit 3（测试与文档）**：`test(plus): add T<N> tests, i18n translations, guards, and specs`
   - 含单元测试、11 份增量译文、`scripts/plus-guard.ts`、`AGENTS.md` 与 `docs/plus/*`（如准备发版可一并更新 `CHANGELOG.md`）。

未经用户明确指示，**不自动 `git push` 或打 tag 发版**。
