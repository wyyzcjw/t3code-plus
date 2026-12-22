---
name: sync-upstream
description: Synchronize TPlus Code with a new upstream pingdotgg/t3code stable release, audit Barometer-2002/t3code-enhancer and imetn/t4code for new commits or features with a mandatory maintainer sign-off gate, resolve conflicts while preserving Plus isolation and branding, and run all lock/branding/icon verification checks. Use when syncing TPlus Code to a new upstream stable tag.
---

# TPlus Code 上游 Stable 同步与增强巡检

执行上游 `pingdotgg/t3code` 新 **stable** 版本同步，并在合入前巡检两个已授权增强来源仓库的新提交与新特性，经用户明确点头后再决定是否一并带入。

上位规范以 [docs/plus/SYNC.md](../../../docs/plus/SYNC.md)、[docs/plus/PRODUCT.md](../../../docs/plus/PRODUCT.md)、[docs/plus/README.md](../../../docs/plus/README.md) 与 [AGENTS.md](../../../AGENTS.md) 的 Plus 增补区为准。

## 红线（任何阶段不得违反）

- **只跟 stable**：目标必须是正式 stable tag（`vX.Y.Z`），禁止同步 nightly、alpha、beta 或未发布 `main`。
- **只看两个增强源**：仅巡检 `Barometer-2002/t3code-enhancer`（E 组）与 `imetn/t4code`（T 组）。**禁止**巡检、复刻或引入 `zds-xiaoxin/stardust`（S 组）及 A 组其他衍生仓库。
- **未经用户点头禁止带入新增强**：发现两个增强仓库有新提交或新特性后，必须停下来汇报清单并等待用户明确拍板，不得擅自带入。
- **商标与品牌零漂移**：`T+ Code` 字标、`assets/codeplus/` 图标、Nitro iOS 图标与全部译文不得被上游刷回 `T3 Code` 或 `T3` 字形。
- **不擅自推送或发 PR/Release**：同步分支与验证完成后向用户汇报结果，除非用户明确指令，否则不执行 `git push` 或创建 Release。

---

## Phase 0 · 前置探测与冲突面分桶（只读）

1. 确认当前工作区干净，读取统一基线文件 [docs/plus/baselines.json](../../../docs/plus/baselines.json)（单一事实源，记录上游 stable tag、E 组版本/SHA、T 组 SHA 及 `rejectedPatterns`/`deferredItems`）。
2. 拉取上游最新 tags（只读）：
   ```bash
   git fetch upstream --tags
   ```
   确认目标 stable tag `vX.Y.Z` 存在，并列出 `upstream-<old>..vX.Y.Z` 的 commit 数量与上游 release notes 摘要。
3. 运行 T6 预检（自动按红区/黄区/绿区三桶分类输出）：
   ```bash
   vp run plus:sync-preflight origin/upstream-<old> <new-tag>
   ```
   - **绿区（无重叠）**：直接采用上游。
   - **黄区（机械重放区）**：`assets/codeplus/**`、`apps/web/public/**`、`apps/mobile-nitro/ios/ReactNitro/{AppIcon.icon,Assets.xcassets/T3Wordmark.imageset,Info.plist}`、`apps/mobile/app.config.ts`、`T3Wordmark.tsx`、`scripts/lib/brand-assets.ts`、`apps/*/src/i18n/translations/*.json`、`.github/workflows/ci.yml`、`NOTICE`。
   - **红区（核心接线区）**：`scripts/plus-guard.ts` 中 `wiring` 登记的上游核心文件（如 `ChatComposer.tsx`、`ChatView.tsx`、`Sidebar.tsx`、`SidebarChrome.tsx`、`ws.ts` 等）。

---

## Phase 1 · 双增强仓库巡检与人工点头门禁（必做）

在开始改代码或合入增强前，直接运行自动化只读巡检脚本（无需手拼 `gh api`；也可脱离上游版本升级单独运行）：

```bash
vp run plus:audit-sources
```

该脚本自动读取 `docs/plus/baselines.json` 并查询：

1. `pingdotgg/t3code` 最新正式 stable tag（过滤 nightly/alpha/beta）；
2. `Barometer-2002/t3code-enhancer` 自基线 Release/SHA 以来的新 Release 与提交（核查 E1–E10 兼容修复或 E11+ 新特性）；
3. `imetn/t4code` 自基线 SHA（如 `5e035a42`）以来的新提交（核查 T1–T28 的 bugfix 或新特性，自动剔除 `ignoredCommits` 并对照 `rejectedPatterns` / `deferredItems` 过滤）。

