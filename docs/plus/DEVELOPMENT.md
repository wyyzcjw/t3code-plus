# TPlus Code · 开发规范

日期：2026-12-23｜当前发布：v0.1.17-plus.8｜基线：pingdotgg/t3code `v0.1.17`
分支与同步流程见 [SYNC.md](SYNC.md)，架构与开关见
[ARCHITECTURE.md](ARCHITECTURE.md)，产品/设计见
[PRODUCT.md](PRODUCT.md) / [DESIGN.md](DESIGN.md)。
上游 `AGENTS.md` 的工程规则同样适用；Plus 增补区在该文件末尾。

## 环境

- Node `26.14.0`、pnpm `12.26.0`（与上游 engines/packageManager 一致）。
- `pnpm install --frozen-lockfile` 后开发；desktop build 在 Linux 需
  `libsecret-1-dev`（系统包，VM 重启即失，复现命令见 M2 报告）。
- 本机内存有限时全量 `pnpm check` 可能 OOM：定向 check + CI 全量为准，
  不反复重试 OOM 的全量命令。

## 本地测试包（macOS DMG / iOS IPA）

- macOS ARM64 DMG：在 Mac 上运行 `pnpm build:local:mac`。
- iOS ARM64 未签名 IPA：在 Mac 上运行 `pnpm build:local:ios`（若原生工程与 Pods 已就绪，可加 `--skip-prebuild --skip-pod-install` 跳过重新生成）。

两条命令均使用当前工作区（含未提交改动）和 `.env.example` 的公开云配置，并通过
`scripts/lib/plus-version.ts` 从 `docs/plus/baselines.json` 的 `releaseVersion`
与可达 `v*-plus.*` Git 标签中取较高者加上本地时间戳，保证 DMG 与 IPA 版本号一致。
校验通过后，Finder 会打开 `~/Downloads` 并选中产物。这些命令不会创建标签或发布版本。

## 分支与 PR 纪律

- `main` 已验收主干；`upstream-vX.Y.Z` 纯基线锚点；
  `sync/upstream-vX.Y.Z` 同步分支；`feat/<source>-<feature>` 单特性分支。
- 按特性隔离分支，仅在用户明确要求时创建 PR。合并和部署需另有授权。
  里程碑门禁经用户确认才放行下一阶段。
- 接线 commit 与模块 commit 分离，保证特性可整体 revert；
  PR 描述标注：特性编号与来源、上游冲突面清单、开关与回退验证、
  UI 截图（E1 开/关 × 明/暗 + 窄窗）、联动/互斥说明。
- 新增代码放独立目录 `apps/<app>/src/plus/<feature>/`；
  上游文件只留最小接线（import + 条件渲染/注册）；
  禁止顺手改无关上游文件；新数据独立存储，不改上游 schema。
- commit 身份统一 `wyyzcjw <wyyzcjw@users.noreply.github.com>`
  （用 gmail 会被 GitHub 映射到 wyyzcjw212 显示）；历史不改写。

## 开关纪律

- 新特性必须有 `plus.*` 开关，注册在 `apps/web/src/plus/registry.ts`
  （pack/默认值/依赖/需重启/Beta 标记），设置页由注册表渲染。
- 关 = 零行为差异：不渲染、不发请求、不写数据、无残留占位；
  Vanilla 预设与上游原版一致是验收门禁。
- 开关存 server settings.json 的 `plus` 对象（contracts 中为
  `Record<string, unknown>`，缺键用注册表默认，未知键保留）。

## 规范沉淀纪律

- 后续所有改动，一经用户确认（验收或拍板采用），立即主动将相关长期约定
  同步写入对应规范文档，无需用户再次提醒：
  - `AGENTS.md`（Plus 增补区）：跨会话/强约束规范；
  - `docs/plus/PRODUCT.md`：特性清单、开关默认值、预设与联动；
  - `docs/plus/DESIGN.md`：视觉、交互、布局与组件约定；
  - `docs/plus/ARCHITECTURE.md`：扩展点、开关注册与回退机制；
  - `docs/plus/DEVELOPMENT.md`：开发纪律、已知坑与发布流程；
  - `docs/plus/SYNC.md`：上游 stable 同步时需保留或复核的防回归项。
