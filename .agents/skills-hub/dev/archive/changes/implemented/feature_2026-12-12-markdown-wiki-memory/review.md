# 笔记和知识检索现状核查

2026-12-12，`batch/seven-validated-patch@4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11`。核查开始时工作树干净。按[本轮要求](source/follow-up.md)核对当前行为及原规划。下文描述现有代码，目标另见[规格](spec.md)。[对外工具清单与调用示例](tools.md)单列。

**12 月 13 日复核。** 在 `main@bb0e2d7c4` 对比 `4b3e1ad5c`，Notes 引擎与测试、Vault、Kernel、知识契约、Engine、CLI 无差异。按[工具表](tools.md)重新核数仍为 48 个注册名。界面和手册已改动，实施从当前 [KnowledgeSearch](../../../../../../../plugins/notes/src/ui/KnowledgeSearch.tsx)、[SourceMemories](../../../../../../../plugins/notes/src/ui/SourceMemories.tsx)、[归档任务面板](../../../../../../../plugins/notes/src/ui/KnowledgeJobs.tsx)和现行接入指南出发。前两者仍分别含向量通道与回查文案、按 `sourcePath` 反查记忆。尚未切到契约 2。旧全量中两项 Wiki 异常及复验见[补验账](../process_2026-12-13-program-system-alignment/validation.md)，不能由下列单次成功抵销。

**现有全文索引值得保留。** 用户可以直接打开 Wiki 和记忆的 MD，但知识查询还依赖发布记录里的正文。普通全文检索、知识查找和会话历史各有独立入口。融合的重点是让长期知识的搜索结果与用户打开的同一修订一致，并省去重复建索引的工作。

## 同一问题从哪里查

以“铜湾”为例，用户可能在找文件、问当前结论，或者核对某次会话里说过什么。

| 用户动作 | 实际路径 | 当前结果 |
| --- | --- | --- |
| 在知识库左侧筛选文件 | [NotesModule](../../../../../../../plugins/notes/src/ui/NotesModule.tsx) 的 `notes.list` 和文件列表 → [NotesService.list](../../../../../../../plugins/notes/src/engine/service.ts) | 全部、收藏、日记或标签先缩小列表，输入框按相对路径小写包含筛选。“铜湾”只在正文里时，这里找不到。档案另有 [archives.list](../../../../../../../plugins/notes/src/engine/archives/service.ts)，按类型及名称、正文、字段值子串筛选。 |
| 在命令面板搜全文 | [CommandPalette](../../../../../../../packages/workbench/src/command-palette/CommandPalette.tsx) → [vault.search](../../../../../../../packages/kernel/src/capabilities/vault.ts) | 面板请求最多 8 项。一个汉字也会发请求，但通用分词不一定命中文中单字。另选“知识检索”才把问题交给 Notes 的 `auto`。 |
| 浏览 Wiki，查看证据或历史 | [KnowledgeWiki](../../../../../../../plugins/notes/src/ui/KnowledgeWiki.tsx) → [WikiReader](../../../../../../../plugins/notes/src/engine/wiki/read.ts) | `wiki.status/pages` 取构建与目录，`knowledge.read` 回读，`wiki.history/diff/lint` 查修订、差异与问题。现有编译输入限获准参与 Wiki 和模型处理的 Vault 文本，见 [WikiStore.members](../../../../../../../plugins/notes/src/engine/wiki/store.ts)。 |
| 查知识、选文和记忆 | [KnowledgeSearch](../../../../../../../plugins/notes/src/ui/KnowledgeSearch.tsx) → [KnowledgeRecall.search](../../../../../../../plugins/notes/src/engine/knowledge/recall.ts) | 默认 `auto`。可选原文、Wiki、记忆。记忆列表和审核队列共用 [memory 查询](../../../../../../../plugins/notes/src/ui/KnowledgeMemory.tsx)，桌面端在分页后再过滤候选。审核徽标只数当前返回的候选，第一页没有候选不等于库里没有待审项。[来源侧栏](../../../../../../../plugins/notes/src/ui/SourceMemories.tsx) 用 `view=memory, query="*", sourcePath` 反查并重定位选文。 |
| 查曾经说过的话 | [KnowledgeSessions.search/read](../../../../../../../plugins/notes/src/engine/knowledge/sessions.ts) | 历史是独立入口。无词列已登记且可见的非 Vault 来源，有词按 NFKC、小写子串查留存或原生片段。一次有词查询处理一个来源的一页，空命中也可能有下一页。搜索查 `recall`，按事件锚点回读查 `evidence`。 |

