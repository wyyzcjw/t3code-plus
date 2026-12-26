# TPlus Code · 分支策略与上游同步

日期：2026-12-26｜基线：pingdotgg/t3code `v0.1.18`（stable，机器可读基线见 [baselines.json](baselines.json)）

## 分支策略

| 分支                      | 用途                                                                    |
| ------------------------- | ----------------------------------------------------------------------- |
| `main`                    | 已验收的 TPlus Code 主干                                                |
| `upstream-v0.1.18`        | 纯上游基线锚点（无 Plus 改动），后续每同步一版新增 `upstream-vX.Y.Z`    |
| `sync/upstream-vX.Y.Z`    | 上游新 stable 同步分支，验收通过才合入 `main`                           |
| `feat/<source>-<feature>` | 单特性移植分支，如 `feat/enhancer-theme`、`feat/enhancer-timeline-fold` |

- remote `upstream` = pingdotgg/t3code，只读跟踪（push 已禁用）；`origin` = wyyzcjw/tplus-code（公开）。
- 只跟 stable，不跟 nightly：上游 nightly 一天多发、单发百余 changes，同步成本不可控。
- 按特性隔离改动，仅在用户明确要求时创建 PR。

## T6 同步保护与双仓巡检

- **基线单一事实源**：[baselines.json](baselines.json) 集中记录上游 stable tag、E 组（`t3code-enhancer`）版本/SHA、T 组（`t4code`）SHA，以及已拒绝模式与延后项。
- **双仓独立巡检**：随时可运行 `vp run plus:audit-sources`（无需等上游发新版），只读拉取 `t3code`、`t3code-enhancer` 与 `t4code` 自基线以来的增量并过滤已忽略提交；GitHub Actions 定时巡检工作流 [.github/workflows/plus-upstream-watch.yml](../../.github/workflows/plus-upstream-watch.yml) 每日只读巡检并在有变化时更新追踪 Issue（绝不自动合入代码）。
- **上游同步预检**：合并前执行 `vp run plus:sync-preflight origin/upstream-v0.1.17 v0.1.18`，按实际版本替换两个本地可解析的 stable 引用。命令自动将重叠路径分为 **红区（核心接线）/ 黄区（品牌、图标、CI、i18n）/ 绿区（无重叠）** 三桶输出，不执行合并。
- **守卫与译文校验**：合并后运行 `vp run plus:check-locks`、`vp run plus:check-branding`（含全端 `T+` 字标、`assets/codeplus` 与 `apps/web/public` 及 Nitro `.icon` 图标一致性、`.github/workflows/ci.yml` 手动触发保护、移动端 `com.wyyzcjw.tpluscode` / `tpluscode` / `CFBundleLocalizations` 校验与 `baselines.json` 合法性）及 `node scripts/plus-i18n-sync.ts --check`；运行 `vp run icons:check`，确认各渠道与 Nitro 的 T+ 资源与导出结果一致。
- **iOS 主屏幕图标**：复核 `apps/mobile` 开发、预览和正式版的 `ios.icon` 均指向 `ios-home-1024.png`。检查 IPA 中的主图标及其缩略图边缘为纯黑。在真机从桌面点开应用，再上滑收回桌面，检查缩放全程 T+ 完整、底部无灰条。若复现，保留带桌面背景的录屏或关键帧，记录 iOS 版本及签名工具。
- 标准同步与双增强仓库（`t3code-enhancer` / `t4code`）巡检流程已沉淀为项目 Skill：[.agents/skills/sync-upstream/SKILL.md](../../.agents/skills/sync-upstream/SKILL.md)。
- 这些检查只验证关键接线标记、配置与品牌一致性，仍需按下方流程检查 Full、Vanilla 和单开关回退。

巡检脚本只自动排除 `ignoredCommits`。逐条对照 `rejectedPatterns` 和 `deferredItems` 判断是否带入。仅巡检时保持 SHA 不变，避免跳过尚未处理的提交。E4 在两个来源均登记，按同一功能维护。自研增强不进入外部来源清单。

