# TPlus Code · 特性注册表

日期：2026-12-23（当前发布 `v0.1.17-plus.9`）｜基线：pingdotgg/t3code `v0.1.17`（stable，不跟 nightly；三方机器可读基线见 [baselines.json](baselines.json)）
范围经用户确认：**E 组（E1–E11）+ T 组（T1–T38，含 T6 同步保护）+ Plus 自有增强**；2026-12-21 起长期规划**完全去除 S 组（zds-xiaoxin/stardust）复刻**，A 组其他衍生仓库亦不纳入。

> **自动化接手导航**：项目级 Agent 技能位于 [.agents/skills/](../../.agents/skills/)：
>
> - 上游同步与双仓巡检：[sync-upstream](../../.agents/skills/sync-upstream/SKILL.md)
> - 特性移植与新特性落地：[tplus-feature-port](../../.agents/skills/tplus-feature-port/SKILL.md)
> - 门禁验证与原子发版：[tplus-release](../../.agents/skills/tplus-release/SKILL.md)

## 定位

- 仓库已公开（wyyzcjw/tplus-code），自有品牌 + 非官方声明分发；功能状态按当前源码记录。已发布内容见 [CHANGELOG.md](../../CHANGELOG.md) 的版本条目。
- 上游无第三方 UI 插件 API，特性一律走「独立模块 + 最小接线 + `plus.*` 开关」，
  详见 [ARCHITECTURE.md](ARCHITECTURE.md)；同步流程见 [SYNC.md](SYNC.md)。
- enhancer 是 ASAR 补丁注入工具而非 fork：移植其特性逻辑并改写为源码模块，不搬注入机制。
- stardust（S 组）已从长期规划与代码库中完全移除（含此前合入的 S3 用量工作台/顶栏胶囊与 S5 任务步骤卡），不再进行任何特性复刻或后续对标。

## 已确认特性清单

| 来源      | 功能数 | 注册配置项 | 统计说明                                        |
| --------- | -----: | ---------: | ----------------------------------------------- |
| enhancer  |     11 |         25 | E4 的模型选择与强度滑块采用 enhancer 双视图     |
| t4code    |     38 |         39 | T6 仅用于开发与 CI，T20 和 T25 各含一个子开关   |
| Plus 自有 |      2 |          2 | 任务列表自动展开、Antigravity 下一条提示词建议  |
| 合计      |     51 |         66 | 共 51 项独立特性，其中 50 项面向用户（不含 T6） |