- 未经用户确认的探索性改动不提前写入；纯局部 bug 修复且无长期约定时可免写。

## 已知坑

- 时间线列表中的文件变更可能只含摘要。实机验收要用有检查点的会话展开 Diff，
  避免只测预填补丁的组件。联动文件侧栏时使用工作区相对路径，打开文件后再读取面板状态。
  macOS 上 Git 可能把 `/tmp` 和 `/var` 解析到 `/private` 下，判断仓库根目录时仍须排除子目录。
- 窄窗抽屉会卸载浮窗组件，回停逻辑应放在持续挂载的宿主。检查换边和加号时实际点击，
  Plus App 主题的内联间距可能覆盖顶栏为固定控件预留的宽度。

- `useScopedSettings()` 在 SettingsScopeProvider 外抛错：Plus 组件统一
  读 environment 的 `settings.plus` + `isPlusEnabled`
  （`useEnvironmentSettings` / `usePrimarySettings` selector）。
- Plus 1:1 复刻控件避坑：勿把带彩色/自定义图标的 Plus 触发器包进上游
  `ComposerControl`（其 `[&_svg:not([class*='text-'])]:text-muted-foreground`
  与 `[&_svg]:-mx-0.5` 会覆盖 SVG 配色并吃掉图标间距）；需保持精确尺寸/无描边
  的自定义图标避免带 `svg.lucide` 类（会被 E1 主题强行锁 `15px / 1.35px`）；
  弹层内紧凑 `[role="radio"]` 须以 `[data-slot="popover-popup"]` 前缀提高
  特异性以覆盖 E1 主题通用单选规则。
- E7 的检查点按会话工作区定位，Git 单文件查询却以仓库根为准。子目录项目必须转换路径。仅在工具详情结算后回退，不能用同名文件替代，不能把工作区现状标为工具的原始改动。
- E4 的模型列表和 E5 额度环复用同一环境的用量数据。模型列表只在展开时订阅额度，避免为每个模型重复订阅。
- E4 的 `+` 使用 `Popover` 和 `useComposerMenuProps`。触发器不要无条件取消
  `pointerdown`，否则依赖 `mousedown` 的菜单可能收不到鼠标事件。回归测试要实际点击、
  选择并核对草稿与焦点。普通附加在草稿更新后恢复编辑器焦点，连续附加保留搜索焦点。
- 工作区搜索防抖期间会保留上一批结果，查询、目录和环境匹配后才允许选择。
  目录选择器与文件选择器一起挂在可收折底栏之外，防止系统选择器打开后失焦收折导致文件丢失。
- E10 联调时，位于 Git 仓库内的开发数据目录会让服务端禁用「无项目」工作区。
  验证选择与清除项目时，使用仓库外的临时隔离数据目录，保留服务端原有检查。
  新建页的分支选择器嵌在「更多设置」内。分支快捷键需先打开外层，打开内层时避免关闭父弹层。
  验收时按 Esc 应先退出分支列表，再退出「更多设置」。
  侧栏快捷键从当前键位配置读取，使用普通文本继承界面字体，避免 `kbd` 的等宽字体。
- 发送按钮默认样式约定：`apps/web/src/components/chat/ComposerPrimaryActions.tsx`
  不渲染 `StageBackdropButtonArt`，也不要用 `!bg-transparent` 穿透 E1 主题的
  `button[type="submit"]` 纯色底；后续迭代与同步上游须保持默认实心发送按钮，
  环境识别 artwork 只保留在侧栏顶部 `SidebarStageBackdrop`。
