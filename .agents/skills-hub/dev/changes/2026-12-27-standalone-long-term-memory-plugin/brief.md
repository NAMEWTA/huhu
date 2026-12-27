# 需求简报：全新独立长期记忆插件（`plugins/memory`）与旧知识/Wiki/记忆彻底清除（C3）

## 用户目标

将长期记忆与 Wiki 从旧的「知识库（`plugins/notes`）」插件中彻底剥离并清除全部历史实现，构建一个全新、独立、面向所有外部 AI CLI Harness 的 **「长期记忆（`plugins/memory`）」外置插件**：
1. **彻底清净旧实现**：把当前混在 `plugins/notes`、`packages/contracts`、`packages/kernel`、`packages/vault`、`apps/engine`、`plugins/automations`、`plugins/versioning` 里的全部后期形成型 Knowledge / Wiki / Memory 代码（47 个 `engine/knowledge/` + 8 个 `engine/wiki/` + 28 个 `ui/Knowledge*|Wiki*|Memory*` 文件）、5 步读取协议、旧 `KnowledgeModel` 与 `model-transport.ts` 删干净；**`plugins/notes` 保留原名「知识库」**，纯粹作为知识笔记编辑器与文件/档案资源中心。
2. **深度吸收 Alma 长期记忆形成与巩固机制**：按 Alma 经实战打磨的七层正交思路、自动提取与两阶段去重、时间锚点防漂移、无向量优雅降级与生物睡眠式三层巩固，构建高可靠、零静默失忆的长期记忆系统，并在此之上自然产出人类可读的 Wiki 主题页、人物档案与每日笔记。
3. **严格遵守模块边界**：长期记忆中所有需要 AI 的环节（提取、写入判重、删除审核、临时清理、Query Rewrite、睡眠集群综合与 Wiki 蒸馏）全部通过 **C1 `homecli.ai`** 调用，插件内零独立 LLM HTTP 客户端。
4. **外置供全生态 AI CLI Harness 使用**：通过 **C2 `huhu memory` CLI**（主入口）、右轨 **Agent Surface MCP** 与 **`huhu skills get huhu-memory`**，让 Claude Code、Codex、Pi、AGY、OpenCode 等任意 AI CLI Harness 都能以极低上下文税完成语义/词法双层搜索、原文 grep、记忆写入与人物/Wiki 查询。

## 来源与已有决定

| 来源 | 版本 / 时间 | 相关事实或用户决定 |
| --- | --- | --- |
| 用户 2026-12-27 需求 | 2026-12-27 | 要求把 Wiki 和记忆从旧“知识”插件完全独立成全新「长期记忆模块」，把旧实现删干净；深入研究 Alma 形成长期记忆和记录的方式；做成外置长期记忆插件，供所有 AI CLI Harness 以 CLI 模式 search；所有 AI 调用通过 HomeCLI；零历史兼容。 |
| 学习档案 `alma-long-term-memory` | `D:\Document\code\.agents\skills-hub\learning\learning-tutor\alma-long-term-memory\000001-2026-12-26-背景.md` | 完整拆解 Alma 七层记忆、SQLite Schema、两阶段去重、三层生物睡眠巩固、Cauchy-Schwarz 剪枝、无向量 `words.go`、`memory-chronology` 时间契约、`turnContext` 缓存保护及 14 个真实生产故障（PM-024 至 PM-549）。 |
| Alma 参考源码 | `D:\Document\code\alma` (`main` @ `df7b74cbd`) | `server-go/internal/memories/{memories,retrieve,extract,search,writes,sleep,words,extracthealth,project,embed_cache,g404_rewriterest}.go`、`electron/memory-chronology.ts`、`electron/dailyNotes.ts`、`electron/skills/bundled/memory-management/SKILL.md`。 |
| Huhu 规范 | `AGENTS.md` + `dev-huhu-mode` | 零兼容直接替换；全部清理在同一 Change 完成；使用 Node 24 原生 `node:sqlite`（避免原生 C++ 扩展 ABI 噩梦）；业务定时统一交 `plugins/automations`。 |

正式行为规格：[spec.md](spec.md) · 架构设计：[design.md](design.md) · 实施计划：[plan.md](plan.md)

## 当前事实（观察于 `integrate/workbench-completion-20261226` @ `ea1aabcba`，2026-12-27）

- `plugins/notes/huhu-plugin.json`（标题「知识库」）同时承载普通笔记/档案（`notes.*`、`archives.*`、`comments.*`、`folders.create`）与 45+ 个旧知识/Wiki/记忆能力（`knowledge.*`、`memory.*`、`wiki.*`、`fileKinds: ["memory","wiki"]`），后端代码横跨 `plugins/notes/src/engine/knowledge/`（~40 文件）与 `src/engine/wiki/`，前端嵌入在 `NotesModule.tsx` 顶栏切换 `KnowledgeWiki.tsx`、`KnowledgeMemory.tsx`、`KnowledgeJobs.tsx`、`KnowledgeLifecycle.tsx`。
- 跨包强耦合旧知识设施：
  - `packages/contracts/src/{knowledge,knowledge-access,knowledge-capabilities,knowledge-job-model,knowledge-properties,knowledge-read,knowledge-skills}.ts`、`kinds/knowledge.ts`；
  - `packages/kernel/src/{knowledge-access,knowledge-binding,knowledge-path-aliases,knowledge-search-policy,model-transport}.ts`；
  - `packages/vault/src/paths.ts`（`isKnowledgeWikiPath`）；
  - `apps/engine/src/builtin-engine-registry.ts`（`knowledgeWriter`、`knowledgePackageSelection`、`prepareKnowledgeRestore`）；
  - `plugins/automations/src/ui/{KnowledgeReceipt,page-knowledge-receipts,use-knowledge-receipt}.*`；
  - `plugins/versioning/src/engine/` 中的 `knowledgeSyncPolicy` 特判。