## 一次知识查询实际发生什么

1. [describe](../../../../../../../plugins/notes/src/engine/knowledge/recall.ts) 目前返回协议 1。`vault` 集合列 `raw/memory/auto`，可见的 Wiki 构建另列 `wiki/auto`。请求的范围筛选可以只写部分字段，受管资源的主体授权仍按完整范围核对。外部主体的 Wiki 集合目前要求构建内各页均可见，见 `WikiReader.buildVisible`。
2. 普通 [`auto`](../../../../../../../plugins/notes/src/engine/knowledge/recall.ts#L687-L708) 先对 Wiki 做一次文本排名，**只要有命中就返回这组**。没有命中才尝试记忆与原文，显式 `wiki` 不回落。查询以 `.md` 或 `.txt` 结尾、传了 `validAt/knownAt` 或指定 `collectionId="vault"` 时，`auto` 跳过 Wiki。带其他集合 ID 时还受构建是否解析到范围的限制。默认 `freshness=required` 排除未核新的 Wiki，`allow_stale` 可以查看旧结论。显式 `view=wiki` 加 `collectionId="vault"` 时，`WikiReader.search` 还会换算为对应范围的 Wiki 集合。[现有回归](../../../../../../../plugins/notes/test/knowledge-wiki.engine.test.ts)要求“铜湾”在 Wiki 过期时改返两篇原文。
3. [`raw`](../../../../../../../plugins/notes/src/engine/knowledge/recall.ts#L447-L546) 从 Vault 路径树和来源目录枚举可读的非受管根、非隐藏 `.md/.txt`，复核路径、权限、字节、哈希和删除遮蔽，解析标题、正文和 YAML 标签。未登记的普通公开文本也可能命中。单文件限 10 MiB。附件名可由通用搜索发现，不能据此推定已索引 PDF、图片或 Office 正文。会话不在这里全文搜索。
4. [记忆写入](../../../../../../../plugins/notes/src/engine/knowledge/memory.ts)同时落 `Memories/<id>.md` 和含 `statement` 的当前与历史 JSON。`iterate/get/select` 读记录，按有效时间和获知时间选版本。排名正文和回读用 `statement`。标题截取陈述第一行，启动取已确认、活跃、可见的核心记忆，摘要直接使用整条陈述。核心文件另在 `Memory/Core/<范围摘要>/index.md` 存[引用](../../../../../../../plugins/notes/src/engine/knowledge/core-navigation.ts)，启动快照并不解析该文件。
5. [Wiki 查询与读取](../../../../../../../plugins/notes/src/engine/wiki/read.ts)按标题、路径、分类和选中的事实句检索，没有选中事实时可用问题文本。读取用发布记录的 `retained`。仅在人工段落出现的词没有完整的知识全文覆盖。新鲜度核对还会经 [WikiStore.corpus](../../../../../../../plugins/notes/src/engine/wiki/store.ts) 遍历目录、核对来源哈希。文件哈希可阻止不一致的读取，不能推导出任意外部改稿已被接纳。
6. 命中带 `ref`、证据、时间、可信状态、覆盖和片段。按引用回读可指定小节，另读 `sourceRefs` 追证。只有显式 [cite](../../../../../../../plugins/notes/src/engine/knowledge/memory-use.ts) 才可能写活跃记忆的使用记录。现有 [CLI/MCP 示例](../../../../../../../apps/cli/examples/knowledge-context.mjs) 取 4 项、读首项与首条来源，[Agent 接入页](../../../../../../../plugins/notes/src/ui/KnowledgeAgent.tsx) 试查 3 项。两者都不能证明已实现每轮自动补充 5 页。

## 哪些索引在加速

| 实现 | 生命周期和算法 | 代价与边界 |
| --- | --- | --- |
| [VaultIndex](../../../../../../../packages/vault/src/index/vault-index.ts) 和 [SearchIndex](../../../../../../../packages/vault/src/index/search.ts) | 路径树、元数据、双链与内存 SQLite FTS5。启动分批建库，监听和自写增量更新，重建后换库并补脏路径。MD/TXT 正文限 10 MiB，其他类型和超限文本保留名称、路径线索。汉字二元、英文小写，前缀 AND。BM25 权重为标题 3、标签 2、正文和路径各 1。 | 无限制时可直接查常驻索引。`vault.search` 遇到 `deniesBulk` 时传入 `allowPath`，逐行筛出可见语料，建临时 FTS 表再评分，避免隐藏语料改变排序。不能把常驻库的速度当成所有主体的速度。 |
| [KnowledgeLexicalIndex](../../../../../../../packages/vault/src/index/knowledge-lexical.ts) 和 [rankKnowledge](../../../../../../../plugins/notes/src/engine/knowledge/search.ts) | 复用相同 FTS5 类，另做 NFKC、繁简归一、汉字单字补充。查询最多取 128 个不同词元，严格无结果且有 3–8 个词元时再试任意两词共现。当前精确通道主要比较路径，`*` 在 Wiki 和记忆有列举语义。 | **每次排名都创建并关闭内存索引，非列举查询还要填表**，没有直接使用上行常驻表。扫描和排名各有 32 MiB 检查，查询时限至多 3 秒，词法最多取 500 项。预算截断和分页不同。 |
| [KnowledgeSearchIndex](https://github.com/NAMEWTA/huhu/blob/429675fd3cbb01436078e01055377609d304f8d3/plugins/notes/src/engine/knowledge/search-index.ts) 和 [KnowledgeVectorIndex](https://github.com/NAMEWTA/huhu/blob/429675fd3cbb01436078e01055377609d304f8d3/packages/vault/src/index/knowledge-vector.ts) | 配置嵌入、具备模型用途、存在相容的已建代次和可查修订、预算允许时，原文和部分有来源的记忆才可能请求查询嵌入。使用 sqlite-vec 或精确余弦。Wiki 页明确禁用嵌入。 | 现有排名以倒数排名融合合并精确、词法、向量，权重 2/1/1。一般检索按排序后的根证据 ID **集合相同**去重，缺根用条目 ID。集合相交并不保证合并。离线仍能走词法。 |

[知识任务](../../../../../../../plugins/notes/src/engine/knowledge/jobs.ts) 的 `index` 阶段先重建 Vault 全文索引，配置了嵌入才再建向量。`knowledge.index.rebuild` 单独重建向量。`knowledge.index.status` 会挑选模型可用的原文和记忆，结合文本与向量状态返回。它不检查 Wiki 全文。现有 `extract/consolidate/compile` 和内置暂停计划已经接通。尚无[本案归档资格](archive.md)规定的同范围双门槛。

## 规格核查

- **内容和搜索的差距**　[#18 决策](../feature_2026-11-29-issue-18-knowledge-memory/decisions.md)已把接纳后的 MD、治理和可重建索引分开。当前读路径仍有两处正文副本。原 Change 方向可取，需补人工段落、仅有记忆的集合、外部改动先于监听和修订失效的验收。
- **路由和外部调用的差距**　`03dcd98c8` 引入的 Wiki 优先及过期回原文符合 #18 当时的决定。本轮要能同时找长期主题与记忆。原规划遗漏文件后缀、时态、集合、审核入口，以及 [MCP](../../../../../../../packages/kernel/src/mcp.ts) 的 `knowledge-synthesis` 仍指向 `vault_search`。见[新路由](spec.md#s3-找页读正文和核对原句)。
- **性能证据的差距**　`c3e271e94` 引入的混合排名有可复用的分词和权限隔离。原规划只要求“保留词法”，每查一次重新建表仍可能满足。须核对热查询、改一页、撤权和回收，见[索引票](tasks/09-lexical-reuse.md)。没有证据能把当前耗时全部归给建表。

## 规范核查

- 按[项目规则](../../../../../../../AGENTS.md)保留 Vault 通用全文与权限语义。只删向量专用实现，替换旧读取、旧目录、工具契约和测试时同步切换调用者，保全用户原件。查验描述符、处理器和发现结果，单看插件清单会少算 `wiki.activity`。
- 受限排名、目录、通用读取与同步都要检查当前治理。直接复用全库前几项再筛选会丢失合法候选，混合目录还可能外发私有标题。这是新方案需预防的风险，未认定当前已发生泄漏。
- 在产品路径、依赖、当前资料和本地参考目录未找到名为 Circle Line 的索引实现。[早期 #18 快照](../feature_2026-11-29-issue-18-knowledge-memory/source/issue-18.md)仅把它列为未调查的同名项目。没有依据把它直接等同于 SQLite、sqlite-vec 或某个依赖。本案按保留已验证的非向量加速能力处理。

## 证据范围

本次为同一执行者在既有全量验收期间顺序核查。用 `git rev-parse --verify HEAD^{commit}`、`git status --short` 固定基准，沿上表文件核对代码、配置、测试断言及本地记录。用 `git log -S` 核对两处引入提交。没有查阅远端讨论、私人会话或用户实际 Vault 的开放配置。

已有 Linux 验收原件在本机 `temp/dev/2026-12-10-seven-release/`，未纳入 Git。用 `git diff --name-only <候选> 4b3e1ad5c --` 对比 `apps/{engine,cli}`、`packages/{vault,kernel,contracts}`、`plugins/notes/{src/engine,test}` 和所引 E2E 文件，相关路径无变化。只引用以下既有结果。

- `frozen-2b6133afc5ec57db1db59b99914203c7da32ec5d/tests.log` 中 Notes 的 `domain-exposure`、`knowledge-recall`、`knowledge-wiki`、`knowledge-hybrid`、`knowledge-authorization` 等 Engine 用例有通过记录。[历史检索对照](../feature_2026-11-29-issue-18-knowledge-memory/evidences/M06-hybrid-search.md)和本次核读的 `knowledge-hybrid-search.test.ts` 日志均显示，冻结 20 问下归一化词法 Recall@5 为 1.0000，混合为 0.9444。向量用确定性词项哈希模拟，不能推及真实嵌入模型、整条调用速度或本方案。
- `frozen-665e7fff0bdbf29ddd7e2de68617f2bad733a4eb/full-linux.log` 第 239、248–250、275、327–329、332 行有混合检索、双机撤权、回收站、计划、选文、CLI 与真实 MCP SDK、审核及 Wiki 恢复用例的通过记录。没有据此判定整个候选或新设计通过。

**本轮未运行**　单测、E2E、构建、打包、真实模型及新旧性能比较。现状结论来自代码和上述既有记录。实际提速幅度、改造后的召回质量与特定库当下允许调用的工具均未实测。

## Windows · W06–08 第一批

2026-12-14。比较 429675fd3 至 f7aa7883b 的已提交差异。[独立复核](../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d9/report01.md) 在规格轴提出 8 项，涵盖半行补齐、同根换修订、续批输入冻结、长引用核验、导航冲突、业务回执恢复、取消计数以及两入口的计划归属。规范轴未发现可直接判定的项目规则违反。静态审查无运行附件，核实和后续修复归对应报告。首批已集成，尚未签收。

2026-12-14。[独立复核 04](../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d9/report04.md) 基准 f7aa7883b，涉及遗忘草稿、自动补读用途和过期争议、审核分页、集合失效范围、热查询和进度投影共七项。静态证据，尚待运行核实和复验。