- i18n 只补增量新增键并严格保持原 JSON 键序，禁止直接提交全量 `gt generate` 产物或对整个语言文件做字母重排（`gt generate` 会把 `en.json` 中已品牌化的 `TPlus Code` 刷回 `T3 Code`，重排键序则会导致 20 万行级别无意义 diff 并放大上游同步冲突）；新增键用 `node scripts/plus-i18n-sync.ts --diff` 查看，末尾追加至全部 11 份语言文件后用 `node scripts/plus-i18n-sync.ts --check` 与 `vp run plus:check-branding` 验收。
- `vp run plus:i18n-sync -- --diff` 在 Effect CLI 下会把 `--diff` 误判为位置参数；直接运行 `node scripts/plus-i18n-sync.ts --diff` / `node scripts/plus-i18n-sync.ts --check`（或 `vp run plus:i18n-sync --check` 不带额外 `--`）。
- `apps/web/src/localApi.ts` 必须保持模块加载期零运行时依赖（禁止顶层静态导入会拉起 `state/server.ts` / `connection/catalog.ts` 的 Plus 模块），否则局部 mock `@t3tools/client-runtime/state/runtime` 的浏览器测试（如 `useRightPanelSurfaceClose.browser.test.tsx`）会在 import 阶段因 `createAtomCommandScheduler is not a function` 失败；需要读取 Plus 开关时在异步函数内使用 `await import(...)` 懒加载。
- 跨端共享代码（`packages/shared/`、`packages/client-runtime/`、`apps/mobile*`）禁止使用 Hermes 不支持的 ES2023 数组 API（如 `.toSorted()`，受 `t3code/no-hermes-unsupported-apis` 约束），改用 `[...arr].sort(...)`。
- 本仓静态检查必须走 `vp run check <paths>`（不可用裸 `vp check` 或 `vp lint`，它们不加载 `effecttsgo` 插件）；单测统一从 `"vite-plus/test"` 导入，禁止从 `"vitest"` 导入。
- 本机实机联调 `vp run dev` 时必须显式覆盖 `T3CODE_HOME="$PWD/.t3/<isolated-dir>"`，因为父终端环境可能已继承宿主真实运行的 `T3CODE_HOME`；严禁读写 `~/.t3/userdata`。桌面端未显式设置 `T3CODE_HOME` 时默认使用 `~/.tplus`（`~/.tplus/userdata`）与 Electron `userData` `tplus-code-v2` / `tplus-code-dev`，以与上游 `T3 Code` / `T4 Code` 彻底隔离并避免高版本迁移号冲突。
- E5 的 `≈ tok/s` 含首字延迟，扣除工具、交互等待与压缩区间的并集。完成轮次的 `turnTokenUsage.outputTokens` 已是主代理输出，`otherUsage` 单列，不能重复扣除。流式只累计观察到的调用上报。
- 流式速率（E5 `PlusComposerContextRing`）必须在自身组件内用
  `appAtomRegistry.subscribe(environmentThreadDetails.threadAtom(ref))` 隔离订阅并做节流，
  严禁把 `ChatView` 主视图从 `quietThreadAtom` 改成 `threadAtom`（否则流式期间触发整页高频重渲染）。
- 本机 `git config` 可能与发布身份不同，提交与打 tag 必须显式确认/指定
  `wyyzcjw <wyyzcjw@users.noreply.github.com>`。
- 渲染期 setState 只允许有终止守卫的 adjust 模式（字符串 key/nonce）；
  按对象 identity 调整会死循环（React #301，`usePanelPresence` 已修：
  layout effect 捕获已提交值）。新代码优先派生/effect。
- `usePanelPresence` 调用方不要传每渲染新建的内联对象；
  hook 已防御，但调用方仍应传 store 原对象。
- 版本号：manifest 停在上一版是上游惯例，bundle 版本由
  `scripts/lib/tagged-source-version.ts` 按 HEAD 上的 tag 解析；
  Plus tag 形如 `v0.1.17-plus.3` 已纳入解析，勿改回只认 stable。
- 上游 `ci.yml` 依赖 Blacksmith runner，本仓改为仅手动触发；
  同步时保留触发块、其余取上游。本仓门禁是 `plus-ci.yml`。

## 测试与 CI 门禁

翻译生成后运行 `vp run plus:check-branding`，核对已有品牌译文。变更受保护接线时同时核对
`scripts/plus-guard.ts` 的检查项，按 [SYNC.md](SYNC.md) 做行为回退验证。

- 定向验证：`vp run check <paths>`、`vp test run <files>`、
  相关包 build；全量 check/test/build 归 CI（plus-ci 11 job：
  check、三端 build、web unit/browser、server 分片等）。
