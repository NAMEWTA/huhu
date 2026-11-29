# M10 审核 Skills 与外部客户端接入

将有独立成功证据的经验做成待审草案，批准绑定版本与内容 hash；公开指南限调用方法。交付可运行的 CLI、普通 MCP SDK 和增强快照检查示例。

- 规格定位为 §15–§17、U11，行为及验收定义以[正式规格](../spec.md)为准。
- 责任范围为程序性经验与 Harness 示例。直接依赖为[M9 增量 Wiki 与 Git 同步](M09-wiki.md)。
- 对应验收为 A36、A39、A40、A51、A52、A53、A64、A65。跨入口最终签收归 M11。

## 实施入口

[guide-files.ts](../../../../../plugins/agent-guide/src/shared/guide-files.ts) · [service.ts](../../../../../plugins/agent-guide/src/engine/service.ts) · [call.ts](../../../../../apps/cli/src/commands/call.ts) · [mcp.md](../../../../../docs/mcp.md)

## 验收

- [ ] 批准前外部 Harness 无法自动发现草案；修改 Git 工作副本后生效 hash 不变。撤销来源后已批准版本暂停，导出不含私人原文。
- [ ] 以真实 SDK/CLI 验证 check 后重取、重连、过期、切主体和断线；在途调用如实说明。用受控 Task 验精确工具委派并列明实测 provider，不安装 Hook。

[本票验收报告](../evidences/M10-skills-clients.md)
