# Tcode-Plus · 设计规范

日期：2026-12-21｜版本：v0.1.17-plus.5
上位契约见 [ARCHITECTURE.md](ARCHITECTURE.md) 的视觉令牌契约一节；本文是
落地条目汇总，冲突时以代码中的令牌文件为准
（`apps/web/src/plus/tokens.css`）。

## 设计方法（三套技能落地口径）

用户 2026-12-20 定为常驻规则，新建/升级界面一律按三套执行：

1. **ThinkUI 定方向**：一个胜出元素；空/加载/错误/溢出四状态齐全；
   真实内容不用占位假数据；设计令牌完整；anti-slop 门禁。
   ThinkUI 参考库需 key，未接通不声称证据调用、不擅自注册付费。
2. **Vercel web-interface-guidelines 保底线**：键盘全流程可达 +
   focus-visible；热区移动 ≥44px / 桌面 ≥40px；移动输入 ≥16px；
   同形骨架屏；reduced-motion；只动画 transform/opacity；
   禁 `transition: all`。
3. **make-interfaces-feel-better 抛光**：圆角同心、tabular-nums、
   按压 scale(0.96)、标题 text-wrap balance、
   阴影表层级、边框表结构。

先分析问题、再出分档方案（必改/提升/可选）、等用户确认再动手；
未验证项（深色截图、骨架实际呈现等）当场标注，不冒充已验。

## 视觉令牌

- 颜色只引用上游主题 CSS 变量（`--plus-color-*` 映射到
  `--background/--card/--border/--foreground/--muted-foreground/
  --primary/--destructive/--warning-foreground`），禁止 Plus 新 UI
  硬编码色值；图表色板除外，须明暗双套。E1 关闭时自动降级上游配色。
- 圆角三档：小控件 8px、卡片 12px、浮窗/弹窗 16px；
  胶囊形（999px）仅工具栏与额度胶囊。Composer 控件高 28px。
- 间距 4px 基数，内边距 8/12/16；与上游侧栏行高、时间线卡片间距对齐。
- 图标：描边风格、24 网格，线宽 1.35/1.5/1.65px 分级；
  禁止填充式/彩色图标混入。
- 阴影两档 elevation；暗色下弱化阴影、改边框分层。
- 动效 150–200ms ease-out，尊重 `prefers-reduced-motion`
  （令牌 `--plus-motion-duration` 在 reduce 时归零）；
  高频刷新元素禁止过渡动画；禁止持续重绘动画。
- 数字一律 tabular-nums（用量、tok/s、耗时、费用）。

## 主题机制（E1）

- 走官方主题文件机制（`apps/web/src/plus/theme/`），显示名 Plus App，
  id 保留 `chatgpt-app` 兼容已存选择；用户自装同 id 主题优先。
- 主题 CSS 上限 100,000 字符：现压缩后约 62,178，测试断言锁定；
  Plus 新增 UI 样式禁止再塞主题文件，走源码组件 + CSS 变量。
- 主题只管配色，布局归 E10 等组件；伴生布局层已剥离，
  保留的 `.t3e-*` 引用供 E7/E8 复用，改名须评估。
- 明/暗/跟随系统复用上游切换；开关即时生效：从未选过主题自动启用，
  手动选过不强行覆盖，关则回退 stock 不残留（含单半边混搭）。
- Diff 红绿只引用上游 diff 语义变量，明暗双套、暗色降饱和；
  增删同时用 `+/-` 符号与行号区分，不只靠颜色。

## 组件纪律

- **外部引入特性 1:1 还原基准（2026-12-21 定版，以 E4 + E5 为标杆）**：
  所有外部引入特性与后续版本演进须对照原始项目源码与实机效果，**完整还原其
  落位顺序、交互形态、容器比例、语义配色与完整闭环**：
  - E4 标杆：288px 双视图合一模型/思考深度卡、30px 胶囊滑块（最高档静态蓝紫星点）、
    蓝/紫速度档位与一键复位、30px 圆形 `+` 与底栏左下 30px 常驻权限胶囊（`full-access`
    明 `#9a4e1c` / 暗 `#f59e0b` 琥珀警示 + 288px 审批卡 + 右侧去重）。
  - E5 标杆：底栏左下 16px 同心双环额度 + 288px 用量卡、底栏右下模型左侧
    `上下文% · tok/s ○` + 288px 统计卡（`threadAtom` 隔离订阅不重渲染主视图）、
    顶栏在 `rings` 模式自动去重仅保留可选机器负载三环。
    禁止简陋降级或与上游原生控件重复堆叠；仅在守住性能红线处作等价静态替代，
    并继续保持独立 `plus/` 模块、最小上游接线与开关关闭零残留回退。
- 三套视觉语言（上游原生 / enhancer ChatGPT 风 / stardust 风）禁止叠加；
  S3/S5 去星尘化：保留信息架构，视觉按令牌重做。
- **发送按钮保持默认样式（长期约定）**：Composer 发送按钮
  （`apps/web/src/components/chat/ComposerPrimaryActions.tsx`）始终使用默认实心圆
  样式（`bg-message-action` / `text-message-action-foreground`；E1 下走
  `--cx-send-bg` / `--cx-send-fg`），不叠加 `StageBackdropButtonArt`（不显示
  Nightly 星空 / Dev 蓝图底图，不复刻星尘发送按钮，禁止用 `!bg-transparent`
  穿透主题）；环境识别 artwork 仅保留在侧栏顶部 `SidebarStageBackdrop`。
- 窄窗断点：全局 900px（浮窗禁用并隐藏开关行、顶栏次要元素隐藏）；
  Composer 容器查询三级收折（`<640px` 隐藏底栏 `tok/s`、`<496px` 隐藏上下文文字、
  `<426px` 权限与额度环仅留图标且隐藏上下文触发器），输入区与模型名永不被挤压。
- E5/S3 用量位单选互斥（`rings` 落底栏 / `capsule` 落顶栏 / `off` 全隐藏），不抢位不重复；全屏胶囊避开顶栏位。
- 状态图标与上游同风格；耗时/产出/退出码有数据才显示，不伪造读数
  （tok/s 无上报留空）；费用估算标注口径、无单价显示「—」。
- 每特性验收附 E1 开/关 × 明/暗 4 组合截图 + 窄窗截图，无截图不验收；
  做不到如实标注未验证。
- 品牌面：自有名称/字标/T+ 图标；用户可见文案不得出现上游品牌作
  自有品牌使用，事实性归属除外（见 AGENTS.md Plus 增补区）。
