# 统一知识库与长期记忆

受管资料使用 .huhu/knowledge 下的 evidence、wiki（含 memories）、skill-drafts。目录和发布状态独立保存在 state，恢复状态不能覆盖页面。普通同名目录随用户笔记处理。Git 仅允许授权 Wiki，默认跳过记忆、证据和技能草稿。

适用范围包括原文、Wiki 与长期记忆的读写、授权和检索。2026-12-15 按 v0.0.6 复核。[v0.0.6 实现与验证](../../archive/changes/implemented/feature_2026-12-12-markdown-wiki-memory/evidence.md) · [早期方案](../../archive/changes/implemented/feature_2026-11-29-issue-18-knowledge-memory/evidence.md)

## 三层模型与统一读写

- **三层共存，统一入口**：原文（`raw`：笔记/档案/附件/受纳外部历史）、持续维护的已发布 `Wiki`、与结构化长期记忆（`memory`）统一经 `knowledge.*` 与 `memory.*` 能力提供服务。外部 Agent 按 `knowledge.describe` → `knowledge.search`（`raw` / `memory` / `wiki` / `auto`）→ `knowledge.read`（绑定修订与小节 URI）顺序在预算内读取，不直接扫描磁盘。 [知识能力](../../../../../plugins/notes/src/engine/knowledge/capabilities.ts) · [合同](../../../../../packages/contracts/src/knowledge-capabilities.ts) · [召回](../../../../../plugins/notes/src/engine/knowledge/recall.ts)
- **词法检索**。使用本地 FTS5。复用范围限于解析字段和词法索引，单个资料库共享 32 MiB 预算。命中缓存后仍须验证当前文件字节、内容哈希、调用方和用途。文本修改、撤权或遗忘后，即使查询词相同也要重新判定可见性。旧方案中的嵌入模型和向量扩展已经移除。[查询](../../../../../plugins/notes/src/engine/knowledge/search.ts) · [复用边界](../../../../../plugins/notes/src/engine/knowledge/lexical.ts) · [冷热计数](../../archive/changes/implemented/feature_2026-12-12-markdown-wiki-memory/evidences/09-lexical-reuse.md)
- **双时态与程序经验**：长期记忆区分事实有效时间与记录时间（`bitemporal.ts`）；Wiki 维护与 Skills 草案整理均走自动化统一计划的有界发生与模型预算，不在 Notes 插件内自建周期定时器。 [双时态](../../../../../plugins/notes/src/engine/knowledge/bitemporal.ts) · [Wiki 维护](../../../../../plugins/notes/src/engine/knowledge/maintenance.ts) · [Skills 草案](../../../../../plugins/notes/src/engine/knowledge/skill-drafts.ts)

## 治理、删除与授权底线

- **标签与受管属性**：标签仅由 YAML frontmatter 的 `tags` 字段生效（正文内联 `#tag` 不作标签解析）；受管知识/记忆元数据在前端只读属性面板展示，防止误改破坏修订与来源追踪。 [属性合同](../../../../../packages/contracts/src/knowledge-properties.ts) · [规范化](../../../../../plugins/notes/src/engine/knowledge/normalize-source.ts)
- **系统回收站与遗忘墓碑**：删除笔记/档案走操作系统回收站（`system-deletion.ts`），不保留自制垃圾桶。对受管记忆执行遗忘会写入持久墓碑（`tombstones.ts`）；即使用户从系统回收站把原文件还原回磁盘，墓碑仍继续拦截检索、Wiki 编译与导出，须走显式恢复流程解除。 [遗忘](../../../../../plugins/notes/src/engine/knowledge/forget.ts) · [墓碑](../../../../../plugins/notes/src/engine/knowledge/tombstones.ts) · [系统删除](../../../../../packages/contracts/src/system-deletion.ts)
- **来源授权与撤权**：外部主体按授权范围与配置代次读取原文、Wiki 与记忆；撤权后同主体及跨客户端（CLI / MCP）在同一修订边界立即拒读。并发文件观察写入须按最新快照条件重试，避免陈旧目录写覆盖（`catalog.ts`）。 [授权](../../../../../plugins/notes/src/engine/knowledge/access.ts) · [目录](../../../../../plugins/notes/src/engine/knowledge/catalog.ts) · [发布](../../../../../plugins/notes/src/engine/knowledge/publication.ts)

- **外部删除**。原生监听可能只报父目录，也可能漏掉紧邻的创建与删除。读取时发现已发布文件缺失，拒读旧版本并在可写库排队复核。先按身份排除改名，再核对原路径。批量删除要在同一轮处理失效链接，保留并发目录草稿。验证时分别等磁盘链接消失和新目录修订可读，确认保留页仍可检索。[目录扫描](../../../../../plugins/notes/src/engine/knowledge/documents.ts) · [目录更新](../../../../../plugins/notes/src/engine/wiki/store.ts) · [用例](../../archive/changes/implemented/feature_2026-12-12-markdown-wiki-memory/evidences/03-wiki-pages.md)

## 速记收集

「速记收集」是普通笔记的内置模板 `quick-note`。[renderTemplate](../../../../../plugins/notes/src/shared/templates.ts) 生成标题、「想法」「来源」「下一步」三节和一项未勾选的清单。全局 `Mod+Shift+N` 和命令面板打开已预选模板的新建笔记窗口。确认后通过 [notes.create](../../../../../plugins/notes/src/engine/index.ts) 保存，后续沿用普通笔记的编辑、索引与权限规则。

## 工作台入口与历史记录

顶栏的 Wiki 和记忆仅切换正文区。左侧文件树、文档标签和编辑器会话保留，选择文件、点击文档标签或使用「返回文档」即可回到文档。右侧汇总整理计划与审核队列。记忆含详情抽屉、审核、检索、来源、核心 L0、Skills、Agent 接入与遗忘报告。 [知识库模块](../../../../../plugins/notes/src/ui/NotesModule.tsx) · [Wiki](../../../../../plugins/notes/src/ui/KnowledgeWiki.tsx) · [记忆](../../../../../plugins/notes/src/ui/KnowledgeMemory.tsx)

[整理作业](../../../../../plugins/notes/src/ui/KnowledgeJobs.tsx) 直接显示进度、失败原因和重试操作。核心记忆与 Wiki 保留来源、证据及历史入口，列表不再铺陈内部编号或技术折叠面板。需要比对精确修订时打开相应详情。

[KnowledgeLifecycle](../../../../../plugins/notes/src/ui/KnowledgeLifecycle.tsx) 的 `TimeQueryField` 使用 `useWorkbenchTimeZone().zone` 解释查询输入。获知时间、事实有效期、被替代时间与[版本历史](../../../../../plugins/versioning/src/ui/VersioningModule.tsx)都用 `formatVaultInstant` 显示。版本历史从 `settings.get` 读取 `dateTime.zone`，刷新或读取失败时不以设备时区代替。

[冲突视图](../../../../../plugins/versioning/src/ui/conflicts/ConflictView.tsx) 用 `Disclosure` 展示共同祖先，展开与收起不改变冲突选择。OK 编辑器正文仍由 [Accordion](../../../../../packages/editor/src/vendor/open-knowledge/app/src/editor/components/Accordion.tsx) 和 [Callout](../../../../../packages/editor/src/vendor/open-knowledge/app/src/editor/components/Callout.tsx) 处理内容折叠。

## 历史验证范围

早期 Linux 候选覆盖 M0–M11、200 轮 F10、双机同名历史撤权和还原后墓碑拦截。v0.0.6 的检索与删除结论见上方复验。真实远程 HC 摄取和外部模型质量仍需独立环境与输入，不能从本地夹具推断。
