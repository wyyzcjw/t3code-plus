# E1 · Plus App theme（原 ChatGPT App，已改中性显示名；id `chatgpt-app` 与开关 `plus.theme.chatgpt` 保留兼容）

## 来源

`chatgpt-app.json` 原样复制自 **Barometer-2002/t3code-enhancer v0.2.7**
的 `themes/chatgpt-app.json`（用户 2026-12-20 已确认同意复制/改写
enhancer 与 stardust 代码进本私有仓，自用）。`compactThemeCss` 改写自
enhancer `lib/theme-manager.cjs` 的同名函数。

同步 enhancer 新版主题时：整体替换 `chatgpt-app.json`，跑
`chatgptTheme.test.ts` 确认长度与剥离断言仍成立，不要手改 JSON 内的 CSS。

## 运行时变换（chatgptTheme.ts）

主题走官方机制：`parseThemeFile` 解析（明 `colors` + 暗 `variants.dark`
双模，跟随上游 appearance 切换），`themePalette.getThemeDefinition`
按 id `chatgpt-app` 解析。加载时做两步变换：

1. **剥离 Layer 3 伴生层（3.1–3.6）**：这部分是 enhancer 注入 DOM
   （`.t3e-*`）的伴生样式，含 3.2 侧栏搜索/新建按钮（E10 归属）。
   Plus 特性自带组件样式，主题只管配色与上游 DOM 样式
   （Layer 1 + Layer 2 + 0.1.14 适配层）。原始 CSS 99,885 字符，
   剥离后 66,773 字符。
2. **压缩**：去注释（保留 LAYER 边界注释）+ 折叠空白，
   最终 62,178 字符，远低于宿主上限 `THEME_CSS_MAX_LENGTH = 100_000`。

视觉影响：被剥离的规则在 Plus 里没有对应 DOM（enhancer 的注入组件
不存在），剥离前后上游界面渲染一致；E4/E7/E8/E9/E10 落地时各自
在组件样式里实现，不依赖主题文件。

## 开关语义（chatgptThemeController.ts）

开关 `plus.theme.chatgpt`（默认开），切换即时生效、无需刷新：

- 开 + 本机从未选过主题 → 自动启用本主题（明/暗跟随上游模式）。
- 开 + 用户手动选过其他主题 → 不强行覆盖；手动选择会被记录，
  重载不覆盖。显式关→开切换则重新启用本主题。
- 关 → 若本主题正生效（整主题或某一明暗半边），回退上游 stock
  主题并关闭解析门控，不残留主题 CSS；手动选的其他主题不动。
- 用户自装的同 id 自定义主题优先于本内置定义（编辑不被影子覆盖）；
  设置页/命令面板此时只显示自定义那张卡。
