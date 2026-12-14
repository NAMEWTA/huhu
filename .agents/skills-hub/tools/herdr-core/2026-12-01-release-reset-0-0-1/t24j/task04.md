# task04.md 为 release.yml Linux 打包 E2E 补齐隔离 Secret Service 并正式发布 v0.0.1

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/manifest.tsv`
- terminal_address — `t24j`
- 身份核对 — 本机默认 `herdr-core`，worker 进程中 `HC_TERMINAL_ID` 应为 `t24j`（终端名称 `pi-release-reset`）
- 当前任务 — `task04.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task04.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report04.md`
- 业务票据和验收 — 无（发布与 CI 修复协调任务）
- Lead 回告方式 — 外部 Lead（无 `$HC_TERMINAL_ID`）；写完终稿回执后在终端输出终稿回执绝对路径并停止等待
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 前序 `t24j/task03.md` 与 `t24j/report03.md`（Linux 仅剩 `打包后 E2E 子集（Linux）` 缺少隔离 `gnome-keyring` + `dbus-run-session`；macOS 与 Windows 已全绿；尚无任何已发布 Release）

## 目标与输入

仅修改 `.github/workflows/release.yml` 的 Linux 打包后 E2E 步骤以复用 `.github/workflows/ci.yml` 的隔离 Secret Service 模式，提交推送 `main`，替换尚未发布的 `v0.0.1` 标签触发新一轮三平台 CI/CD，直至全部 4 个 job 变绿并正式发布 `HUHU v0.0.1`。

请严格按以下 4 步执行：

1. **修复 `.github/workflows/release.yml` 的 `打包后 E2E 子集（Linux）` 步骤**：
   - 将第 67–72 行更新为先安装 `gnome-keyring` 与 `dbus-x11`，并在 `dbus-run-session` 中解锁临时 Secret Service 钥匙串后以 `xvfb-run -a` 运行 `pnpm e2e:packaged`（保持与 `.github/workflows/ci.yml` 第 70、98 行完全一致的安全模型，不改用明文凭据，不跳过任何 E2E 用例）：
     ```yaml
      - name: 打包后 E2E 子集（Linux）
        if: runner.os == 'Linux'
        run: |
          sudo apt-get update && sudo apt-get install -y --no-install-recommends gnome-keyring dbus-x11
          exe="$(find apps/desktop/release/linux-unpacked -maxdepth 1 -type f -iname 'huhu' | head -1)"
          test -n "$exe"
          HUHU_PACKAGED_EXE="$PWD/$exe" dbus-run-session -- bash -c 'printf ci | gnome-keyring-daemon --unlock --components=secrets > /dev/null && exec xvfb-run -a pnpm e2e:packaged --reporter=list,json'
     ```
2. **轻量核验、提交并推送 `main`，替换未发布的 `v0.0.1` 标签**：
   - 在 `/home/wta/projects/huhu/temp/dev/verify.lock` 内运行 `pnpm format:check`、`node scripts/sync-version.mjs --check` 与 `git diff --check`（若有格式问题仅格式化 `.github/workflows/release.yml`；不改其他文件）。
   - 仅提交 `.github/workflows/release.yml`（不提交 `.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/` 目录），推送 `git push origin main`。
   - 确认 `gh release list --limit 50 --repo NAMEWTA/huhu` 为空、Run `46596277954` 已完成，删除未发布的旧 `v0.0.1` 标签（本地与远端），在最新 `main` HEAD 上创建附注标签 `git tag -a v0.0.1 -m "HUHU v0.0.1"` 并推送 `git push origin v0.0.1`。
3. **持续跟踪新 `release.yml` run 直至全部 4 个 job 结束**：
   - 确认新 `release.yml` run 指向新提交 SHA 并监控至完成（预计 20–30 分钟；若使用监控子终端，写回执前务必清理）。
4. **验收三平台资产并正式发布 `HUHU v0.0.1`**：
   - 若 4 个 job（`ubuntu-22.04`、`macos-26`、`windows-2022`、`release`）全部成功：
     - 用 `gh release view v0.0.1 --repo NAMEWTA/huhu --json url,isDraft,isPrerelease,tagName,name,assets` 与 GitHub Release API 核验草稿 Release 包含全部 5 个 `uploaded` 资产：`HUHU-0.0.1-win32-x64.exe`、`HUHU-0.0.1-darwin-arm64.dmg`、`HUHU-0.0.1-linux-x64.AppImage`、`HUHU-0.0.1-linux-x64.deb`、`SHA256SUMS.txt`；并核验 `SHA256SUMS.txt` 列出全部 4 个安装包且与 Release 资产 digest 一致。
     - 执行 `gh release edit v0.0.1 --draft=false --repo NAMEWTA/huhu` 正式发布。
     - 再次执行 `gh release list --limit 50 --repo NAMEWTA/huhu`、`gh release view v0.0.1 --repo NAMEWTA/huhu --json url,isDraft,isPrerelease,publishedAt,assets` 与 `git ls-remote --tags origin` 确认终态，执行结果填 `done`。
   - 若再次失败：
     - 拉取 `--log-failed` 保存到 `/home/wta/projects/huhu/temp/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task04/ci-failed.log`（不提交 Git），在 `report04.md` 记录完整诊断，执行结果填 `blocked` 交回 Lead，不再自行重跑或重打标签。

## 读写范围与产物

- 可读范围 — 仓库、`gh` CLI、GitHub Actions & Release API
- 可写业务范围 — 仅 `.github/workflows/release.yml`
- 禁止改动 — 不改其他任何仓库文件；不改 `evidence/2026-11-23-workbench-ui`；不提交 `.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/`；不启动其他 agent
- 预期产物 —
  1. `.github/workflows/release.yml` 修复提交并推送到 `origin/main`；
  2. 新附注标签 `v0.0.1` 触发的三平台 `release.yml` run 全绿；
  3. 正式发布的 `HUHU v0.0.1` GitHub Release（含三平台安装包与 `SHA256SUMS.txt`）；
  4. 终稿回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report04.md`。

## 验收与验证

- 记录修复提交 SHA、新 `v0.0.1` 标签 SHA、新 `release.yml` run URL 与 4 个 job 状态及耗时、正式发布后的 `HUHU v0.0.1` Release URL、`isDraft: false`、全部 5 个资产名称/大小/SHA-256、`SHA256SUMS.txt` 原文及最终 `gh release list` / `git ls-remote --tags origin`。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID=t24j`、`task04.md`、`active`。
2. 严禁修改 `topic.md`、`manifest.tsv`、历史 task/report 与 `task04.md`。
3. 终稿 `report04.md` 先写临时稿核对身份后以不覆盖方式发布，写回执前清理任何临时监控子终端，发布后在终端输出终稿绝对路径并停止等待 Lead 验收。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1
- terminal_address — t24j
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report04.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked，worker 交回不代表验收>

## 成果与运行指针

<列出修复提交 SHA、新 v0.0.1 标签 SHA、新 release.yml run URL 与四个 job 状态、正式发布后的 v0.0.1 Release URL、全部资产与 SHA256SUMS.txt 核验结果、最终 Release/Tag 清单。>

## 阻碍与接续

<无阻碍写无；否则给出失败步骤、日志路径与诊断。>

## Lead 验收

<worker 留空。>
```
