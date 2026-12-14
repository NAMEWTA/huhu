# 现状、复用台账与删除清单

2026-12-12 核读 Huhu 本地分支 `batch/seven-validated-patch`，初查提交 `a9b20c076baec4cbef0282057e6a6fd2be6a4ef0`，本轮复查至 `4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11`。[12 月 13 日复核](review.md)追至 `bb0e2d7c4`。路径相对仓库根。实施前复核基线和文件归属。下表列的是目前生产路径和本 Change 的拟改范围，未执行删除。

[当前调用链和历史证据](review.md) · [工具清单](tools.md) · [索引复用方案](design.md)

## 先复用 Huhu

| 已有入口 | 现场观察 | 本次去留 |
| --- | --- | --- |
| [笔记列表](../../../../../plugins/notes/src/engine/service.ts)、[命令面板](../../../../../packages/workbench/src/command-palette/CommandPalette.tsx)、[VaultIndex](../../../../../packages/vault/src/index/vault-index.ts)、[SearchIndex](../../../../../packages/vault/src/index/search.ts) | 左侧筛路径。命令面板调用 `vault.search`。内存 FTS5、BM25、目录监听、增量写入与重建已接通。限制可见性时另建可见语料表。 | 保留上述行为与通用重建、清理、取消入口。受限 Vault 搜索优化由 [#30](../2026-12-08-whole-system-performance/tasks/02-scoped-search.md)负责。09 只改知识侧，不能把通用表的前几名当作知识候选全集。 |
| [来源目录](../../../../../plugins/notes/src/engine/knowledge/catalog.ts)、[语义类型](../../../../../packages/contracts/src/kinds/index.ts)、[发布器](../../../../../plugins/notes/src/engine/knowledge/publication.ts) | 默认 `Memories`、`Memory/Core`、`Wiki` 分立，根接纳禁止嵌套。发布器有操作日志、修订比较、提交证明和待处理工作。 | 一次切换到一个受管 Wiki 根，在根内按集合和文件用途分区。保留同名目录预览、路径校验和每库唯一写入者。不可直接把三个受管根设成嵌套路径。 |
| [记忆](../../../../../plugins/notes/src/engine/knowledge/memory.ts)、[Wiki 存储](../../../../../plugins/notes/src/engine/wiki/store.ts)、[Wiki 读取](../../../../../plugins/notes/src/engine/wiki/read.ts) | `memoryWrites` 输出 MD 也写入含 statement 的记录，`iterate/get` 回读记录。Wiki 用 facts 排名，read 返回 retained。已有稳定 ID、人工块、来源、历史和冲突检测。 | 读正文改从经校验的 Markdown 修订取得。复用前后文、证据与人工块校验。文件路径、ID、标签、地址和历史绑定一并更新，去掉可独立供搜索或还原正文的第二份事实库。 |
| [访问控制](../../../../../packages/kernel/src/knowledge-access.ts)、[Notes 权限](../../../../../plugins/notes/src/engine/knowledge/access.ts)、[遗忘](../../../../../plugins/notes/src/engine/knowledge/forget.ts) | 默认根、可见资源、核心索引清理和撤权跨模块。 | 同批检查 `core-navigation.ts`、`tombstones.ts`、`vault-purpose.ts`、`package.ts`、`wiki/{restore,sync-policy}.ts`、`plugins/versioning/src/engine/sync.ts` 的路径和内容判断。尤其防止原来被排除的记忆随 Wiki Git 同步外发。 |
| [回读](../../../../../plugins/notes/src/engine/knowledge/recall.ts)、[知识排名](../../../../../plugins/notes/src/engine/knowledge/search.ts)、[文本索引](../../../../../packages/vault/src/index/knowledge-lexical.ts) | 当前 `auto` 优先 Wiki，缺口时可查原文。每次排名另建词法表。已有繁简归一、单字、根证据去重、片段、分页、预算和快照校验。 | 01 留下本地匹配。04 联查授权内 Wiki 与当前记忆，原文显式选择。05 提供治理失效依据。09 复用 `KnowledgeLexicalIndex` 和底层 `SearchIndex` 的增删、占用及关闭能力，按可见集合与修订增量维护。 |
| [客户端示例](../../../../../apps/cli/examples/knowledge-context.mjs)、[MCP](../../../../../packages/kernel/src/mcp.ts)、[接入页](../../../../../plugins/notes/src/ui/KnowledgeAgent.tsx)、[开放测试](../../../../../plugins/notes/test/domain-exposure.engine.test.ts) | 示例取 4 项并追首条证据。当前核心快照取记忆陈述。工具开放、资料授权及写入意图分开。 | 04 接入短导航、实际命中路由及只读回查。更新两种提示词、资源、模板、[MCP 指南](../../../../../docs/mcp.md)与 `skills/huhu-guide/references/{cli,mcp}.md`。01、04、05 逐项核对目录、调用和权限。 |
| [摄取](../../../../../plugins/notes/src/engine/knowledge/ingestion.ts)、[证据检查](../../../../../plugins/notes/src/engine/knowledge/evidence-filter.ts)、[候选核对](../../../../../plugins/notes/src/engine/knowledge/admission.ts) | 有来源代次、事件血缘、尾游标、自动接纳和 30 分钟空闲条件。现有过滤在规范化副本中移除部分控制字符，原串仍可能通过。 | 复用原句、修订及用途校验。补输入和输出两侧过滤，独立记录已完整处理的事件。禁止将一次截断的批次视为整个来源完成。 |
| [知识任务](../../../../../plugins/notes/src/engine/knowledge/jobs.ts)、[调度](../../../../../plugins/automations/src/engine/plan-scheduler.ts)、[发生契约](../../../../../packages/contracts/src/automation-plan-model.ts) | 已注册 `notes.knowledge-stage` 和 `notes.wiki-build`。间隔默认 3,600 秒，初始暂停。知识阶段可调间隔，允许暂停时手动运行，错过取 60 分钟内最近一次，重叠合并。Wiki 排期固定，错过跳过。 | 直接改 `consolidate`。现行 `wakeDirty` 有行即唤醒，`execute` 无整理行时还可能落到提取逻辑，`manualInput` 也不能涵盖中心手动入口。改为分支显式返回，以 `occurrence.timing.trigger` 识别手动。调度器的 `wake` 只请求当前时槽，不能假定它安排了延迟重试。 |
| [维护](../../../../../plugins/notes/src/engine/knowledge/maintenance.ts)、[工作领取](../../../../../plugins/notes/src/engine/knowledge/maintenance-work.ts)、[策略](../../../../../plugins/notes/src/engine/knowledge/maintenance-policy.ts) | 有批次指纹、45 秒租约、失败退避、预算预留、重复合并、锁定保护。每日默认 48,000 token，默认每批 6 条，见 [模型设置](../../../../../plugins/notes/src/engine/knowledge/model-settings.ts)。 | 保留有效规则。加入按完整范围隔离的归档窗口、待办清单和成功点。引用统计 `memory-use.ts` 用于热度，不能拿来数有新证据的会话。 |

## 必须删除的整条向量链路

| 归属 | 同批删除或改写 | 要保住的独立行为 |
| --- | --- | --- |
| 01 运行时 | 删除 `packages/vault/src/index/knowledge-vector.ts` 及导出、`plugins/notes/src/engine/knowledge/search-index.ts`、`engine/index.ts` 的实例与 `knowledgeSearchIndex` 服务。清除 `search.ts`、`recall.ts`、`wiki/read.ts`、`jobs.ts` 中嵌入资格、切片、空间、混合排名、精确余弦、代次切换和重建回调。 | `knowledge-lexical.ts` 只保留实际使用的精确与词法能力，`knowledge-zh.json` 仍用。保留通用 `vault.search`、Vault 词法重建和取消。 |
| 01 契约和客户端 | 同改 `packages/contracts/src/knowledge-{read,capabilities}.ts`、`plugins/notes/huhu-plugin.json`、`knowledge/capabilities.ts`，撤销 `knowledge.index.status`、`knowledge.index.rebuild`，删除向量空间、通道、原因、重建状态。去掉 `model.ts`、`model-settings.ts`、`packages/kernel/src/model-transport.ts` 的 embeddings 操作、端点归一化分支、维度与配置。删除 `KnowledgeJobs.tsx`、`KnowledgeSearch.tsx`、`KnowledgeLifecycle.tsx` 对应表单、徽标、降级和清理文案及专用样式。 | `knowledge.describe/search` 只报文档覆盖、文本索引与预算，`knowledge.jobs.run` 的 index 阶段只做 Vault 词法索引。保留授权生成模型及凭据安全。 |
| 01 回归 | 替换 `packages/vault/test/knowledge-hybrid-search.test.ts`、`plugins/notes/test/knowledge-hybrid.engine.test.ts`、`tests/e2e/knowledge/hybrid-search.spec.ts` 的有效断言，删原文件及专用 `knowledge-search-index.test.ts`。更新 `knowledge-model.test.ts`、`domain-exposure.engine.test.ts`、`crossfade-views.test.tsx` 与客户端夹具。 | 原始授权、字符归一、撤权及修订变化不能随向量测试被删。保留 `knowledge-benchmark.test.ts` 的 BM25 参照。 |
| 02 分发 | 删除 `scripts/fetch-knowledge-vector.mjs`、`apps/desktop/test/probes/` 下两个 knowledge-vector 脚本和 run-knowledge-vector-linux.sh。清掉 `.github/workflows/preview-platforms.yml` 的脚本回填、`.gitignore` 专项规则、桌面 `apps/desktop/scripts/before-pack.cjs` 下载步骤、`apps/desktop/electron-builder.yml` 资源项、`apps/desktop/src/main/engine-supervisor.ts` 环境注入及测试。Server 同改 `apps/server/scripts/package.mjs`、`apps/server/bin/huhu`、`apps/server/deploy/Dockerfile.dockerignore`、`tests/e2e/workflows/linux-server-package.spec.ts`。 | 保留 CLI 技能打包和 Server 的 Node 校验。复核所有平台的 staging 与最终包，历史缓存即使存在也不得被带入。 |
| 02 依赖与说明 | 核对根和子包清单、lockfile、工作流、`docs/upstream/ledger.md`、`THIRD_PARTY_NOTICES.md` 及[当前知识手册](../../notes/context/knowledge-memory.md)。当前原生件通过脚本下载，仅查 npm 依赖会漏项。 | 留下仍使用的字典和上游声明，保留历史归档。编辑器 vendor 测试目录中的上游排除说明、Ledger 的同名局部变量均非向量运行时。 |

## 本地参考与线上复核

| 固定来源 | 使用方式 |
| --- | --- |
| `temp/sources/claude-quickstarts` 的 [Knowledge Wiki](https://github.com/anthropics/claude-quickstarts/tree/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki) 和[当前说明](https://github.com/anthropics/claude-quickstarts/blob/e8af19b80b483eb805b54e1559a3498a32006535/managed-agents/knowledge-wiki/README.md) | 已有编译管道支持关联事实、分歧与出处。沿用原有编辑器和发布通道。 |
| `temp/sources/mem-basicmachines-co-basic-memory-latest` 的 [NOTE-FORMAT](https://github.com/basicmachines-co/basic-memory/blob/27ac74c3abe68cab9d2d0dafd39918db04cf7edb/NOTE-FORMAT.md) | 借鉴文件为内容原件、链接可读。继续使用 Huhu 类型和 ID，标签只取 YAML。 |
| `temp/sources/mem-tobi-qmd` 的 [QMD 文档更新](https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/src/store.ts#L2289-L2347) | 对照哈希未变时跳过重复处理的路径。只借鉴这一点。Huhu 可用发布修订和现有 FTS5 类实现。不能照搬仅依赖修改时间和大小跳过字节核验的分支，无须引入 QMD 或其向量库。 |
| `temp/sources/mem-openai-codex` 的 [11 月快照](https://github.com/openai/codex/tree/39e7013b3fe7639f6f64e5dd3c0f9ed16729dc4c/codex-rs/memories) 和 [12 月写入路径](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/memories/write/src/phase2.rs) | [源码核对](research/openai-codex.md)以线上调用点和状态层为准。借鉴分阶段提炼、差异跳过、复核租约。 |
| [Claude Code 版本记录](https://github.com/anthropics/claude-code/blob/893f3ddb7d81e4f69d56404760e73ce9845cf182/CHANGELOG.md)、[早期实现样本](https://github.com/razakiau/claude-code/blob/4b9d30f7953273e567a18eb819f4eddd45fcc877/src/services/autoDream/autoDream.ts)、[Anthropic 夜间脚本](https://github.com/anthropics/claude-cookbooks/blob/5484c267fba9131143ec5490643ad424faba18b4/managed_agents/dreaming_nightly.py) | [逐项对照](research/claude-code.md)。借鉴分文件导航、定时运行和失败保留窗口。 |

既有 Vault 的 Markdown 解析、SQLite FTS5、KnowledgeWriter 和 Automations 已能承担基础工作。没有引入新数据库、模型 SDK、任务执行器或上游源码的必要。