[开关明细](ARCHITECTURE.md#开关注册表)按 [PLUS_SWITCHES](../../apps/web/src/plus/registry.ts) 的独立 ID 统计，包含子开关和单选项，不含附加参数。Full 使用默认值，Ultracode、负载三环、浮窗、草稿同步、停滞提醒、隐藏来源注记和 Antigravity 预测默认关闭。

规模：S ≤ 约 500 行级 / M 约 500–3000 行级 / L > 3000 行级或改核心状态。
风险：与上游后续 stable 同步时的冲突风险。

### E 组 · Barometer-2002/t3code-enhancer（v0.2.8，适配上游 0.1.17）

| 编号 | 特性                                                               | 涉及模块                          | 规模 | 冲突风险                      | 状态                                                                              |
| ---- | ------------------------------------------------------------------ | --------------------------------- | ---- | ----------------------------- | --------------------------------------------------------------------------------- |
| E1   | Plus App 双模主题                                                  | 官方主题文件                      | S    | 低（CSS 已贴 100K 上限）      | 已移植                                                                            |
| E2   | 全链路去遥测                                                       | server/telemetry、desktop、设置页 | M    | 中                            | 已移植                                                                            |
| E3   | 系统托盘后台                                                       | apps/desktop                      | M    | 低–中                         | 已移植                                                                            |
| E4   | Composer 增强（+菜单/左下权限/enhancer 模型选择与强度滑块/速度档） | Web/桌面 Composer、双视图弹窗     | L    | 高                            | [模型选择](PRODUCT.md#e4-模型选择与思考强度) · [附加面板](PRODUCT.md#e4-附加面板) |
| E5   | 底栏额度双环/上下文与流式 tok-s/负载三环                           | web + server/usage                | L    | 高                            | 底栏及详情环已接入，保留 T14/T15                                                  |
| E6   | 时间线折叠去重+整轮改动卡                                          | web 时间线、session-logic         | M–L  | 高                            | 已确认（2026-12-22 实机复核）                                                     |
| E7   | 行内 Diff                                                          | web diff 组件                     | M    | 中–高                         | 已确认（2026-12-22 实机复核）                                                     |
| E8   | 文件侧栏三段视图                                                   | web 右侧面板、rightPanelStore     | M–L  | 中–高                         | 已确认（2026-12-22 实机复核）                                                     |
| E9   | 工作区启动台与多浮窗                                               | web 标签/面板系统                 | L    | 高                            | 已确认（浮窗默认关 Beta，2026-12-22 复核）                                        |
| E10  | 侧栏常驻搜索、新建吸底布局与工作树和分支菜单                       | web Sidebar/新建页                | M    | 中–高                         | 已确认（2026-12-22 实机复核）                                                     |
| E11  | 按账号查看额度、周重置推荐与低余量提示                             | Web/桌面用量限制                  | M    | 中，依赖 T16 的可见账号和窗口 | 已纳入长期规划                                                                    |

### T 组 · imetn/t4code（基线 [`8f8e3699`](https://github.com/imetn/t4code/tree/8f8e36998df88a9332f61eeb2eb3f288c2c0218a)，适配上游 0.1.17）

| 编号 | 特性                                                         | 开关 ID                                                                         | 涉及模块与覆盖端                                                             | 冲突风险 | 状态                     |
| ---- | ------------------------------------------------------------ | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------- | ------------------------ |
| T1   | 中日韩文字后直接 `@`/`＠` 提及与全角 Markdown 快捷输入       | `plus.composer.cjkInput`                                                        | `packages/shared/src/plus/`、Web/桌面/双移动端输入框                         | 低–中    | 已落地（第一批）         |
| T2   | 智能表格列宽、宽表放大阅读与 PNG 导出重排                    | `plus.chat.smartTables`                                                         | `apps/web/src/plus/smart-tables/`、`MarkdownTable.tsx`                       | 低–中    | 已落地（第一批）         |
| T3   | 同主机同会话纯文本草稿同步（默认关 Beta）                    | `plus.workspace.draftSync`                                                      | `apps/server/src/plus/drafts/`、`ws.ts`、Web/双移动端                        | 中       | 已落地（第二批）         |
| T4   | 侧栏机器筛选胶囊、拖动排序与分组视图待处理置前               | `plus.workspace.environmentChips`                                               | `apps/web/src/plus/environment-chips/`、`Sidebar.tsx`                        | 中–高    | 已落地（第二批）         |
| T5   | 文件/Diff/终端/Markdown 选区统一引用与旁聊闭环               | `plus.chat.unifiedCitations`                                                    | `apps/web/src/plus/citations/`、`ChatView.tsx`                               | 中–高    | 已落地（第二批）         |
| T6   | 上游同步三桶预检、接线锁表、品牌/图标/译文守卫与双仓巡检     | _(开发与 CI 基础设施，无用户开关)_                                              | `scripts/plus-{guard,audit-sources,i18n-sync}.ts`、`baselines.json`          | 低       | 已落地（持续加固）       |
| T7   | Agent 命令停滞提醒（仅提醒，禁止自动终止/重试，Beta）        | `plus.agent.stallWatchdog`                                                      | `apps/web/src/plus/stall/`、`ChatView.tsx`                                   | 低       | 已落地（第三批）         |
| T8   | 移动端问答选项与补充说明双向保留                             | `plus.mobile.enhancedQuestions`                                                 | `packages/client-runtime/src/plus/questions.ts`、双移动端                    | 低       | 已落地（第三批）         |
| T9   | 旁聊活跃/未读分组、已读折叠与历史失败提示降级                | `plus.chat.sideChatGrouping`                                                    | `apps/web/src/plus/side-chats/`、`ThreadRelationshipsControl.tsx`            | 低–中    | 已落地（第二批）         |
| T10  | iOS 低电量模式降低玻璃效果与动效                             | `plus.mobile.lowPowerMode`                                                      | `apps/mobile/modules/t3-native-controls/`、`apps/mobile/src/plus/`           | 低       | 已落地（第三批）         |
| T11  | 移动端会话按项目/机器分组与状态/时间排序                     | `plus.mobile.threadGrouping`                                                    | `packages/client-runtime/src/plus/threadLayout.ts`、双移动端                 | 低–中    | 已落地（第三批）         |
| T12  | 主机已装 Agent CLI 版本与最新版本检查                        | `plus.workspace.cliVersions`                                                    | `apps/web/src/plus/cli-versions/`、`ProviderInstanceCard.tsx`                | 低       | 已落地（第三批）         |
| T13  | 记住本设备上次访问的设置栏目                                 | `plus.workspace.rememberSettings`                                               | `apps/web/src/plus/settings/`、`SettingsSidebarNav.tsx`                      | 低       | 已落地（第一批）         |
| T14  | 会话详情近两分钟主机负载与磁盘容量                           | `plus.workspace.machineLoad`                                                    | `apps/server/src/plus/machine-load/history.ts`、`ThreadDetailsPanel.tsx`     | 低       | 已落地（第三批）         |
| T15  | 右栏上下文分段透视、手动压缩与 MCP 连接器快捷管理            | `plus.chat.contextInspector`                                                    | `apps/web/src/plus/context-inspector/`、`ThreadDetailsPanel.tsx`             | 中       | 已落地（第四批）         |
| T16  | 用量限额账号备注/显隐排序与模型家族/运行器拆分               | `plus.usage.accountManagement`                                                  | `packages/shared/src/plus/usageModelPresentation.ts`、Web/双移动端           | 中       | 已落地（第四批）         |
| T17  | 移动端统一机器列表、连接拓扑与 iOS `PingFang SC` 中文字体    | `plus.mobile.unifiedEnvironments`                                               | `apps/mobile{,-nitro}/src/plus/environments/`、`app.config.ts`               | 中       | 已落地（第四批）         |
| T18  | 移动端多图堆叠画廊、Markdown 块级长按引用与输入栏精简        | `plus.mobile.chatEnhancements`                                                  | `apps/mobile{,-nitro}/src/plus/chat/`、`ThreadFeed.tsx`                      | 中       | 已落地（第四批）         |
| T19  | `cyberPolicy` 误拦一键跨模型恢复与 Antigravity 安全轮询      | `plus.agent.recoveryAndSafety`                                                  | `packages/shared/src/plus/cyberPolicyRecovery.ts`、Server/三端               | 中       | 已落地（第四批）         |
| T20  | Worktree 安全删除预检、移动待决策筛选与可选省略来源注记      | `plus.workspace.safeThreadCleanup`（子：`plus.agent.hideSenderNote` 关）        | `apps/server/src/plus/cleanup/`、Web/双移动端                                | 中       | 已落地（第四批）         |
| T21  | Composer 独立行引用、圆圈序号与行内评论预览                  | `plus.chat.citationRows`                                                        | `apps/web/src/plus/citations/`、`AssistantCitationChip.tsx`                  | 中       | 已落地（第五批）         |
| T22  | 用量页互斥多选筛选、按环境占比/分栏与隐藏重复源提示          | `plus.usage.overviewEnhancements`                                               | `apps/web/src/plus/usage-overview/`、`UsagePage.tsx`、双移动端               | 中       | 已落地（第五批）         |
| T23  | Antigravity 全局 MCP 复用与标题/建议辅助隔离                 | `plus.agent.antigravityMcpReuse`                                                | `apps/server/src/plus/antigravity/`、`AntigravityDriver.ts`                  | 中       | 已落地（第五批）         |
| T24  | 跨端 Provider 实例顺序自定义（设置 / 模型选择器 / 移动）     | `plus.workspace.providerOrder`                                                  | `packages/shared/src/plus/providerOrder.ts`、`apps/web/src/plus/settings/`   | 中       | 已落地（第五批）         |
| T25  | 多 Remote 仓库匹配与隐藏上游托管提示词外链                   | `plus.workspace.multiRemoteMatch`（子：`plus.workspace.hideHostedPromptLinks`） | `packages/shared/src/plus/repositoryIdentityMatch.ts`、Web 命令面板/消息操作 | 低–中    | 已落地（第五批）         |
| T26  | 助手图片编号角标引用、行内评论与跨端统一图片引用卡           | `plus.chat.imageCitations`                                                      | `apps/web/src/plus/citations/PlusAssistantImageCitation.tsx`、三端           | 中       | 已落地（第六批）         |
| T27  | 桌面毛玻璃右键菜单/快捷独立窗口与移动端按环境用量拆分        | `plus.workspace.frostedContextMenu`（移动复用 `overviewEnhancements`）          | `apps/web/src/plus/context-menu/`、`localApi.ts`（懒加载）、双移动           | 中       | 已落地（第六批）         |
| T28  | 跨提供方收藏模型顺序自定义并同步 Web / 移动端选择器          | `plus.workspace.favoriteModelOrder`                                             | `packages/shared/src/plus/favoriteModelOrder.ts`、Web/E4/双移动端            | 中       | 已落地（第六批）         |
| T29  | 工作中会话置顶提取（平铺与项目分组顶部默认展开分区）         | `plus.workspace.workingThreadsTop`                                              | `apps/web/src/plus/sidebar/workingShelfTop.ts`、`threadListLayout.ts`、三端  | 中–高    | 已落地（v0.1.17-plus.8） |
| T30  | iOS 原生快捷选图半屏面板（多选照片/相机/文件一体）           | `plus.mobile.quickPhotoSheet`                                                   | `T3NativePhotoSheet.swift`、`apps/mobile/src/plus/photo-sheet/`              | 低–中    | 已落地（v0.1.17-plus.8） |
| T31  | 移动端思考深度手势滑块（静态星点零重绘、触觉反馈）           | `plus.mobile.reasoningSlider`                                                   | `apps/mobile/src/plus/reasoning-slider/`、`ThreadSettingsSheet.tsx`          | 低       | 已落地（v0.1.17-plus.8） |
| T32  | 移动端 `@` 提及分类偏好（会话/机器/模型/文件显隐与跳过扫描） | `plus.mobile.mentionPreferences`                                                | `packages/shared/src/plus/mentionMenuPrefs.ts`、双移动端设置与 `@` 菜单      | 低–中    | 已落地（v0.1.17-plus.8） |
| T33  | 移动端环境卡片与硬件遥测                                     | `plus.mobile.environmentTelemetry`                                              | `plus/environments/UnifiedEnvironmentList.tsx`                               | 中       | 已落地（未发布）         |
| T34  | 移动端交互式连接地图                                         | `plus.mobile.connectionMap`                                                     | `plus/environments/map/`                                                     | 中       | 已落地（未发布）         |
| T35  | iOS 原生终端输入与主题                                       | `plus.mobile.nativeTerminal`                                                    | `modules/t3-terminal/ios/`                                                   | 中       | 已落地（未发布）         |
| T36  | iOS 多提供方用量小组件                                       | `plus.mobile.usageWidget`                                                       | `plus/usage-widget/`                                                         | 中       | 已落地（未发布）         |
| T37  | 紧凑双列额度与消耗节奏曲线                                   | `plus.usage.compactLimits`                                                      | `apps/web/src/plus/usage-limits/`                                            | 中       | 已落地（未发布）         |
| T38  | Magpie 额度源                                                | `plus.usage.magpie`                                                             | `apps/server/src/plus/magpie/`                                               | 中       | 已落地（未发布）         |

### Plus 自有增强

| 编号 | 特性                         | 开关 ID                                   | 涉及模块                                                           | 冲突风险 | 状态         |
| ---- | ---------------------------- | ----------------------------------------- | ------------------------------------------------------------------ | -------- | ------------ |
| Plus | Antigravity 下一条提示词建议 | `plus.agent.antigravityPromptSuggestions` | `apps/server/src/plus/antigravity/promptSuggestion.ts`、ACP 适配器 | 中       | Beta，默认关 |
| Plus | 对话任务列表展开             | `plus.chat.expandTasks`                   | Web 时间线任务列表渲染                                             | 低       | 已落地       |

### S 组 · zds-xiaoxin/stardust（已从长期规划移除）

> 2026-12-21 拍板：**完全去除 S 组复刻**。不再引入、维护或 1:1 对标任何 stardust 特性，此前移植的 S3（用量工作台/顶栏胶囊）与 S5（任务步骤卡）代码、路由、开关与署名均已彻底移除。

## 冲突处理（已定版）

1. **E5 用量数据层与展示**：E5 独占 `plus.usage.dataLayer`，`rings` 模式落底栏左下额度双环 + 右下上下文/流式 `tok/s`，顶栏自动去重仅保留可选负载三环。
2. **E6 时间线折叠**：E6 独立负责时间线折叠去重与整轮改动卡，不再与 S5 耦合。
3. **E4 Composer**：Web 和桌面端的单模型选择器与思考强度滑块与附加面板、常驻权限均采用 enhancer 样式。
4. **E1 与 E10 布局重叠**：布局归 E10 组件、E1 只管配色，避免关 E10 后主题 CSS 留空壳。
5. **E7 与 E8 联动**：行内 Diff 点击跳侧栏；E8 关时降级为上游文件打开。
6. **E9 与上游 thread windows**：持续对照上游形态，能复用则降级为增量，不自建窗口系统。

## 移植顺序（历史参考）

1. 第一批（低冲突）：E1 主题 → E3 托盘 → E2 去遥测
2. 第二批（独立模块）：E7 行内 Diff、E10 侧栏、E8 文件侧栏
3. 第三批（核心区逐个攻坚）：E6 时间线 → E4 Composer → E5 用量
4. 最后：E9 启动台与多浮窗（先核对上游 thread windows，浮窗默认关 Beta）

分支与同步规则见 [SYNC.md](SYNC.md)。仅在用户明确要求时创建 PR。
