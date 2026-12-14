# M4 统一读与手动记忆验收

未验证。2026-11-30 按 Issue 新正文重排后的票据，尚未实施。实施后在此记录候选版本、输入、实际结果与未运行项。[实施票](../tasks/M04-unified-read-memory.md)

## 实施记录

状态 — 实施完成，待 Lead 验收。

- 实现提交 — `ecaff595bf37aed3f42caa2c962e8a42daa7a13f`。U03 整合修复提交 — `6a47231fc29477edd2e4bed9418af8293a578c57`，夹具改用 `SystemDeletion`，Wiki 正文 CAS 与受管属性只读分别验证。
- Notes 注册统一读取、手动记忆、候选审核、更正和初步遗忘。原文使用 Vault FTS；命中携带版本、受控引用与根证据。`auto` 合并同根命中。显式写入用发布器保存真实 Markdown、准入状态和授权记录；外部保存按委派身份处理。更正使旧快照失效，遗忘同步阻断目标条目，派生传播与物理清理留 M8。
- CLI、MCP 与工作台共用 Dispatcher。描述符标题及说明贯通 discovery；MCP 工具、资源、提示复用同一读取端口，同一主体窗口共享字符、字节和保守 token 预算。分页游标绑定主体、版本和策略；受控 Task 继续使用既有 tools-only 门径。当前 Wiki 仍返回明确缺发布状态，Wiki 内容入口留 M9a。
- 知识库使用已确认原型中的“全部资料／记忆”布局，复用 U01 `DataTable`、`Dialog` 和 U02 `CalendarDateField`。记忆详情可回读证据，候选可接纳、修改后接纳或拒绝，更正遇到冲突可读新版本并保留草稿。全局搜索为原文、Wiki 和记忆提供类型分组。复用 Vault FTS、Notes 身份和确定性发布。威胁模式参考固定 Hermes 实现。[复用台账](../../../../../../../../docs/upstream/ledger.md)

所有命令持 `/home/wta/projects/huhu/temp/dev/verify.lock` 串行运行，原始日志在主检出 `temp/dev/2026-11-29-issue-18-knowledge-memory/M04-unified-read-memory/`。

- `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-recall.engine.test.ts` — 2 通过。覆盖真实 Engine 原文检索、Markdown、精确引用、同根合并、候选拒绝、修订冲突、快照与遗忘，以及真实 MCP HTTP 下工具、资源、提示的并发预算和撤权。
- `volta run --node 24.22.1 pnpm --filter <包名> run typecheck` — `@huhu/contracts`、`@huhu/kernel`、`@huhu/engine`、`@huhu/workbench`、`@huhu/plugin-notes` 通过。
- Lead 运行 [unified-recall.spec.ts](../../../../../../../../tests/e2e/knowledge/unified-recall.spec.ts) 的 `M04 CLI 与真实 MCP SDK 共用记忆修订和原文证据` 与 `M04 知识库保存记忆并在审核队列拒绝候选`。真实 CLI、SDK 及 Electron UI 签收待执行。Windows/macOS、release、真实 SSH/密钥和远程 HC 未验证（用户自测）。

整合复验保留既有“笔记”搜索分组，新加 Wiki 和记忆分组。`529246e6b2ba75200cffc371d3558ea7da84bbb6` 补验重建词法索引后旧快照失效。U03 夹具验证提交 `6a47231fc29477edd2e4bed9418af8293a578c57` 与 `6eb4bd00`，`knowledge-catalog.test.ts` 4 通过，`knowledge-publication.test.ts` 7 通过，`knowledge-authorization.engine.test.ts` 1 通过。`@huhu/plugin-notes` 通过包级类型检查。

## 独立审查补充

- 修复随 `03dcd98c837e4e7bfba6b597b5f200fd8bbfe30f` 提交。对账失败时，检索、命中与上下文将新鲜度标为 `unknown`，覆盖标为 `partial`，并清空确定的处理上限。Wiki 严格读取与自动检索也检查这一状态。游标随对账状态改变而失效。
- `knowledge.read.section` 在分页和预算计算前定位 Markdown 标题小节，包含其子节，并跳过围栏和缩进代码。有效的小节游标只能继续同一小节。找不到标题时返回 `NOT_FOUND`。
- 持锁执行 `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-recall.engine.test.ts`，4 例通过。新增用例模拟对账失败状态，并通过真实 Engine 读取跨页小节，检查代码围栏、相邻小节、缺失小节及跨小节游标。Notes 包级类型检查通过。日志见主检出 `temp/dev/2026-11-29-issue-18-knowledge-memory/M09a-first-wiki/` 的 `review-m4.log` 与 `notes.typecheck.log`。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：全量 Vitest（`c12-vitest.log` + `safe.engine.test.ts` 修复后 2783/2783 通过）、`tests/e2e/knowledge/unified-recall.spec.ts`（`c2-e2e-knowledge-4.log`）、`tests/e2e/workflows/acceptance.spec.ts`（`c3-e2e-rest.log`）与 `tests/e2e/knowledge/knowledge-combined.spec.ts`（`c12-e2e-combined.log`）均通过。真实外部模型与 Windows/macOS 为未验证（用户自测）。
