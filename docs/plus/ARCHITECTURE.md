# TPlus Code · 架构与开关

日期：2026-12-23｜当前发布：v0.1.17-plus.8｜基线：pingdotgg/t3code `v0.1.17`

## 扩展点边界

上游没有面向第三方的 UI 插件 API。可用扩展面只有官方机制，能走扩展点的绝不改源码：

| 扩展点             | 用途                | 约束                                                                                                             |
| ------------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 官方主题文件       | E1 双模主题         | CSS 上限 100,000 字符，E1 在解析前剥离伴生层并压缩；Plus 新增 UI 样式禁止再塞主题文件，走源码组件样式 + CSS 变量 |
| 设置系统           | `plus.*` 开关注册表 | 新开关统一挂 Plus 分区，见下                                                                                     |
| keybindings        | E9 Alt+S 等新快捷键 | 必须可在设置中改，与上游无冲突                                                                                   |
| i18n               | Plus 设置页中文文案 | 不做全站双语；特性名保留英文副标                                                                                 |
| ACP provider / MCP | 外部 agent / 工具   | 非 UI 扩展，不承载 Plus UI 特性                                                                                  |

## 代码组织

- 新增代码优先放独立目录：`apps/web/src/plus/<feature>/`、`apps/server/src/plus/<feature>/`、
  `apps/desktop/src/plus/<feature>/`（按落点）。
- 上游文件只留最小接线：import + 条件渲染/注册，一行级；接线 commit 与模块 commit 分离，
  保证特性 PR 可整体 revert。
- 禁止顺手改无关上游文件；对上游核心文件的改动在 PR 描述中单独标注「上游冲突面」清单。
- 数据层隔离：新特性用独立表/独立文件存储，禁止改上游既有 schema。
- 开关注册表集中一处（pack / 默认值 / 依赖 / 需重启标记），设置页由注册表渲染，
  开关不散落各组件。

## 开关机制

- 命名：`plus.<namespace>.<feature>`，设置分组由 `pack` 指定，语义一律正向（开 = 启用增强；E2 开 = 去遥测生效）。
- 关闭 = 零行为差异：不渲染、不发请求、不写数据，界面与上游原版一致（无残留占位/布局抖动）。
- 设置页一级分区「TPlus Code」，按 pack 分组卡片；预设五档：
  Full（下表默认）/ Lite（E1+E3+E10+E6）/ Privacy（E2+E3）/ Theme（仅 E1）/
  Vanilla（全关 = 上游原版，一键回退位）。当前配置与所有预设均不匹配时显示「已自定义」。
- 联动用行内提示表达，不弹窗、不静默改其他开关；需重启项单独提示。

### 开关注册表

分组、默认值与依赖以 [registry.ts](../../apps/web/src/plus/registry.ts) 为准。子开关还需开启父项。