4. **向用户输出《上游同步与增强巡检表》并暂停等待点头**
   汇报内容必须精炼且可拍板：
   - 上游 `<old> → <new-tag>` 变更规模、红区重叠文件列表与主要架构变动；
   - `t3code-enhancer` 与 `t4code` 的新增提交摘要表格：

     | 仓库              | 提交 / 版本  | 类别                         | 内容摘要   | 冲突面 / 适配成本 | 建议                     |
     | ----------------- | ------------ | ---------------------------- | ---------- | ----------------- | ------------------------ |
     | enhancer / t4code | `sha` / `vX` | 兼容修复 / 既有增强 / 新特性 | 一句话说明 | 低 / 中 / 高      | 推荐带入 / 暂缓 / 不引入 |

   - **明确询问用户**：
     1. 确认开始把上游 `<new-tag>` 合并到 `sync/upstream-<new-tag>`；
     2. 针对表中的新提交/新特性，**逐项由用户拍板是否本次一并带入**（允许全部暂缓、仅带兼容修复、或指定编号一并带入）。

   > **硬门禁**：如果两仓库均有新提交或新特性，未得到用户明确回复前，**禁止**擅自带入任何增强提交。若两仓库均无新提交，直接说明「两个增强仓库均无新提交」，在用户确认同步意图后直接进入 Phase 2。

---

## Phase 2 · 合并上游 Stable 与高效解冲突

得到用户确认后执行：

1. **建锚点与同步分支**（推荐开启 `git config rerere.enabled true`；需要独立目录时将 worktree 建在当前仓同级目录而非 `/tmp`）：
   ```bash
   git branch -f upstream-<new-tag> <new-tag>
   git checkout -b sync/upstream-<new-tag>
   git merge --no-ff <new-tag>
   ```
   禁止把历史 Plus commits 整体 `rebase` 到新 tag 上。
2. **按分桶快速解冲突**：
   - **`plus/` 目录**：无条件保留我方（`--ours`）。
   - **红区核心接线文件**：优先采用新版上游实现，对照 `scripts/plus-guard.ts` 的 `wiring` 重新贴回最小接线；特别复核 `apps/web/src/components/chat/ComposerPrimaryActions.tsx` 保持默认实心圆发送按钮（不带回上游 `StageBackdropButtonArt`）。
   - **黄区品牌与图标文件**：
     - 保持 `scripts/lib/brand-assets.ts`、`assets/codeplus/`、`T3Wordmark.tsx`、`SidebarChrome.tsx`（`T+ Code`）、`standalone-page.tsx`、`CompactBrandTitle.tsx` 与 `apps/mobile-nitro/ios/ReactNitro/{AppIcon.icon,Assets.xcassets/T3Wordmark.imageset}` 为 TPlus Code 自有品牌。
     - `apps/web/public/` 若发生二进制冲突，不要手解：在 macOS 上合并完直接运行 `vp run icons:export` 重导覆盖；非 macOS 环境直接从 `assets/codeplus/` 覆盖对应文件。
   - **CI 与许可**：`.github/workflows/ci.yml` 保留仅手动触发块，其余取上游；检查 `NOTICE` 与 `third-party-licenses.json` 是否有上游新增第三方声明需要同步。
   - **i18n 译文**：核查上游新增或变更的译文是否出现 `"T3 Code"`；如运行过 `i18n:generate`，逐项复核不得刷回上游商标。

---

## Phase 3 · 带入经用户批准的增强项（如有）

仅执行 Phase 1 中用户明确点头的条目，并与「上游同步」拆开 commit 方便回退：

- 遵守 Plus 开关纪律：新用户特性必须注册到 `apps/web/src/plus/registry.ts`，实现放 `apps/<app>/src/plus/<feature>/`，上游只留最小接线，开关关闭零行为差异。
- 外部引入的 UI 特性按 E4 + E5 标杆 1:1 对齐交互与容器比例，遵守明/暗双套令牌与禁持续重绘动画红线。
- 完成后记录新的增强基线版本/SHA，准备写入文档。

---

## Phase 4 · 全套验证、文档更新与交付汇报

1. **运行自动化门禁**（全部变绿才算通过）：
   ```bash
   pnpm install --frozen-lockfile
   vp run plus:check-locks
   vp run plus:check-branding
   vp run plus:i18n-sync -- --check
   ```
   - 在 macOS 本机额外验证 Apple Icon Composer 导出一致性：
     ```bash
     vp run icons:check
     ```
   - 运行增量静态检查与受影响单测：
     ```bash
     vp run check:changed
     ```
   - 如有桌面或客户端构建需求，按需验证 `pnpm build:desktop`。
2. **更新同步与基线文档**：
   - `docs/plus/baselines.json`：更新上游 `stableTag`/`anchorBranch` 及 E/T 组基线 SHA、忽略/延后清单（单一事实源）。
   - `docs/plus/SYNC.md`、`docs/plus/README.md`、`docs/plus/PRODUCT.md`：同步基线日期与新增特性开关表项。
3. **向用户汇报**：
   - 列出本次合并的上游版本、解决的冲突文件清单、已带入/已暂缓的增强项、全部门禁执行结果，以及仍需用户实机抽查的冒烟项（Vanilla vs Full 切换、E4 `+` 面板、E5 双环、E10 侧栏与新建页）。
   - 未经用户明确指令，不自动合入 `main`、不推送远端、不发 Release。
