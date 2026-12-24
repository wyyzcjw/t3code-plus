# TPlus Code · 产品规范

日期：2026-12-23｜当前发布：v0.1.17-plus.8｜基线：pingdotgg/t3code `v0.1.17`（stable）

TPlus Code 是基于 T3 Code 源码的非官方 fork（unofficial fork, not affiliated
with or endorsed by T3 Tools, Inc.），在上游基线之上叠加一组可开关的增强。
特性来源包括 Barometer-2002/t3code-enhancer（E1–E11）和 [imetn/t4code](https://github.com/imetn/t4code/tree/8f8e3699) 确认项（T1–T38）。
Plus 自有增强包括对话任务列表自动展开和 Antigravity 下一条提示词建议。T6 为开发期同步保护，见 [SYNC.md](SYNC.md)，不进入用户预设。
**2026-12-21 起长期规划完全去除 zds-xiaoxin/stardust（S 组，含 S3/S5 等全部特性）复刻**，
A 组其他衍生仓库亦不纳入。商标与归属红线见 [AGENTS.md](../../AGENTS.md) 的 Plus 增补区与
[NOTICE](../../NOTICE)。

## 目标用户与非目标

- 目标：重度使用 coding agent 的个人用户，在桌面端（macOS ARM 优先）与
  iOS 自签端遥控多台机器上的 agent，需要用量可见、时间线可读、隐私可控。
- 非目标：不做官方云服务的替代品（默认注入官方公开配置连官方 T3 Connect，
  额度与条款以官方为准）；不做插件平台；不追求与上游功能面分叉，
  Vanilla 预设必须等同上游原版；marketing 站不部署。

## 特性清单（开关与默认值）

开关注册表唯一事实源：`apps/web/src/plus/registry.ts`；设置页由注册表渲染，
存于 server settings.json 的 `plus` 对象。语义正向：开 = 增强生效，
关 = 零行为差异（不渲染、不发请求、不写数据、无残留占位）。

| 编号 | 特性                                                                                                                                         | 开关 id                                                                                             | 默认       |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ---------- |
| T1   | 中日韩文字后直接 @ / ＠ 和全角 Markdown 快捷输入                                                                                             | `plus.composer.cjkInput`                                                                            | 开         |
| T2   | 智能表格、放大阅读和 PNG 重排（Web / 桌面）                                                                                                  | `plus.chat.smartTables`                                                                             | 开         |
| T3   | 同一主机、同一会话的纯文本草稿同步（Web、桌面和移动端）                                                                                      | `plus.workspace.draftSync`                                                                          | 关（Beta） |
| T4   | 机器筛选与项目分组中的待处理、工作中会话                                                                                                     | `plus.workspace.environmentChips`                                                                   | 开         |
| T5   | 主会话和旁聊的选区引用及图片引用                                                                                                             | `plus.chat.unifiedCitations`                                                                        | 开         |
| T9   | 旁聊分组和历史失败提示降级                                                                                                                   | `plus.chat.sideChatGrouping`                                                                        | 开         |
| T7   | Web 和桌面当前会话的命令停滞提醒                                                                                                             | `plus.agent.stallWatchdog`                                                                          | 关（Beta） |
| T8   | 移动问答保留选择和补充说明                                                                                                                   | `plus.mobile.enhancedQuestions`                                                                     | 开         |
| T10  | iOS 低电量减少玻璃效果和动画                                                                                                                 | `plus.mobile.lowPowerMode`                                                                          | 开         |
| T11  | 移动会话分组与排序                                                                                                                           | `plus.mobile.threadGrouping`                                                                        | 开         |
| T12  | 主机上的 Agent CLI 版本                                                                                                                      | `plus.workspace.cliVersions`                                                                        | 开         |
| T14  | 会话详情中的近两分钟主机负载历史                                                                                                             | `plus.workspace.machineLoad`                                                                        | 开         |
| T13  | 记住本设备上次访问的设置栏目（Web / 桌面）                                                                                                   | `plus.workspace.rememberSettings`                                                                   | 开         |
| T15  | 右栏上下文构成分析、会话压缩入口与 MCP 连接器快捷管理（连接器为独立显示项）                                                                  | `plus.chat.contextInspector`                                                                        | 开         |
| T16  | 用量限额账号备注/排序/窗口隐藏与模型家族、运行器拆分展示                                                                                     | `plus.usage.accountManagement`                                                                      | 开         |
| T17  | 移动端统一机器列表、连接拓扑切换与 iOS PingFang SC 中文字体                                                                                  | `plus.mobile.unifiedEnvironments`                                                                   | 开         |
| T18  | 移动端多图堆叠画廊、Markdown 块级长按引用与输入栏控件精简                                                                                    | `plus.mobile.chatEnhancements`                                                                      | 开         |
| T19  | 策略误拦跨模型恢复横幅与 Antigravity 安全轮询间隔（15m–24h）                                                                                 | `plus.agent.recoveryAndSafety`                                                                      | 开         |
| T20  | Worktree 会话安全删除预检、移动待决策筛选与可选省略来源注记                                                                                  | `plus.workspace.safeThreadCleanup`（子：`plus.agent.hideSenderNote` 默认关）                        | 开         |
| T21  | Composer 独立行引用、圆圈序号与行内评论预览（Web / 桌面 / 移动）                                                                             | `plus.chat.citationRows`                                                                            | 开         |
| T22  | 用量页互斥多选筛选、按环境占比/分栏与隐藏重复目录提示                                                                                        | `plus.usage.overviewEnhancements`                                                                   | 开         |
| T23  | Antigravity 全局 MCP 复用与标题/建议辅助隔离                                                                                                 | `plus.agent.antigravityMcpReuse`                                                                    | 开         |
| T24  | 跨端 Provider 实例顺序自定义（设置 / 模型选择器 / 移动端）                                                                                   | `plus.workspace.providerOrder`                                                                      | 开         |
| T25  | 多 Remote 跨环境仓库匹配与隐藏上游托管提示词外链                                                                                             | `plus.workspace.multiRemoteMatch`（子：`plus.workspace.hideHostedPromptLinks` 默认开）              | 开         |
| T26  | 助手图片编号角标引用、行内评论与跨端统一图片引用卡                                                                                           | `plus.chat.imageCitations`                                                                          | 开         |
| T27  | 移动端按环境用量拆分与桌面毛玻璃右键菜单、侧栏图标与快捷独立窗口                                                                             | `plus.workspace.frostedContextMenu`（移动环境拆分复用 `plus.usage.overviewEnhancements`）           | 开         |
| T28  | 跨提供方收藏模型顺序自定义并同步 Web / 移动端选择器                                                                                          | `plus.workspace.favoriteModelOrder`                                                                 | 开         |
| T29  | 工作中会话置顶提取（平铺与项目分组默认展开顶部“工作中”分区）                                                                                 | `plus.workspace.workingThreadsTop`                                                                  | 开         |
| T30  | iOS 原生快捷选图半屏面板（最近相册多选 + 相机/文件入口）                                                                                     | `plus.mobile.quickPhotoSheet`                                                                       | 开         |
| T31  | 移动端思考深度手势滑块（静态分档渐变、触觉反馈、零持续重绘）                                                                                 | `plus.mobile.reasoningSlider`                                                                       | 开         |
| T32  | 移动端 `@` 提及分类偏好（会话/机器/模型/文件按需展示与跳过扫描）                                                                             | `plus.mobile.mentionPreferences`                                                                    | 开         |
| T33  | 移动端环境卡片与硬件遥测                                                                                                                     | `plus.mobile.environmentTelemetry`                                                                  | 开         |
| T34  | 移动端交互式连接地图                                                                                                                         | `plus.mobile.connectionMap`                                                                         | 开         |
| T35  | iOS 原生终端输入与主题                                                                                                                       | `plus.mobile.nativeTerminal`                                                                        | 开         |
| T36  | iOS 多提供方用量小组件                                                                                                                       | `plus.mobile.usageWidget`                                                                           | 开         |
| T37  | 紧凑双列额度与消耗节奏曲线                                                                                                                   | `plus.usage.compactLimits`                                                                          | 开         |
| T38  | Magpie 额度源                                                                                                                                | `plus.usage.magpie`                                                                                 | 开         |
| E1   | Plus App 双模主题（明/暗/跟随系统）                                                                                                          | `plus.theme.chatgpt`                                                                                | 开         |
| E2   | 全链路去遥测（需重启，整组）                                                                                                                 | `plus.privacy.noTelemetry`                                                                          | 开         |
| E3   | 系统托盘（关窗隐藏、长任务提醒）                                                                                                             | `plus.workspace.tray`（子：`closeToTray` 默认开、`notifyOnComplete` 默认关）                        | 开         |
| E4   | Composer 增强（圆形+菜单/左下常驻权限/enhancer 模型选择与强度滑块/速度档）                                                                   | `plus.composer.enhanced`（子：`plusMenu`、`persistentPermissions`、`thinkingSlider`、`speedTiers`） | 开         |
| E4   | Ultracode 工作流开关（额度成本提示）                                                                                                         | `plus.composer.ultracode`                                                                           | 关         |
| E5   | 用量统一数据层（关则双环/统计全隐藏且不采集）                                                                                                | `plus.usage.dataLayer`                                                                              | 开         |
| E5   | 底栏用量双环展示（开启底栏双环 / 关闭）                                                                                                      | `plus.usage.topbar`                                                                                 | `rings`    |
| E5   | 底栏上下文占比与流式 `tok/s`                                                                                                                 | `plus.usage.tokPerSecond`                                                                           | 开         |
| E5   | 机器负载三环（CPU/内存/磁盘）                                                                                                                | `plus.usage.loadRings`                                                                              | 关         |
| E5   | 多账号角标                                                                                                                                   | `plus.usage.multiAccountBadges`                                                                     | 开         |
| E6   | 时间线折叠去重 + 整轮改动卡                                                                                                                  | `plus.chat.timelineFold`                                                                            | 开         |
| E7   | 行内 Diff（默认折叠，侧栏联动跟随 E8）                                                                                                       | `plus.chat.inlineDiff`                                                                              | 开         |
| E8   | 文件侧栏三段视图（单击预览/双击固定）                                                                                                        | `plus.workspace.filesExplorer`                                                                      | 开         |
| E9   | 工作区启动台（搜索 + 单键启动）                                                                                                              | `plus.workspace.launcher`                                                                           | 开         |
| E9   | 多浮窗（拖出/Alt+S/全屏胶囊，Beta）                                                                                                          | `plus.workspace.floatingPanels`                                                                     | 关         |
| E10  | 侧栏常驻搜索 + 最近搜索                                                                                                                      | `plus.workspace.sidebarSearch`                                                                      | 开         |
| E10  | 侧栏底部「新建对话」入口                                                                                                                     | `plus.workspace.newChatBottom`                                                                      | 开         |
| E10  | 新建会话布局（输入框吸底）                                                                                                                   | `plus.workspace.newChatLayout`                                                                      | 开         |
| E11  | 按账号比较剩余额度并推荐账号                                                                                                                 | `plus.usage.byAccount`                                                                              | 开         |
| Plus | Antigravity 下一条提示词建议，需同时开启「建议下一条提示词」。每轮最多一次独立预测，额外消耗额度。过滤纯致谢或客套确认，保留带具体任务的建议 | `plus.agent.antigravityPromptSuggestions`                                                           | 关（Beta） |
| Plus | 对话任务列表自动展开                                                                                                                         | `plus.chat.expandTasks`                                                                             | 开         |

联动定版：E5 独占 `plus.usage.dataLayer` 数据层与底栏双环/上下文/`tok/s` 展示（顶栏去重，仅保留可选负载三环）；
E6 独立负责时间线折叠去重与整轮改动卡；
E1 只管配色、布局归 E10；
E7 点击跳 E8 侧栏、E8 关时降级上游打开；S 组（stardust）不再纳入规划。

### 移动端与额度长期规划（T33–T38，2026-12-23 确认）

- T33、T34 复用 T17 统一机器入口，分别控制环境卡片与硬件遥测、交互式连接地图。关闭 T17 时两项随之停用。
- T35、T36 分别维护 iOS 原生终端输入与主题、多提供方用量小组件。小组件真机使用需要宿主和扩展共享 App Group，个人团队构建跳过扩展。
- E11 在 Web 和桌面「用量 → 限制」增加「按账号」，保留紧凑和标准入口。多账号只推荐 5 小时有余额、周剩余超过 10% 且周重置时间有效的账号。排除已到重置点、异常和隐藏的额度，按周重置时间从早到晚选择，同一时间优先周剩余更多的账号。单账号仅展示摘要。推荐不会改变会话使用的账号。
- T37 在 Web 和桌面端保留紧凑、标准两种额度布局。紧凑布局按宽度切换单双列，使用本地采样估算耗尽时间。沿用 T16 的提供方排序、逐窗口过滤和模型拆解，以及 T22 的环境筛选。
- T38 由用户在目标环境显式添加 Magpie 额度源。自动更新只读缓存，手动刷新才请求最新额度。Antigravity 自动轮询间隔继续由 T19 管理，范围为 15 分钟至 24 小时。

### 项目分组与草稿（T4、T29）

Web 和桌面端按项目分组时，已有会话中的未发送内容只影响草稿标记。输入、继续编辑或清空内容都不会把会话移到列表顶部。待审批、待回答和子代理请求仍按待处理规则展示。新建且尚未发送的独立草稿仍保留原有入口，但只在选中项目范围时置顶于该项目会话上方；「全部」全局视图不再置顶草稿（2026-12-23 起，未开关化的上游行为偏离，同步上游时须保留）。

启用工作中分区和 T29 置顶后，运行中的会话临时进入「工作中」。完成后按原有手动顺序或默认创建顺序回到列表，未读结果保留标记，不单独提到「待处理」。关闭 T29 后恢复上游排序。

启用工作中分区和 T29 置顶后，Web 和桌面端在项目视图中将「工作中」与下方项目内的会话标题、机器信息分别左对齐。切换到平铺视图时保留原有缩进。

### Antigravity 下一条提示词建议（Plus 自有，Beta）

在同一环境开启「设置 → 会话 → 建议下一条提示词」和「设置 → TPlus Code → 输入框 → Antigravity 下一条提示词建议」。Full 仍需手动开启后者。T23 负责 MCP 配置隔离，单独开启 T23 不会触发预测。

预测只使用本轮输入和最终回复的文本片段，优先 Hydrogen Low，再尝试 Flash 或当前模型。模型选择按可用列表决定，失败不重试。纯客套回复会被过滤，但请求仍消耗额度，不保证缓存命中。关闭任一开关后清除已有建议。

### E6–E10 时间线、工作区与侧栏搜索

2026-12-22 已确认。对照 enhancer v0.2.6 源码和运行时组件，在本机内置预览中用 Replay 会话复核了明暗外观、窄窗收折与开关回退。

- E6 归并连续的同文件操作，展开可查看原始记录。整轮改动卡独立于 E7，按文件展示增删统计。
- E7 默认折叠，展开才补取缺失的补丁。已完成的单文件编辑优先使用原始记录，其次使用本轮同一文件的检查点，最后才显示工作区未提交改动。行内卡及工具 Diff 面板标明回退来源，工作区可能包含后续编辑。点击工作区文件路径联动 E8，关闭 E8 时仍可打开上游 Diff。
- E8 单击替换临时预览，双击固定。打开其他文件保留固定标签，按文件能力切换改动、预览和源码。
- E9 启动台与浮窗独立开关。启动台按宿主能力展示入口，更多菜单可查看不可用项和浏览器配置。
  保留单键启动，输入法组词时回车不启动。Esc 先清空查询，再退出覆盖在现有面板上的启动台。
- 浮窗默认关闭。开启后支持拖出、回停、Alt+S 换边与全屏返回。关闭开关或切入窄窗时，
  当前浮窗回停并保留会话，放宽窗口后不自动弹回。
- E10 新建会话（2026-12-23 确认）沿用 `plus.workspace.newChatLayout`。Web 和桌面端选定 Git 项目后，
  点击项目名后的「…」打开「更多设置」。关闭「新建工作树」使用当前工作副本，开启时可选择新工作树的基准分支。
  无项目时隐藏该入口，发送后恢复常规会话布局。
- E10 常驻搜索沿用原有历史和键盘选择，支持选回、移除和清空。与新建页布局、侧栏底部入口独立。

### E4 模型选择与思考强度

Web 和桌面端默认启用「思考深度滑块」。沿用 `plus.composer.thinkingSlider`，升级保留已有偏好。入口和[快捷键](../user/keybindings.md)不变。

- 单模型模式先显示强度滑块，点击卡片中央的模型名切换至提供方和模型列表。默认显示四张账号卡，可展开其余账号。浏览其他账号时保留当前账号标记，选定模型后才切换。可用模型超过 6 个时显示搜索框。选择模型后返回强度视图。无强度与速度选项时直接打开模型列表。跨提供方排序沿用 T24 和 T28。选择多个模型后使用上游列表。
- 关闭此项恢复上游选择器。`plus.composer.speedTiers` 独立控制速度档样式，附加面板与常驻权限沿用 enhancer。关闭父开关 `plus.composer.enhanced` 可一起还原这些控件。
- 移动端的 `plus.mobile.reasoningSlider`（T31）独立生效。特性编号 T4 仍指侧栏机器筛选。

### E4 附加面板

- `plus.composer.enhanced` 和 `plus.composer.plusMenu` 同时开启时，点击 `+` 直接聚焦搜索框。
  依次展示添加附件、当前标签页、工作区文件、PR、联机环境、技能与插件、历史对话。
  仅展示有结果或正在加载的分组。选择本地文件夹时批量附加目录内的文件。
- ↑↓ 循环选择，Enter 附加并回到输入框。Shift+Enter 或 Shift+点击可连续附加，
  保留查询和搜索焦点。本地文件和文件夹入口会关闭面板并打开系统选择器。
- 已附加的文件、网页和技能避免重复插入。再次选择已附加的对话、PR 或环境可取消附加。
  Esc 有查询时先清空，无查询时关闭面板。任一开关关闭时恢复上游回形针及原生附件行为。

## 预设

Full（上表默认）/ Lite（E1+E3+E10+E6）/ Privacy（E2+E3）/
Theme（仅 E1）/ Vanilla（全关 = 上游原版，一键回退位）。
配置与所有预设均不匹配时显示「已自定义」；联动用行内提示，不弹窗、
不静默改其他开关；需重启项单独提示。

## 分发形态

- macOS ARM `.dmg` + 更新 `.zip` + `latest-mac.yml`；iOS 未签名 `.ipa`
  （bundle id `com.wyyzcjw.tpluscode`，需自签/侧载）；`SHA256SUMS`。
- 全部未签名：Gatekeeper 右键打开；应用内更新能查到但过不了 Squirrel
  签名校验，需手动下 dmg。Windows/Linux 不构建。
- 构建注入官方公开配置（`.env.example` 的 Clerk publishable key 与
  `relay.t3.codes`），云登录/同步走官方 T3 Connect；iOS 原生推送受
  APNs topic（官方 bundle id 绑定）限制，可能不通，属尝试。

## Backlog（后续版本推进与未排期项）

- **2026-12-24 纳入长期维护（enhancer v0.2.8）**：E3 桌面托盘与提醒适配简中、繁中和英文。E4 保留速度循环提示、模型切换提示及跨账号重置保护。E5 会话详情额度与上下文跟随 `plus.usage.topbar` 的 `rings` 模式，负载三环另需开启 `plus.usage.loadRings`（默认关闭），T14 历史和 T15 分析独立。E7 行内与右栏共用补丁回退规则。上述补齐项沿用已有开关。
- **外部特性 1:1 还原逐项推进**（沿用 E4 + E5 标杆，对照原项目源码与实机明/暗双模截图验收）：
  - 已完成：E4（enhancer 模型选择/强度滑块/速度档 + 左下常驻权限 + 可搜索的 `+` 附加面板）、E5（左下额度双环 + 右下上下文占比/`tok/s` + 顶栏去重）。
  - E6–E10 时间线、工作区与侧栏搜索已确认，见[联动与回退约定](#e6e10-时间线工作区与侧栏搜索)。
  - E10 已确认（2026-12-21）：新建会话页和侧栏底部入口。新建页支持选择项目、切换项目和在可用时清除项目。侧栏入口保留快捷键与 Shift 点击行为。两项均可独立关闭，也可单独保留侧栏搜索。
- **CI 浏览器测试补齐（已完成，2026-12-22）**：已补齐 模型选择弹窗焦点回退与 `listbox`/`option` 语义角色，适配 `ChatView.handoffCompaction.browser.test.tsx`，并清理 S5 拆除后残留的 `GuestPage.browser.test.tsx` 与 `MessagesTimeline.browser.test.tsx` 断言。
- T4 Code（imetn/t4code）未排期参考项包括同步分级流水线和签名分发蓝本。
  不学：46 模块膨胀、无开关硬定制、品牌邻近命名、私有 Relay 默认。
- 移动端差距：iOS CJK 本地化与 PingFang SC 字体（T17）、统一机器列表与连接拓扑（T17）、
  多图堆叠与长按块引用（T18）及用量模型/账号管理（T16）已落地；T33–T36 已纳入长期维护。自托管 Relay 继续观望。T3 直接使用已连接的主机，无需另搭服务。
- 签名公证（Apple Developer 账号）后自动更新才完整；
  Windows/Linux 客户端按需再开。
- T33–T38 待验证项包括 iOS 真机签名与小组件展示、Magpie 真实网关联调。远端历史回填尚未排期。
- 已知尾巴：dist AppImage 未验；UI 截图/实机组合验收未全覆盖；
  marketing 整站未清理、禁止部署。
