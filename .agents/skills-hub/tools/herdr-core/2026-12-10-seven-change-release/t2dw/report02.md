# #24 06 普通固定终端计划回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release`
- terminal_address — `t2dw`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dw/task02.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-10-seven-change-release/t2dw/report02.md`
- 原票 — [#24 06](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/tasks/06-remaining-consumers.md) 和 [#28 02](../../../../dev/archive/changes/implemented/refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/tasks/02-automations-direct-hc-env-and-approval-simplification.md)
- 执行结果 — `done`，普通、无凭据配置子切片交回 Lead，整票验收待 Lead。
- 检出 — `/home/wta/projects/huhu/.agents/dev/worktree/seven-ux-perf`，分支 `batch/seven-approved-terminal`，基线 `e14852bf` 包含 `8445fb04`。
- 交付提交 — `469b414b15ed299c849c2e2c17b6468ac6b0b8a3`，提交后工作树干净。

## 实际交付

- `automations.terminal.run` 已通过正式动作注册表和 PlanService 登记为本机用户计划。桌面用户配置固定命令、Shell、Space 与排期。启动只接收经过本机批准的配置并直接调用 `homecliTerminal.launch`。Web、工具和委托插件无法给这个动作提交命令或环境。
- 使用原有批准记录与 review／approve／revoke 能力。批准摘要绑定计划修订、Space 版本、解析后的目录及本机目录身份。修改命令、移动 Space 或撤销批准后拒绝新执行；暂停与恢复保留用户的排期意图，恢复后的修订可一次批准。普通路径只检查是否存在保护配置，测试中凭据提供者的读写入口均未被调用。
- 自动调度跳过错过的槽。手动与排期使用 SQLite 中稳定的 `occurrence.operationRef`，按 `plan-terminal-<operationRef>` 发送一次。未知响应通过现有权限组允许的 `homecli.sessions.list` 查原请求，依赖 HomeCLI 自己核对 Core 并更新原记录。发生回执只保存状态及原会话引用。原发生在计划后来编辑、定向夹具重开 SQLite 后仍能完成。
- 无保护变量的旧规则生产入口拒绝启用和手动执行，旧时钟只接有保护配置的规则。旧受保护规则继续通过原有批准、凭据存储和启动服务执行，本切片仅确保旧时钟在其配置存储成功后刷新。普通计划未新增权限组或并行启动实现。

## #24 08 桌面调用契约

| 能力 | 计划参数 | 计划结果 |
| --- | --- | --- |
| `automations.terminal.approval.review` | `{ planId }` | `{ revision, target, command, shell, space: { id, revision, root }, approvalId, approved }`。曾获批准而当前已失效时，`approved: false`，`approvalId` 仍是更新批准的并发令牌。 |
| `automations.terminal.approval.approve` | `{ planId, expectedRevision, target, expectedApprovalId }` | `{ approvalId }`。版本或摘要取自本次 review，初次批准的 `expectedApprovalId` 为 `null`。 |
| `automations.terminal.approval.revoke` | `{ planId, expectedRevision, expectedApprovalId }` | `{ revoked: true }`。 |
| `automations.plans.runNow` | `{ planId, expectedRevision, intentId }` | 正常 PlanService 发生，重复意图返回原发生。 |

计划详情继续走 `automations.plans.read`。命令是敏感字段，通过桌面 review 获取。普通 review 的 `space` 明确投影三个字段。没有调整 Lead 已用于 UI 接线的参数。

## 运行证据

```bash
/tmp/huhu-seven-run 12 pnpm exec vitest run plugins/automations/test/fixed-terminal-plan.test.ts
```

2026-12-10 18:45:18 本地串行运行，启动可用内存约 26.4 GiB，1 文件内 3 个测试通过。新夹具使用真实 Vault、Automations 装配、Kernel Dispatcher、动作注册表、SQLite 和 HomeCLI `SpaceStore.list()/validateForLaunch()`，只替代 HomeCLI 进程启动与会话收据传输。自建固定命令仅被合成启动服务接收，没有启动进程。

- 用真实 `SpaceStore` 代替三字段桩后，复现 review 严格输出报「调用输出不符合公开契约」。修正投影后，用真实服务返回的 `name`、`machineId`、`hidden` 等字段证明来源为完整 Space，断言 review 里的 `space` 精确等于 `{ id, revision, root }`。
- 桌面批准前拒绝运行。批准后记录一条原发生，修改命令令排队旧发生无法启动。再次批准后通过真实 `SpaceStore.save()` 移动工作区，批准再次失效。恢复排期时可在新版修订上一次批准，随后撤销会马上拒绝新运行。Web 批准、MCP 读取／创建／运行，以及额外命令或环境输入均有拒绝断言。
- 合成启动把原 requestId 记录到文件后丢失响应。重复手动意图返回同一发生，多个心跳的启动计数仍为 1。修改计划后关闭并重开真实 SQLite，补原会话退出事实，原 occurrenceId 和 operationRef 完成且指向原 sessionId，启动次数仍为 1。
- 一次性槽超出调度窗口留下 `missed/outside-schedule-window` 且启动计数为 0。下一个准时排期只启动一次并使用自身 operationRef。旧无保护入口的启用和手动运行拒绝。

## 未运行与分工

- 未运行真实 HC 进程和操作系统 Shell、Electron、Web/E2E、全仓检查或领域模型套件。真实 HC 丢响应后由 HomeCLI 订阅恢复、#24 08 界面接线，以及带密钥旧路径和对应 CLI/Engine 回归，仍由各票写者及 Lead 在整合候选核对。
- C01 涉及受保护交付、旧 Rule 核心及 L6–L8 清退的部分留给原作者。本报告仅确认普通终端计划后端子切片。
- 仅提交授权路径，未推送或发布，未共享凭据原件。

## Lead 验收

