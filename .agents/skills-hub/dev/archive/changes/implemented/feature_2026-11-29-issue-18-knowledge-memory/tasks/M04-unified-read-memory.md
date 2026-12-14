# M4 统一读与手动记忆

实现 `knowledge.describe`、`knowledge.search`、`knowledge.read`、`knowledge.context.get/check` 与 `knowledge.cite`，先支持 `view=raw|memory|auto` 与 FTS 原文检索；`memory.remember/propose/review/correct/forget` 的基本状态迁移。把描述符的 title/description 贯通 discovery DTO 与 MCP `tools/list`，注册 `huhu://knowledge/*` 资源与 `knowledge-bootstrap` 提示。CLI 用同一个 `huhu call`。界面随本票交付：知识库的“全部资料 / 记忆”视图、全局搜索按类型区分的结果、记住与审核。

- 规格定位：§2 U01/U04/U05/U12、§6–§9、§16、§18。行为与验收以[正式规格](../spec.md)为准。
- 责任范围：Notes 统一读写与协议注册，含本阶段界面。直接依赖：[M3 授权与撤回底线](M03-authorization.md)。界面采用已确认的[原型](../prototype-review.md)，使用 U01 的表格/对话框。本票实际含日期控件的界面还需 U02。
- 对应验收：A01、A12、A16、A17、A18、A53、A62、A64、A65、K03、K05、K06、K07。跨入口最终签收归 M11。

## 实施入口

[huhu-plugin.json](../../../../../../../../plugins/notes/huhu-plugin.json) · [index.ts](../../../../../../../../plugins/notes/src/engine/index.ts) · [define.ts](../../../../../../../../packages/kernel/src/capabilities/define.ts) · [mcp.ts](../../../../../../../../packages/kernel/src/mcp.ts) · [mcp-http.ts](../../../../../../../../packages/kernel/src/server/mcp-http.ts) · [main.ts](../../../../../../../../apps/cli/src/main.ts) · [NotesModule.tsx](../../../../../../../../plugins/notes/src/ui/NotesModule.tsx)

## 验收

- [x] 用 CLI 和普通 MCP 保存“项目 A 采用 Qt6”，得到同一 ID、修订和真实 Markdown；新会话按项目 A 检索到。候选被拒、版本错误、草稿冲突都可见。
- [x] 没有模型、没有 HC、MCP listener 关闭时，获授权的本机 CLI 与 UI 仍能读写原文并全文搜索。
- [x] 用实际 MCP SDK 完成 describe → auto search → read → 打开准确证据；同一输入经 CLI 得到相同内容版本、状态与范围，不需要第二个 server。`tools/list` 的说明含用途、视图、预算和副作用；资源和 bootstrap 的发现与取值受同样授权。
- [x] 同一事实从 raw 和 memory 读取，来源修订与根证据一致；auto 去重但保留视图类型，不把多次显示算成多个独立支持。
- [x] 并发的工具与资源读取共用字符、字节和 token 预算。更正后快照失效，索引重建后旧快照被拒；受控 Task 只见被委派的工具。

[本票验收报告](../evidences/M04-unified-read-memory.md)
