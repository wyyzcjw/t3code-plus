# Tcode-Plus · 分支策略与上游同步

日期：2026-12-20｜基线：pingdotgg/t3code `v0.1.17`（stable）

## 分支策略

| 分支                      | 用途                                                                 |
| ------------------------- | -------------------------------------------------------------------- |
| `main`                    | 已验收的 Tcode-Plus 主干                                             |
| `upstream-v0.1.17`        | 纯上游基线锚点（无 Plus 改动），后续每同步一版新增 `upstream-vX.Y.Z` |
| `sync/upstream-vX.Y.Z`    | 上游新 stable 同步分支，验收通过才合入 `main`                        |
| `feat/<source>-<feature>` | 单特性移植分支，如 `feat/enhancer-theme`、`feat/stardust-step-cards` |

- remote `upstream` = pingdotgg/t3code，只读跟踪（push 已禁用）；`origin` = wyyzcjw/tcode-plus（公开）。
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

## 公开仓口径（2026-12-21 起）

- 本仓已公开（wyyzcjw/tcode-plus）。上游 MIT 只覆盖源码，商标不授权：
  任何发布/分发必须保持自有品牌（Tcode-Plus 名称/字标/图标）与显著非官方声明，
  引用上游仅限纯文本事实署名，依据上游 `TRADEMARK.md`。
- 版本命名 `v<上游stable>-plus.<n>`（首版 `v0.1.17-plus.1`），Release 不附
  二进制时须在正文写明从源码构建；附二进制前须复核品牌资产与
  `third-party-licenses.json` 随包保留。
- CI 门禁是 `plus-ci.yml`（GitHub 托管 runner）；上游 `ci.yml` 依赖
  Blacksmith runner，本仓改为仅手动触发，同步时保留该触发块、其余取上游。
- `apps/marketing` 含未审查的上游文案，禁止直接部署为 Tcode-Plus 官网。

## 下个 stable 同步 checklist

上游新 stable 发布后（版本监控会先报），按顺序执行：

1. 建 `upstream-vX.Y.Z` 锚点与 `sync/upstream-vX.Y.Z` 分支，合入新基线。
2. 冲突逐个记录；`plus/` 独立模块优先保留，上游核心文件重新贴最小接线
   （并复核 `apps/web/src/components/chat/ComposerPrimaryActions.tsx` 保持默认
   发送按钮，不带回上游 `StageBackdropButtonArt` 星空/蓝图底图，仅保留侧栏顶部
   `SidebarStageBackdrop`）。
3. 商标复核：上游新版是否引入新的名称/字标/图标/文案进入用户可见面，
   逐项替换为 Tcode-Plus 品牌；i18n 译文勿被 `i18n:generate` 刷回 "T3 Code"。
4. `NOTICE` 更新：上游/衍生项目版权行有无变化，新增第三方资产许可。
5. `ci.yml` 触发块保留手动触发；`plus-ci.yml` 全绿（check/test/三端 build）。
6. 开关冒烟：Vanilla 与上游一致、Full 各特性逐项开关无残留；
   E6+S5、E5/S3、E7/E6→E8 组合抽查。
7. 更新本文基线、`docs/plus/README.md` 特性状态、`CHANGELOG.md` 新条目，
   打 tag `vX.Y.Z-plus.1` 并发 Release（正文含非官方声明与已知限制）。

## 构建环境

- Node `26.14.0`、pnpm `12.26.0`（与上游 `engines` / `packageManager` 一致）。
- 常用命令：`pnpm install --frozen-lockfile`、`pnpm check`、`pnpm build`、
  `pnpm build:desktop`、`pnpm test`。
- 构建基线实测结果记录在 M2 报告，同步时以同口径复测对比。
