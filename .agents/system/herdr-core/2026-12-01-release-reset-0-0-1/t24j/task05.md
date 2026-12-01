# task05.md 修复打包 SSH E2E 视口滚动、本地实证 5/5 通过并正式发布 v0.0.1

Lead 发布前填完整，确认各绝对路径在相应执行环境中可达，发布后保留原文件。worker 按本文件执行。

## 定位

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1`
- topic — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/topic.md`
- manifest — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/manifest.tsv`
- terminal_address — `t24j`
- 身份核对 — 本机默认 `herdr-core`，worker 进程中 `HC_TERMINAL_ID` 应为 `t24j`（终端名称 `pi-release-reset`）
- 当前任务 — `task05.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task05.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report05.md`
- 业务票据和验收 — 无（发布与 CI 修复协调任务）
- Lead 回告方式 — 外部 Lead（无 `$HC_TERMINAL_ID`）；写完终稿回执后在终端输出终稿回执绝对路径并停止等待
- 工作目录 — `/home/wta/projects/huhu`
- 接续依据 — 前序 `t24j/task04.md` 与 `t24j/report04.md`；Lead 已在本机复现并证实根因：`terminal-view` 在 Linux 800px 窗口下位于 `y=783px`（滚出视口外），`@xterm/xterm` 在入视口前不绘制 DOM 行，`scrollIntoViewIfNeeded()` 后立即出现 `packaged-shell-ready`。

## 目标与输入

修复 `tests/e2e/packaged/packaged.spec.ts` 中终端断言前未滚入视口的问题，先在本机复用 Lead 刚刚构建好的 `apps/desktop/release/linux-unpacked/huhu` 验证全套 `e2e:packaged`（5 通过 / 1 跳过 / 0 失败），再提交推送 `main`、替换尚未发布的 `v0.0.1` 标签，跟进三平台 CI/CD 至全绿并正式发布 `HUHU v0.0.1`。

请严格按以下 5 步执行：

1. **修复 `tests/e2e/packaged/packaged.spec.ts`**：
   - 在约第 268–269 行（`const terminal = pane.getByTestId("terminal-view");` 之后、`await expect(terminal.locator(".xterm-rows")).toContainText("packaged-shell-ready");` 之前）加入：
     ```ts
     await terminal.scrollIntoViewIfNeeded();
     ```
   - 不改动任何断言内容、超时或应用安全逻辑。

2. **在本机隔离 Secret Service 下实证全套 `e2e:packaged` 5/5 通过**（复用 Lead 已构建的 `apps/desktop/release/linux-unpacked/huhu`，禁止重新打包）：
   - 在 `/home/wta/projects/huhu/temp/dev/verify.lock` 内运行：
     - `pnpm format:check`、`pnpm exec oxlint -c oxlint.json tests/e2e/packaged/packaged.spec.ts`、`node scripts/sync-version.mjs --check`、`git diff --check`。
     - 使用隔离临时目录 + 真实 Node 路径（`NODE_BIN=$(node -p 'process.execPath')`，避免 wrapper 依赖 `~/.config/project-runtime.sh`）运行全套 `playwright.packaged.config.ts`（注意退出时先卸载可能挂载的 `gvfs`/`doc` 再删临时目录）：
       ```bash
       flock /home/wta/projects/huhu/temp/dev/verify.lock bash -lc '
         set -e
         NODE_BIN=$(node -p "process.execPath")
         PW_CLI=$(realpath node_modules/@playwright/test/cli.js)
         R=$(mktemp -d /tmp/huhu-pk-verify-XXXXXX)
         trap "fusermount -u \"$R/runtime/gvfs\" 2>/dev/null || true; fusermount -u \"$R/runtime/doc\" 2>/dev/null || true; rm -rf \"$R\"" EXIT
         mkdir -m 700 "$R"/{home,data,config,state,cache,runtime,tmp}
         HOME="$R/home" XDG_DATA_HOME="$R/data" XDG_CONFIG_HOME="$R/config" XDG_STATE_HOME="$R/state" XDG_CACHE_HOME="$R/cache" XDG_RUNTIME_DIR="$R/runtime" TMPDIR="$R/tmp" \
           PATH="$(dirname "$NODE_BIN"):/usr/local/bin:/usr/bin:/bin" \
           HUHU_PACKAGED_EXE="$PWD/apps/desktop/release/linux-unpacked/huhu" \
           dbus-run-session -- bash -c "printf ci | gnome-keyring-daemon --unlock --components=secrets > /dev/null && exec xvfb-run -a \"$NODE_BIN\" \"$PW_CLI\" test -c playwright.packaged.config.ts --reporter=list"
       '
       ```
     - 确认 5 passed、1 skipped、0 failed 后才继续推送（若失败立即停在本地并报告 `blocked`）。

3. **提交推送 `main` 并替换未发布的 `v0.0.1` 标签**：
   - 仅提交 `tests/e2e/packaged/packaged.spec.ts`（不提交 `.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/` 目录），推送 `git push origin main`。
   - 核实 `gh release list --limit 50 --repo NAMEWTA/huhu` 仍为空、Run `46603766448` 已结束，删除未发布的旧 `v0.0.1` 标签（本地与远端），在最新 `main` HEAD 上创建附注标签 `git tag -a v0.0.1 -m "HUHU v0.0.1"` 并推送 `git push origin v0.0.1`。

4. **持续跟踪新 `release.yml` run 直至全部 4 个 job 完成**：
   - 确认新 `release.yml` run 指向新提交 SHA 并持续监控至结束（预计 20–30 分钟；若使用监控子终端，写回执前务必回收）。

5. **验收三平台资产并正式发布 `HUHU v0.0.1`**：
   - 若 4 个 job（`macos-26`、`windows-2022`、`ubuntu-22.04`、`release`）全部成功：
     - 用 `gh release view v0.0.1 --repo NAMEWTA/huhu --json url,isDraft,isPrerelease,tagName,name,assets` 与 GitHub Release API 核验全部 5 个 `uploaded` 资产：`HUHU-0.0.1-win32-x64.exe`、`HUHU-0.0.1-darwin-arm64.dmg`、`HUHU-0.0.1-linux-x64.AppImage`、`HUHU-0.0.1-linux-x64.deb`、`SHA256SUMS.txt`；下载并检查 `SHA256SUMS.txt` 原文包含全部 4 个安装包且 SHA-256 与 Release API 资产 digest 一致。
     - 执行 `gh release edit v0.0.1 --draft=false --repo NAMEWTA/huhu` 正式发布。
     - 再次执行 `gh release list --limit 50 --repo NAMEWTA/huhu`、`gh release view v0.0.1 --repo NAMEWTA/huhu --json url,isDraft,isPrerelease,publishedAt,assets` 与 `git ls-remote --tags origin` 复核终态（仓库仅存在正式发布的 `v0.0.1` 这一条 Release，远端标签仅 `v0.0.1` 与保留的 `evidence/2026-11-23-workbench-ui`），执行结果填 `done`。
   - 若再次失败：
     - 保存 `--log-failed` 到 `/home/wta/projects/huhu/temp/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task05/ci-failed.log`（不提交 Git），在 `report05.md` 写明完整诊断，执行结果填 `blocked` 交回 Lead。

## 读写范围与产物

- 可读范围 — 仓库、`gh` CLI、GitHub Actions & Release API、本机已解包 `apps/desktop/release/linux-unpacked/huhu`
- 可写业务范围 — 仅 `tests/e2e/packaged/packaged.spec.ts`
- 禁止改动 — 不改其他任何仓库文件；不重新执行本机 `pnpm build` 或打包；不改 `evidence/2026-11-23-workbench-ui`；不提交 `.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/`；不启动其他 agent
- 预期产物 —
  1. 本地隔离 `e2e:packaged` 5/5 通过实证；
  2. `tests/e2e/packaged/packaged.spec.ts` 修复提交并推送 `origin/main`；
  3. 新附注标签 `v0.0.1` 触发的三平台 `release.yml` run 全绿；
  4. 正式发布的 `HUHU v0.0.1` GitHub Release（含三平台全部安装包与 `SHA256SUMS.txt`）；
  5. 终稿回执 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report05.md`。

