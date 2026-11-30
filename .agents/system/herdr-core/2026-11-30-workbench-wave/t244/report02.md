# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report02.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/02-remote-transport.md
- 执行结果 — done

## 成果与运行指针

- `7d02637b7574898c4cc6dc0213e00a3d7f49d00b` 实现受管/借用 Core 生命周期、握手与帧校验、订阅快照和缺口处理。
- `770dabf5b039b61b5659b5362c82dc3b3291b151` 交付 Engine/桌面工作台的 HC machine 入口、OpenSSH 目标/Host 及 `--via`、可见官方维护终端与协议重连、原身份附着、假 Core 及 Electron 验收场景。
- `11d93ad14229066978f497369dbf6d86ac147ba1` 写入实施记录、平台参数和冻结复用来源。
- 在锁 `/home/wta/projects/huhu/temp/dev/verify.lock` 下用 `volta run --node 24.22.1 pnpm exec vitest run <文件>` 逐文件验证。 `packages/herdr-client/test/frames.test.ts` 15 项、`packages/herdr-client/test/herdr-core.test.ts` 3 项、`plugins/agent-cli/test/hc-machines.test.ts` 6 项、`plugins/agent-cli/test/terminal-bridge.test.ts` 2 项、`plugins/agent-cli/test/waiting-inflight.test.ts` 1 项、`plugins/agent-cli/test/waiting.test.ts` 4 项、`plugins/agent-cli/test/tool-exposure.test.ts` 12 项均通过。真实 HC 用例 `packages/herdr-client/test/attach.live.test.ts -t '输入回显、resize、程序退出时收到 CLOSE'` 在本机 0.1.22 与仓库内 0.1.19 分别通过 1 项。用 `HUHU_TEST_HOMECLI_HC` 启用两套隔离本机 0.1.22 Core，用官方可见 `machine add --via` 实测参数及原进程重挂。合计 45 项通过。
- 持锁运行 `volta run --node 24.22.1 pnpm --filter <包名> run typecheck`，`@huhu/herdr-client`、`@huhu/plugin-agent-cli`、`@huhu/engine` 依次均退出 0。运行原件在 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/02-remote-transport/`。
- Lead 待执行 `tests/e2e/agents/homecli-machines.spec.ts` 的「homecli 停用 SSH 后添加 HC machine 并在断线后重挂原终端」和「homecli 区分机器协议重连和可见的官方登录终端」。开发入口默认可用，Linux x64 候选制品通过 `HUHU_TASK_JOURNEY_PACKAGE_ARTIFACT` 指定。
- 真实 SSH、密钥、物理远程 HC machine、Windows/macOS、发布打包未验证（用户自测）。两套隔离本机 Core 与相关临时目录已回收。

## 阻碍与接续

无阻碍。03 可沿用受管/借用连接和官方可执行文件注入，并按批次依赖退出随包链。04 可沿用稳定的目标 Core ID、机器状态和同一终端的附着合同。

## Lead 验收

清单：t244 task02.md → done。业务验收见 /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/02-remote-transport.md「Lead 验收」。后续：已派 task03（#19 03、04）
