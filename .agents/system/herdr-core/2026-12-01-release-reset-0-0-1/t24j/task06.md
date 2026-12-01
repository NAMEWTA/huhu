# task06.md 提交 packaged.spec.ts 修复、重打 v0.0.1 标签并正式发布三平台安装包

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/manifest.tsv`
- terminal_address — `t24j`
- 身份核对 — 本机默认 `herdr-core`，worker 进程中 `HC_TERMINAL_ID` 应为 `t24j`（终端名称 `pi-release-reset`）
- 当前任务 — `task06.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task06.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report06.md`
- 业务票据和验收 — 无（发布运维协调任务）
- Lead 回告方式 — 外部 Lead（无 `$HC_TERMINAL_ID`）；写完终稿回执后在终端输出终稿绝对路径并停止等待
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 前序 `t24j/task05.md` 与 `t24j/report05.md`；Lead 已在本机隔离 Secret Service 下实证 `tests/e2e/packaged/packaged.spec.ts` **5 passed / 1 skipped / 0 failed（20.8s）**，其中 SSH 回环用例 2.7s 通过。

## 目标与输入

无需再次运行本机 E2E、构建或打包。直接提交工作区中已通过 Lead 验收的 `tests/e2e/packaged/packaged.spec.ts` 1 行改动，推送 `main`，替换尚未发布的 `v0.0.1` 标签触发三平台 `.github/workflows/release.yml`，持续跟进至 4 个 job 全绿并将 `HUHU v0.0.1` 正式发布。

请按以下步骤执行：

1. **提交并推送 `main`，替换未发布的 `v0.0.1` 标签**：
   - 核对 `git diff` 仅有 `tests/e2e/packaged/packaged.spec.ts:269` 的 `await terminal.scrollIntoViewIfNeeded();`。
   - 仅暂存并提交 `tests/e2e/packaged/packaged.spec.ts`（例如 `test(packaged): scroll SSH workspace terminal into view before asserting output`；不提交 `.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/` 目录），推送 `git push origin main`。
   - 核实 `gh release list --limit 50 --repo NAMEWTA/huhu` 为空且 Run `46603766448` 已完成；安全删除未发布的旧 `v0.0.1` 标签（本地 `git tag -d v0.0.1` 及远端 `git push --force-with-lease=refs/tags/v0.0.1:8aef6b468637f4456f0d6bf574ac259c75f059ef origin :refs/tags/v0.0.1`），在最新 `main` HEAD 上创建附注标签 `git tag -a v0.0.1 -m "HUHU v0.0.1"` 并推送 `git push origin v0.0.1`。

2. **持续跟踪新 `release.yml` run 直至全部 4 个 job 完成**：
   - 确认新 `release.yml` run 指向新提交 SHA 并监控至结束（预计 20–30 分钟；若使用监控子终端，写回执前务必回收）。

3. **验收三平台资产并正式发布 `HUHU v0.0.1`**：
   - 若 4 个 job（`macos-26`、`windows-2022`、`ubuntu-22.04`、`release`）全部成功：
     - 用 `gh release view v0.0.1 --repo NAMEWTA/huhu --json url,isDraft,isPrerelease,tagName,name,assets` 与 GitHub Release API 核验全部 5 个 `uploaded` 资产：
       - `HUHU-0.0.1-win32-x64.exe`
       - `HUHU-0.0.1-darwin-arm64.dmg`
       - `HUHU-0.0.1-linux-x64.AppImage`
       - `HUHU-0.0.1-linux-x64.deb`
       - `SHA256SUMS.txt`
     - 下载并核对 `SHA256SUMS.txt` 原文包含全部 4 个安装包且每条 SHA-256 与 GitHub Release API 资产 `digest` 一致。
     - 执行 `gh release edit v0.0.1 --draft=false --repo NAMEWTA/huhu` 将草稿转为正式发布。
     - 再次执行 `gh release list --limit 50 --repo NAMEWTA/huhu`、`gh release view v0.0.1 --repo NAMEWTA/huhu --json url,isDraft,isPrerelease,publishedAt,assets` 与 `git ls-remote --tags origin` 复核终态（仓库仅存在正式发布的 `v0.0.1` 这一条 Release，远端标签仅有 `v0.0.1` 与保留的 `evidence/2026-11-23-workbench-ui`），执行结果填 `done`。
   - 若再次失败：
     - 拉取 `--log-failed` 保存到 `/home/wta/projects/huhu/temp/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task06/ci-failed.log`（不提交 Git），在 `report06.md` 记录完整诊断，执行结果填 `blocked` 交回 Lead，不再自行重跑或重打标签。

## 读写范围与产物

- 可读范围 — 仓库、`gh` CLI、GitHub Actions & Release API
- 可写业务范围 — 仅提交现有 `tests/e2e/packaged/packaged.spec.ts` 改动与远端 Git/Release 操作
- 禁止改动 — 不改任何其他仓库文件；不在本机运行测试/构建/打包；不改 `evidence/2026-11-23-workbench-ui`；不提交 `.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/`；不启动其他 agent
- 预期产物 —
  1. `tests/e2e/packaged/packaged.spec.ts` 修复提交推送到 `origin/main`；
  2. 新附注标签 `v0.0.1` 触发的三平台 `release.yml` run 4 个 job 全绿；
  3. 正式发布的 `HUHU v0.0.1` GitHub Release（含三平台全部 4 个安装包与 `SHA256SUMS.txt`）；
  4. 终稿回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report06.md`。

## 验收与验证

- 记录修复提交 SHA、新 `v0.0.1` 标签 SHA、新 `release.yml` run URL 与 4 个 job 状态及耗时、正式发布后的 `HUHU v0.0.1` Release URL、`isDraft: false`、`isPrerelease: false`、全部 5 个资产名称/字节数/SHA-256、`SHA256SUMS.txt` 原文及最终 `gh release list` / `git ls-remote --tags origin`。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID=t24j`、`task06.md`、`active`。
2. 严禁修改 `topic.md`、`manifest.tsv`、历史 task/report 与 `task06.md`。
3. 终稿 `report06.md` 先写临时稿核对身份后以不覆盖方式发布，写回执前清理任何临时监控子终端，发布后在终端输出终稿绝对路径并停止等待 Lead 验收。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1
- terminal_address — t24j
- task — task06.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task06.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report06.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked，worker 交回不代表验收>

## 成果与运行指针

<列出修复提交 SHA、新 v0.0.1 标签 SHA、新 release.yml run URL 与四个 job 状态、正式发布后的 v0.0.1 Release URL、全部 5 个资产与 SHA256SUMS.txt 核验结果、最终 Release/Tag 清单。>

## 阻碍与接续

<无阻碍写无；否则给出失败步骤、日志路径与诊断。>

## Lead 验收

<worker 留空。>
```
