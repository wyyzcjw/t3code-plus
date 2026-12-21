# TPlus Code · 分支策略与上游同步

日期：2026-12-20｜基线：pingdotgg/t3code `v0.1.17`（stable）

## 分支策略

| 分支                      | 用途                                                                    |
| ------------------------- | ----------------------------------------------------------------------- |
| `main`                    | 已验收的 TPlus Code 主干                                                |
| `upstream-v0.1.17`        | 纯上游基线锚点（无 Plus 改动），后续每同步一版新增 `upstream-vX.Y.Z`    |
| `sync/upstream-vX.Y.Z`    | 上游新 stable 同步分支，验收通过才合入 `main`                           |
| `feat/<source>-<feature>` | 单特性移植分支，如 `feat/enhancer-theme`、`feat/enhancer-timeline-fold` |

- remote `upstream` = pingdotgg/t3code，只读跟踪（push 已禁用）；`origin` = wyyzcjw/tplus-code（公开）。
- 只跟 stable，不跟 nightly：上游 nightly 一天多发、单发百余 changes，同步成本不可控。
- 每特性一分支一 PR；PR 内禁止顺手改无关上游文件。

## T6 同步保护

合并前执行 `vp run plus:sync-preflight origin/upstream-v0.1.17 v0.1.18`，按实际版本替换两个本地可解析的 stable 引用。
命令列出上游改动与 fork 改动或受保护接线重叠的路径，不执行合并。
合并后运行 `vp run plus:check-locks` 与 `vp run plus:check-branding`（含全端 `T+` 字标、`assets/codeplus` 与 `apps/web/public` 及 Nitro `.icon` 图标一致性校验），两项也由 Plus CI 执行；macOS 本机额外运行 `vp run icons:check`。
标准同步与双增强仓库（`t3code-enhancer` / `t4code`）巡检流程已沉淀为项目 Skill：[.agents/skills/sync-upstream/SKILL.md](../../.agents/skills/sync-upstream/SKILL.md)。
这些检查只验证关键接线标记、字标与图标一致性，仍需按下方流程检查 Full、Vanilla 和单开关回退。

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
  `third-party-licenses.json` 随包保留。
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
3. 商标复核：上游新版是否引入新的名称/字标/图标/文案进入用户可见面，
   逐项替换为 TPlus Code 品牌；i18n 译文勿被 `i18n:generate` 刷回 "T3 Code"。
4. `NOTICE` 更新：上游/衍生项目版权行有无变化，新增第三方资产许可。
5. `ci.yml` 触发块保留手动触发；`plus-ci.yml` 全绿（check/test/三端 build）。
6. 开关冒烟：Vanilla 与上游一致、Full 各特性逐项开关无残留；
   E7/E6→E8 与 E1/E10 组合抽查。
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
   - 明暗主题及窄窗检查侧栏入口，保留原有按钮高亮，快捷键默认隐藏，悬停或键盘聚焦时显示，
     移开并失焦后隐藏。验证点击、Shift 点击和自定义快捷键仍生效。
7. 更新本文基线、`docs/plus/README.md` 特性状态、`CHANGELOG.md` 新条目，
   打 tag `vX.Y.Z-plus.1` 并发 Release（正文含非官方声明与已知限制）。

## 构建环境

- Node `26.14.0`、pnpm `12.26.0`（与上游 `engines` / `packageManager` 一致）。
- 常用命令：`pnpm install --frozen-lockfile`、`pnpm check`、`pnpm build`、
  `pnpm build:desktop`、`pnpm test`。
- 构建基线实测结果记录在 M2 报告，同步时以同口径复测对比。

### T 组第二批复核

- T3 默认关闭。核对主机授权和两种移动端的草稿适配，关闭时不得发起订阅。验证旧版本不能覆盖新草稿，附件及上下文不进入同步。
- T4 复核机器禁用、横向排序、项目分组及还原原生筛选。T5 复核文件、Diff、终端、助手文本和图片的引用目标与未发送状态。T9 复核未读、已读折叠、历史失败与关闭后独立面板。

### T 组第三批复核

- T7 验证输出更新重置计时、用户审批不误报、停顿不自动中断。T12 验证切换远端主机与只读权限。T14 验证折叠、显示偏好、关闭后原始资源响应。
- 两个移动客户端复核 T8 选项与说明双向保留、附件阻塞和 T11 恢复默认排序。iOS React Native 重建后复核 T10 系统切换、旧包兼容。

### T 组第四批复核

- T15 复核会话详情右键菜单勾选/取消 `Context window` 时连接器与上下文分段同步显隐，切到 Vanilla 后退回上游单行上下文条且无连接器残留。
- T16 复核 Web 与两套移动端的账号备注、排序、隐藏额度窗口及模型家族/运行器（Model vs Harness）双行拆分，关闭后退回上游默认行。
- T17 复核 `app.config.ts` 与 Nitro `Info.plist` 的 `CFBundleLocalizations` 及品牌权限文案未被上游刷回、`pingfang-sc` 字体偏好持久化及机器列表/拓扑视图切换。
- T18 复核多图堆叠滑动与网格展开、代码块/表格/引用块/公式长按首项「引用」与 `collectMobileAssistantTextSelectors` 选择器匹配、输入栏听写与附件分项精简（不替换上游 `react-native-enriched-markdown` tarball）。
- T19 复核 `cyberPolicy` 恢复横幅（携带子代理摘要跨模型继续、仅回退对话轮次不改工作区文件）及 Antigravity 探测间隔档位（15m–24h）。
- T20 复核 `plus.thread.inspectCleanup` 仅在用户主动删除 Worktree 会话时触发预检确认、移动端「待决策」筛选胶囊及 `plus.agent.hideSenderNote` 默认关闭不污染常规提示词。
