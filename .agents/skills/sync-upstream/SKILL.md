---
name: sync-upstream
description: Synchronize TPlus Code with a new upstream pingdotgg/t3code stable release, audit Barometer-2002/t3code-enhancer and imetn/t4code for new commits or features with a mandatory maintainer sign-off gate, resolve conflicts while preserving Plus isolation and branding, and run all lock/branding/icon/i18n verification checks. Use when syncing TPlus Code to a new upstream stable tag or running a dual-source enhancement audit.
---

# TPlus Code 上游 Stable 同步与双仓巡检（自动化接手标准作业）

本 Skill 供任何接手本仓库的 Agent 执行上游 `pingdotgg/t3code` 新 **stable** 版本同步，以及独立/联动巡检两个已授权增强源（`Barometer-2002/t3code-enhancer` 与 `imetn/t4code`）。

关联规范与兄弟技能：

- 规范基线：[AGENTS.md](../../../AGENTS.md)（Plus 增补区）、[docs/plus/baselines.json](../../../docs/plus/baselines.json)、[docs/plus/SYNC.md](../../../docs/plus/SYNC.md)、[docs/plus/README.md](../../../docs/plus/README.md)、[docs/plus/DEVELOPMENT.md](../../../docs/plus/DEVELOPMENT.md)。
- 移植用户批准的新增强项时，转入 [tplus-feature-port](../tplus-feature-port/SKILL.md)。
- 同步合入 `main` 后需要发版时，转入 [tplus-release](../tplus-release/SKILL.md)。

## 绝对红线（任何阶段不可违反）

1. **只跟 stable**：目标必须是正式 stable tag（`vX.Y.Z`），严禁同步 nightly、alpha、beta 或未发布 `main`。
2. **只看两个增强源**：仅允许巡检 `Barometer-2002/t3code-enhancer`（E 组：E1–E10）与 `imetn/t4code`（T1–T32 及 E4 模型选择与强度滑块）。**严禁**巡检、复刻或引入 `zds-xiaoxin/stardust`（S 组）及 A 组其他衍生仓库。
3. **人工点头硬门禁**：发现上游新版或双增强源有新提交/新特性后，必须停下汇报清单并等待用户明确拍板，禁止擅自带入新增强。
4. **商标与品牌零漂移**：`T+ Code` 字标、`assets/codeplus/` 图标、Nitro iOS `AppIcon.icon` / `T3Wordmark.imageset`、移动端 `com.wyyzcjw.tpluscode` / `tpluscode` 与全部译文不得被上游刷回 `T3 Code` 或 `T3` 字形；`LICENSE` 与 `NOTICE` 不得删除；`apps/marketing` 禁止部署。
5. **模块与安全红线**：
   - 严禁 `pkill -f` / 按模式杀进程，禁止写入或对着 `~/.t3/userdata`、宿主实时 `T3CODE_HOME` 启动服务。需要数据时只读复制到隔离目录。
   - 严禁未经用户明确指令执行 `git push`、合入 `main`、创建 PR 或打 tag 发版。
   - 提交身份一律显式指定：`git -c user.name="wyyzcjw" -c user.email="wyyzcjw@users.noreply.github.com" commit`。

---

## Phase 0 · 前置探测与三桶冲突预检（只读）

仅做巡检时直接执行 Phase 1 并汇报，不切分支、不更新基线。检查项目已引入的清单时，按 [特性注册表](../../../docs/plus/README.md) 与 [开关源码](../../../apps/web/src/plus/registry.ts) 核对即可。

1. 合并前确认当前工作区干净（`git status -s`），读取机器可读单一事实源 [docs/plus/baselines.json](../../../docs/plus/baselines.json)。
2. 只读拉取上游 tags：
   ```bash
   git fetch upstream --tags
   ```
   确认目标 stable tag `vX.Y.Z` 存在，统计 `upstream-<old>..vX.Y.Z` 提交数与 release notes 摘要。
3. 运行 T6 三桶预检（只读，不改工作区）：
   ```bash
   vp run plus:sync-preflight origin/upstream-<old> <new-tag>
   ```
   - **绿区（无重叠）**：直接采用上游。
   - **黄区（机械重放区）**：`assets/codeplus/**`、`apps/web/public/**`、`apps/mobile-nitro/ios/ReactNitro/{AppIcon.icon,Assets.xcassets/T3Wordmark.imageset,Info.plist}`、`apps/mobile/app.config.ts`、`T3Wordmark.tsx`、`scripts/lib/brand-assets.ts`、`apps/*/src/i18n/translations/*.json`、`.github/workflows/ci.yml`、`NOTICE`。
   - **红区（核心接线区）**：`scripts/plus-guard.ts` 中 `wiring` 锁定的上游核心文件（如 `ChatComposer.tsx`、`ChatView.tsx`、`Sidebar.tsx`、`Sidebar.logic.ts`、`Sidebar.drag.ts`、`SidebarChrome.tsx`、`localApi.ts`、`ws.ts`、`AntigravityDriver.ts`、`HomeScreen.tsx` 等）。

