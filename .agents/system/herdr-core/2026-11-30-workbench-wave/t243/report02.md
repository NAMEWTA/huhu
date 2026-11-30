# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t243
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/02-independent-runtime.md
- 执行结果 — done

## 成果与运行指针

- `d3676cf6e66651caa65f4523a9d7914257175389` 移除 SSH 专用 `huhu-ssh-local` Core、`ssh-local-herdr` 私有运行装配、`ssh.local.environments/list/open/close`、本机 PTY 适配、侧栏「本地终端」与默认本机 Shell 设置。SSH 取消 Agent CLI 可选依赖。Engine 的共享 boot.ts 只提交 SSH 行，t244 的 homecli 装配仍在原工作树。
- SSH 留存 ssh2 远程桥，Desktop 快速远程 Shell 使用 `ssh-quick-` Web 守卫。Agent CLI 仍持有本机终端桥、InteractiveEnvironment 和 native PTY，Desktop 仍注入保护 helper。用户全局 HC 和原生历史归原工具。Lead 整合后这份产物解除 #19 03 删除随包 HC 的 SSH 前置。
- Workbench 与外部作业共用 64 KiB 每流 UTF-8 尾部及可信退出解析。工作台显示截断和跳过量，`ssh.exec.cancel` 返回 `requested`，无可信远端退出为 unknown。CLI/MCP 理解主体、原有 jobId 与意图，重新查询和重连不重放。
- `049e1660dfaf16dcfe6ed4239ad02e9fadfaa5bc` 记录 02 实施证据。无依赖或 lockfile 变更。
- Linux 定向 54 项通过。前缀为 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run`。文件为 `plugins/ssh/test/manager.test.ts` 37，`apps/engine/test/web-share.test.ts` 2，`plugins/ssh/test/public-resources.engine.test.ts` 的 CLI/终态/重启 3 和 MCP owner 1，`plugins/ssh/test/terminal-runtime.test.ts` 4，`plugins/ssh/test/workbench-baseline.test.ts` 4，`plugins/ssh/test/domain-exposure.engine.test.ts` 2，`apps/engine/test/engine.test.ts` 的模块凭据 Exec 1。筛选命令见业务验收报告。包级 `pnpm --filter @huhu/plugin-ssh run typecheck`、`pnpm --filter @huhu/engine run typecheck` 均持锁为 0 错误。
- Engine 实测用空 PATH、缺 HC/原生 PTY 和 Agent 停用，从密码主机连接到 Exec、Shell WebSocket 与 SFTP。关闭一项后另一项仍使用原连接。原始日志在 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/02-independent-runtime/`。
- Lead E2E 为 `tests/e2e/ssh/independent-runtime.spec.ts` 的「SSH 工作台在 Agent 停用时运行有界 Exec 并显示未知终态」；`tests/e2e/ssh/workbench-baseline.spec.ts` 的「SSH Engine 从空配置逐跳连接四个隔离夹具并回收连接」已同步。完整无 HC 的四隧道、CLI/MCP 组合与 RSS 归 10。真实 SSH/密钥/远程机器、Windows/macOS、release 打包为未验证（用户自测）。

## 阻碍与接续

无。待 Lead 验收。

## Lead 验收

清单：t243 task02.md → done。业务验收见 /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/02-independent-runtime.md「Lead 验收」。后续：已派 task03（#20 04）
