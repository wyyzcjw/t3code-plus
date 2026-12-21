# Tcode-Plus · 架构与开关

日期：2026-12-21｜版本：v0.1.17-plus.5｜基线：pingdotgg/t3code `v0.1.17`

## 扩展点边界

上游没有面向第三方的 UI 插件 API。可用扩展面只有官方机制，能走扩展点的绝不改源码：

| 扩展点             | 用途                | 约束                                                                                               |
| ------------------ | ------------------- | -------------------------------------------------------------------------------------------------- |
| 官方主题文件       | E1 双模主题         | CSS 上限 100,000 字符，E1 已约 91.9K；Plus 新增 UI 样式禁止再塞主题文件，走源码组件样式 + CSS 变量 |
| 设置系统           | `plus.*` 开关注册表 | 新开关统一挂 Plus 分区，见下                                                                       |
| keybindings        | E9 Alt+S 等新快捷键 | 必须可在设置中改，与上游无冲突                                                                     |
| i18n               | Plus 设置页中文文案 | 不做全站双语；特性名保留英文副标                                                                   |
| ACP provider / MCP | 外部 agent / 工具   | 非 UI 扩展，不承载 Plus UI 特性                                                                    |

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

- 命名：`plus.<pack>.<feature>`，语义一律正向（开 = 启用增强；E2 开 = 去遥测生效）。
- 关闭 = 零行为差异：不渲染、不发请求、不写数据，界面与上游原版一致（无残留占位/布局抖动）。
- 设置页一级分区「Tcode-Plus」，按 pack 分组卡片；预设五档：
  Full（下表默认）/ Lite（E1+E3+E10+E6）/ Privacy（E2+E3）/ Theme（仅 E1）/
  Vanilla（全关 = 上游原版，一键回退位）。手动改任一开关后预设标记「已自定义」。
- 联动用行内提示表达，不弹窗、不静默改其他开关；需重启项单独提示。

### 开关注册表（默认值经 @pixel 评审 D1–D8 定版）

| Pack      | 开关                                       | 默认       | 说明                                                                                        |
| --------- | ------------------------------------------ | ---------- | ------------------------------------------------------------------------------------------- |
| theme     | `plus.theme.chatgpt`（E1）                 | 开         | 明/暗/跟随系统复用上游切换；关 = 回上游主题，其余 Plus UI 降级配色                          |
| privacy   | `plus.privacy.noTelemetry`（E2）           | 开         | 需重启；整组开关，状态明细只读展示                                                          |
| workspace | `plus.workspace.tray`（E3）                | 开         | 仅桌面端；关窗默认隐藏到托盘，首次气泡提示；长任务完成托盘提醒默认开                        |
| composer  | `plus.composer.enhanced`（E4）             | 开         | 子开关：圆形+菜单/左下常驻权限/合一模型滑块/速度档默认开；Ultracode 默认关（额度成本提示）  |
| usage     | `plus.usage.dataLayer`（E5+S3 共用）       | 开         | 关则 E5/S3 全隐藏且不采集                                                                   |
| usage     | `plus.usage.topbar`                        | 双环       | 单选：底栏双环+上下文/tok/s（E5，顶栏去重）/ 顶栏胶囊（S3）/ 关闭；负载三环关、多账号角标开 |
| usage     | `plus.usage.workbench`（S3）               | 开         | 入口默认侧栏；三分页（费用/令牌/限额），不做清理页                                          |
| chat      | `plus.chat.timelineFold`（E6）             | 开         | 子选项：整轮文件改动卡开                                                                    |
| chat      | `plus.chat.stepCards`（S5）                | 开         | 命令人话描述开、默认折叠；与 E6 同开时嵌进折叠组                                            |
| chat      | `plus.chat.inlineDiff`（E7）               | 开         | 默认折叠；侧栏联动跟随 E8                                                                   |
| workspace | `plus.workspace.filesExplorer`（E8）       | 开         | 单击默认临时预览、双击保留固定                                                              |
| workspace | `plus.workspace.launcher`（E9 启动台）     | 开         | 新标签搜索 + 单键启动                                                                       |
| workspace | `plus.workspace.floatingPanels`（E9 浮窗） | 关（Beta） | 拖出浮窗/Alt+S/全屏胶囊整组；托盘隐藏时浮窗跟随隐藏                                         |
| workspace | `plus.workspace.sidebarSearch`（E10）      | 开         | 含最近搜索                                                                                  |
| workspace | `plus.workspace.newChatBottom`（E10）      | 开         | 与侧栏搜索拆开，可只留其一                                                                  |

## 视觉令牌契约（M3 前置交付，先于任何特性）

三套视觉语言（上游原生 / enhancer ChatGPT 风 / stardust 风）禁止叠加，S3/S5 去星尘化。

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