- 旧知识模块依赖自建 HTTP 客户端 `plugins/notes/src/engine/knowledge/model.ts`（`postModelJson`）且缺少 Alma 的会话提取、两阶段去重、生物睡眠巩固与 CLI 外置优先体验。

## 范围与非目标

- **在范围内**：
  1. 彻底删除 `plugins/notes` 及全仓所有后期形成型 Knowledge / Wiki / Memory 代码、契约、内核门禁、自建 `model-transport.ts`、UI 标签页与测试；**`plugins/notes` 保持原名「知识库」**，继续保留普通 Markdown 笔记、编辑器、档案、文件资源、目录、批注与模板。
  2. 新建独立内置插件 `plugins/memory`（`@huhu/plugin-memory`，id `"memory"`，标题「长期记忆」，`defaultEnabled: true`）。
  3. 落地分层存储（`<vault>/.huhu/memory/{USER.md,MEMORY.md,daily/,people/,wiki/,memory.db}`，且 `.huhu/memory/` 直接作为 `homecli.ai` 旁路调用的沙箱工作目录；`memory.db` 使用 `node:sqlite STRICT` + 扁平 `Float32Array` 内存向量缓存 + FTS5 + 参考 Alma 设计的三档 Embedding 策略：内置本地 `q8` Worker（权重跨 Vault 全局缓存于 `<userData>/memory/models/`）/ 可选远程 `/embeddings` / 无向量 `words-rank` 优雅降级；设置页支持配置与 HomeCLI 统一的默认 AI CLI）。
  4. 落地 Alma 级长期记忆形成管线（采集源：HomeCLI 会话记录 / Tasks 交付 / Vault 笔记 / CLI `ingest`；经 C1 `homecli.ai` 提取、语种锁定、两阶段去重、时间锚点、主权隔离、故障健康与零静默失忆游标）。
  5. 落地经 `plugins/automations` 调度的每日三层生物睡眠巩固 + 主题 Wiki 蒸馏 + 30 天软归档回滚。
  6. 落地外置 CLI-First 完整命令集（`huhu memory ...`）、右轨 Agent Surface 工具、`huhu skills get huhu-memory` 指南及全新独立「长期记忆」工作台 UI。
- **不在范围内**：
  - 不在 `plugins/memory` 内自建 OpenAI/Anthropic 聊天 LLM HTTP 客户端（全部 AI 推理经 C1 `homecli.ai` 严格走 AI CLI / `herdr-core`）。
  - 不引入破坏 Electron `npmRebuild: false` 的原生 C++ `sqlite-vec` 扩展（向量检索采用 SQLite BLOB + 内存扁平 `Float32Array` 精确余弦扫描；本地 Embedding 严格隔离在独立 Worker 线程并具备低内存熔断与 3 分钟空闲卸载）。
  - 不实现屏幕实时 OCR 录屏视觉记忆（Alma L5，留待未来独立评估）。

## 成功条件

- `plugins/notes` 中旧知识/Wiki/记忆代码与全仓 `knowledge.*`/`model-transport.ts` 残留清零，普通笔记与档案功能 100% 正常。
- Claude Code / Codex / Pi / AGY 等任意外部 AI CLI Harness 可通过 `huhu memory search`、`huhu memory grep`、`huhu memory context`、`huhu memory add`、`huhu memory people`、`huhu memory wiki` 完成记忆全流程使用，无论是否配置 Embedding 模型都能准确召回。
- 对话/记录提取、两阶段去重、每日生物睡眠巩固与 Wiki 蒸馏全部通过 `homecli.ai` 驱动，且严格满足零静默失忆（失败不推进游标）与原子替换（写新全成功才归档旧）不变量。

## 已确认决策（2026-12-27 用户拍板）

1. **`plugins/notes` 保留原名「知识库」与全部笔记/编辑器/档案/文件资源**，仅清空并彻底移除其中全部后期形成型的 `knowledge` / `wiki` / `memory` 模块，独立形成 `plugins/memory`。
2. **Embedding 参考 Alma 架构设计**：完整支持「内置本地 `q8` Worker（零 API 成本，LRU=2 + 3 分钟空闲卸载 + 低内存熔断 + 代理透传） + 可选远程 `/embeddings`（OpenAI 兼容 / Gemini / Ollama，不盲猜网关模型名） + 无向量 `words-rank` + FTS5 优雅降级与后台 `fillVectors` 自动回填」。
3. **所有 AI 推理（提取/去重/睡眠综合/Wiki 蒸馏/Query Rewrite）严格通过 C1 `homecli.ai` 走 AI CLI / `herdr-core`**，启用 `plugins/memory` 后可在「设置 → 长期记忆」中指定本插件默认使用的 AI CLI（与 HomeCLI 保持统一选项，未指定则继承 HomeCLI 默认配置），执行工作目录（`cwd`）统一锁定为本插件的 Vault 持久化目录 `<vault>/.huhu/memory/`。
4. **清晰持久化边界**：每插件数据统一位于 `<vault>/.huhu/<plugin-id>/`（长期记忆即 `.huhu/memory/`），派生索引缓存位于 `<vault>/.huhu/cache/memory/`，跨 Vault 复用的本地 `q8` Embedding 模型权重缓存在全局 `<userData>/memory/models/`。
