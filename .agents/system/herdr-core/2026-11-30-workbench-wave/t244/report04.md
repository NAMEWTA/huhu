# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t244
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t244/report04.md
- 业务验收报告 — [05 原生历史](</home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/05-native-history.md>)、[06 受控派遣与观察](</home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/06-controlled-runs.md>)、[02 机器传输补充](</home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/02-remote-transport.md>)、[03 宿主运行时补充](</home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-19-homecli/evidences/03-host-runtime.md>)
- 执行结果 — done

## 成果与运行指针

- 05 实现 `7c549d92d1fbb7f8472e6637b047ad8bbc8f88c5`，实施记录与上游台账 `6219462f066584f60af5b4c01e9407cdc30959ee`。两台机器即使使用相同的原生会话 ID 和目录，也各自返回所属来源的原句。分页游标绑定来源与修订，撤权或轮换后失效。单页最多读 256 KiB、回 40 条。#18 M5 可从 `@huhu/contracts` 导入 `NATIVE_HISTORY_SERVICE`（`agentNativeHistory`）、`NativeHistoryReader`、`NativeHistorySource`、`NativeHistoryWindowInput`、`NativeHistoryWindow` 与 `createNativeHistoryConsumerFixture()`。
- 06 实现 `0b4db3d5908ca5ea2464682e556660e70da3bdae`，合并 main `1e7583f1d0823d57d91c567b7c7699a62fd33977`，U04 共享表单适配 `8b2b5ca2b8e6fbbfcff960aa39a092947fdeea11`，实施记录与上游台账 `d804175d9500d065e38ddf784c9e6bf07dd70f11`。Task 对原目标机、Core、原生会话和 attempt 的受理及签名结果进行对账。自动化中心沿用 U07，支持修改观察目标、暂停和删除计划，原发生记录保留当时的绑定。
- 06 远端已实现的受控通道为已有隔离配置的 Linux x64 Codex 0.170.0 只读原生派遣，需目标机的 `HUHU_CODEX_DISPATCH_BIN` 与 `HUHU_CODEX_DISPATCH_HOME` 可核对。目标机交互通过签名协议夹具验证。交互 CLI、远端写入、远端 Task MCP 委派和原生冷恢复显示不可受控派遣。
- 02 审查补充 `9766177a5a2dab558253644653ca2cef7f2fcd2f`。HC 添加返回 `needs_login` 或带主机密钥校验特征的 SSH `unreachable` 时，现有「在终端中继续」入口可回到官方 `hc machine add` 的交互提示。普通超时仍报告连接失败。
- 03 审查补充 `8a98c2afac4e1945b79b69fecce0d919254bdd09`。更新等先前准备结束再运行官方更新，两个更新请求可共用同一个实际更新结果。删除旧 Space 格式读取、启动迁移与原兼容测试。冷导出只归档通过当前格式校验的 Space 数据，源 Vault 的文件由用户保有。补充实施记录 `9e098b81515ff9f3f2038aba70bddf51b0251f3b`。

### Linux 定向验证

命令在各文件或包上依次运行，使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 与 `volta run --node 24.22.1`。原始日志位于 [05-native-history](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/05-native-history/)。

| 验证参数 | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/agent-cli/test/history-evidence-window.test.ts`、`plugins/agent-cli/test/history.test.ts` | 分别 5、17 项通过。 |
| `pnpm exec vitest run plugins/agent-cli/test/remote-task-dispatch.test.ts`、`plugins/tasks/test/agent-dispatch-executor.test.ts`、`plugins/automations/test/hc-observation-plans.test.ts` | 分别 1、4、1 项通过。 |
| `pnpm --filter <包名> run typecheck` | 05 的 `@huhu/contracts`、`@huhu/plugin-agent-cli`、`@huhu/engine` 均退出 0。06 的这三包及 `@huhu/plugin-tasks`、`@huhu/plugin-automations` 均退出 0。合并后复跑 Tasks 和 Automations 均退出 0。 |
| 设置 `HUHU_TEST_HOMECLI_HC=$(command -v hc)` 后运行 `pnpm exec vitest run plugins/agent-cli/test/hc-machines.test.ts` | 02 共 6 项通过，含 HC 0.1.22 两个隔离本机 Core 实测。 |
| `pnpm exec vitest run plugins/agent-cli/test/hc-host-runtime.test.ts` | 03 共 6 项通过，本轮跳过 1 项需联网的官方安装测试。 |
| 设置 `HUHU_AGENT_LAUNCH_TEST_BIN=$(command -v hc)` 后运行 `pnpm exec vitest run apps/engine/test/agent-workspace.test.ts -t '数据包|冷导出'` | 4 项通过。整文件初次运行 6 项通过、1 项失败。失败项为同检出 #19 08 的工作区关闭调用。t241 迁移三处调用后，单独复跑该关闭用例并用真实本机 HC 验证通过。 |
| `pnpm exec vitest run plugins/agent-cli/test/spaces-package.test.ts`、`agent.test.ts -t Space`、`launch-reconcile.test.ts`、`sessions.test.ts`、`target-workspaces.test.ts`，均在 `plugins/agent-cli/test/` | 分别 2、4、17、59、3 项通过。Space 过滤跳过无关用例，`sessions` 跳过 1 项。 |
| 补充候选 `pnpm --filter <包名> run typecheck` | `@huhu/plugin-agent-cli`、`@huhu/engine` 均退出 0。 |

TypeScript 的冻结候选检查使用待交付 Git 内容隔离同检出其他票的未提交源码。日志和读取记录分别位于 `06-merged-source/` 与 `review-source/`。

### Lead 待运行

- `tests/e2e/agents/homecli-machines.spec.ts`「homecli 同名远端历史分别预览和固定，恢复时在所选主机启动」「自动化中心可切换 HC 观察目标并暂停、删除计划」「homecli 添加机器遇到需要登录或首次指纹时可在可见终端继续」。
- `tests/e2e/workflows/external-agent-desktop.spec.ts`「CLI-only 同包外部 Agent 任务派遣与原会话问答，桌面定位唯一结果」「HTTP MCP-only 同包外部 Agent 任务派遣与原会话问答，桌面定位唯一结果」。

本轮未运行 Playwright E2E、打包与发布制品检查。Windows/macOS、真实 SSH/密钥、物理远程 HC machine 和 release 打包 **未验证（用户自测）**。

## 阻碍与接续

无。已回告 Lead 合并提交和两票完成，已将 `apps/engine/test/agent-workspace.test.ts` 中工作区关闭 API 的三处调用交回 t241 对齐 #19 08。

## Lead 验收

清单：t244 task04.md → done（派发层面）。E2E 由 Lead 运行。审查 P1/P2 修复已收。后续：task05.md（#19 09）。
