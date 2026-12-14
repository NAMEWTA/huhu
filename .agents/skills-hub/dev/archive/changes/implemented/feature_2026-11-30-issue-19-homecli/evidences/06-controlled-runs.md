# 06 让 Task 和 Automations 使用目标机与可信回执验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/06-controlled-runs.md)

## 实施记录

**实施完成，待 Lead 验收。** 业务代码 `0b4db3d5908ca5ea2464682e556660e70da3bdae`，主线合并 `1e7583f1d0823d57d91c567b7c7699a62fd33977`，U04 共享表单适配 `8b2b5ca2b8e6fbbfcff960aa39a092947fdeea11`。

- Task 保留 Engine 领取设备，并冻结目标工作区、HC machine、Core 与原生线程。目标机上可核对的受保护 Codex 复用 Huhu 的 App Server helper 和签名回执。首次派遣写入前固定 attempt 和输入摘要，断线后向原 machine 按同一 attempt 对账。只有 provider 受理回执与结果签名满足身份才更新 Task，已受理运行的结果在重连后仍可收取。同一个受控 worker 可承接后续 Task。观察者的终端通道没有输入权，结构化应答及停止只走 Task 保存的原执行绑定。 [既有 Codex helper 固定来源](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/plugins/agent-cli/src/engine/codex-dispatch-helper.cjs) · [HC 机器 RPC](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/hc.openrpc.json)
- 目标机的受控适配接入既有 Linux x64 Codex 0.170.0 只读通道，按二进制指纹和隔离资料目录核对 `HUHU_CODEX_DISPATCH_BIN`、`HUHU_CODEX_DISPATCH_HOME`。缺少该原生通道的交互 CLI 和远端写入、Task MCP 委派、远端原生冷恢复均显示不可派遣。当前本机受支持的启动、复用和冷恢复路径继续沿用原生 provider 回执。已接收工作以原回执对账，插件停用时不进行新派遣或新应答。
- 自动化中心继续使用 U07 的观察表单和计划存储。新增 HC 机器与远端会话选择，观察按稳定 ID 和进程代次核对。改目标更新后续发生，既有发生记录按原修订保留。暂停与删除从同一计划入口生效，删除重启后持续有效。U04 共享任务表单通过同一 Task 目标目录列出远端工作区。 [既有观察服务固定来源](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/plugins/automations/src/engine/observations.ts)

### 验证

| 命令（共享锁和 `volta run --node 24.22.1` 之后） | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/agent-cli/test/remote-task-dispatch.test.ts` | 1 项通过。两个同名终端的 HC 夹具模拟发送后丢回包、断线重查、签名结果、观察者隔离，以及同一 worker 第二项任务。 |
| `pnpm exec vitest run plugins/tasks/test/agent-dispatch-executor.test.ts` | 4 项通过。错误主机、Core、attempt 和缺少原生受理的响应均保持待核对。 |
| `pnpm exec vitest run plugins/automations/test/hc-observation-plans.test.ts` | 1 项通过。改目标保留旧发生，暂停和删除停止读取，重开仍保持删除。 |
| `pnpm --filter <包> run typecheck` | `@huhu/contracts`、`@huhu/plugin-agent-cli`、`@huhu/plugin-tasks`、`@huhu/plugin-automations`、`@huhu/engine` 均退出 0。主线合并及 U04 适配后 Tasks 和 Automations 复跑均退出 0。TypeScript 读取冻结的候选 Git 源码，包级日志与读取记录均在附件。 |

### Lead 待运行

- 「自动化中心可切换 HC 观察目标并暂停、删除计划」。 [homecli-machines.spec.ts](../../../../../../../../tests/e2e/agents/homecli-machines.spec.ts)
- 「CLI-only 同包外部 Agent 任务派遣与原会话问答，桌面定位唯一结果」和「HTTP MCP-only 同包外部 Agent 任务派遣与原会话问答，桌面定位唯一结果」复核既有真实支持的 provider。 [external-agent-desktop.spec.ts](../../../../../../../../tests/e2e/workflows/external-agent-desktop.spec.ts)

Windows/macOS、真实 SSH/密钥、物理远程 HC machine 与发布打包 **未验证（用户自测）**。原始日志在 `/home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/05-native-history/`。

### 第二轮独立审查补充

实施提交 `7ef3b5c622aa7a077fef23a6ec083a2925daec7e`。持久化输入预留后、调用目标机提交前如果已取消，撤回当前 attempt 的预留并留下可回读的 `not_sent` 状态。已经进入原生提交调用的输入继续经签名回执对账。

Linux 持锁运行 `volta run --node 24.22.1 pnpm exec vitest run plugins/agent-cli/test/remote-task-dispatch.test.ts`，1 项通过。回归在第二次持久化结束时取消，请求没有触发目标 Submit。新实例重读为 `not_sent`，同一 worker 可继续承接另一项 Task。另复核了原生提交后丢回包仍能找回原受理。`@huhu/plugin-agent-cli` 包级类型检查退出 0。 [运行附件](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/09-workbench-tools/review-remote-task-dispatch-final.log)

### 整合候选自动化回归（2026-12-01）

`plugins/automations/test/service.test.ts` 的 Dispatcher 夹具用退役的能力名判定只读请求，将 `homecli.workspaces.local.list`、`homecli.sessions.list` 和 `homecli.sessions.output` 当作需要幂等键的写操作。Space 查询在启动前失败，对账时会话查询失败则进入待确认。夹具现按现行能力名区分读写，继续检查写操作的幂等键。现有用例继续核对原请求、会话身份、取消、输出和重启对账。

Linux、Node 24.22.1 持共享锁单跑 `pnpm exec vitest run plugins/automations/test/service.test.ts`，修复前 25 项失败，修复后 49 项全部通过。提交与完整复验见 [11 候选](11-candidate.md#全量-vitest-与静态检查后续修复2026-12-01)。 [运行附件](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/11-candidate/)

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`remote-task-dispatch.test.ts`、`agent-dispatch-executor.test.ts`、`hc-observation-plans.test.ts` 与 `plugins/automations/test/service.test.ts` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/agents/homecli-machines.spec.ts`（`c2-e2e-agents-1.log`）、`tests/e2e/workflows/external-agent-desktop.spec.ts`（`c2-e2e-workflows-1.log`）与 `tests/e2e/workflows/task-journey.spec.ts`（`c2-e2e-workflows-2.log`）通过。真实远程 provider 回执为未验证（用户自测）。