## 上游同步流程

1. 上游发布新 stable 后 3–7 天内评估：拉取 tag，建 `upstream-vX.Y.Z` 锚点与
   `sync/upstream-vX.Y.Z` 分支，把新基线合入同步分支。
2. 冲突处理：优先保 Plus 独立模块（`plus/` 目录），上游核心文件以新版为准、
   重新贴最小接线；冲突文件逐个记录。
3. 验收门禁（全过才合入 `main`）：
   - `pnpm install --frozen-lockfile`
   - `pnpm check`
   - `pnpm build`
   - Plus 开关冒烟：Vanilla 预设与上游原版一致；Full 预设各特性开关逐项开关无残留
4. 合入后更新本文基线版本与 `docs/plus/README.md` 特性状态；同步失败则 `main`
   停留在上一 stable，不强行跟版。

## 冲突面标注规范

每个特性 PR 描述必须包含：

- 特性编号与来源（E 编号或 Plus 自有编号、来源仓库与版本）
- 上游冲突面清单：改动的上游文件逐个列出，注明改动性质（接线/核心逻辑）
- 开关名与默认值、关闭时零行为差异的验证方式
- E1 开/关 × 明/暗 4 组合截图 + 窄窗截图（UI 特性）
- 与其他特性的联动/互斥说明（如 E7→E8、E1/E10）

## 公开仓口径（2026-12-21 起）

- 本仓已公开（wyyzcjw/tplus-code）。上游 MIT 只覆盖源码，商标不授权：
  任何发布/分发必须保持自有品牌（TPlus Code 名称/字标/图标）与显著非官方声明，
  引用上游仅限纯文本事实署名，依据上游 `TRADEMARK.md`。
- 版本命名 `v<上游stable>-plus.<n>`（首版 `v0.1.17-plus.1`），Release 不附
  二进制时须在正文写明从源码构建；附二进制前须复核品牌资产与
  `third-party-licenses.json` 随包保留；`plus-release.yml` 先并行构建并暂存
  macOS `.dmg`/`.zip`/`latest-mac.yml` 与 iOS `.ipa`，待全部产物生成并校验完
  `SHA256SUMS` 后才一次性创建发布 GitHub Release（不提前发布空壳或残缺版），
  发布成功后再自动清理所有更旧的 `v*-plus.*` Release 与对应 Git tag，仅保留最新 1 版。
- CI 门禁是 `plus-ci.yml`（GitHub 托管 runner）；上游 `ci.yml` 依赖
  Blacksmith runner，本仓改为仅手动触发，同步时保留该触发块、其余取上游。
- `apps/marketing` 含未审查的上游文案，禁止直接部署为 TPlus Code 官网。

## 下个 stable 同步 checklist

上游新 stable 发布后（版本监控会先报），按顺序执行：

1. 建 `upstream-vX.Y.Z` 锚点与 `sync/upstream-vX.Y.Z` 分支，合入新基线。
2. 冲突逐个记录；`plus/` 独立模块优先保留，上游核心文件重新贴最小接线
   （并复核 `apps/web/src/components/chat/ComposerPrimaryActions.tsx` 保持默认
   发送按钮，不带回上游 `StageBackdropButtonArt` 星空/蓝图底图，仅保留侧栏顶部
   `SidebarStageBackdrop`）。
3. 商标与运行隔离复核：上游新版是否引入新的名称/字标/图标/文案进入用户可见面，
   逐项替换为 TPlus Code 品牌；i18n 译文勿被 `i18n:generate` 刷回 "T3 Code"；
   核对 `apps/desktop/src/app/DesktopStatePaths.ts` 保持默认 `.tplus`、
   `apps/desktop/src/app/DesktopUserData.ts` 保持 `tplus-code-v2` / `tplus-code-dev`（已纳入 `plus:check-locks` 守卫）。
