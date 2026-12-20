# E8 文件侧栏三段视图

开关 `plus.workspace.filesExplorer`（默认开）。关 = 上游原文件面板零残留：
不渲染三段区、不订阅 vcs/review 查询、不显示分段切换。

## 结构

- `filesExplorer.logic.ts` — 纯逻辑：路径归一化、工作区+分支变更合并去重、
  已更改目录树（搜索保祖先链）、变更/渲染/源码模式判定、补丁结算判定。
  改写自 enhancer `files-explorer-ui.mjs`。
- `comparisonStore.ts` — 单文件 Diff 比较请求的会话态存储 + reveal 接口。
- `ChangedFilesSections.tsx` — 所有更改入口（计数、打开上游 Diff 面板）、
  已更改的文件树（单击临时预览、双击/图钉固定、徽标定位首处变更）、
  所有文件段头。所有文件树本体仍是上游 `FileBrowserPanel`。
- `FileComparisonDiff.tsx` — 单文件 Diff 正文（上游 review 查询 + Pierre
  `FileDiff`），无文本差异/已恢复时自动回落原生预览。
- `FileViewModeSwitch.tsx` — 变更/预览/源码分段切换；渲染/源码走上游
  rendered 偏好 setter，不重开文件、不固定临时标签。

上游已有能力直接复用，不重复造：all-files 树与搜索、单击 preview /
双击 kept 标签（标签斜体为上游既有）、渲染切换、vcs status、
review diffPreview/diffFilePatch、Diff 面板。

## M4 组合接线（E6/E7）

本分支 base 为 `feat/plus-foundation`，不含 E6/E7。组合时在持有
`threadRef` 的调用处：

```tsx
import { createFilesExplorerRevealHandler } from "../../plus/files-explorer/comparisonStore";

const onRevealInFilesExplorer = createFilesExplorerRevealHandler(threadRef);
// E7: <InlineDiffCard onRevealInFilesExplorer={onRevealInFilesExplorer} … />
// E6: <TurnChangesCard onOpenFile={onRevealInFilesExplorer} … />
```

无 `threadRef` 的调用方可用 `requestFilesExplorerReveal(path, threadRef?)`
派发 `plus:files-explorer:reveal` 事件，文件面板已订阅。E8 关闭时不要
传 handler，E7 按其既有逻辑降级上游 Diff 面板。

## .t3e-\* 类名

复用 E1 主题为本特性预留的 `t3e-fe-*` 类名（all-changes-btn / sec-hdr /
changed-list / dir-row / file-row / file-name / badge / dot / chev / count /
empty 等），主题开时由主题 CSS 定妆；每个类名下同时挂 Tailwind 令牌类，
主题关时布局与配色仍完整。未复用 enhancer 的内联 `<style>` 注入与
文件类型硬编码色。
