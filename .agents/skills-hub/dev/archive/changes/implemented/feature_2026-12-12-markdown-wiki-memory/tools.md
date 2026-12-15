# 现有检索工具与目标变化

核对基线同[现状审查](review.md)。此处先列当前接口，末节列计划差异。使用 [Notes 注册入口](../../../../../../../plugins/notes/src/engine/index.ts)、[能力契约](../../../../../../../packages/contracts/src/knowledge-capabilities.ts)、[读取契约](../../../../../../../packages/contracts/src/knowledge-read.ts)及[外部目录测试](../../../../../../../plugins/notes/test/domain-exposure.engine.test.ts)交叉核对。

## 只读接入怎么选

| 想要的结果 | 需要开放的工具 |
| --- | --- |
| 按正文找到原笔记再打开 | `vault.search` → `notes.read`。已知笔记路径可直接读。 |
| 搜索结论再核对证据 | `knowledge.search` → `knowledge.read`。需要先发现集合与覆盖时增加 `knowledge.describe`。 |
| 浏览已发布 Wiki 目录和页面 | `wiki.pages` → `knowledge.read`。只查某个视图仍需限定实际资源与用途。 |
| 每轮复用获准的核心上下文 | `knowledge.context.get` → `knowledge.context.check`。如需展开，再开放搜索、读取。 |
| 查会话历史及事件前后文 | `knowledge.sessions.search` → `knowledge.sessions.read`。独立检查来源的留存和用途。 |

上述组合均不需要 `knowledge.cite`。只给工具读权限时，宿主仍会执行预算记账。在可写库中，[KnowledgeRecall.budget](../../../../../../../plugins/notes/src/engine/knowledge/recall.ts) 可持久化每个主体的用量，在只读库中保存在内存。记账不会把某条记忆标成被引用。

## 外部到底能用哪些

按 `knowledge.*`、`memory.*`、`wiki.*` 统计，当前 Notes 注册 **48 项，23 项可对外开放，25 项限桌面，默认对外开放 0 项**。其中 `knowledge.*` 可开放 11/24，`memory.*` 可开放 7/16，`wiki.*` 可开放 5/8。合计可开放 18 项读、5 项写。普通文件能力、其他插件与接入的第三方 MCP 另计。下表标记了全部写操作。

[插件清单](../../../../../../../plugins/notes/huhu-plugin.json)只列其中 47 项，[wiki.activity](../../../../../../../plugins/notes/src/engine/wiki/capabilities.ts) 在代码注册，限桌面。核数可在仓库根运行 `rg -o --no-filename 'name: "(knowledge|memory|wiki)\.[a-zA-Z.]+"' plugins/notes/src/engine | sort -u | wc -l`，再核对上述测试的 `exposable` 名单和实际发现结果。

| 可开放的能力 | 输入、返回和限制 |
| --- | --- |
| [knowledge.describe](../../../../../../../plugins/notes/src/engine/knowledge/capabilities.ts) | 可传 `scope, budget`。返回可见集合、视图、覆盖、文本格式、索引、模型配置状态和读取顺序。 |
| `knowledge.search`、`knowledge.read` | 前者按问题取命中与引用，后者按引用取正文、原句或小节。相同能力包含多种资料类型，开放工具不会自动限定为只查 Wiki。 |
| `knowledge.context.get`、`knowledge.context.check` | 按范围、用途和预算取核心条目、`snapshotId`、到期时间与代次。复用前传 `snapshotId`，建议同时传 `policyEpoch, deletionEpoch`。失效时清理派生摘要并重新取。 |
| [knowledge.sources.list](../../../../../../../plugins/notes/src/engine/knowledge/ingestion-capabilities.ts) | 按范围或路径分页列出来源、覆盖、授权用途和进度，不返回全文。 |
| `knowledge.sessions.search`、`knowledge.sessions.read` | 搜索可传 `query, sourceId, sessionId, scope, cursor, limit, budget`。回读以 `sourceId` 和可选 `sessionId, anchorEventId, limit, cursor, budget` 取窗口。保留状态、前后游标和第三方资料标记。 |
| [wiki.status、wiki.pages、wiki.lint、wiki.history、wiki.diff](../../../../../../../plugins/notes/src/engine/wiki/capabilities.ts) | 查看构建、目录、诊断、页面历史或两版差异。目录可按来源筛选，正文走 `knowledge.read`。 |
| `memory.timeline` | 传记忆 `ref`，返回获准的版本、状态、有效时间和获知时间。 |
| [memory.skills.list、memory.skills.read](../../../../../../../plugins/notes/src/engine/knowledge/skill-capabilities.ts)、`memory.skills.export` | 发现与读取获准技能。导出为单独开放的高风险读，另查版本、哈希与导出许可。 |
| `knowledge.index.status` | 在允许用于模型处理的语料中核对索引进度、向量空间和降级状态。不能代表 Wiki 正文已完整建立全文索引。重建向量限桌面。 |
| `knowledge.cite` | **写**。传本主体有效的 `queryId` 或 `snapshotId`，以及确实用到的 `refs`。只接受该次返回的引用。仅当有当前活跃记忆需要登记时写去重的使用记录。不能用来读取原句。 |
| `memory.remember`、`memory.propose` | **写**。主要输入为 `statement, type, scope, sourceRefs`。明确保存按受委派身份写活跃记忆，不能自设已确认、锁定或核心。提案进入待审。带 `sourceSelection` 的选文保存只允许桌面。 |
| `knowledge.sources.ingest`、`memory.skills.propose` | **写**。对已登记来源和预期修订执行摄取，或提交待审技能草案。都不能批准自身。 |

