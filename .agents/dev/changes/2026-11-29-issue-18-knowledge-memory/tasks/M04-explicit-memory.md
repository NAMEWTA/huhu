# M4 从显式保存到核心快照

实现 remember/propose/review/correct/forget 的基本状态迁移及 search/read/context/cite。静态描述符、清单、绑定、MCP 工具/资源/提示词与 CLI 使用同一语义。

- 规格定位为 §2 U01/U03/U04/U05、§6–§9、§16，行为及验收定义以[正式规格](../spec.md)为准。
- 责任范围为Notes 基础写读与协议注册。直接依赖为[M3 主体、通用文件和历史回执的授权](M03-authorization.md)。
- 对应验收为 A01、A12、A16、A17、A18、A53、A62、A64、A65。跨入口最终签收归 M11。

## 实施入口

[huhu-plugin.json](../../../../../plugins/notes/huhu-plugin.json) · [index.ts](../../../../../plugins/notes/src/engine/index.ts) · [boot.ts](../../../../../apps/engine/src/boot.ts) · [mcp.ts](../../../../../packages/kernel/src/mcp.ts) · [mcp-http.ts](../../../../../packages/kernel/src/server/mcp-http.ts) · [main.ts](../../../../../apps/cli/src/main.ts)

## 验收

- [ ] 通过 CLI 和普通 MCP 保存“项目 A 采用 Qt6”，检查同一 ID、修订与实际 Markdown；按项目读取核心快照、再检索条目。候选拒绝、错误版本与草稿冲突均可见。
- [ ] 并发工具和资源读取验证字符/字节/token 上限。更正后检查失效；重建后拒用旧快照。Task 仅见委派工具。A01 的编辑器步骤由 M11 验证。

[本票验收报告](../evidences/M04-explicit-memory.md)