## 验收与验证

- 记录本地 `e2e:packaged` 结果、修复提交 SHA、新 `v0.0.1` 标签 SHA、新 `release.yml` run URL 与 4 个 job 状态及耗时、正式发布后的 `HUHU v0.0.1` Release URL、`isDraft: false`、全部 5 个资产名称/字节数/SHA-256、`SHA256SUMS.txt` 原文及最终 `gh release list` / `git ls-remote --tags origin`。

## worker 执行约定

1. 读 topic 和 manifest，核对 `HC_TERMINAL_ID=t24j`、`task05.md`、`active`。
2. 严禁修改 `topic.md`、`manifest.tsv`、历史 task/report 与 `task05.md`。
3. 终稿 `report05.md` 先写临时稿核对身份后以不覆盖方式发布，写回执前清理任何临时监控子终端，发布后在终端输出终稿绝对路径并停止等待 Lead 验收。

## 完整报告格式

```markdown
# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1
- terminal_address — t24j
- task — task05.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task05.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report05.md
- 业务验收报告 — 无
- 执行结果 — <done 或 blocked，worker 交回不代表验收>

## 成果与运行指针

<列出本地 e2e:packaged 实证结果、修复提交 SHA、新 v0.0.1 标签 SHA、新 release.yml run URL 与四个 job 状态、正式发布后的 v0.0.1 Release URL、全部 5 个资产及 SHA256SUMS.txt 核验结果、最终 Release/Tag 清单。>

## 阻碍与接续

<无阻碍写无；否则给出失败步骤、日志路径与诊断。>

## Lead 验收

<worker 留空。>
```