| Pack      | 开关                                              | 默认       | 说明                                                                                                                                                                                                                                        |
| --------- | ------------------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| composer  | `plus.composer.cjkInput`（T1）                    | 开         | 独立于 E4，两种移动客户端和 Web 共用 packages/shared/src/plus 的提及识别                                                                                                                                                                    |
| chat      | `plus.chat.smartTables`（T2）                     | 开         | 按消息所在环境读取，关闭时跳过列宽分析及导出重排                                                                                                                                                                                            |
| workspace | `plus.workspace.draftSync`（T3）                  | 关（Beta） | 当前环境的操作权限及主机开关双重约束。按会话写入独立的 plus/drafts 目录，保留空版本防止旧写入复活。                                                                                                                                         |
| workspace | `plus.workspace.environmentChips`（T4）           | 开         | 读取主环境开关，机器顺序保存在设备，临时筛选不改原生偏好。                                                                                                                                                                                  |
| chat      | `plus.chat.unifiedCitations`（T5）                | 开         | 当前会话提供引用目标，复用上游草稿、附件、审阅和终端上下文。                                                                                                                                                                                |
| chat      | `plus.chat.sideChatGrouping`（T9）                | 开         | 根据当前环境的关系图和本机访问记录分组，不改写会话状态。                                                                                                                                                                                    |
| workspace | `plus.agent.stallWatchdog`（T7）                  | 关（Beta） | 交互提示等候 15 秒，静默等候 3 分钟。重试仅准备草稿，须手动发送。                                                                                                                                                                           |
| workspace | `plus.mobile.enhancedQuestions`（T8）             | 开         | 两端共用答案解析，保留选项数量和附件校验。                                                                                                                                                                                                  |
| workspace | `plus.mobile.lowPowerMode`（T10）                 | 开         | React Native 监听系统电量模式，旧原生包缺少接口时保持原样。                                                                                                                                                                                 |
| workspace | `plus.mobile.threadGrouping`（T11）               | 开         | 按项目或机器分组，按活动、创建或待处理状态排序。选择保留在内存中。                                                                                                                                                                          |
| workspace | `plus.workspace.cliVersions`（T12）               | 开         | 复用当前环境的 Provider 状态与刷新权限。版本和路径取决于上报数据和显式配置。                                                                                                                                                                |
| workspace | `plus.workspace.machineLoad`（T14）               | 开         | 复用主机压力订阅的 5 秒采样和资源查询，CPU、内存各保留近两分钟最多 24 个点，无独立轮询。                                                                                                                                                    |
| workspace | `plus.workspace.rememberSettings`（T13）          | 开         | 通用设置入口读取主环境开关，仅在本机保存栏目路径，不保存机器、项目、搜索或锚点                                                                                                                                                              |
| chat      | `plus.chat.contextInspector`（T15）               | 开         | 上下文构成与压缩按钮跟随会话详情 `Context window`；MCP 连接器为独立块 `connectors`（可单独显隐/排序，默认继承 Context window，开关关时不出现在列表）。                                                                                      |
| usage     | `plus.usage.accountManagement`（T16）             | 开         | 账号备注、Provider/账号顺序与隐藏额度窗口存于 `settings.plus`；用量表拆分模型家族、路由前缀与调用宿主。                                                                                                                                     |
| workspace | `plus.mobile.unifiedEnvironments`（T17）          | 开         | 移动端合并机器列表与连接拓扑视图，机器别名与顺序同步作用于会话筛选与 `@` 提及；`CFBundleLocalizations` 常驻。                                                                                                                               |
| chat      | `plus.mobile.chatEnhancements`（T18）             | 开         | 移动端多图堆叠画廊、代码块/表格/引用块/公式长按首项引用及双行引用卡、输入栏听写与附件分项精简。                                                                                                                                             |
| workspace | `plus.agent.recoveryAndSafety`（T19）             | 开         | 识别 `cyberPolicy` 误拦并提供带子代理结论的跨模型继续或仅回退对话轮次；附 `plus.agent.antigravityProbeIntervalMinutes`（默认 60 分钟）。                                                                                                    |
| workspace | `plus.workspace.safeThreadCleanup`（T20）         | 开         | 仅在主动删除 Worktree 会话前做未提交改动、未合并提交、终端与运行任务预检，无后台强杀。                                                                                                                                                      |
| workspace | `plus.agent.hideSenderNote`（T20）                | 关         | 省略提示词中的发送者来源注记。                                                                                                                                                                                                              |
| chat      | `plus.chat.citationRows`（T21）                   | 开         | 插入助手引用时自动独占新行（取消时还原换行与空格），输入框内以圆圈序号 `①②③`、摘录与行内评论正文呈现。                                                                                                                                      |
| usage     | `plus.usage.overviewEnhancements`（T22）          | 开         | 三端隐藏冗长的 `duplicateSources` 提示；Web/桌面筛选采用从“全部”互斥多选；2+ 环境有数据时展示按环境占比条与 `Environment` 分栏。                                                                                                            |
| composer  | `plus.agent.antigravityPromptSuggestions`（Plus） | 关（Beta） | 同时要求环境的 `promptSuggestionsEnabled` 开启。主机在用户轮次成功后将本轮文本和最终回复的末段送到同一实例的独立辅助会话，优先 Gemini Hydrogen Low，不可用时依次回退到 Flash 和当前会话模型。禁止工具与附件，结果只进内存，复用原建议事件。 |
| workspace | `plus.agent.antigravityMcpReuse`（T23）           | 开         | 复用 `~/.gemini/config/mcp_config.json`（回退 `antigravity/mcp_config.json`，替换空占位）；文本生成辅助改用空 MCP 隔离 helper profile。                                                                                                     |
| workspace | `plus.workspace.providerOrder`（T24）             | 开         | 在设置 → Providers 中调整顺序并存至 `settings.plus["plus.workspace.providerOrder.list"]`，同步到 E4 模型选择器与移动端模型列表。                                                                                                            |
| workspace | `plus.workspace.multiRemoteMatch`（T25）          | 开         | `RepositoryIdentity.remoteKeys` 支持多 remote 精确优先+集合交集匹配。                                                                                                                                                                       |
| workspace | `plus.workspace.hideHostedPromptLinks`（T25）     | 开         | 隐藏指向上游托管页面的复制提示词链接操作。                                                                                                                                                                                                  |
| chat      | `plus.chat.imageCitations`（T26）                 | 开         | 助手图片渲染编号角标与右键“引用图片”，复用 `AssistantCitation` 接入独立行与行内评论弹窗，并在 Web/Mobile/Nitro 统一展示图片引用卡。                                                                                                         |
| workspace | `plus.workspace.frostedContextMenu`（T27）        | 开         | 桌面端统一走毛玻璃 DOM 右键菜单，为侧栏会话菜单补齐图标并快捷开启独立窗口；Mobile/Nitro 共用 `buildPlusEnvironmentUsageRows` 展示按环境用量拆分。                                                                                           |
| workspace | `plus.workspace.favoriteModelOrder`（T28）        | 开         | 在设置 → Providers 下提供跨提供方收藏模型排序并存至 `settings.plus["plus.workspace.favoriteModelOrder.list"]`，同步到 Web、E4 与双移动端选择器。                                                                                            |
| workspace | `plus.workspace.workingThreadsTop`（T29）         | 开         | Web/桌面与双移动端在平铺及项目分组视图中将工作中会话提取至顶部默认展开的“工作中”分区；Web 使用独立展开键 `tplus:sidebar:working-top-expanded`，关则完整回退上游底部收纳与折叠默认值。                                                       |
| chat      | `plus.mobile.quickPhotoSheet`（T30）              | 开         | iOS `T3NativePhotoSheet.swift` 原生半屏最近照片选择器（附 `NSPhotoLibraryUsageDescription`）；旧原生包或关闭时自动回退上游菜单与系统相册，零报错。                                                                                          |
| composer  | `plus.mobile.reasoningSlider`（T31）              | 开         | 移动端模型设置中以手势滑块替代下拉选择思考深度，严格使用静态星点与分档渐变（零持续重绘），遵循 `ultrathink` 提示词锁；关则恢复上游 `OptionMenu`。                                                                                           |
| composer  | `plus.mobile.mentionPreferences`（T32）           | 开         | 双移动端（Mobile/Nitro）本地存储 `plusMentionMenu`，在设置 → Chat 配置 `@` 分类显隐（文件设 `off` 跳过 RPC 扫描）；关则退回上游全量 `@` 行为。                                                                                              |
| workspace | `plus.mobile.environmentTelemetry`（T33）         | 开         | 依赖 T17。仅在前台聚焦且已连接时订阅 liveHostResources。                                                                                                                                                                                    |
| workspace | `plus.mobile.connectionMap`（T34）                | 开         | 依赖 T17。复用连接目录和机器互联权限，关闭后恢复 T17 拓扑。                                                                                                                                                                                 |
| workspace | `plus.mobile.nativeTerminal`（T35）               | 开         | 沿用 libghostty-vt，按会话环境控制输入重置和菜单主题。                                                                                                                                                                                      |
| workspace | `plus.mobile.usageWidget`（T36）                  | 开         | 沿用 SubscriptionUsage 和 App Group。关闭后按原布局发布，个人团队构建不含扩展。                                                                                                                                                             |
| usage     | `plus.usage.byAccount`（E11）                     | 开         | 复用已筛选的环境、账号和服务端额度快照。只在按账号视图计算，不发请求、不写偏好。                                                                                                                                                            |
| usage     | `plus.usage.compactLimits`（T37）                 | 开         | 按账号组合和窗口隔离本地采样，关闭后不读写历史。                                                                                                                                                                                            |
| usage     | `plus.usage.magpie`（T38）                        | 开         | 复用 HTTP 额度源、密钥与快照。仅用户配置后读取，自动读取缓存，手动刷新请求最新额度。                                                                                                                                                        |
| theme     | `plus.theme.chatgpt`（E1）                        | 开         | 明/暗/跟随系统复用上游切换；关 = 回上游主题，其余 Plus UI 降级配色                                                                                                                                                                          |
| privacy   | `plus.privacy.noTelemetry`（E2）                  | 开         | 需重启；整组开关，状态明细只读展示                                                                                                                                                                                                          |
| workspace | `plus.workspace.tray`（E3）                       | 开         | 仅桌面端；关窗默认隐藏到托盘，首次气泡提示；长任务完成托盘提醒默认关（避免与上游桌面通知重复）                                                                                                                                              |
| workspace | `plus.workspace.tray.closeToTray`（E3）           | 开         | 关闭窗口后留在系统托盘。                                                                                                                                                                                                                    |
| workspace | `plus.workspace.tray.notifyOnComplete`（E3）      | 关         | 长任务完成后发送托盘通知（默认关闭，避免与上游按会话名播报的桌面通知重复）。                                                                                                                                                                |
| composer  | `plus.composer.enhanced`（E4）                    | 开         | 子开关：圆形+菜单/左下常驻权限/enhancer 模型选择与强度滑块/速度档默认开；Ultracode 默认关（额度成本提示）                                                                                                                                   |
| composer  | `plus.composer.plusMenu`（E4）                    | 开         | 圆形 + 按钮和可搜索、连续选择的附加面板。                                                                                                                                                                                                   |
| composer  | `plus.composer.persistentPermissions`（E4）       | 开         | 常驻权限选择器和高权限切换确认。                                                                                                                                                                                                            |
| composer  | `plus.composer.thinkingSlider`（E4）              | 开         | enhancer 双视图模型选择与思考强度滑块。                                                                                                                                                                                                     |
| composer  | `plus.composer.speedTiers`（E4）                  | 开         | 按模型能力提供速度档位。                                                                                                                                                                                                                    |
| composer  | `plus.composer.ultracode`（E4）                   | 关         | 启用额外消耗额度的 Ultracode。                                                                                                                                                                                                              |
| usage     | `plus.usage.dataLayer`（E5）                      | 开         | 关则 E5 用量展示全隐藏且不采集                                                                                                                                                                                                              |
| usage     | `plus.usage.topbar`（E5）                         | 双环       | 底栏双环+上下文/tok/s、详情额度与上下文环（E5，顶栏去重）/ 关闭（旧存 `capsule` 自动回退 `rings`）                                                                                                                                          |
| usage     | `plus.usage.tokPerSecond`（E5）                   | 开         | 依赖用量数据层，在上下文环处显示流式生成速度。                                                                                                                                                                                              |
| usage     | `plus.usage.loadRings`（E5）                      | 关         | 用量环开启时在顶栏和详情面板显示 CPU、内存和磁盘负载，复用 liveHostResources。                                                                                                                                                              |
| usage     | `plus.usage.multiAccountBadges`（E5）             | 开         | 依赖用量数据层，用字母区分同一提供方的不同账号。                                                                                                                                                                                            |
| chat      | `plus.chat.timelineFold`（E6）                    | 开         | 同时控制时间线折叠与整轮文件改动卡                                                                                                                                                                                                          |
| chat      | `plus.chat.expandTasks`（Plus）                   | 开         | 对话中的任务列表更新自动展开                                                                                                                                                                                                                |
| chat      | `plus.chat.inlineDiff`（E7）                      | 开         | 折叠时不补取详情。行内和右栏沿用原线程与轮次，工作区回退受文件读取权限约束。访客自定义详情源不访问主机工作区。                                                                                                                              |
| workspace | `plus.workspace.filesExplorer`（E8）              | 开         | 单击默认临时预览、双击保留固定                                                                                                                                                                                                              |
| workspace | `plus.workspace.launcher`（E9 启动台）            | 开         | 新标签搜索 + 单键启动                                                                                                                                                                                                                       |
| workspace | `plus.workspace.floatingPanels`（E9 浮窗）        | 关（Beta） | 拖出浮窗/Alt+S/全屏胶囊整组；宿主负责窄窗和关闭时回停，托盘隐藏仅暂时隐藏                                                                                                                                                                   |
| workspace | `plus.workspace.sidebarSearch`（E10）             | 开         | 含最近搜索                                                                                                                                                                                                                                  |
| workspace | `plus.workspace.newChatBottom`（E10）             | 开         | 只控制侧栏底部入口，与侧栏搜索、新建页布局独立                                                                                                                                                                                              |
| workspace | `plus.workspace.newChatLayout`（E10）             | 开         | 仅空白草稿使用吸底布局，项目后的「…」复用工作树模式和分支选择器，不单独存储 Git 状态                                                                                                                                                        |