限桌面的 25 项按职责列在下表。受邀 Web 工作台同样不能执行桌面专属操作。

| 职责 | 能力 |
| --- | --- |
| [授权与恢复](../../../../../../../plugins/notes/src/engine/knowledge/access.ts)、[来源](../../../../../../../plugins/notes/src/engine/knowledge/ingestion-capabilities.ts)、[模型](../../../../../../../plugins/notes/src/engine/knowledge/model-settings.ts) | `knowledge.policy.read/update`、`knowledge.restore.status/approve`、`knowledge.sources.configure`、`knowledge.model.read/configure` |
| [任务](../../../../../../../plugins/notes/src/engine/knowledge/jobs.ts)和构建 | `knowledge.jobs.plan/list/read/run/cancel`、`knowledge.index.rebuild`、`wiki.compile/restore/activity` |
| 记忆与技能治理 | `memory.review`、`memory.correct`、`memory.core.remove`、`memory.forget`、`memory.cleanup.list/read/retry`、`memory.skills.update/review` |

### 普通文件检索另有入口

| 能力 | 当前用途 |
| --- | --- |
| [vault.search](../../../../../../../packages/kernel/src/capabilities/vault.ts) | `query` 必填，可选 `kind` 和 `limit`，默认 50，范围 1–200。返回 `indexing` 和含路径、类型、可选 ID、标题、分数、档案标记的 `hits`。没有知识引用和摘要。 |
| [notes.list、notes.read、notes.tags、notes.folders、notes.backlinks](../../../../../../../plugins/notes/src/engine/index.ts) | `notes.list` 可传 `filter` 为 `all/favorites/daily` 或 `{tag}`，没有正文查询参数。按路径读正文和文件版本、查反链，标签和目录可单列。无 `notes.search`。 |
| [archives.list、archives.read](../../../../../../../plugins/notes/src/engine/archives/capabilities.ts) | 可传 `type, query` 列出档案，按 `path` 读详情。 |
| `vault.indexEntries`、`vault.list`、`vault.readFile`、`vault.readRange`、`vault.readBinary` | 枚举路径或读取获准文件。各项需独立开放。受管资料仍经资源守卫。 |
| `vault.reindex`、`vault.clearIndex`、`vault.reindexCancel` | 通用全文索引管理，可单独开放的高风险管理操作。外部调用另验索引代次与意图键。可从获准的 `vault.info({includeVersions:true})` 取得 `indexGeneration`。清全文索引保留路径树、元数据与反链。 |

## 怎样发现和调用

[Dispatcher](../../../../../../../packages/kernel/src/dispatcher.ts) 负责发现和调用复核。每库使用[开放策略](../../../../../../../packages/kernel/src/exposure.ts)，Notes 启用、工具允许开放、用户已选择均需满足。CLI 独立于 MCP 服务开关。工具已列出也不代表能看任意资料。

受管资料另经 [KnowledgeAccessGate](../../../../../../../packages/kernel/src/knowledge-access.ts) 和 [Notes 资源规则](../../../../../../../plugins/notes/src/engine/knowledge/access.ts)。外部主体需要选中 `knowledge.scopes` 中的 `scopeId`，具备与完整范围及用途匹配的主体授权，并通过资源和来源检查。CLI 与 MCP 凭据可获不同授权。完整范围可包含 `scopeId, userId, agentId, projectId, teamId`。普通未纳管文件有自己的可见性规则。想限制读取范围时还须核对普通文件、原文和历史权限，不能只靠客户端固定 `view`。

### 示例一　从文件名或正文找原笔记

在已选定 Vault 的 [CLI](../../../../../../../apps/cli/src/commands/call.ts) 上，先查实际可用的工具。若只知道正文词，用全文搜索，再按命中路径读取。以下路径为示例。

~~~sh
huhu capabilities list --json
huhu call vault.search --input-json '{"query":"铜湾","limit":8}' --json
huhu call notes.read --input-json '{"path":"技术决定.md"}' --json
~~~

需要知识引用时，显式调用 `huhu call knowledge.search --input-json '{"view":"raw","query":"技术决定.md"}' --json`。从成功响应的 `data.hits` 选择匹配路径的项。需要核对内容时，可将该项的 `ref` 原样传给 `knowledge.read`。无权访问的文件不会因知道路径而开放。

