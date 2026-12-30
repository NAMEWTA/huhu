# 11 收回 Versioning、MCP 与 Tools 前端至 `packages/ui`

- **规格**：[spec.md](../spec.md) S1、S2、S3、S4、S6、S8、S9（AC01、AC02、AC03、AC04、AC05、AC07、AC09、AC11、AC15、AC16）；[decisions.md](../decisions.md) D01、D08、D10、D13、D17
- **交付**：将 `plugins/versioning/src/ui/`（37 TS/TSX [6,367 LF]、3 CSS [473 LF]、4 测试）、`plugins/mcp/src/ui/`（12 TS/TSX [3,250 LF]、1 CSS [201 LF]、5 测试）与 `plugins/tools/src/ui/`（7 TS/TSX [855 LF]、1 CSS [77 LF]、1 测试）完整收回至 `packages/ui/src/features/{versioning,mcp,tools}/`、`packages/client-runtime/{src,test}/domains/{versioning,mcp,tools}/`、`packages/ui/test/features/{versioning,mcp,tools}/` 与 `tests/integration/{versioning,mcp,tools}/`；消费票 05 交付的 `surfaces/pierre/` 与真实纯模型导出；拆解 **2 个**超限 MCP 文件；改接 `versioning/test/remote-auth.engine.test.ts` 与拆分 `mcp/test/mcp-sources-panel.test.ts`；同步 `git-credentials-package.spec.ts`；Lead 串行登记真实 `./domains/{versioning,mcp,tools}` 导出。
- **直接依赖**：
  - [05](05-editor-decycle-and-shared-pierre-surfaces.md)：`packages/ui/src/surfaces/pierre/` 与已登记导出的 `@huhu/client-runtime/domains/versioning/{review-diff-model,commit-graph-model}`（本票不重复改写票 05 的 2 个模型文件及其配套测试）
- **边界**：
  - 唯一写入范围：`packages/ui/src/features/{versioning,mcp,tools}/**`、`packages/client-runtime/{src,test}/domains/{versioning,mcp,tools}/**`（排除票 05 已交付的 `review-diff-model*`/`commit-graph-model*`）、`packages/ui/test/features/{versioning,mcp,tools}/**`、`tests/integration/{versioning,mcp,tools}/**`、原 `plugins/{versioning,mcp,tools}/test/**`（改接 `versioning/remote-auth.engine.test.ts`、拆分 `mcp/mcp-sources-panel.test.ts`，迁出全部 UI 测试后清理原旧副本）、`tests/e2e/workflows/git-credentials-package.spec.ts`；**Lead 串行依赖锁**（解决 R3 B2）：`@pierre/trees` 已存在于 `packages/ui/package.json`，Lead 串行向 `packages/client-runtime/package.json` 登记 `./domains/{versioning,mcp,tools}` 导出；阶段验证消费 `@huhu/plugin-{versioning,mcp,tools}/{shared,manifest}` 使用独立阶段目标解析环境（严禁造 `ui → 旧插件` 环）。
  - **在途代理记账边界**：收回已交付的 `Tools` 界面（来自 `2026-12-28-accounting-firm-books` 票 09），保持无跨插件调用、`exposable: false`（不伪造 CLI/MCP/HTTP 开放），不用未落地未来账套原型充当业务数据。全部文件 `<= 450/500/400 LF`。
- **当前代码指针**（观察于 `baee3560`，含 **2** 个超限文件 + **1** 客户端测试 + **1** 混合测试）：
  - MCP 超限 2 件：`McpSourcesPanel.tsx (835)`、`ToolPolicyCatalog.tsx (696)`
  - Versioning 源码：`versioning/useFileHistory.tsx:3,31` 与 `versioning/useGitPage.tsx:1,53`（调用 `useNarrowNavigation`）、`versioning/versioning-location.ts:1`（原带 UI 的 `CommitGraphSelection` 类型，须剥离后进 runtime）、`GitPage.tsx`、`SyncPage.tsx`、`VaultCommitGraph.tsx`、`conflicts/*`、`sync/*`
  - 后端/混合测试与 E2E：`plugins/versioning/test/remote-auth.engine.test.ts:14`（引旧 client 与 `CapabilityError`）、`plugins/mcp/test/mcp-sources-panel.test.ts:6–9,441`（混合诊断截断测试）、`tests/e2e/workflows/git-credentials-package.spec.ts:7`

## 实施要点

1. **纯逻辑下沉至 `packages/client-runtime/{src,test}/domains/{versioning,mcp,tools}/`**：
   - `approved-unstage`、`git-commit-approval`、`sync-view`、剥离 UI 类型的 `versioning-location`（消费票 05 纯选择类型）、工具开放与主体授权四维投影、工具凭据回执迁为无 React/DOM 纯模块并配纯 Node 测试。
2. **Versioning 消费 `surfaces/pierre/` 与清零断点泄漏**：
   - 接入票 05 的 `surfaces/pierre/`（`ReviewDiff`/`CommitGraph`/`CommitGraphTable`/`ChangeFileTree`），消费票 03 生成主题中的 `diff-*` 变量；
   - 清除 `useFileHistory.tsx` 与 `useGitPage.tsx` 中的 `useNarrowNavigation` 调用，改由 `InspectorHost`/`MasterDetailPane`/`RoutePreset` 决策；路径/分支/哈希/命令全用 `<PathText dir="ltr">`/`<MiddleTruncate>`。
3. **2 件超限 MCP 拆解、后端/混合测试重构与 E2E 同步（解决 R2 RB04/RM05）**：
   - 拆解 `McpSourcesPanel.tsx`（835 LF）与 `ToolPolicyCatalog.tsx`（696 LF）至 `<= 450 LF`，严守四维状态分离；收回 `Tools` 模块并保持 `exposable: false`；5 原 CSS 收敛为纯结构 `.layout.css`，原生 `title=` 迁 `SharedTooltip`，空值统一 `<EmptyDash />`；
   - 将 `plugins/versioning/test/remote-auth.engine.test.ts` 改接票 01 的 `@huhu/client-runtime/engine-client` 与 `fake-transport`（保持真实 boot 与授权失败路径）；拆分 `plugins/mcp/test/mcp-sources-panel.test.ts`（保留诊断截断断言，跨包场景入 `tests/integration/mcp/`）；迁入其余全部 4 + 5 + 1 UI 测试并清理原已迁出旧副本；同步 `tests/e2e/workflows/git-credentials-package.spec.ts` 的 `EngineClient` 来源。

## 验收

- [ ] `packages/ui/src/features/{versioning,mcp,tools}/**` 与 `packages/client-runtime/src/domains/{versioning,mcp,tools}/**` 通过阶段 `oxlint`、`check-import-graph.mjs <本票目标路径>`（零直引 `@pierre/trees`、零跨特性导入、零引 `engine`，且在独立阶段解析环境下验净 `@huhu/plugin-{versioning,mcp,tools}/{shared,manifest}`）与 `check-css-governance.mjs <本票目标路径>`（0 错误）。
- [ ] 迁入的 4 Versioning + 5 MCP + 1 Tools 测试、纯 Node 域测试、**改接后的 `plugins/versioning/test/remote-auth.engine.test.ts`** 与拆分后的 `plugins/mcp/test/mcp-sources-panel.test.ts` 及 `tests/integration/mcp/` 跨包集成测试全绿。
- [ ] 2 个超限文件均已拆解，全部新文件 `<= 450/500/400 LF`。
