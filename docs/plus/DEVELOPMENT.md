# TPlus Code · 开发规范

日期：2026-12-21｜版本：v0.1.17-plus.5｜基线：pingdotgg/t3code `v0.1.17`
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

## 本地 macOS ARM64 测试包

在 Mac 上运行 `pnpm build:local:mac`，也可将这条命令保存为手动触发的项目脚本。
命令使用当前工作区（含未提交改动）和 `.env.example` 的公开云配置，以最近的
Plus 发布标签加本地时间戳生成未签名测试包。校验通过后，Finder 会打开
`~/Downloads` 并选中 DMG。此命令不会创建标签或发布版本。

## 分支与 PR 纪律

- `main` 已验收主干；`upstream-vX.Y.Z` 纯基线锚点；
  `sync/upstream-vX.Y.Z` 同步分支；`feat/<source>-<feature>` 单特性分支。
- 每特性一分支一 Draft PR，未经用户明确批准不自动合并/部署；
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
- E4 的 `+` 使用 `Popover` 和 `useComposerMenuProps`。触发器不要无条件取消
  `pointerdown`，否则依赖 `mousedown` 的菜单可能收不到鼠标事件。回归测试要实际点击、
  选择并核对草稿与焦点。普通附加在草稿更新后恢复编辑器焦点，连续附加保留搜索焦点。
- 工作区搜索防抖期间会保留上一批结果，查询、目录和环境匹配后才允许选择。
  目录选择器与文件选择器一起挂在可收折底栏之外，防止系统选择器打开后失焦收折导致文件丢失。
- E10 联调时，位于 Git 仓库内的开发数据目录会让服务端禁用「无项目」工作区。
  验证选择与清除项目时，使用仓库外的临时隔离数据目录，保留服务端原有检查。
  侧栏快捷键从当前键位配置读取，使用普通文本继承界面字体，避免 `kbd` 的等宽字体。
- 发送按钮默认样式约定：`apps/web/src/components/chat/ComposerPrimaryActions.tsx`
  不渲染 `StageBackdropButtonArt`，也不要用 `!bg-transparent` 穿透 E1 主题的
  `button[type="submit"]` 纯色底；后续迭代与同步上游须保持默认实心发送按钮，
  环境识别 artwork 只保留在侧栏顶部 `SidebarStageBackdrop`。
- i18n 只补 en/zh 并增量合并新增键，禁止直接提交全量 `gt generate` 产物
  （`gt generate` 会把 `en.json` 中已品牌化的 `TPlus Code` 刷回 `T3 Code` 并重排全部 11 份语言文件）；
  其余语言缺键回退英文源串。同步上游后须复核译文未被刷回 "T3 Code"。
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
- Plus 单测基线 144 项；新特性补逻辑单测，UI 特性尽量浏览器测试。
- 合入 main 前：定向 check/test/build 全绿 + 开关冒烟
  （Vanilla 一致、Full 逐项开关无残留、E7·E6→E8 组合抽查）。

## 发布流程

1. 更新 `CHANGELOG.md` 新条目（`v<上游stable>-plus.<n>`）。
2. 打 tag 并推送，触发 `plus-release.yml`：macOS arm64 dmg + 更新 zip +
   `latest-mac.yml`、iOS 未签名 IPA、`SHA256SUMS`，资产上传 Release；
   Release notes 按 CHANGELOG 生成，含非官方声明与未签名限制。
3. 构建注入官方公开配置（workflow 内 `cp .env.example .env`）；
   更新源指向本仓，客户端 `allowPrerelease=true`。
4. 监控 Actions 至资产齐全，核对 Release 资产名/大小/sha512 一致。
5. 已知限制写进 notes：未签名（Gatekeeper/Squirrel/侧载）、
   云登录与 iOS 推送未实机验证、Windows/Linux 不构建。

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

T10 修改了 iOS 原生模块，需重建 React Native 客户端。切换低电量模式时检查前台通知、后台返回和最后一个监听器退出。Nitro 无此 Expo 模块。T14 使用隔离环境的实际资源查询验证，空闲不追加采样，切勿为截图启用常驻采集。

### 第四批联调

- `SettingsRow` 默认带 `sm:px-4`，设置页缩进子行（如 `parentId` 子开关及 T19 探测间隔行）必须显式传 `ps-8 sm:ps-8`，否则桌面端（`≥640px`）会被媒体查询覆盖而丢失缩进。
- T15 的 `PlusThreadDetailsConnectors` 与 `PlusThreadDetailsContext` 统一受 `visible.context` 控制（`setThreadDetailsItem` 在取消勾选默认隐藏项时会将键删回 `undefined` 而非写 `false`，切勿只判断 `!== false`）。直接向隔离 SQLite 写入测试 `tokenUsage` 后须清空测试浏览器的 `t3code:connection-runtime` IndexedDB 缓存并刷新。
- T17 更新了 `apps/mobile/app.config.ts` 与 `apps/mobile-nitro/ios/ReactNitro/Info.plist` 的 `CFBundleLocalizations`（含 `zh-Hans`），需重新生成/构建 iOS 原生包生效。
- T18 移动端块级长按引用严禁通过替换或 patch `apps/mobile/deps/react-native-enriched-markdown-*.tgz` 实现（`.pnpmfile.cjs` 禁止 patch 本地 tarball 且降级会破坏朗读高亮）；应复用现有 `1.2.0-t3.21` 原生支持的 `enableBlockContextMenu={false}` + `PlusQuotableMarkdownBlocks` / `HighlightedCodeBlock` 包装，并保持引用提取文本与 `collectMobileAssistantTextSelectors` 的 AST/公式归一化一致。