- 按 [测试规范](../internals/15_testing.md) 选择回归用例，按实际命令报告通过、跳过及失败数。用户可见改动还需在对应真实客户端走查。
- 合入 main 前：定向 check/test/build 全绿 + 开关冒烟
  （Vanilla 一致、Full 逐项开关无残留、E7·E6→E8 组合抽查）。

## 自动化脚本速查

| 命令                                                       | 用途                                                                                    |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `vp run plus:audit-sources`                                | 只读巡检 `t3code` / `t3code-enhancer` / `t4code` 相对 `baselines.json` 的新增发布与提交 |
| `vp run plus:sync-preflight origin/upstream-v0.1.17 <tag>` | 上游同步三桶冲突预检（红区接线 / 黄区品牌与配置 / 绿区无重叠）                          |
| `vp run plus:check-locks`                                  | 校验 `scripts/plus-guard.ts` 全部接线锚点与发送按钮样式守卫                             |
| `vp run plus:check-branding`                               | 校验全端 `T+` 字标、图标一致性、CI 触发块、移动端配置、译文品牌与 `baselines.json`      |
| `node scripts/plus-i18n-sync.ts --diff` / `--check`        | 计算增量新增 i18n 键哈希 / 校验全语言键齐性与零 `T3 Code` 漂移                          |
| `vp run icons:export` / `vp run icons:check`               | 从 `assets/codeplus/` 导出/校验各端图标与启动图                                         |
| `vp run check <paths>`                                     | 增量格式、类型、Oxlint 与 Effect 规则一次校验                                           |
| `vp run check:changed`                                     | 推送前增量门禁（注意上游 `i18n`/`knip` 差异不阻断 `plus-ci.yml`）                       |

## 发布流程

1. 确认 `main` 上 `Plus CI` 全部 11 个 job 绿灯。
2. 将 `CHANGELOG.md` 的 Unreleased 内容归入唯一的目标版本标题，更新 `docs/plus/baselines.json` 的 `releaseVersion` 和 `updatedAt`。发布准备提交推送后，核对最终 SHA 的 11 个 job 全绿。
3. 经用户明确同意后打 annotated tag 并推送，触发 `.github/workflows/plus-release.yml`：
   - **原子构建阶段**：并行跑 `clients`（macOS arm64 `.dmg`/`.zip`/`latest-mac.yml`）与 `ios`（未签名 `.ipa`）并各自暂存为 Actions Artifact，全部产物齐备后才进入 `publish` 生成 `SHA256SUMS` 并一次性创建发布 GitHub Release（绝不发布空壳或残缺版本）。
   - **自动清理阶段**：`publish` 的最后一步检查当前版本已公开、包含 dmg、ipa 和 SHA256SUMS，且没有更新的 Plus 版本，才清理更旧的非草稿 Plus Release 和对应远程标签。验收时另查 zip、latest-mac.yml 和清理日志。
4. 构建注入官方公开配置（workflow 内 `cp .env.example .env`）；更新源指向本仓，客户端 `allowPrerelease=true`。
5. 已知限制写进 notes：未签名（Gatekeeper/Squirrel/侧载）、云登录与 iOS 推送未实机验证、Windows/Linux 不构建。

## 已知限制清单

- 未签名分发：应用内更新装不上，需手动下载 dmg。
- iOS 推送受 APNs topic 限制可能不通；免费侧载无 push entitlement。
- UI 截图与实机组合验收未全覆盖；E2 抓包零外发未验。
- marketing 整站含未审查上游文案，禁止部署。
- 移动端原生身份已整改（bundle id/scheme），EAS 指向已移除，
  自构建需自有 Expo/Apple 账号。

### T3 草稿联调

使用隔离主机和两个不同来源的浏览器窗口，避免共用本地存储导致误判。验证双向输入、清空、断线重连和版本冲突。持续订阅成功时仍可能标记为等待下一条消息，不能据此丢弃快照。主机按会话保存明文，拥有该环境会话操作权限的客户端可访问。关闭后停止同步，已有数据保留。

### 第三批联调

T10 修改了 iOS 原生模块，需重建 React Native 客户端。切换低电量模式时检查前台通知、后台返回和最后一个监听器退出。Nitro 无此 Expo 模块。T14 使用隔离环境的实际资源查询验证，复用已有压力订阅，空闲不追加采样，切勿为截图启用常驻采集。

