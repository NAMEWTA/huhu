---
format: ops-step-v1
run_id: 2026-12-17-huhu-v0.0.8
step_id: ci
recorded_at: 2026-12-17T08:15:00Z
writer: release-lead
---

# 发行 CI 与普通 CI 核对

## 1. 发行工作流 `release.yml`（全部通过）

- 运行编号：[49954464776](https://github.com/NAMEWTA/huhu/actions/runs/49954464776)（引用 `v0.0.8` → `92e21af3269ed9b9bf13b1d88f9451ba05815481`，耗时 36m30s）

| 作业 | Job ID | 结论 |
| --- | --- | --- |
| `linux-server` | `153974117847` | ✅ success |
| `package (windows-2022, win32-x64)` | `153974118000` | ✅ success |
| `package (ubuntu-22.04, linux-x64)` | `153974118114` | ✅ success（含 `lint`、`typecheck`、全量 `pnpm test`、AppImage/deb、冒烟、CLI 冒烟与包内 E2E） |
| `package (macos-26, darwin-arm64)` | `153974118220` | ✅ success |
| `release` | `153991244669` | ✅ success（合并 `SHA256SUMS.txt` 并生成草稿 `485744137`） |

## 2. 同一提交普通 CI `ci.yml`（未全绿，单列待办）

- 运行编号：[49954444218](https://github.com/NAMEWTA/huhu/actions/runs/49954444218)（`main` push `92e21af32`）；[49954464780](https://github.com/NAMEWTA/huhu/actions/runs/49954464780)（`v0.0.8` tag push，Ubuntu 取消，macOS/Windows 同下）

| 作业 | Job ID | 实测结果 |
| --- | --- | --- |
| `test-vendor` | `153974049900` | ✅ success |
| `verify (ubuntu-22.04)` | `153974049976` | `format:check`、`lint`、`knip`、`typecheck` 与全量 `pnpm test` 均通过；开发态 `pnpm e2e` 768 通过、102 失败（此前静态同步的 62 份 E2E 规格尚未实跑对齐） |
| `verify (macos-15)` | `153974049458` | `pnpm test` 409 文件通过、1 失败：`plugins/tasks/test/persistence-http.test.ts:998`（`inputRevision` 预期 1 实际 2，与 `49809513661` 同现） |
| `verify (windows-2022)` | `153974050052` | `pnpm test --maxWorkers=1` 405 文件通过、1 失败：`plugins/homecli/test/workbench-tools.test.ts` 触发 5 秒默认超时 |
