---
name: tplus-release
description: Run pre-push verification gates, push verified commits to main, monitor Plus CI across all 11 jobs, update CHANGELOG.md and docs/plus/baselines.json, cut a v<stable>-plus.<n> tag after user sign-off, and verify the atomic plus-release.yml build, publish, SHA256SUMS, and automatic pruning of older releases and tags. Use when pushing TPlus Code to main or publishing a new release.
---

# TPlus Code 推送门禁与原子发版（自动化接手标准作业）

本 Skill 规范任何接手本仓库的 Agent 执行 `main` 分支推送前校验、`Plus CI` 巡检排障，以及 `v<upstream-stable>-plus.<n>` 正式发版与旧版自动清理核验。

关联工作流与规范：

- CI 门禁：[.github/workflows/plus-ci.yml](../../../.github/workflows/plus-ci.yml)（11 个并行 job）
- 原子发版：[.github/workflows/plus-release.yml](../../../.github/workflows/plus-release.yml)（`clients` + `ios` 并行构建 → `publish` 原子发布 + `SHA256SUMS` → 同一 job 最后一步清理旧版）
- 版本记录：[CHANGELOG.md](../../../CHANGELOG.md)、[docs/plus/baselines.json](../../../docs/plus/baselines.json)、[docs/plus/DEVELOPMENT.md](../../../docs/plus/DEVELOPMENT.md)

## 绝对红线

1. **推送与发版必须获用户明确指令**：严禁在未经用户明确要求的情况下执行 `git push`、`git tag` 或发布 GitHub Release。
2. **提交与标签身份统一**：所有 commit 与 annotated tag 必须使用 `wyyzcjw <wyyzcjw@users.noreply.github.com>`。
3. **禁止跳过 CI 绿灯直接发版**：`Plus CI` 全部 11 个 job 在目标 `main` HEAD 变绿后才允许打 tag 触发发版。
4. **品牌与未签名口径**：Release notes 必须包含非官方声明（unofficial fork based on T3 Code, not affiliated with T3 Tools, Inc.）以及未签名限制说明（macOS Gatekeeper 右键打开 / 手动下 dmg 更新、iOS 自签侧载、不提供 Windows/Linux 包）。

---

## Phase 1 · 推送前本地门禁（Push to `main` 前必跑）

1. 核对远端与工作区：
   ```bash
   git remote get-url origin   # 应为 wyyzcjw/tplus-code
   git status -s               # 必须干净
   ```
2. 运行 Plus 专属守卫（必须全绿）：
   ```bash
   vp run plus:check-locks
   vp run plus:check-branding
   node scripts/plus-i18n-sync.ts --check
   ```
3. 运行增量全仓门禁：
   ```bash
   vp run check:changed
   ```
   结果判定口径：
   - **必须全绿**：`format`、`unused patches`、`check`（全仓 0 error 0 warning）、`HTML preview assets`、`astro check`、`test`（全部受影响单测与浏览器测试）、`react compiler`。
   - **已知非阻断项**：上游 `vp i18n`（因 `TPlus Code` 替换 `T3 Code` 与上游源码串差异，由 `plus-i18n-sync.ts --check` 与 `plus:check-branding` 替代守卫）与 `vp knip`（历史 Plus 导出项，不在 `plus-ci.yml` 门禁内，但须确认本次改动未引入新的未使用文件/死代码）。
4. 全部通过后推送 `main`：
   ```bash
   git push origin main
   ```

---

## Phase 2 · 监控 `Plus CI` 全部 11 个 Job

推送 `main` 后查看 `plus-ci.yml` 状态（避免盲目死循环轮询；在用户要求排查或准备发版前核验）：

```bash
gh run list --workflow=plus-ci.yml --branch main --commit "$(git rev-parse HEAD)" --limit 3 --json databaseId,status,conclusion,headSha,displayTitle
gh run view <run-id> --json status,conclusion,jobs --jq '.jobs[] | "\(.status)\t\(.conclusion)\t\(.name)"'
```