### E4 模型选择与思考强度

`plus.composer.enhanced` 与 `plus.composer.thinkingSlider` 同时开启时，单模型弹窗由 `PlusUnifiedModelControls` 渲染 enhancer 双视图，复用会话锁和模型选项。选中多个模型或关闭任一开关时使用上游列表。速度档由 `plus.composer.speedTiers` 单独控制，面板内只展示一次。

提供方拖拽顺序保存在本机 `tplus-code:composer-provider-order`。已配置的 T24 实例顺序优先，T28 收藏顺序用于当前提供方的模型列表。

### E4 附加面板边界

`ChatComposer` 判断父子开关和当前附件能力，向 `PlusComposerAttachMenu` 传入当前环境、
工作目录、草稿目标和编辑器操作。面板展开后才挂载搜索和上下文订阅，关闭即卸载。
工作区查询沿用当前环境的文件访问权限，历史对话限定当前及已联机环境，排除当前会话和归档会话。
附加状态从当前草稿读取，复用上游上传、文本插入和上下文记录，避免维护第二份附件清单。
关闭增强时移除 Plus 触发器和目录选择器，保留上游附件路径。

## 视觉令牌契约（M3 前置交付，先于任何特性）

两套视觉语言（上游原生 / enhancer ChatGPT 风）禁止叠加，不引入任何 stardust / 星尘视觉风格。

- 颜色：只用上游主题 CSS 变量 + 语义色（成功/警告/危险/信息）明暗双套；
  禁止新 UI 硬编码色值（图表色板除外，须明暗双套）。
- 圆角三档：小控件 8px、卡片 12px、浮窗/弹窗 16px；胶囊形仅工具栏与额度胶囊。
- 间距 4px 基数，内边距 8/12/16；与上游侧栏行高、时间线卡片间距对齐。
- 图标：描边风格、24 网格，线宽 1.35–1.65px 分级；禁止填充式/彩色图标混入。
- 阴影两档 elevation；暗色下弱化阴影、改边框分层。
- 动效 150–200ms ease-out，尊重 `prefers-reduced-motion`；高频刷新元素禁止过渡动画。
- 每特性验收附 E1 开/关 × 明/暗 4 组合截图 + 窄窗（900px）截图，无截图不验收。

## 三级回退

1. 设置开关即时回退（Vanilla 预设 = 全部回退到上游原版）。
2. 特性 PR 整体 revert（接线与模块 commit 分离保证可 revert）。
3. 上游同步失败时 `main` 停留在上一 stable 基线，不强行跟版。
