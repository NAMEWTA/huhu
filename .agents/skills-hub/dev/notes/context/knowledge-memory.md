# 统一知识库与长期记忆

适用：改 `plugins/notes/src/engine/knowledge/`、知识库 Wiki、长期记忆、证据摄取、混合检索、遗忘墓碑或知识授权。2026-12-02 按 main `ff0d8ec3` 核对（来源见[#18 归档](../../archive/changes/implemented/feature_2026-11-29-issue-18-knowledge-memory/evidence.md)）。

## 三层模型与统一读写

- **三层共存，统一入口**：原文（`raw`：笔记/档案/附件/受纳外部历史）、持续维护的已发布 `Wiki`、与结构化长期记忆（`memory`）统一经 `knowledge.*` 与 `memory.*` 能力提供服务。外部 Agent 按 `knowledge.describe` → `knowledge.search`（`raw` / `memory` / `wiki` / `auto`）→ `knowledge.read`（绑定修订与小节 URI）顺序在预算内读取，不直接扫描磁盘。 [知识能力](../../../../../plugins/notes/src/engine/knowledge/capabilities.ts) · [合同](../../../../../packages/contracts/src/knowledge-capabilities.ts) · [召回](../../../../../plugins/notes/src/engine/knowledge/recall.ts)
- **两层检索与降级**：FTS5 关键词与本地/外部模型嵌入混合召回，按根证据去重；嵌入空间切换或索引重建期间保留上一代可用索引，取消重建不破坏现有可读性。 [混合检索](../../../../../plugins/notes/src/engine/knowledge/search.ts) · [索引](../../../../../plugins/notes/src/engine/knowledge/search-index.ts)
- **双时态与程序经验**：长期记忆区分事实有效时间与记录时间（`bitemporal.ts`）；Wiki 维护与 Skills 草案整理均走自动化统一计划的有界发生与模型预算，不在 Notes 插件内自建周期定时器。 [双时态](../../../../../plugins/notes/src/engine/knowledge/bitemporal.ts) · [Wiki 维护](../../../../../plugins/notes/src/engine/knowledge/maintenance.ts) · [Skills 草案](../../../../../plugins/notes/src/engine/knowledge/skill-drafts.ts)

## 治理、删除与授权底线

- **标签与受管属性**：标签仅由 YAML frontmatter 的 `tags` 字段生效（正文内联 `#tag` 不作标签解析）；受管知识/记忆元数据在前端只读属性面板展示，防止误改破坏修订与来源追踪。 [属性合同](../../../../../packages/contracts/src/knowledge-properties.ts) · [规范化](../../../../../plugins/notes/src/engine/knowledge/normalize-source.ts)
- **系统回收站与遗忘墓碑**：删除笔记/档案走操作系统回收站（`system-deletion.ts`），不保留自制垃圾桶。对受管记忆执行遗忘会写入持久墓碑（`tombstones.ts`）；即使用户从系统回收站把原文件还原回磁盘，墓碑仍继续拦截检索、Wiki 编译与导出，须走显式恢复流程解除。 [遗忘](../../../../../plugins/notes/src/engine/knowledge/forget.ts) · [墓碑](../../../../../plugins/notes/src/engine/knowledge/tombstones.ts) · [系统删除](../../../../../packages/contracts/src/system-deletion.ts)
- **来源授权与撤权**：外部主体按授权范围与配置代次读取原文、Wiki 与记忆；撤权后同主体及跨客户端（CLI / MCP）在同一修订边界立即拒读。并发文件观察写入须按最新快照条件重试，避免陈旧目录写覆盖（`catalog.ts`）。 [授权](../../../../../plugins/notes/src/engine/knowledge/access.ts) · [目录](../../../../../plugins/notes/src/engine/knowledge/catalog.ts) · [发布](../../../../../plugins/notes/src/engine/knowledge/publication.ts)

## 工作台入口与验证边界

顶栏在 `全部资料 | Wiki | 记忆` 之间切换并保留左侧文件树与编辑器会话，右侧汇总整理计划与审核队列；记忆含详情抽屉、审核、检索、来源、核心 L0、Skills、Agent 接入与遗忘报告。 [知识库模块](../../../../../plugins/notes/src/ui/NotesModule.tsx) · [Wiki](../../../../../plugins/notes/src/ui/KnowledgeWiki.tsx) · [记忆](../../../../../plugins/notes/src/ui/KnowledgeMemory.tsx)

Linux 桌面与整合候选已覆盖 M0–M11、200 轮 F10 泄漏测试、双机同名历史撤权及系统回收站还原后墓碑拦截组合回归。三平台安装包内原生向量扩展、真实外部模型 raw/Wiki/auto 质量对照及真实远程 HC 历史摄取留待用户自测。