### 第四批联调

- `SettingsRow` 默认带 `sm:px-4`，设置页缩进子行（如 `parentId` 子开关及 T19 探测间隔行）必须显式传 `ps-8 sm:ps-8`，否则桌面端（`≥640px`）会被媒体查询覆盖而丢失缩进。
- T15 的 `PlusThreadDetailsConnectors` 与 `PlusThreadDetailsContext` 统一受 `visible.context` 控制（`setThreadDetailsItem` 在取消勾选默认隐藏项时会将键删回 `undefined` 而非写 `false`，切勿只判断 `!== false`）。直接向隔离 SQLite 写入测试 `tokenUsage` 后须清空测试浏览器的 `t3code:connection-runtime` IndexedDB 缓存并刷新。
- T17 更新了 `apps/mobile/app.config.ts` 与 `apps/mobile-nitro/ios/ReactNitro/Info.plist` 的 `CFBundleLocalizations`（含 `zh-Hans`），需重新生成/构建 iOS 原生包生效。
- T18 移动端块级长按引用严禁通过替换或 patch `apps/mobile/deps/react-native-enriched-markdown-*.tgz` 实现（`.pnpmfile.cjs` 禁止 patch 本地 tarball 且降级会破坏朗读高亮）；应复用现有 `1.2.0-t3.21` 原生支持的 `enableBlockContextMenu={false}` + `PlusQuotableMarkdownBlocks` / `HighlightedCodeBlock` 包装，并保持引用提取文本与 `collectMobileAssistantTextSelectors` 的 AST/公式归一化一致。

### 第五、六批与 T29 联调

- T21/T26 助手文本与图片引用复用上游 `AssistantCitation` 契约，Web/Mobile/Nitro 共用同一套结构；回跳定位图片时通过图片索引/引用标识匹配，不得触发纯文本摘录的「引用文本已变更」误报。
- T27 在 `apps/web/src/localApi.ts` 中必须懒加载 `frostedContextMenu.ts`，避免破坏 `useRightPanelSurfaceClose.browser.test.tsx` 等单测的模块隔离。
- T29 在 Web 侧栏顶部启用 `Working` 分区时，必须同步维护三处不变量：`Sidebar.logic.ts` 的 `sectionAtSidebarSlot` 与 `adjustInsertionSlotForTopWorkingShelf`、`Sidebar.drag.ts` 的 `hasTopWorkingShelf`/`isBottomShelfHeader`、以及 `Sidebar.tsx` 的 `Snoozed`/`Settled` `mt-auto` 与 `resolveFirstBottomShelfSelector`；在 Mobile 端 `insertThreadListShelfSpacer` 必须跳过顶部 `list-working-shelf`。

### Plus 自有增强 · Antigravity 下一条提示词建议

- Antigravity 预测和标题共用临时工作区。T23 的辅助配置通过链接共享 ACP 目录，清理时须从源配置目录核验会话归属，否则新版 CLI 的数据库路径会被防链接检查拒绝。
- T23 关闭后只移除带 Plus 归属标识的 POSIX 备用 MCP 配置链接，再沿用上游主路径。旧版绝对链接与用户手工建立的同目标链接不可区分：不会自动删除；若目标存在，会阻止带该链接启动，悬空链接则保留。根据错误中显示的 profile 路径核对链接；可仅移走 profile 内的链接保留全局文件，或确实需要复用时显式开启 T23。读取设置失败时不授予复用权限。

### 移动端环境、终端与用量（T33–T36）

T33–T36 位于 apps/mobile。iOS 小组件与宿主须使用同一 App Group 签名。个人团队构建跳过扩展。Expo 按逆序执行原生插件，生成 SubscriptionUsage.swift 后再应用多选和资源补丁。切换布局须重新注册同名 Widget，模块缓存不会重写原生布局。

### 额度视图与 Magpie（T37–T38）

T37 复用页面时间和额度快照，不新增轮询。每组账号和窗口最多保留 8 天、120 个本地采样。T38 使用保留的 `plus-magpie-` 源 ID 和既有 HTTP 密钥存储，无新增 RPC。auto 只探测服务端回环地址，远程网关需显式填写 URL。
