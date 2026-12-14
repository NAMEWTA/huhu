# 2026-12-02 发布 HUHU v0.0.2 三平台安装包并关闭相关 Issue（#18/#19/#20）

由 Lead（Antigravity 主会话，外部 Lead）通过 `system-herdr-core` 与团队配置 `.agents/dev/context/team/huhu-development.md` 派发 Codex worker（`gpt-6.2-sol` xhigh）在已归档且同步版本至 `0.0.2` 的 `origin/main`（`df59a4262ebfc7c8edba386fc43aaeb1f005f4d6`）上打附注标签 `v0.0.2`，跟踪 `.github/workflows/release.yml` 三平台 CI/CD（Windows x64、macOS arm64、Linux x64）打包与发布，核验 5 项发布资产及 `SHA256SUMS.txt` 后正式公开 `HUHU v0.0.2`，随后关闭已归档对应的 3 个开放 Issue（`#18`、`#19`、`#20`）。

## 目标与验收

- **目标**：
  1. 在 `df59a4262ebfc7c8edba386fc43aaeb1f005f4d6`（当前 `origin/main`，版本号 `0.0.2`）上创建附注标签 `v0.0.2` 并仅推送 `refs/tags/v0.0.2` 至 `origin`。
  2. 全程跟进 `.github/workflows/release.yml` 四个 job（`windows-2022`、`macos-26`、`ubuntu-22.04`、`release`）。
  3. 全部变绿后通过 GitHub Release API 逐项核验 5 项资产（`.exe`、`.dmg`、`.AppImage`、`.deb`、`SHA256SUMS.txt`）的 `uploaded` 状态、字节数与 SHA-256 摘要，将草稿发布转为正式版 `HUHU v0.0.2`（`draft=false`、`prerelease=false`）。
  4. 正式发布确认无误后，按完成原因关闭 GitHub Issue `#18`、`#19`、`#20` 并附上包含发布链接、归档证据链接与用户自测项说明的结单说明。
  5. 由 Lead 补记 `.agents/dev/deploy/github/releases/2026-12-02-0.0.2.md`、更新 `.agents/dev/deploy/github/runbook.md` 并回收临时 worker。
- **约束**：
  - 严禁触碰、暂存、提交、推送或删除其他会话留下的本地未推送提交 `6938a945`（`2026-12-02-workbench-interaction-motion`）与未跟踪目录 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/`。
  - 若 `release.yml` 任一平台失败，不得公开草稿、不得关闭 Issue、不得擅自删改标签或改代码；收集完整日志与根因按 `blocked` 交回 Lead。
  - 本机不重复跑重型构建/E2E；所有原始日志/API 快照存放在被忽略的 `temp/system/herdr-core/2026-12-02-release-v002-close-issues/`。

## 共享位置与负责人

- **Lead**：Antigravity 主会话（外部 Lead，无 `$HC_TERMINAL_ID`；通过 `hc get`、`hc read` 与 `reportNN.md` 终稿验收）
- **Core 连接**：本机默认 `herdr-core` `0.1.22`（本机默认 session）
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-release-v002-close-issues`
- **目录规则**：`encodeURIComponent(terminal_address)`
- **协调项目根**：`/home/wta/projects/huhu`
- **worker**：`t25t`（`codex-release-v002`，Codex `gpt-6.2-sol` xhigh，启动时确认 `HC_TERMINAL_ID=t25t`）

## 决定与交接

- 2026-12-02：前置核查确认当前 GitHub 最新 Release 为 `v0.0.1`（`a0ffef81`），仓库 `origin/main`（`df59a426`）已完成 `0.0.2` 版本同步与 6 项 Change 归档，开放 Issue 恰好为 `#18`、`#19`、`#20`。因此本次 `release + 0.0.1` 直接以 `df59a426` 发布 `v0.0.2`，不重复递增至 `0.0.3`，也不混入本地未推送的 `6938a945` 或未跟踪的新 Change。
- 2026-12-02 结项：`t25t`（`codex-release-v002`）一次性跑通 `.github/workflows/release.yml` Run `46790141806` 四个 job（`macos-26` 6m53s、`windows-2022` 8m42s、`ubuntu-22.04` 22m42s、`release` 50s），核验 5 项资产与 `SHA256SUMS.txt` 后于 `2026-12-02T02:12:50Z` 正式公开 `HUHU v0.0.2`（`https://github.com/NAMEWTA/huhu/releases/tag/v0.0.2`），并按 `completed` 关闭 `#18`、`#19`、`#20`（开放 Issue 归零）。Lead 独立核验后置 `manifest.tsv` 为 `done`，写入 `.agents/dev/deploy/github/releases/2026-12-02-0.0.2.md` 并回收 `t25t`。因主工作区检测到其他并发会话正在修改 `.agents/dev/changes/` 且本地 `main` 含未推送提交 `6938a945`，本次不代为操作主分支提交或推送。

## 资料交接

2026-12-14，项目负责人确认原任务均已停止。原共享根的仓库相对路径为 `.agents/system/herdr-core/2026-12-02-release-v002-close-issues/`，现由 `.agents/skills-hub/tools/herdr-core/2026-12-02-release-v002-close-issues/` 保存。原连接和地址按本主题及[派发清单](manifest.tsv)查阅，派发单、回执沿用原编号和状态。业务验收仍以所属 Change 为准。
