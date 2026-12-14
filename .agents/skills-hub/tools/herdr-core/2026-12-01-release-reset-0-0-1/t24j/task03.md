# task03.md 重跑 Run 46596277954 失败 job 并正式发布 v0.0.1 三平台安装包

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/manifest.tsv`
- terminal_address — `t24j`
- 身份核对 — 本机默认 `herdr-core`，worker 进程中 `HC_TERMINAL_ID` 应为 `t24j`（终端名称 `pi-release-reset`）
- 当前任务 — `task03.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task03.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report03.md`
- 业务票据和验收 — 无（发布运维协调任务）
- Lead 回告方式 — 外部 Lead（无 `$HC_TERMINAL_ID`）；写完终稿回执后在终端输出终稿回执绝对路径并停止等待
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 前序 `t24j/task02.md` 与 `t24j/report02.md`（Run `46596277954` 已完成 macOS 与 Windows 打包并上传产物，Linux 仅单测偶发竞态失败）

## 目标与输入

在不改动代码和标签的前提下，重跑 Run `46596277954` 的失败 job，使 Linux 完成构建、打包、冒烟与打包后 E2E，并由 `release` job 合并三平台产物创建 `HUHU v0.0.1` 后正式发布。

请按以下步骤执行：

1. **重跑失败 job**：
   - 执行 `gh run rerun 46596277954 --failed --repo NAMEWTA/huhu`，确认新的 attempt（`attempt 2`）已启动，仅重跑 `package (ubuntu-22.04, linux-x64)` 及其下游 `release` job，保留已通过的 `macos-26` 与 `windows-2022`。
2. **持续跟踪直至完成**：
   - 使用 `gh run watch 46596277954 --repo NAMEWTA/huhu --interval 30 --exit-status`（或定期轮询 `gh run view 46596277954`）持续等待至 Run `46596277954` 进入 `completed`（约 20–30 分钟）。若启动后台监控终端，写回执前务必回收该子终端。
3. **验收三平台资产并正式发布**：
   - 若 Run `46596277954` 全部 job 成功（`conclusion: "success"`）：
     - 用 `gh release view v0.0.1 --repo NAMEWTA/huhu --json url,isDraft,isPrerelease,tagName,name,assets` 核验 Release 已创建，且资产包含：
       - Windows：`HUHU-0.0.1-win32-x64.exe`
       - macOS：`HUHU-0.0.1-darwin-arm64.dmg`
       - Linux：`HUHU-0.0.1-linux-x64.AppImage` 与 `HUHU-0.0.1-linux-x64.deb`
       - 校验和：`SHA256SUMS.txt`
     - 用 GitHub Release API 核实每个资产 `state == "uploaded"` 且非空，并读取 `SHA256SUMS.txt` 内容确认列出全部 4 个安装包。
     - 执行 `gh release edit v0.0.1 --draft=false --repo NAMEWTA/huhu` 将草稿转为正式发布。
     - 再次执行 `gh release list --limit 50 --repo NAMEWTA/huhu`、`gh release view v0.0.1 --repo NAMEWTA/huhu --json url,isDraft,isPrerelease,publishedAt,assets` 与 `git ls-remote --tags origin` 复核终态（仓库仅存在 `v0.0.1` 这一条正式 Release，远端标签仅 `v0.0.1` 与保留的证据标签 `evidence/2026-11-23-workbench-ui`），执行结果填 `done`。
   - 若再次失败：
     - 拉取 `gh run view 46596277954 --repo NAMEWTA/huhu --log-failed` 保存到 `/home/wta/projects/huhu/temp/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task03/ci-failed.log`（不提交 Git），在 `report03.md` 记录具体失败步骤与原因，执行结果填 `blocked` 交回 Lead，不要擅自改代码或重打标签。

## 读写范围与产物

- 可读范围 — 仓库、`gh` CLI、GitHub Actions & Release API
- 可写业务范围 — 无代码改动（仅执行 `gh run rerun` 与验收后的 `gh release edit`）
- 禁止改动 — 不改任何仓库文件、不改标签、不提交任何 commit、不得启动其他 agent
- 预期产物 —
  1. Run `46596277954`（attempt 2）三平台与 `release` job 全绿；
  2. 正式发布的 `HUHU v0.0.1` GitHub Release（含 Windows `.exe`、macOS `.dmg`、Linux `.AppImage` & `.deb` 与 `SHA256SUMS.txt`）；
  3. 终稿回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report03.md`。

## 验收与验证

- 记录 Run `46596277954` 全部 4 个 job 的最终状态与耗时。
- 记录 `HUHU v0.0.1` Release URL、`isDraft: false`、`isPrerelease: false`、全部资产文件名/大小/SHA-256 及 `SHA256SUMS.txt` 原文。
- 记录最终 `gh release list --limit 50` 与 `git ls-remote --tags origin`。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID=t24j`、`task03.md`、`active`。
2. 严禁修改 `topic.md`、`manifest.tsv`、历史 task/report 与 `task03.md`。
3. 终稿 `report03.md` 先写临时稿核对身份后以不覆盖方式发布，写回执前清理任何临时监控子终端，发布后在终端输出终稿绝对路径并停止等待 Lead 验收。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1
- terminal_address — t24j
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report03.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked，worker 交回不代表验收>

## 成果与运行指针

<列出 Run 46596277954 attempt 2 全部 job 状态、正式发布后的 v0.0.1 Release URL、全部资产清单及 SHA256SUMS.txt 内容、最终 Release/Tag 清单。>

## 阻碍与接续

<无阻碍写无；否则给出失败步骤、日志路径与诊断。>

## Lead 验收

<worker 留空。>
```