---

## Phase 1 · 双增强仓库巡检与人工点头门禁（必做）

运行只读双仓巡检（可脱离上游版本升级单独运行；GitHub Actions 每日由 `.github/workflows/plus-upstream-watch.yml` 同步巡检）：

```bash
vp run plus:audit-sources
```

脚本自动读取 `docs/plus/baselines.json` 并输出：

1. `pingdotgg/t3code` 最新正式 stable tag（过滤 nightly/alpha/beta）；
2. `Barometer-2002/t3code-enhancer` 自基线 Release/SHA 以来的新 Release 与提交（核查 E1–E10 兼容修复或新特性）；
3. `imetn/t4code` 自 `baselines.json` 中 `sources.t4code.commitSha` 以来的新提交（核查 T1–T32、E4 模型选择与强度滑块的兼容修复或新特性，脚本自动跳过 `ignoredCommits`，报告延后项数量。人工逐项比对 `rejectedPatterns` / `deferredItems`）。

> 注意：`imetn/t4code` 为 fork 仓库，GitHub `search/code` API 往往返回空结果；深入查源码时应直接使用 `gh api repos/imetn/t4code/contents/<path>` 与 `gh api repos/imetn/t4code/commits`。

向用户输出《上游同步与增强巡检表》并**暂停等待拍板**：

| 仓库              | 提交 / 版本  | 类别                         | 内容摘要   | 冲突面 / 适配成本 | 建议                     |
| ----------------- | ------------ | ---------------------------- | ---------- | ----------------- | ------------------------ |
| enhancer / t4code | `sha` / `vX` | 兼容修复 / 既有增强 / 新特性 | 一句话说明 | 低 / 中 / 高      | 推荐带入 / 暂缓 / 不引入 |

明确请用户确认：(1) 是否合并上游 `<new-tag>` 至 `sync/upstream-<new-tag>`；(2) 表中每条增强提交是否本次带入。

---

## Phase 2 · 合并上游 Stable 与高效解冲突

获用户确认后执行：

1. **建锚点与同步分支**（已有锚点时先核对目标提交，相同则复用，不覆盖已有锚点。若建额外 worktree，必须建在当前仓同级目录而非 `/tmp`）：
   ```bash
   git branch upstream-<new-tag> <new-tag>
   git checkout -b sync/upstream-<new-tag>
   git merge --no-ff <new-tag>
   ```
   严禁把历史 Plus commits 整体 `rebase` 到新 tag。
2. **分桶解冲突与关键不变量复核**：
   - **`plus/` 目录**：优先保留本地模块，逐项核对上游同名路径和接口变化，记录冲突处理。
   - **红区核心接线文件**：优先采纳新版上游结构，再对照 `scripts/plus-guard.ts` 贴回最小接线，特别核查以下易回归点：
     - E4 在 `ComposerControlsBar.tsx` 和 `ProviderModelPicker.tsx` 保留 T4 Code 单面板接线，按 [SYNC.md](../../../docs/plus/SYNC.md) 验证 `thinkingSlider` 回退。附加面板和常驻权限继续跟随 enhancer。
     - `apps/web/src/components/chat/ComposerPrimaryActions.tsx`：保持默认实心圆发送按钮（禁止带回 `StageBackdropButtonArt` 或 `!bg-transparent`）。
     - `apps/web/src/localApi.ts`：保持顶层零运行时静态依赖，读取 `isFrostedContextMenuEnabled` 必须保留异步 `await import("./plus/context-menu/frostedContextMenu")` 懒加载（否则局部 mock runtime 的浏览器测试会报 `createAtomCommandScheduler is not a function`）。
     - `apps/web/src/components/Sidebar.{tsx,logic.ts,drag.ts}`：保留 T4 机器筛选胶囊、E10 底部新建入口与最近搜索、T27 侧栏右键图标，以及 T29 顶部 `Working` 分区位置/拖拽槽位/`mt-auto` 不变量。
     - `packages/client-runtime/src/state/threadListLayout.ts` 与 `apps/mobile/src/features/threads/`：保留 T11 组织排序、T20 待决策筛选与 T29 `workingShelfPosition: "top"` 及 `insertThreadListShelfSpacer` 跳过顶部 `Working`。
     - 按 [同步清单](../../../docs/plus/SYNC.md) 分别复核 T30–T32 的原生选图、手势滑块和提及分类。保留 Plus 自研的任务列表展开和 Antigravity 预测接线，区分 T23 的 MCP 隔离与独立预测开关。
     - `apps/mobile/deps/react-native-enriched-markdown-*.tgz`：禁止 patch 本地 tarball（T18 复用原生 `enableBlockContextMenu={false}`）。
   - **黄区品牌与图标**：
     - 保持 `scripts/lib/brand-assets.ts`、`assets/codeplus/`、`T3Wordmark.tsx`、`SidebarChrome.tsx`（`T+ Code`）、`standalone-page.tsx`、`CompactBrandTitle.tsx`、Nitro `AppIcon.icon` / `T3Wordmark.imageset` 与 `CFBundleLocalizations`（含 `zh-Hans`）为 TPlus Code 配置。
     - `apps/web/public/` 二进制冲突不要手解：macOS 上合并完直接 `vp run icons:export` 重导覆盖；非 macOS 直接从 `assets/codeplus/` 拷贝覆盖。
   - **CI 与许可**：`.github/workflows/ci.yml` 保留仅 `workflow_dispatch` 手动触发块，其余取上游；检查 `NOTICE` 与 `third-party-licenses.json`。
   - **i18n 译文**：**禁止**盲目提交 `gt generate` 全量覆盖或对 JSON 键做字母重排。新增键通过 `node scripts/plus-i18n-sync.ts --diff` 识别，按原键序在末尾追加至全部 11 份译文，并核查零 `"T3 Code"` 泄漏。

