# 决策记录

2026-12-12。用户已明确知识库全面删除向量检索、检索与记忆统一到 Markdown Wiki、通过定时自动化整理记忆，并要求核对最新实现后另立 Change。[请求原文](source/request.md)和[本轮补充](source/follow-up.md)共同确定范围。下面将项目约束与本次提出的产品默认值分列，未把设计取舍记成用户签收。

## D1 一次替换

遵从[项目指令](../../../../../AGENTS.md)的未发布规则。本次取代 [#18 决策](../../archive/changes/implemented/feature_2026-11-29-issue-18-knowledge-memory/decisions.md)中的混合检索、向量重建、旧目录和自动退回原文的约定。相关实现与调用者、配置、测试、说明在同一交付提交切换。无旧格式读取、迁移、兼容别名、双写、遗留入口或临时开关。

不搬动或清除用户原有笔记、已存在的项目文件、外部会话或其他程序数据。旧插件数据不接入新库，需要时重新配置来源与模型。缺失有效授权的旧受管内容须隔离，不能因目录规则改变落入普通搜索、打包或 Git 同步。这个约束由通用的受管标志、根接纳和治理完整性检查承担，不新增旧目录读取器。

## D2 一套文档，两种导航用途

采用一个 Wiki 根，每个知识范围一套页面。已接纳的 Markdown 修订是正文依据，记忆是其中一种带时间与来源的页面。现有 `_index.md` 供用户浏览完整目录，`MEMORY.md` 只列需要常驻的短导航，取代旧核心清单。不同读者按授权获得投影。权限、审查、来源修订、原始证据、撤销、墓碑、提交记录和执行进度继续由宿主管理，不能靠一份 MD 恢复信任。[现状台账](reuse.md)

保留 `raw` 供用户或 Agent 明确核对原件，保留会话历史的独立授权查询。自动知识回答从 Wiki 的当前页和有效记忆取材。没有已发布页面时说明缺口，避免把未审核的历史或截断原文当作知识结论。

## D3 本地选择，按需展开

借鉴 [Claude Code 的短索引](research/claude-code.md)和 [Codex 的摘要指针](research/openai-codex.md)。本次建议索引文件上限取 200 行与 25,000 UTF-8 字节，达到任一上限的 80% 触发精简。实际注入继续服从 Huhu 更小的调用预算。自动选择最多比较 200 个匹配页的标题和简介，最多展开 5 页，程序保证上限。

选页采用已有本地文本匹配和链接，无须把问题、目录或正文发往额外模型。代价是缺乏同义词线索时可能漏召回，用标题、别名、标签、相关链接和可见缺口帮助查找。只复用稳定且仍然获权的上下文。外接 Agent 并不都提供父会话前缀，不能承诺固定缓存命中或每轮后台 fork。

## D4 调度与整理资格分开

沿用 [#24 计划职责](../../archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/spec.md)及现有 `extract`、`consolidate`、`compile` 分工。直接改造内置整理计划。初始暂停，用户在自动化中心启用后默认每小时检查。**建议按同库同范围距上次成功至少 24 小时且有至少 5 个不同会话的新材料，两个条件同时满足才自动归档。** 这是 Huhu 选取的初始策略，依据是[早期 AutoDream 样本](https://github.com/razakiau/claude-code/blob/4b9d30f7953273e567a18eb819f4eddd45fcc877/src/services/autoDream/autoDream.ts#L54-L99)和用户举例。

[Anthropic 的夜间脚本](https://github.com/anthropics/claude-cookbooks/blob/5484c267fba9131143ec5490643ad424faba18b4/managed_agents/dreaming_nightly.py#L61-L87)提供失败重试窗口，[Codex](https://github.com/openai/codex/blob/a49cf80459963ad73fc23a6bebd34d4561b7f7f8/codex-rs/state/src/runtime/memories.rs#L1169-L1183)提供领取与冷却思路。Huhu 用逐来源进度解决跨窗口才空闲的会话，使用已有发布记录判断变更。检查频率可按现有计划调整，两个资格门槛与审核策略不由模型改写。

低频库可能长期凑不足五个会话，保留“立即整理”按需处理。显式记住、更正、遗忘、撤权、时间有效性及普通 Wiki 增量更新均独立生效。自动提取和 Wiki 编译各自按计划和用途授权运行，开启整理不能顺带打开其他计划。

## D5 归档、审核与遗忘

同一范围的确切重复可以合并，已过期或被明确替代的结论从活动页及短索引移除。可追溯的修订保留在受控历史，新推断和有争议的替换交所有者审核。自动任务没有永久删除原件、授予权限或执行 Skills 的权力。显式遗忘继续优先于历史、备份、自动化与检索。

[#29 Personal Bot](../../archive/changes/rejected/feature_2026-12-07-issue-29-personal-bot-pi-native/brief.md) 已拒绝。原案中的 [Bot 私人记忆](../../archive/changes/rejected/feature_2026-12-07-issue-29-personal-bot-pi-native/tasks/14-private-memory.md)和 [Bot 查 Wiki](../../archive/changes/rejected/feature_2026-12-07-issue-29-personal-bot-pi-native/tasks/18-wiki-access.md)均不纳入本次工作。普通 Vault 搜索的性能工作归 [#30](../2026-12-08-whole-system-performance/tasks/02-scoped-search.md)，本次不改变其业务语义。

## D6 保留加速索引，区分三种用途

[本轮要求](source/follow-up.md)希望保留索引加速，并用 Markdown 管理长期知识。[现状核查](review.md)没有证据将 Circle Line 指定为某种数据库或依赖。按现有实现保留通用 SQLite FTS5、BM25、文件树、标签、双链与受限语料评分。Wiki 和记忆复用同一套词法实现，保留知识专用分词。向量调用和插件仍按首次要求完整删除。

- `_index.md` 和 `MEMORY.md` 分别服务浏览和启动，二者缺失或被截短不能让正文消失。
- 可重建的查询索引只提供候选和排序。按可见修订复用，不能从缓存发正文、授权或恢复已删除内容。沿用发布通知与文件观察，不新增数据库服务或另一套扫描器。
- 身份、接纳、来源、修订、授权、墓碑及任务进度继续由宿主治理。删除所有检索缓存后仍可验证同一份知识。

## D7 对外检索和写入分开

采用[工具核查](tools.md)中的能力边界。保留普通文件查找，默认知识查询联合查有效 Wiki 与记忆。显式核对证据用 `knowledge.read`，`knowledge.cite` 作为可选写入单独授权。不得要求只读调用者先获得写权。现有 `knowledge.index.rebuild` 仅重建向量。`knowledge.index.status` 也有文本进度，但它用模型准入范围检查，不能说明知识全文覆盖。随向量移除两项专用工具，文本进度由 `knowledge.describe/search` 按本次可见语料提供。通用索引管理和知识任务的文本阶段保留。

本案建议把不兼容的知识返回契约一次切到 `contractVersion=2`，保留工具名与修订 URI 结构。调用者依赖的集合、路由、核心摘要和命中通道均有变化，沿用 1 会让客户端误读语义。只提供一个版本，直接更新所有消费者。具体调用与代价见[检索设计](design.md)。
