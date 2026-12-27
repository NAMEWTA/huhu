# 01 彻底清除旧 Knowledge/Wiki/Memory 并净化 `plugins/notes`

无前置任务。界面对应[走查记录](../prototype-review.md)中的 C3，确认后再实现可见变化。

保留编辑器 vendor/open-knowledge、知识库显示名、笔记和档案、普通标签与反链。只清旧知识业务和消费者，原 Vault 文件不操作。核对 boot、versioning、automations、CLI 与已打开笔记路由。

扩展已有定向入口 `pnpm exec vitest run plugins/notes/test/service.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-1彻底清除旧-knowledge--wiki--memory-模块并保持-pluginsnotes-原名纯净) · [spec.md](../spec.md#影响关系)
共享上下文：[plan.md](../plan.md) · 严格执行根 `AGENTS.md` 零兼容原则，一次清理干净，不留旧数据读取器或过渡开关。
交付：彻底删除 `plugins/notes` 及全仓中全部后期形成型 Knowledge / Wiki / Memory 实现（47 个 `engine/knowledge/` + 18 个 `engine/wiki/`（含 10 个 prompts 文件） + 29 个界面候选文件）、46 项旧能力、旧 5 步契约、自建 `model-transport.ts` 及跨插件特判；**保留 `plugins/notes` 原名「知识库」**，纯粹承担知识笔记编辑器与档案/文件资源功能。
边界：写入并清理 `plugins/notes/*`、`packages/contracts/src/knowledge*`、`packages/contracts/src/kinds/knowledge.ts`、`packages/kernel/src/{knowledge-*,model-transport}.ts`、`packages/vault/src/paths.ts`、`apps/engine/src/{boot,builtin-engine-registry,boot-package-hooks}.ts`、`plugins/automations/*`、`plugins/versioning/*` 及对应旧测试。
当前代码指针：
- 已有待删模块（观察于 `8a90cb28b`，2026-12-27）：
  - `plugins/notes/src/engine/knowledge/*`（47 文件）、`plugins/notes/src/engine/wiki/*`（18 文件，含 10 个 prompts 文件）、`plugins/notes/src/ui/{Knowledge*,WikiArticleView,RememberMemory,knowledge-*,wiki-presentation,use-memory-filter,useKnowledgeLocale,useMemoryEdit}.*`（按知识、Wiki、Memory 文件名匹配 29 个候选，删除前按引用核实）、`plugins/notes/huhu-plugin.json`（移除 `knowledge.*`/`memory.*`/`wiki.*` 与 `fileKinds: ["memory","wiki"]`，**保留 `title: "知识库"` 原名不变**）
  - `packages/contracts/src/{knowledge,knowledge-access,knowledge-capabilities,knowledge-job-model,knowledge-properties,knowledge-read,knowledge-skills}.ts`、`packages/contracts/src/kinds/knowledge.ts`
  - `packages/kernel/src/{knowledge-access,knowledge-binding,knowledge-path-aliases,knowledge-search-policy,model-transport}.ts`
  - `packages/vault/src/paths.ts`（移除 `isKnowledgeWikiPath`）
  - `apps/engine/src/builtin-engine-registry.ts`（移除 `knowledgeWriter`、`knowledgePackageSelection`、`prepareKnowledgeRestore`）
  - `plugins/automations/src/ui/{KnowledgeReceipt,page-knowledge-receipts,use-knowledge-receipt}.*` 与对应知识计划类型
  - `plugins/versioning/src/engine/` 中对 `knowledgeSyncPolicy` 的特判与 `test/knowledge-history-probe.test.ts`

## 逐项清点

当前 `plugins/notes/huhu-plugin.json` 声明 89 项能力。旧领域有 `knowledge.*` 22 项、`memory.*` 16 项、`wiki.*` 8 项，合计 46 项。其余 43 项包括档案 11、批注 5、目录创建 1、笔记 26，须连同调用点逐项保留。C0 对默认属性、附件与引用的调整另计增量。UI 候选按 `git ls-files plugins/notes/src/ui` 中含 knowledge、wiki、memory 的路径统计，忽略大小写。名称只用于定位，共用的笔记、资料库或编辑能力不能按目录批删。

## 实施要点
- 完整保留 `plugins/notes` 的普通 Markdown 笔记（`notes.*`）、档案（`archives.*`）、批注（`comments.*`）、目录创建（`folders.create`）、模板/速记收集、Tiptap 编辑器与文件树功能。
- 同步移除 `CapabilityContext`（`packages/kernel/src/capabilities/define.ts`）中旧的 `knowledge` / `currentKnowledge` / `bindResultVisibility` 字段。
- 同步清理 `apps/cli/examples/knowledge-context.mjs` 与其他旧知识测试文件，确保不遗留死文件或死导出。

## 验收
- [ ] 全仓检索 `knowledge.describe`、`knowledge.context.get`、`KnowledgeModel`、`KnowledgeCatalog`、`model-transport`、`isKnowledgeWikiPath`、`knowledgeSyncPolicy` 结果全部为 0。
- [ ] `plugins/notes/huhu-plugin.json` 保留 `title: "知识库"` 原名，仅包含 `notes.*`、`archives.*`、`comments.*`、`folders.create`，`fileKinds` 不再声明 `memory`/`wiki`；顶栏无旧 Wiki/记忆标签。
- [ ] 笔记、自动化与版本历史中受到删除影响的行为均有定向回归结果，替换范围不再引用旧符号。

## 验证入口
- 按[计划](../plan.md)选择改动直接影响的单文件测试，必要时由 Lead 在当前环境补对应 E2E。
