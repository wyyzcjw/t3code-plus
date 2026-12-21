# Tcode-Plus · 产品规范

日期：2026-12-21｜版本：v0.1.17-plus.5｜基线：pingdotgg/t3code `v0.1.17`（stable）

Tcode-Plus 是基于 T3 Code 源码的非官方 fork（unofficial fork, not affiliated
with or endorsed by T3 Tools, Inc.），在上游基线之上叠加一组可开关的增强。
特性来源：Barometer-2002/t3code-enhancer（E 组）与 zds-xiaoxin/stardust
（S 组），均经用户 2026-12-20 确认范围并改写为源码模块；A 组其他衍生仓库
不纳入。商标与归属红线见 [AGENTS.md](../../AGENTS.md) 的 Plus 增补区与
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

| 编号  | 特性                                                          | 开关 id                                                                                             | 默认    |
| ----- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------- |
| E1    | Plus App 双模主题（明/暗/跟随系统）                           | `plus.theme.chatgpt`                                                                                | 开      |
| E2    | 全链路去遥测（需重启，整组）                                  | `plus.privacy.noTelemetry`                                                                          | 开      |
| E3    | 系统托盘（关窗隐藏、长任务提醒）                              | `plus.workspace.tray`（子：`closeToTray`、`notifyOnComplete`）                                      | 开      |
| E4    | Composer 增强（圆形+菜单/左下常驻权限/合一模型与滑块/速度档） | `plus.composer.enhanced`（子：`plusMenu`、`persistentPermissions`、`thinkingSlider`、`speedTiers`） | 开      |
| E4    | Ultracode 工作流开关（额度成本提示）                          | `plus.composer.ultracode`                                                                           | 关      |
| E5+S3 | 用量统一数据层（关则双环/工作台全隐藏且不采集）               | `plus.usage.dataLayer`                                                                              | 开      |
| E5/S3 | 用量展示单选：底栏双环（E5）/ 顶栏胶囊（S3）/ 关闭            | `plus.usage.topbar`                                                                                 | `rings` |
| E5    | 底栏上下文占比与流式 `tok/s`                                  | `plus.usage.tokPerSecond`                                                                           | 开      |
| E5    | 机器负载三环（CPU/内存/磁盘）                                 | `plus.usage.loadRings`                                                                              | 关      |
| E5    | 多账号角标                                                    | `plus.usage.multiAccountBadges`                                                                     | 开      |
| S3    | 用量工作台三分页（费用/令牌/限额，不做清理页）                | `plus.usage.workbench`                                                                              | 开      |
| E6    | 时间线折叠去重 + 整轮改动卡                                   | `plus.chat.timelineFold`                                                                            | 开      |
| S5    | 任务步骤卡（命令人话描述，默认折叠）                          | `plus.chat.stepCards`                                                                               | 开      |
| E7    | 行内 Diff（默认折叠，侧栏联动跟随 E8）                        | `plus.chat.inlineDiff`                                                                              | 开      |
| E8    | 文件侧栏三段视图（单击预览/双击固定）                         | `plus.workspace.filesExplorer`                                                                      | 开      |
| E9    | 工作区启动台（搜索 + 单键启动）                               | `plus.workspace.launcher`                                                                           | 开      |
| E9    | 多浮窗（拖出/Alt+S/全屏胶囊，Beta）                           | `plus.workspace.floatingPanels`                                                                     | 关      |
| E10   | 侧栏常驻搜索 + 最近搜索                                       | `plus.workspace.sidebarSearch`                                                                      | 开      |
| E10   | 新建对话吸底                                                  | `plus.workspace.newChatBottom`                                                                      | 开      |

联动定版：E5+S3 共用数据层、数字同源同刻、展示位单选互斥（`rings` 落底栏左下额度双环与右下上下文/`tok/s` 且顶栏去重，`capsule` 落顶栏）；
E6+S5 合并设计、开关可分、同开时步骤卡嵌折叠组；
E4 只走 enhancer 路线不引入 S2；E1 只管配色、布局归 E10；
E7 点击跳 E8 侧栏、E8 关时降级上游打开；S3/S5 去星尘化。

## 预设

Full（上表默认）/ Lite（E1+E3+E10+E6）/ Privacy（E2+E3）/
Theme（仅 E1）/ Vanilla（全关 = 上游原版，一键回退位）。
手动改任一开关后预设标记「已自定义」；联动用行内提示，不弹窗、
不静默改其他开关；需重启项单独提示。

## 分发形态

- macOS ARM `.dmg` + 更新 `.zip` + `latest-mac.yml`；iOS 未签名 `.ipa`
  （bundle id `com.wyyzcjw.tcodeplus`，需自签/侧载）；`SHA256SUMS`。
- 全部未签名：Gatekeeper 右键打开；应用内更新能查到但过不了 Squirrel
  签名校验，需手动下 dmg。Windows/Linux 不构建。
- 构建注入官方公开配置（`.env.example` 的 Clerk publishable key 与
  `relay.t3.codes`），云登录/同步走官方 T3 Connect；iOS 原生推送受
  APNs topic（官方 bundle id 绑定）限制，可能不通，属尝试。

## Backlog（后续版本推进与未排期项）

- **外部特性 1:1 还原逐项推进**（沿用 E4 + E5 标杆，对照原项目源码与实机明/暗双模截图验收）：
  - 已完成：E4（合一模型/滑块/速度档 + 左下常驻权限 + 圆形 `+`）、E5（左下额度双环 + 右下上下文占比/`tok/s` + 顶栏去重）。
  - 后续逐批对标复核：E6+S5（时间线折叠与步骤卡）、E7（行内 Diff）、E8（文件侧栏三段视图）、E9（启动台/浮窗）、E10（侧栏搜索与吸底新建）、S3（用量工作台与顶栏胶囊）。
- **CI 浏览器测试补齐**：`PlusUnifiedModelControls` 替换原生模型选择器后，`web-browser` 套件中依赖原生菜单 DOM/焦点行为的 3 个用例（`ChatView.browser.test.tsx`、`ChatView.handoffCompaction.browser.test.tsx`、`ChatView.modelPick.browser.test.tsx`）需适配或按 Vanilla/Plus 场景分流，确保 `plus-ci.yml` 全绿。
- T4 Code（imetn/t4code）借鉴：锁定模块注册表 + 同步触碰检测、
  同步分级流水线、命令停滞看门狗、CJK 表格、引用/Cite、签名分发蓝本。
  不学：46 模块膨胀、无开关硬定制、品牌邻近命名、私有 Relay 默认。
- 移动端差距：CJK 本地化+系统字体、Environments 统一列表、
  Pending Q&A 共存、聊天列表排序/分组、用量卡接 Plus 数据层；
  草稿跨设备同步与自托管 Relay 属体系级，观望。
- 签名公证（Apple Developer 账号）后自动更新才完整；
  Windows/Linux 客户端按需再开。
- 已知尾巴：dist AppImage 未验；UI 截图/实机组合验收未全覆盖；
  marketing 整站未清理、禁止部署。
