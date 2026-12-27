# 01 彻底清除旧 Knowledge/Wiki/Memory 并净化 `plugins/notes`

规格：[spec.md](../spec.md#场景-1彻底清除旧知识模块并净化-pluginsnotes) · [spec.md](../spec.md#影响关系)
共享上下文：[plan.md](../plan.md) · 严格执行根 `AGENTS.md` 零兼容原则，一次清理干净，不留旧数据读取器或过渡开关。
交付：彻底删除 `plugins/notes` 及全仓中全部后期形成型 Knowledge / Wiki / Memory 实现（47 个 `engine/knowledge/` + 8 个 `engine/wiki/` + 28 个 UI 文件）、45+ 旧能力、旧 5 步契约、自建 `model-transport.ts` 及跨插件特判；**保留 `plugins/notes` 原名「知识库」**，纯粹承担知识笔记编辑器与档案/文件资源功能。
直接依赖：无（开工前先按最新 `HEAD` 用 `git grep` 复核全仓所有残留引用）
边界：写入并清理 `plugins/notes/*`、`packages/contracts/src/knowledge*`、`packages/contracts/src/kinds/knowledge.ts`、`packages/kernel/src/{knowledge-*,model-transport}.ts`、`packages/vault/src/paths.ts`、`apps/engine/src/{boot,builtin-engine-registry,boot-package-hooks}.ts`、`plugins/automations/*`、`plugins/versioning/*` 及对应旧测试。
当前代码指针：
- 已有待删模块（观察于 `ea1aabcba`，2026-12-27）：
  - `plugins/notes/src/engine/knowledge/*`（47 文件）、`plugins/notes/src/engine/wiki/*`（8 文件）、`plugins/notes/src/ui/{Knowledge*,WikiArticleView,RememberMemory,knowledge-*,wiki-presentation,use-memory-filter,useKnowledgeLocale,useMemoryEdit}.*`（28 文件）、`plugins/notes/huhu-plugin.json`（移除 `knowledge.*`/`memory.*`/`wiki.*` 与 `fileKinds: ["memory","wiki"]`，**保留 `title: "知识库"` 原名不变**）
  - `packages/contracts/src/{knowledge,knowledge-access,knowledge-capabilities,knowledge-job-model,knowledge-properties,knowledge-read,knowledge-skills}.ts`、`packages/contracts/src/kinds/knowledge.ts`
  - `packages/kernel/src/{knowledge-access,knowledge-binding,knowledge-path-aliases,knowledge-search-policy,model-transport}.ts`
  - `packages/vault/src/paths.ts`（移除 `isKnowledgeWikiPath`）
  - `apps/engine/src/builtin-engine-registry.ts`（移除 `knowledgeWriter`、`knowledgePackageSelection`、`prepareKnowledgeRestore`）
  - `plugins/automations/src/ui/{KnowledgeReceipt,page-knowledge-receipts,use-knowledge-receipt}.*` 与对应知识计划类型
  - `plugins/versioning/src/engine/` 中对 `knowledgeSyncPolicy` 的特判与 `test/knowledge-history-probe.test.ts`

## 实施要点
- 完整保留 `plugins/notes` 的普通 Markdown 笔记（`notes.*`）、档案（`archives.*`）、批注（`comments.*`）、目录创建（`folders.create`）、模板/速记收集、Tiptap 编辑器与文件树功能。
- 同步移除 `CapabilityContext`（`packages/kernel/src/capabilities/define.ts`）中旧的 `knowledge` / `currentKnowledge` / `bindResultVisibility` 字段。
- 同步清理 `apps/cli/examples/knowledge-context.mjs` 与其他旧知识测试文件，确保不遗留死文件或死导出。

## 验收
- [ ] 全仓检索 `knowledge.describe`、`knowledge.context.get`、`KnowledgeModel`、`KnowledgeCatalog`、`model-transport`、`isKnowledgeWikiPath`、`knowledgeSyncPolicy` 结果全部为 0。
- [ ] `plugins/notes/huhu-plugin.json` 保留 `title: "知识库"` 原名，仅包含 `notes.*`、`archives.*`、`comments.*`、`folders.create`，`fileKinds` 不再声明 `memory`/`wiki`；顶栏无旧 Wiki/记忆标签。
- [ ] `plugins/notes` 剩余单测、`plugins/automations` 单测、`plugins/versioning` 单测与全仓 `pnpm typecheck` 全部通过。

## 验证入口
- 逐文件运行受影响单测：`pnpm exec vitest run plugins/notes/test/...`、`plugins/automations/test/...`、`plugins/versioning/test/...`；Lead 串行核对 `pnpm typecheck` 与 `pnpm knip`。