### 示例二　从当前结论追到原句

[HTTP MCP](../../../../../../../packages/kernel/src/mcp.ts) 使用启用服务后的 `/mcp` 和获准会话。先查 `tools/list`，点号换成下划线。以下为三次 `tools/call` 的参数。先检索，再用命中的 `ref` 读页面小节。需要核对原句时，用该结论实际返回的 `evidence[].ref` 或 `sourceRefs[]` 读对应片段。示例 URI 都要替换，缺引用时不能拼接猜测。

~~~json
{"name":"knowledge_search","arguments":{"query":"铜湾","view":"auto","limit":5}}
~~~

~~~json
{"name":"knowledge_read","arguments":{"ref":"huhu://knowledge/wiki/wiki-example01?revision=r2","section":"Current picture"}}
~~~

~~~json
{"name":"knowledge_read","arguments":{"ref":"huhu://knowledge/evidence/evd-example02?revision=r7#fragment=frag-example03"}}
~~~

- CLI 返回 `{ok,data}` 或 `{ok:false,error}`。MCP 成功取 `structuredContent.data`，工具失败查 `isError` 与文本错误。未开放与合法空命中分开处理。过期版本或游标失效时重新检索，不能去掉修订后假装仍是原句。
- `knowledge.search` 当前默认 `view=auto, freshness=required, limit=20`，单页最多 20。支持 `collectionId, scope, validAt, knownAt, budget, cursor`。仅 `memory` 支持 `sourcePath`。核对 `route, coverage, freshness, index, evidenceStatus, budget, nextCursor` 及每项的 `ref, snippet, relevance, trust, time, sourceRefs`。不能把 `dropped` 当总页数。
- `knowledge.read` 接受[固定修订 URI](../../../../../../../packages/contracts/src/knowledge.ts)或结构化引用。省略 `section` 读整页，按预算看 `truncated/nextCursor`。核对原句时再次调用同一工具，传有权读取的 `sourceRefs` 或证据边的完整引用，保留 `?revision=…#fragment=…`。搜索、读取、展示引文均不需要写权限。
- 可选的五项写工具均需单独开放。CLI 用 `--intent-key`，MCP 用 `_meta["huhu.dev/intent-key"]`，相同意图重试保持参数和键不变。只读客户端不得自动登记使用、保存或提交提案。

### MCP 还有哪些入口

[完整 MCP 服务](../../../../../../../packages/kernel/src/mcp.ts)还提供资源、模板和提示词。仅工具模式不发布这些入口。提示词本身不授予工具或资料权限。

| 入口 | 当前可见条件和内容 |
| --- | --- |
| `huhu://knowledge/core`、`knowledge-bootstrap` | 开放 `knowledge.context.get` 后列出，取同一类核心快照。 |
| `huhu://knowledge/<种类>/{id}{?revision}` | 开放 `knowledge.read` 后列出 source、wiki、memory、evidence 四个模板。可以按 ID 获取当前内容。追证按工具给出的完整修订引用读取。 |
| `huhu://vault/summary`、`huhu://notes/recent` | 分别依赖 `vault.info`、`vault.indexEntries`。最近列表按修改时间取最多 20 条非隐藏 Markdown 路径。 |
| `huhu://notes/{id}` | 同时开放 `notes.list` 和 `notes.read` 后列出。按 ID 或相对路径找正文。 |
| `knowledge-synthesis`、`daily-review` | 内置提示词。前者目前建议调用 `vault_search` 综合笔记。后者引导回看最近笔记、日记和任务。 |

## 本案拟改的外部契约

以[规格 S1–S4](spec.md#s1-完整撤掉向量搜索)为准。沿用调用名称、URI、读写分级与显式授权。按当前基线减去状态和重建两项向量能力，目标为 **46 项注册、22 项可开放、24 项桌面专属、默认开放 0 项**。按名称和作用逐项核对，不用数量代替权限测试。

| 项目 | 目标行为 |
| --- | --- |
| 文件查找、受权历史 | 普通检索和显式历史查询入口不变。通用索引管理保留。 |
| 知识查询 | `describe` 切到 `contractVersion=2`。默认 `auto` 从可见 Wiki 与有效记忆一起找，缺页时说明缺口。桌面所有者用 `view=memory, reviewOnly=true` 查待审队列，外部请求不得进入。原文只经显式 `raw` 或获授权的来源引用回读。 |
| 启动和补读 | `context.get`、资源和启动提示返回同一预算内的短导航。按引用取所需小节，复用前 `context.check`。有权写并实际使用后才可另行 `cite`。 |
| 引导和客户端 | `knowledge-bootstrap`、`knowledge-synthesis`、CLI 示例、随包 [CLI 指南](../../../../../../../skills/huhu-guide/references/cli.md) 和 [MCP 指南](../../../../../../../skills/huhu-guide/references/mcp.md) 同步区分找文件与查结论。提示词先核对工具，缺能力报告缺口，不自动改用文件工具绕过知识视图。 |