4. `NOTICE` 更新：上游/衍生项目版权行有无变化，新增第三方资产许可。
5. `ci.yml` 触发块保留手动触发；`plus-ci.yml` 全绿（check/test/三端 build）。
6. 开关冒烟：Vanilla 与上游一致、Full 各特性逐项开关无残留；
   E7/E6→E8 与 E1/E10 组合抽查。
   - E4 对照 enhancer 的 `T3UnifiedModelControls` 复核文字触发器、双视图、双列提供方、额度、搜索和胶囊滑块。切换模型后返回强度视图，检查提示词锁、速度档去重、窄窗和关闭 `thinkingSlider` 后的上游布局。
   - E4 在新建和已有会话实际点击 `+`，对照 [附加面板规范](PRODUCT.md#e4-附加面板)
     检查明暗模式和窄窗。验证快速切换查询不会附加旧结果，连续附加、取消附加、Esc 和
     Enter 后继续输入均正常。检查目录批量选择、远程工作区和联机对话的来源。
   - 分别关闭 `plus.composer.plusMenu` 和 `plus.composer.enhanced`，验证回形针可用、
     无增强面板查询或目录控件残留。重新开启后确认草稿保留。
   - E6–E8 用同一会话重复读取并修改多个文件，展开折叠行、整轮卡和行内 Diff，检查增删数、
     单击预览、双击固定及三段树。关闭 E8 后路径仍可打开上游 Diff，关闭 E7 后 E6 仍可用。
   - E9 检查启动台四、三、两列、更多菜单、组词回车和 Esc。拖出标签后验证回停、Alt+S 换边、
     全屏返回和缩窄再放宽。关闭浮窗后不残留窗口或快捷键，默认关闭时启动台仍可用。
     在 Plus App 主题下确认标签栏加号、换边和窗口控件各自可点击。
   - E10 搜索后用键盘选回最近查询，逐条移除并清空，窄侧栏检查标题和清空按钮。
   - E10 分别切换侧栏搜索、侧栏底部入口和新建页布局，确认互不影响。检查无项目、
     选择项目、清除项目、发送首条消息，确保输入框上沿的选择条与常规工具条不重复。
     在 Git 项目的「…」中切换工作树、选择基准分支并核对首条消息的启动参数，关闭新建页布局后恢复原工具条。
   - 明暗主题及窄窗检查侧栏入口，保留原有按钮高亮，快捷键默认隐藏，悬停或键盘聚焦时显示，
     移开并失焦后隐藏。验证点击、Shift 点击和自定义快捷键仍生效。
7. 同步完成后更新基线、特性状态与 `CHANGELOG.md` 的 Unreleased 条目。仅在用户明确要求发版后按 [tplus-release](../../.agents/skills/tplus-release/SKILL.md) 核验 CI、打标签及发布。

## 构建环境

- Node `26.14.0`、pnpm `12.26.0`（与上游 `engines` / `packageManager` 一致）。
- 按 [开发规范](DEVELOPMENT.md#测试与-ci-门禁) 做定向验证，推送前执行 `vp run check:changed`，全量检查交给 CI。

## 分项回归检查

### T 组第一批复核

- T1 检查中文后直接提及和全角 Markdown 输入，T2 检查宽表预览与 PNG 导出，T13 检查设置栏目记忆和关闭回退。T6 按上文同步保护流程验证。

### T 组第二批复核

- T3 默认关闭。核对主机授权和两种移动端的草稿适配，关闭时不得发起订阅。验证旧版本不能覆盖新草稿，附件及上下文不进入同步。
- T4 复核机器禁用、横向排序、项目分组及还原原生筛选。在项目中选一条非首位的空闲会话，输入文字后切换会话，再返回编辑并清空。核对原分组和顺序保持不变，草稿笔标随内容出现和消失。再发送消息，确认运行中的会话仍按 T29 设置展示。
- T5 复核文件、Diff、终端、助手文本和图片的引用目标与未发送状态。T9 复核未读、已读折叠、历史失败与关闭后独立面板。

### T 组第三批复核

- T7 验证输出更新重置计时、用户审批不误报、停顿不自动中断。T12 验证切换远端主机与只读权限。

- T14 核对近两分钟窗口与 24 点上限，验证柱状与折线切换、磁盘点阵行列切换及分环境折叠记忆。关闭开关后资源响应不含历史与平均负载，重新开启不复用旧点。
- 两个移动客户端复核 T8 选项与说明双向保留、附件阻塞和 T11 恢复默认排序。iOS React Native 重建后复核 T10 系统切换、旧包兼容。

### T 组第四批复核

- T15 复核会话详情右键菜单勾选/取消 `Context window` 时连接器与上下文分段同步显隐，切到 Vanilla 后退回上游单行上下文条且无连接器残留。
- T16 复核 Web 与两套移动端的账号备注、排序、隐藏额度窗口及模型家族/运行器（Model vs Harness）双行拆分，关闭后退回上游默认行。
- T17 复核 `app.config.ts` 与 Nitro `Info.plist` 的 `CFBundleLocalizations` 及品牌权限文案未被上游刷回、`pingfang-sc` 字体偏好持久化及机器列表/拓扑视图切换。
- T18 复核多图堆叠滑动与网格展开、代码块/表格/引用块/公式长按首项「引用」与 `collectMobileAssistantTextSelectors` 选择器匹配、输入栏听写与附件分项精简（不替换上游 `react-native-enriched-markdown` tarball）。
- T19 复核 `cyberPolicy` 恢复横幅（携带子代理摘要跨模型继续、仅回退对话轮次不改工作区文件）及 Antigravity 探测间隔档位（15m–24h）。
- T20 复核 `plus.thread.inspectCleanup` 仅在用户主动删除 Worktree 会话时触发预检确认、移动端「待决策」筛选胶囊及 `plus.agent.hideSenderNote` 默认关闭不污染常规提示词。

### T 组第五批复核（T21–T25）

- T21 复核助手引用在输入框中独占新行、展示圆圈序号 `①②③` 与行内评论正文，取消引用时完整还原换行与空格，切回 Vanilla 退回原生内联 Chip。
- T22 复核用量页互斥多选筛选、2+ 环境时展示按环境占比条与 `Environment` 分栏，以及三端隐藏冗长的 `duplicateSources` 提示。
- T23 复核 Antigravity 复用 `~/.gemini/config/mcp_config.json`（空占位自动替换），同时标题/建议辅助进程使用空 MCP 隔离 profile 且不阻断 `textGeneration` 支持检测。
- T24 复核设置 → Providers 中的实例排序同步至 Web/E4 与双移动端模型选择器，关闭开关后恢复上游顺序。
- T25 复核多 Remote 仓库（自定义 remote 名）在 handoff / delegation 中正确匹配，且 `plus.workspace.hideHostedPromptLinks` 隐藏指向 `app.t3.codes` 的提示词链接按钮。

### T 组第六批复核（T26–T28）

- T26 复核助手图片右上角编号角标与右键/长按「引用图片」接入 T21 独立行及行内评论弹窗，点击回跳定位对应图片且不误报“引用文本已变更”，Web/Mobile/Nitro 统一展示图片引用卡且不破坏上游 `AssistantCitation` 契约。
- T27 复核双移动端（`apps/mobile`、`apps/mobile-nitro`）在 2+ 环境时展示按环境占比条与 `按环境` 分栏；桌面端统一走毛玻璃 DOM 右键菜单、侧栏会话右键带齐 11 项图标，并支持无需开启 Labs 直接弹出独立窗口。
- T28 复核设置 → Providers 下的跨提供方「收藏模型」拖拽/上下排序与一键重置，同步至 Web 上游选择器、E4 面板与双移动端模型选择器，切回 Vanilla 后卡片隐藏且恢复上游排序。

### 工作中会话与移动端专项（T29–T32）

- T29 在 Web、桌面与两种移动端分别检查平铺和项目分组视图。启用工作中分区及置顶后，`Working` 应在顶部默认展开，`Snoozed` 和 `Settled` 保持底对齐。拖拽普通会话时不能误入 `Working`。选取列表中间的会话运行一轮，切换到其他会话，确认完成后未读结果回到原位。再验证手动排序、置顶和审批请求不受影响。
  - Web 和桌面端在同一项目中保留一条运行中和一条空闲会话，显示机器信息。分别在常规和窄侧栏检查两条会话的标题及机器信息是否左对齐，项目图标和右侧状态不应随文字移动。切到平铺视图检查原有缩进。
  - 切回 Vanilla 后，平铺视图恢复上游底部工作中分区，项目分组视图隐藏该分区。确认置顶时的展开状态没有覆盖上游偏好。
- 未发送新建草稿仅在项目范围内置顶：复核 `useSidebarDrafts` 在 `scopedProjectKeys === null` 时不列出草稿，`Sidebar.tsx` 空状态判断同口径；该项为未开关化的上游偏离。
- T30–T32 复核 iOS `T3NativePhotoSheet.swift`、`T3NativeControlsModule.swift` 的 `presentPhotoSheet` 与 `app.config.ts` 中带 TPlus Code 品牌的 `NSPhotoLibraryUsageDescription` 未丢失；复核 `ThreadSettingsSheet` 的静态星点思考深度滑块（无 `Animated.loop`）与双移动端 `@ mention menu` 分类设置，切回 Vanilla 后全部退回原生行为。

### Plus 自有增强 · Antigravity 下一条提示词建议

- Antigravity 预测复核 Hydrogen Low 优先和 Flash 回退，确保「谢谢。」被过滤且「好的，补上测试」保留。复核总开关和 Plus 开关，任一关闭均不发起预测。新一轮取消旧请求，超时或工具请求静默丢弃，切到 Vanilla 清除已有预测。

### 移动端环境、终端与用量（T33–T36）

复核 T33–T36 的前后台订阅释放、别名与拖排、窄宽地图、互联读写权限、终端切换和主题。检查 WidgetKit 多选、经典周期配置、提供方资源、个人团队跳过扩展和 App Groups 签名。关闭 T17 同时停用卡片与地图。

### 额度视图与 Magpie（T37–T38）

复核 T37 宽窄布局、明暗模式、T16 排序与逐窗口隐藏、标准模式和关闭后的历史写入。T38 检查同地址普通 HTTP 源共存、自动读取 kept 缓存、手动刷新、关闭后无请求及无快照。

### enhancer v0.2.8 回归检查

- E1 展开工具组和嵌套文件组，检查竖线与上级图标中线对齐，命令和 Diff 保持单层卡片。
- E4 对照锁定版 enhancer 的 `T3EffortSlider` 和最终生效的卡片样式，检查浏览账号时当前标志不漂移、最低余量与 15% 阈值。分别用有无原生 Persistent 的模型检查 ∞、拖动取消、回拖、恢复原档和 Ultracode 独立性。
- E3 核对 zh-Hant、台湾、香港、澳门的托盘菜单和通知。E4 核对重置中切换账号、关闭面板、超过 2 秒时不再写回速度。
- E5 抽查详情额度重置提示、授权入口、上下文 75% 与 85% 边界、断连隐藏负载及 T14/T15 联动。E7 分别验证原始补丁、本轮同路径、工作区同路径、无权限与同名不同目录，关闭后不发起补取。
- E5 核对重叠工具等待、审批、压缩和首字延迟。缺上报、用量不完整、子代理轮次隐藏速度，切换线程不继承上次读数。
- E11 与 T37 分别开关，复核 T16 隐藏窗口、多环境、重置过期、来源错误、标准视图授权与重置券入口。Vanilla 不显示增强视图选择。