---

## Phase 3 · 带入经用户批准的增强项（如有）

仅执行 Phase 1 中用户明确批准的条目，并与「上游同步」拆开 commit。具体实现、开关、验证与分组提交规范见 [tplus-feature-port](../tplus-feature-port/SKILL.md)。

---

## Phase 4 · 全套门禁验证与文档更新

1. **运行全部自动化门禁**（注意 CLI 参数写法，禁止 `vp run plus:i18n-sync -- --check` 这种双横杠写法）：
   ```bash
   pnpm install --frozen-lockfile
   vp run plus:check-locks
   vp run plus:check-branding
   node scripts/plus-i18n-sync.ts --check
   ```
   - macOS 本机加跑图标一致性校验：
     ```bash
     vp run icons:check
     ```
   - 运行增量静态检查与受影响单测（注意：上游 `i18n` 品牌差与 `knip` 历史 Plus 导出项不阻断 `plus-ci.yml`，其余项必须全绿）：
     ```bash
     vp run check:changed
     ```
   - 如有 `Sidebar` / `ChatView` / `localApi` 等核心改动，补跑对应浏览器测试与 React Compiler 覆盖：
     ```bash
     vp test run apps/web/src/components/Sidebar.browser.test.tsx apps/web/src/hooks/useRightPanelSurfaceClose.browser.test.tsx apps/web/src/reactCompilerCoverage.test.ts apps/mobile/src/reactCompilerCoverage.test.ts
     ```
2. **更新单一事实源与规范文档**：
   - [docs/plus/baselines.json](../../../docs/plus/baselines.json)：同步成功后更新 `upstream.stableTag`、`upstream.anchorBranch` 与 `updatedAt`。仅在相应来源增量已处理且不会跳过待决提交时更新该来源 SHA/Tag。保持 `releaseVersion` 到发版阶段再更新。
   - [docs/plus/SYNC.md](../../../docs/plus/SYNC.md)、[docs/plus/README.md](../../../docs/plus/README.md)、[docs/plus/PRODUCT.md](../../../docs/plus/PRODUCT.md)、[docs/plus/ARCHITECTURE.md](../../../docs/plus/ARCHITECTURE.md)、[docs/plus/DESIGN.md](../../../docs/plus/DESIGN.md)、[AGENTS.md](../../../AGENTS.md)：同步版本号、基线日期与变更项。

---

## Phase 5 · 交付汇报与发版交接

向用户汇报：

1. 本次合并的上游版本、三桶冲突解决清单、已带入/已暂缓的增强项、全部门禁实测结果。
2. 需用户关注或实机抽查的冒烟项（Full vs Vanilla 零残留切换、E4 模型选择与强度滑块、E4 `+` 面板、E5 底栏双环、E6–E10、T29 顶部 `Working` 分区）。
3. **停步等待指令**：未经用户明确授权，不合入 `main`、不推送、不打 tag。用户确认合入并发版后，转入 [tplus-release](../tplus-release/SKILL.md) 执行 CI 核验、原子构建与旧版清理发版流程。