11 个必过 job：`Check and build`、`Test (web-unit)`、`Test (web-browser)`、`Test (server-1..4)`、`Test (desktop)`、`Test (mobile)`、`Test (packages)`、`Test (marketing)`。

若任一 job 失败：

1. 用 `gh run view <run-id> --log-failed` 定位具体错误；
2. 在本地用 `vp test run <failed-test-file>` 精确复现（注意检查是否存在模块顶层静态引入 runtime 导致单测 mock 失效，例如 `localApi.ts` 问题）；
3. 修复、补测、校验并提交推送，直至全部 11 个 job 绿灯。

---

## Phase 3 · 准备发版与触发原子 Release（需用户明确指令）

1. **确认版本号**：遵循 `v<upstream-stable>-plus.<n>`（核对 `git ls-remote --tags --refs origin 'refs/tags/v*-plus.*'`、Release 清单及 `releaseVersion`，本地标签可能保留已清理的旧版）。
2. **核对 [CHANGELOG.md](../../../CHANGELOG.md) 与 [docs/plus/baselines.json](../../../docs/plus/baselines.json)**：
   - 将 `CHANGELOG.md` 中的 Unreleased 内容合并到唯一的版本条目，避免发布脚本漏取。确认顶部已添加 `## v<stable>-plus.<n> — YYYY-MM-DD` 条目，覆盖自上一 tag 以来的全部用户可见特性、修复与未签名分发说明。
   - `docs/plus/baselines.json` 的 `releaseVersion` 更新为 `v<stable>-plus.<n>`，`updatedAt` 更新为当天日期。
   - 同步项目文档的开发目标与发布状态。若本步有改动，重新执行 Phase 1 和 Phase 2，确认待打标签的提交与远端 main 及通过 CI 的 SHA 一致。
3. **打 annotated tag 并推送**（仅在用户明确指令后执行）：
   ```bash
   TAG=$(node -p "require('./docs/plus/baselines.json').releaseVersion")
   git -c user.name="wyyzcjw" -c user.email="wyyzcjw@users.noreply.github.com" tag -a "$TAG" -m "Release $TAG" &&
     git push origin "refs/tags/$TAG"
   ```

---

## Phase 4 · 核验原子构建、Release 资产与旧版清理

`v*-plus.*` tag 推送后自动触发 `.github/workflows/plus-release.yml`：

1. **检查 workflow 的三个 job**：
   ```bash
   TAG=$(node -p "require('./docs/plus/baselines.json').releaseVersion")
   gh run list --workflow=plus-release.yml --commit "$(git rev-list -n 1 "$TAG")" --limit 5 --json databaseId,headBranch,status,conclusion,displayTitle
   gh run view <run-id> --json jobs --jq '.jobs[] | "\(.status)\t\(.conclusion)\t\(.name)"'
   ```
   - `Client (macOS arm64)`（产出 `.dmg`、更新 `.zip`、`latest-mac.yml` 并暂存 Artifact）
   - `Client (iOS IPA unsigned)`（产出未签名 `.ipa` 并暂存 Artifact）
   - `Publish release with all assets`（下载全部 Artifact → 生成 `SHA256SUMS` → 一次性创建并发布 Release → 校验必需文件齐全）
   - 查看 `publish` 最后一步 `Delete previous v*-plus.* releases and tags` 的日志。草稿、缺少 dmg/ipa/SHA256SUMS 或存在更新版本时会跳过清理并成功退出。清理只处理列表中的较旧非草稿 Plus Release 及对应标签。
2. **最终验收核对**：
   ```bash
   gh release list --limit 100
   git ls-remote --tags --refs origin 'refs/tags/v*-plus.*'
   gh release view "$TAG" --json tagName,isDraft,isPrerelease,assets --jq '{tagName, isDraft, isPrerelease, assets: [.assets[] | {name, size}]}'
   ```
   确认：
   - 仅保留最新的 `v<stable>-plus.<n>` 1 个 Release；
   - 资产齐全（macOS `.dmg`、`.zip`、`latest-mac.yml`、iOS `.ipa`、`SHA256SUMS`）；
   - 向用户汇报 Release URL、资产清单、旧版清理结果与安装说明。
