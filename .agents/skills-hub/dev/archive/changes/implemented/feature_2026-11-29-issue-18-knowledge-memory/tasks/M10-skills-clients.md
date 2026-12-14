# M10 程序经验与接入完善

把 M7b 提出的经验做成待审 SkillDraft，通过 `memory.skills.propose/review/list/read` 按主体列出草案与生效版，批准时绑定版本与内容 hash。交付可运行的 CLI 与 MCP SDK 示例和增强上下文契约（snapshot/epoch/check）。Agent Guide 写入 §16.4 的最小读取流程。可选：经 Tasks → homecli 的构建执行器，遵守 tasks-only 派遣。

- 规格定位：§15–§17、U11。行为与验收以[正式规格](../spec.md)为准。
- 责任范围：程序性经验与 Harness 接入。直接依赖：[M7b 持续整理](M07b-consolidation.md)、[M8 时序、遗忘与恢复完善](M08-time-forget-restore.md)。Skills 审核可先行。涉及 homecli 的示例或可选构建执行器使用 #19 10 切换后的正式名称；切名前已接入的消费者由 #19 10 同批更新。
- 对应验收：A36、A39、A40、A51、A52、A53、A64、A65、K22（派遣边界部分）。跨入口最终签收归 M11。

## 实施入口

[guide-files.ts](../../../../../../../../plugins/agent-guide/src/shared/guide-files.ts) · [service.ts](../../../../../../../../plugins/agent-guide/src/engine/service.ts) · [call.ts](../../../../../../../../apps/cli/src/commands/call.ts) · [dispatch-capabilities.ts](../../../../../../../../plugins/homecli/src/engine/dispatch-capabilities.ts) · [mcp.md](../../../../../../../../docs/mcp.md)

## 验收

- [x] 批准前外部 Harness 无法自动发现草案；修改 Git 工作副本后生效 hash 不变。撤销来源后已批准版本暂停，导出不含私人原文。
- [x] 用真实 SDK 和 CLI 验证 check 后重取、重连、过期、切换主体、断线；在途调用的边界如实说明。受控 Task 只用被委派的工具，列明实测 provider，不安装 Hook。
- [x] Notes 不直接调用 `homecli.runs.dispatch`；可选构建执行器只经 Tasks 派遣，未验证的 provider 与远端单列。

[本票验收报告](../evidences/M10-skills-clients.md)
