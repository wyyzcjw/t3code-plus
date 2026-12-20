# T3 Code Plus · 分支策略与上游同步

日期：2026-12-20｜基线：pingdotgg/t3code `v0.1.17`（stable）

## 分支策略

| 分支                      | 用途                                                                 |
| ------------------------- | -------------------------------------------------------------------- |
| `main`                    | 已验收的 T3 Code Plus 主干                                           |
| `upstream-v0.1.17`        | 纯上游基线锚点（无 Plus 改动），后续每同步一版新增 `upstream-vX.Y.Z` |
| `sync/upstream-vX.Y.Z`    | 上游新 stable 同步分支，验收通过才合入 `main`                        |
| `feat/<source>-<feature>` | 单特性移植分支，如 `feat/enhancer-theme`、`feat/stardust-step-cards` |

- remote `upstream` = pingdotgg/t3code，只读跟踪（push 已禁用）；`origin` = wyyzcjw/t3code-plus（私有）。
- 只跟 stable，不跟 nightly：上游 nightly 一天多发、单发百余 changes，同步成本不可控。
- 每特性一分支一 PR；PR 内禁止顺手改无关上游文件。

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

- 特性编号与来源（E/S 编号、来源仓库与版本）
- 上游冲突面清单：改动的上游文件逐个列出，注明改动性质（接线/核心逻辑）
- 开关名与默认值、关闭时零行为差异的验证方式
- E1 开/关 × 明/暗 4 组合截图 + 窄窗截图（UI 特性）
- 与其他特性的联动/互斥说明（如 E5+S3、E6+S5）

## 构建环境

- Node `26.14.0`、pnpm `12.26.0`（与上游 `engines` / `packageManager` 一致）。
- 常用命令：`pnpm install --frozen-lockfile`、`pnpm check`、`pnpm build`、
  `pnpm build:desktop`、`pnpm test`。
- 构建基线实测结果记录在 M2 报告，同步时以同口径复测对比。
