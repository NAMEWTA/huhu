# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1
- terminal_address — t24j
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/report04.md
- 业务验收报告 — 无
- 执行结果 — blocked（Linux SSH 打包 E2E 已越过凭据存储阻断，但终端输出断言失败；未发布）

## 成果与运行指针

- 修复提交 [`18802e950b341cad2f9811e613972c35e9d1e815`](https://github.com/NAMEWTA/huhu/commit/18802e950b341cad2f9811e613972c35e9d1e815) 已推送到 `origin/main` 并核对远端 SHA；仅修改 `.github/workflows/release.yml`，为 Linux 打包 E2E 安装 `gnome-keyring` 和 `dbus-x11`，在隔离 D-Bus 会话内解锁测试钥匙串后执行原有 E2E。未更改应用凭据策略或跳过用例，未提交协作文件。
- 锁内通过 `pnpm format:check`（1680 个文件）、`node scripts/sync-version.mjs --check`（`版本号一致：0.0.1`）及 `git diff --check`。未在本机运行测试或打包。
- 核验旧 run `46596277954` 的 attempt 2 已结束、Release 列表为空后，按授权替换未发布的 `v0.0.1`。新附注标签对象 `8aef6b468637f4456f0d6bf574ac259c75f059ef`，本地和远端均解引用为上述修复提交。

[`release.yml` run 46603766448](https://github.com/NAMEWTA/huhu/actions/runs/46603766448) 由新标签推送触发，提交 SHA 与标签匹配，2026-12-01 08:28:36 UTC 完成，结论 `failure`。

| Job | 状态 | 耗时 | 验证 |
| --- | --- | --- | --- |
| [macos-26 / darwin-arm64 · 142491226925](https://github.com/NAMEWTA/huhu/actions/runs/46603766448/job/142491226925) | success | 7 分 04 秒 | 打包、校验和生成和打包后 E2E 通过；Actions 产物 `HUHU-darwin-arm64`（15465442039）已上传 |
| [windows-2022 / win32-x64 · 142491227434](https://github.com/NAMEWTA/huhu/actions/runs/46603766448/job/142491227434) | success | 7 分 31 秒 | 打包、校验和生成和打包后 E2E 通过；Actions 产物 `HUHU-win32-x64`（15465412021）已上传 |
| [ubuntu-22.04 / linux-x64 · 142491227517](https://github.com/NAMEWTA/huhu/actions/runs/46603766448/job/142491227517) | failure | 23 分 28 秒 | lint、类型检查、单测、构建、打包、校验和生成、应用与 CLI 冒烟均通过；打包后 E2E 4 通过、1 失败、1 跳过。已上传诊断产物（15465654635），未上传安装包产物 |
| [release · 142503142544](https://github.com/NAMEWTA/huhu/actions/runs/46603766448/job/142503142544) | skipped | 0 秒 | Linux package job 未通过；未生成草稿 |

最终 `gh release list --limit 50 --repo NAMEWTA/huhu` 返回空列表，`gh release view v0.0.1` 返回 `release not found`。没有 Release URL、可核验的五个发布资产或合并后的 `SHA256SUMS.txt`，未执行草稿转正式发布。

最终 `git ls-remote --tags origin`：

```text
3dcd4bee2d3e079a5986f0626a0237d92bc98c55  refs/tags/evidence/2026-11-23-workbench-ui
993eaa44bba908e1769cc1b9ceba927c18d1b419  refs/tags/evidence/2026-11-23-workbench-ui^{}
8aef6b468637f4456f0d6bf574ac259c75f059ef  refs/tags/v0.0.1
18802e950b341cad2f9811e613972c35e9d1e815  refs/tags/v0.0.1^{}
```

## 阻碍与接续

- `打包后 E2E 子集（Linux）` 成功安装钥匙串依赖，Playwright 开始运行。回环 SSH 用例越过 `ssh.hosts.configure` 并点击「信任并连接」，未再报 `SSH_AUTH_FAILED`。新的首个失败点是 `tests/e2e/packaged/packaged.spec.ts:269`：`.xterm-rows` 已出现，但在 5 秒内只有空白（`" "`），没有期望的 `packaged-shell-ready`；步骤退出 1。
- 目前证据不足以区分 SSH shell 未启动、启动输出未到达终端订阅端，或已收到但未渲染。建议 Lead 在同一隔离 Secret Service 下定向复验回环 SSH 用例，分别观测会话连接状态、夹具 `onInteractiveShell` 是否触发，以及启动标记从 SSH 到终端的传递；未定位前不只加超时或放宽断言。
- 完整 `--log-failed` 输出（174 行）：`/home/wta/projects/huhu/temp/system/herdr-core/2026-12-01-release-reset-0-0-1/t24j/task04/ci-failed.log`（Git 忽略）。[Linux 诊断产物](https://github.com/NAMEWTA/huhu/actions/runs/46603766448/artifacts/15465654635) 含 `packaged-journeys.json` 与失败用例 `error-context.md`。
- 未自行重跑 CI、未再次重打标签、未启动其他 agent。监控终端 `t24p` 已退出并回收，无本任务本地后台进程。

## Lead 验收

- 清单决定：确认 Run `46603766448` 已证明 `macos-26`、`windows-2022` 全绿且 Linux 隔离 Secret Service 生效（已越过凭据存储与信任确认）；Lead 在本机复现并定位 `.xterm-rows` 空白的精确根因：800px 默认窗口高度下 Linux 字体行高使 `terminal-view` 落在 `y=783px`（低于约 `770px` 的可视区底沿），`@xterm/xterm` 的 `IntersectionObserver` 在视口外延迟渲染 DOM 行，`scrollIntoViewIfNeeded()` 后立即渲染出 `packaged-shell-ready`。记为 `blocked` 并转入 `task05.md`。
- 后续安排：由同一 `pi` worker（`t24j`）按 `t24j/task05.md` 在 `tests/e2e/packaged/packaged.spec.ts` 断言前调用 `await terminal.scrollIntoViewIfNeeded()`，先用本机已构建的 `apps/desktop/release/linux-unpacked/huhu` 在隔离 Secret Service 下 20 秒内实证 5/5 通过，再提交推送 `main`、替换未发布的 `v0.0.1` 标签并跟进三平台 CI/CD 至全绿正式发布。
