# 知识库长期记忆系统：Markdown 原件、分层检索、增量 Wiki 与统一 MCP / CLI

外部 Harness 需要在新会话中找到项目已经确认的决定，打开原始依据，也能得知决定何时被更正或遗忘。Huhu 在同一知识库提供这条路径。

> **规格已修订，功能待实施。** 2026-11-29 对照 [main@b423453d][h1]。原调查基线 3827ea83 以来的 7 个提交涉及预览版发布、文档、CI 与包内验收。当前无开放 PR。旧 #2、#12–#17 与历史证据分支均不作本功能验收。
>
> 本地 Change `.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/` 保存原文、分析与票据。`spec.md` 与本正文同步。实施从 §20 M0 开始，§21 各项均待验证。来源标记 `huhu-memory-subsystem-2026-11-29`。

本轮重点为旧 Vault 同名目录迁移、回执与事件重放、暂停计划的手动发生、备份恢复、Wiki 向远端导出的权限以及三平台包内向量验收。集中见 A38、A55、A58、A62、A65–A72。

## 0. 产品决定

1. 已接纳的 Markdown 是内容原件，用户可直接编辑、迁移与备份。
2. 耐久治理记录保存有效修订、来源、批准、权限、墓碑与提交代次。SQLite 是可从权威集合重建的查询投影。
3. 记忆属于知识库。复用 Notes、Vault、文档会话与编辑器。
4. Automations 统一管理业务计划、延迟重试和发生。Notes 提交耐久工作意图、执行一次有界处理。
5. Wiki 结论可回到准确的来源修订，保留人工内容。同一证据反复派生始终只有一个根。
6. Huhu 保证新读取符合当前授权和删除决定。已返回的上下文由 Harness 持有。增强客户端在每次模型调用前执行 `memory.context.check`。
7. 完整交付包括准入、分层、显式与后台写入、主动召回、整理、时序与遗忘、隔离、Skills 草案及文件恢复。
8. Harness 主动经 MCP 或 CLI 接入，负责推理、工具循环与 Prompt 装配。Huhu 不安装 Hook、修改客户端配置或注入 Prompt。

## 1. 当前项目的复用点与缺口

|当前实现|本期增量|
|---|---|
|[Notes 注册][h11]、[业务服务][h12]、[导航][h15]、[文档会话][h14]支持笔记、档案、评论、草稿及冲突|知识库内加入记忆与 Wiki；读写、草稿恢复和订阅接记忆授权|
|[语义仓储][h9]按 [KINDS][h10] 平铺扫描，保留未知字段、隔离重复 ID；[普通笔记路径][h13]区分写入边界|扩展 memory kind 与 ID；五类受管目录均须识别，读路径单独接入|
|[VaultIndex][h4]提供增量/全量重建和反链；[SearchIndex][h3]在内存 SQLite 使用 FTS5，字段词表去重，返回负 BM25 降序|增加受权候选、分块、索引代次、向量与 RRF。普通搜索保持现有返回顺序|
|[文件条件写][h5]、[路径队列][h6]、[OperationLog][h7]负责原子单文件发布和多步恢复|同一提交内发布内容、治理清单与工作意图；长期批准与墓碑独立于 30 天操作日志|
|[Dispatcher][h17]、[主体契约][h18]、[开放策略][h19]、[描述符][h38]已有通道、能力级授权与回执|新增主体/用途/修订级授权。回执、通用文件、缓存、导出及事件均需复核|
|[MCP][h21]、[协议说明][h22]、[CLI][h23]、[call][h24]、[Agent Guide][h30]与[文件冲突保护][h31]可复用|由 notes 声明工具；新增资源、模板、提示词须实现发现与取值。受控 Task 只获委派工具|
|[周期计划][h25]已实现基于 revision 的 wake；[来源表][h26]登记 mail/versioning/ssh/ledger；[公共契约][h27]定义手动触发类型|注册 notes；暂停计划也能创建手动发生。唤醒提示之外须持久保存待办|
|[历史识别][h28]与[会话预览][h29]区分 Codex/Claude/Pi；预览只读尾部 4 MiB、最多 200 条、单条 8,000 字符|新增有界流式证据适配器、根证据与断点；复用已核验的文件身份|
|[邮件 AI 传输][h40]绑定 chat/completions，限制端点与重定向|共享目的地校验与有界传输，聊天提取、向量分别校验端点与响应|
|[影子历史][h41]保存整树提交；Vault Git 同步另有工作仓库|遗忘清理影子对象及 pending；Wiki 默认参与已启用的同步，派生块须满足导出许可|
|[Engine utilityProcess][h42] 与[持久 SQLite 先例][h43]可复用；[预览版制品][h49]覆盖三个平台架构|M0 验证原生扩展、[包内原生文件位置][h50]；M6/M11 逐包验证实际使用的向量实现和离线降级|

## 2. 目标、范围与用户旅程

### 2.1 交付范围

- 项目知识、明确偏好、历史决策、可复用经验与授权会话证据的保存/修改/检索/回溯。
- 用户可管理的MD原件；L0核心和导航、L1记忆条目、L2原始证据。
- 同步显式写入 + 异步候选提取；版本、冲突、幂等、时序、来源与用途授权。
- FTS5/BM25 + 可选embedding/sqlite-vec + RRF；无模型时基础读写与全文检索可用。
- 增量Wiki：来源变更、受影响页重建、引用、人工修改保护、版本比较与失效。
- Automations统一管理提取/整理/晋升降级/Wiki更新/索引维护计划及运行记录。
- MCP、普通CLI、桌面/Web UI共用能力；Harness接入说明与可验证样例。
- 程序性经验形成可审查Skills草案，单独批准生效，不自动执行。

不扩展为自研聊天/推理Harness、多智能体循环或云端多租户SaaS；不以Neo4j、独立向量库、Redis/BullMQ为前提。图片、截图可作有身份的来源附件，文字说明/OCR记录派生关系；本Issue不承诺未配置模型也能理解图像。前瞻记忆（“下周五提醒我”“有人提到发布时提醒我”）属范围外，路由到现有Task与Automations；OpenClaw [Standing intents][o28]也把时间型提醒交给定时任务、事件型意图另存，不混入长期记忆。

### 2.2 必须完成的连续旅程

|ID|旅程及最终可观察结果|
|-|-|
|U01|用户明确要求“记住项目A使用Qt6” → Harness调用保存 → 返回ID/版本/落盘状态 → 知识库出现真实MD → 新会话按项目A检索到|
|U02|普通对话授权自动提取 → 有界后台任务提出候选 → 显示原句/来源/推断依据 → 用户确认或拒绝 → 被拒内容不再反复出现|
|U03|“从12月起项目A改用另一方案” → 保留旧有效时间与新版本 → 当前查询返回新方案，历史查询返回当时方案；过期事实不混成现行规则|
|U04|外部编辑器修改MD，同时另一Agent更正 → 接纳或版本冲突可见 → 不静默覆盖、不凭frontmatter提权|
|U05|Agent先取有限L0，再memory.search，按需memory.read，最后定位证据会话 → 能判断出处与适用性|
|U06|新增/修改三份资料 → 只更新受影响Wiki页面和导航 → 人工段落保留 → 点击结论打开准确来源版本|
|U07|删除一条记忆及其来源片段的再提取资格 → 后续搜索/快照/Wiki立即不再返回 → 已启动旧任务不能换ID写回 → 旧索引恢复也不能复活|
|U08|同一Harness切换项目/用户/团队 → 授权交集内检索 → 无权内容的标题、片段、计数、引用路径都不泄露|
|U09|自动化中心暂停/删除记忆整理计划 → 停止后续自动发生，重启不自建被删计划 → 显式读写与手动整理行为明确|
|U10|清除所有memory SQLite索引 → 保留MD、治理与来源 → 重建后记忆/权限/墓碑不变；缺治理备份时隔离恢复，不默认全批准|
|U11|多次成功任务形成“经验” → 用户审查Skill草案、来源、环境与验证 → 批准某个内容hash生效 → 后续Git修改不偷换生效版本|

## 3. 复刻来源与取舍矩阵

**原则：先复用Huhu，其次核temp/sources，再复制成熟上游的实现及测试，最后只做必要适配。** 修订补充的上游路径已在本机temp/sources/mem-* 浅克隆核对（sqlite-vec、Agent Skills、Letta Code、论文与文档只经固定URL）。M0核查来源及dirty状态，不覆盖他人修改；“复制”均沿import闭包记录源→目标、版本、保留行为、差异和测试。

|编号|来源、已核验版本|具体借用内容与落点|不直接搬入的部分|
|-|-|-|-|
|R01|Codex dfd76bb7…|[Phase1][c2]、[准入提示][c4] → 来源筛选、结构化输出、no-op；[Phase2][c3]、[整合规则][c5] → 增量/租约/整理；[渐进读取][c6]与新版[read_path_v2][c7]（记忆不证明当前行为、可能改变答案才读、只引用实际用到的）→ Agent Guide；[citations][c8]/[usage][c9] → `memory.cite` 回执，只作复用信号；[jobs表][c10]的 `kind,job_key,status,worker_id,ownership_token,lease_until,retry_at,retry_remaining,input_watermark,last_success_watermark` → `.huhu/memory/work/` 字段，另加代次栅栏；[workspace][c11]以Git基线diff只整理基线后变化 → 增量checkpoint；[ad_hoc_note][c12]把“记住/忘掉/更正”原文追加为便笺、整理时应用 → memory.propose留原句，不新增memory.note|agent loop、Prompt注入、调度器；其本地检索不代表向量混合检索|
|R02|Claude Code官方文档，2026-11-29读取|[人工指令与自动记忆、短索引和主题文件][a1] → 可编辑MD与有限核心导航|只作行为参考；不照搬固定行数为token预算|
|R03|Hermes bc66a6e8…|[MemoryStore][m1]、[说明][m3] → 持久写入与冻结快照分离；[session_search][m2] → lineage去重、回声排除、脱敏片段、子代理/工具会话隐藏、定时会话降权；[threat_patterns][m4] → 写入/载入/整理输出的注入与外泄扫描；[redact][m5] → 片段与派生文本脱敏；[memory_tool][m6]文件头：会话开始冻结快照、中途写盘不改前缀 → §7；[_schema_ddl][m9]的 `parent_session_id` 谱系、FTS源视图与触发器同源、工具行只索引前缀 → §10；[skill_manager][m7]的frontmatter校验（name ≤ 64、description ≤ 1024、正文非空）与安全扫描、[skill_provenance][m8]区分后台复盘与用户要求的写入 → §15|一home一agent的假设与运行时；不代客户端刷新Prompt|
|R04|OpenClaw e26ccfeb…|[架构][o1]、[来源治理][o2]、[session ingestion][o4]、[tombstone][o6]、[整合][o5] → 来源类型、删除抑制、同源继承；[来源类别][o13]封闭枚举、只记在治理记录；[项目作用域][o14] → 规范化 `origin` 远端作项目键（worktree合一、fork分开，无远端用绝对路径）；[Freeform edits][o15] → 绑定内容hash的文件信任记录（§8.3）；[memory-budget][o16] → L0生成段/保留段分界；[forget-content][o17] → 派生条目整条移除，不让模型做减法；[user-model][o29] → 用户级核心独立小预算、多Agent共用须显式开启（§13.1）；[active-memory][o30] → 问及过去且常规检索无强命中才深度回溯 → Agent Guide先L0/search再sessions.search；[dreaming-phases][o26] → 托管块边界、回看窗口、片段长度上限（§11.1.1 A/B）|其删除覆盖局限不能写成全量清除；project排序提示不是ACL|
|R05|同一OpenClaw版本|[memory-wiki][o7]、[compile][o8]、[compiled-cache][o9]、[source-sync][o10]、[同步状态][o11]及[缓存测试][o12] → MD页/claims/引用、增量编译、发布前继校验；[ingest][o21]只收UTF-8、拒二进制，在同一变更租约内写来源页并编译；[apply][o22]只许create_synthesis/update_metadata与generated标记块 → wiki.compile输出约束；[lint][o23]的结构/来源/链接/矛盾/质量问题码、[claim-health][o24]的30天fresh/aging/stale与矛盾聚类 → §18 Wiki状态；[tool][o25]的status/search/lint/apply/get → wiki.*；[Karpathy llm-wiki][y1] → 来源不可改、模型维护Wiki、约定文件三层及index/log|privacy review标签不是权限；不引入unsafe-local旁路|
|R06|Tencent/WeKnora c3786353…|[长期记忆][w1]、[extract][w2]、[事务代次/游标][w3]、[clear fencing tests][w4] → 双写入模式、pending、清空代次、旧任务阻断；[scope][w9]作用域只由请求身份推导、不收客户端ID，读输入前捕获代次 → §13.1、§11.2；[admin][w8]确认/拒绝/清空/启停仅管理员、API key不可用 → review/policy单独开放；[000015迁移][w17]的每会话游标、失败区间与 `replaces_id` → work字段、§6.3；[search][w10]分开“已关闭”与“无结果”并限limit与字符预算、[lexical][w11]中文按jieba词边界且未知名保留整段、[vector][w12]嵌入超时回退词法、k=60、余弦下限 → §9.2；[consolidate][w13]复审最小间隔、手动触发下限、聚类数上限 → §11.2|Go/PostgreSQL/Redis/asynq平台；有限拒绝窗口不代替永久墓碑|
|R07|同一WeKnora版本|[Wiki][w5]、[批处理][w6]、[页面版本][w7] → map/reduce/retract/finalize、页级冲突重试、来源删除、人工版本；[wiki_ingest][w14]的耐久pending ops、dead-letter、删除墓碑令在途任务短路 → §14.2；[wiki_lint][w15]的孤页/断链/过期引用/缺交叉引用/空页/重复slug与分批遍历、[wiki_tools][w16]读页输出预算 → §18、wiki.read|后端服务与任务调度；反复解析失败不当成功|
|R08|QMD 8be0c423…；同一OpenClaw版本|[store.ts][q1]的searchFTS、knnVecScanner、searchVec、[reciprocalRankFusion][q4]（`weight/(k+rank+1)`，rank从0起，k=60；[原始查询权重2][q5]；首位 +0.05、第2–3位 +0.02）；OpenClaw [hybrid][o18]、[temporal-decay][o19]、[mmr][o20] → RRF后规则因子与只调顺序的去冗余；[vec-layout][q2]、[RRF trace tests][q3] → 受过滤召回、向量空间版本、可解释排名；OpenClaw [memory-search][o27] → 门槛在衰减前判定，衰减只改排序；[db.ts][q6]的WAL切换重试、macOS系统SQLite禁扩展加载 → M0；[README分数归一化与融合][q7] → 原始分只作trace、不相加|CLI/MCP/模型下载器；collection/metadata过滤不构成授权|
|R09|Graphiti 343a7bb1…|[EntityEdge][g1]的[valid_at/invalid_at、expired_at、episodes][g2] → 双时态与证据关系；[resolve_edge_contradictions][g3] → 冲突时给旧事实写失效时间而非删除|图数据库；SQLite关系表足以表达provenance/supersedes|
|R10|OpenHanako/HanaAgent 9a6cabf8…|[Dream runner][n1]、[revision-store][n2] → 输入hash、变更前版本、pending apply与恢复；[compile][n3] → 会话摘要日 → 周 → 长期滚动与指纹缓存，免重复模型调用；[fact-store][n4] v2放弃sqlite-vec/衰减、只用标签 + FTS5，是无向量降级先例|memory ticker与独立定时器|
|R11|Basic Memory 4ddb5947…；OpenViking 1e21e539…|[MD note format][b1]、[README行级语法][b2]（`- [类别] 事实 #标签`、`- 关系 [[目标]]`，仅格式）、[context layers][v1]作文件体验/目录导航的概念参考|两者均为AGPL-3.0，不复制源文件；OpenViking abstract/overview/detail与本Issue分层含义不同|
|R12|SQLite官方、sqlite-vec 04d28bd2…|[FTS5][s1]、[filtered KNN文档][s2]、[架构][s3]、[JS用法][s4]（`node:sqlite` 的 `allowExtension: true` + `loadExtension`）→ 原生检索基础；[Agent Skills][k1]（[固定版规范][k2]）→ 草案格式；[Sleep-time Compute][p1] → 离线知识加工|pre-v1扩展的开发环境成功不当打包验证|
|R13|Letta Code 1483609d…（复用客户端反思规则）|[reflection-v2][l1] → Reflection优先级：纠错 > 偏好 > 新事实 > 矛盾 > 可复用流程；跳过一次性状态；相对日期改绝对；每次最多改一个Skill，无收获不提交|子代理运行时与记忆文件系统；只取规则与提示词结构|
|R14|Claude API memory tool，2026-11-29读取|[memory_20250818][a2]的 `view / create / str_replace / insert / delete / rename` 限 `/memories` 前缀 → 可选存储适配：路径映射到 `Memories/`、同一授权、写入记harness_delegated|行为参考；非MVP前提，不改准入|
|R15|论文（arXiv）|[Sleep-time Compute][p2] → 离线整理；[Generative Agents][p3] → 相关度 × 时近 × 重要度（§9.2）；[MemGPT][p5] → 分层上下文（§7）；[Zep][p6] → 双时态（§12.1）；[LongMemEval][p4] → 时序与多会话题型（§22.2标注集）；[MINJA][p7] → 记忆注入攻击样本（A63）|思想与评测来源，不构成效果保证|

**名称澄清与转写校正（除注明外按上下文理解，不影响合同）：**

|原文|本Issue的理解|
|-|-|
|NPC|MCP（现有MCP网关已能读写笔记）|
|绘画|会话（“历史会话检索”“会话形成的记忆文件”），见 §10|
|CircleLine|Circle Line：用户所指的同名项目，本Issue不调查、不作为复刻依据。|
|T 上 / Harness Agent|GitHub 上 / Hermes Agent（NousResearch/hermes-agent）|
|Openhanako WeKnore|两个项目：liliMozi/openhanako与Tencent/WeKnora|
|Openbot|同名项目多个、未指定URL，不认定唯一对象；nightly-labs/openbot的[#660][x3]、[#590][x4]是研究/提案，不作复制依赖；[#1836][x1]的指针树（L0只放指向L1的短指针）、[#3133][x2]的跨Agent共享用户记忆仅作思路，许可未声明|

### 3.1 复刻交付要求

- 源文件复制、跨语言转译、算法移植、文档行为参考分别标明，不统称“参考”。
- 优先直接移入适合TS/Node的QMD与OpenClaw模块及测试；Python/Rust/Go模块做明确的语义移植，保留原异常与测试场景，不只剩方法名。
- 更新[docs/upstream/ledger.md][h33]、第三方声明、必要vendor/UPSTREAM.md、补丁清单与来源测试映射。
- MIT/Apache来源保留LICENSE/NOTICE/原文件归属，核依赖闭包；Claude官方文档只作行为依据。许可证为固定提交的核验结果，开工时对所选文件重新确认。
- 不复制上游调度器、账户系统、agent runtime、全局样式或数据库底座来回避集成。

## 4. 总体结构与职责边界

UI、CLI、MCP → Dispatcher → Notes 领域服务 → Vault（内容、治理与工作意图）。Search 消费已发布的修订，按当前授权回读原件。Automations 向 Notes 发起一次有界处理，Notes 将结果交回同一次发生。Kernel 通过公共端口调用策略，模块停用时仍保护已纳管的数据。推理适配器在存储锁外计算，只返回待校验结果。

## 5. 存储：明确哪些可重建、哪些必须备份

### 5.1 本期选定模型

**权威备份集合 = 已接纳的MD内容及版本 + 耐久治理记录 + 纳管原始证据。** SQLite全部可重建。只拷贝当前MD能保住正文，不能声称恢复了权限、版本、删除抑制和历史证据。

以下为拟新增路径；命名在M0固定，责任不变。

|路径|保存内容|是否权威/是否可删除重建|
|-|-|-|
|`Memories/<标题>--<memoryId>.md`|正文、实体ID、schema、可读类型/作用域/时间/来源声明|当前内容原件；平铺以复用SemanticRepository，UI按作用域虚拟分组|
|`Memory/Core/<scopeKey>/index.md`|经批准核心条目的有预算导航/摘要|托管导航可重建；人工保留段属权威备份集合|
|`Evidence/<sourceId>/...`|已授权导入、由Huhu纳管的会话/工具结果/附件|原始或脱敏来源；按来源留存约定管理|
|`Wiki/<scopeKey>/<topic>/index.md`|可读知识页，generated与authored区块分开|人工块与人工 override 属用户内容；机器块可从获准来源重建|
|`.huhu/memory/records/`|有效版本、来源根、批准状态、时间版本与关系的耐久JSON|必须备份|
|`.huhu/memory/revisions/`|历史MD修订/必要diff、来源修订清单|按留存策略保存；遗忘时纳入清理|
|`.huhu/memory/governance/`|principal绑定、scope/purpose授权、epochs、tombstone、排除来源指纹、被拒候选抑制指纹、文件信任记录（内容hash + 来源类别）|必须备份；“清除索引”与30天日志清理都不得删除|
|`.huhu/memory/work/`|持久工作意图（字段参照R01 jobs表 + 代次）、增量checkpoint、终态/失败记录、整理报告（变更前像、来源、晋升/降级/合并摘要）|必须可恢复；可压缩已完成历史，不丢未完成意图/遗忘约束|
|`.huhu/memory/publication.json`|已发布治理代次、commitSeq、内容hash/清单引用|可见性边界；含formatVersion与前继|
|`.huhu/memory/index/search.sqlite`|文档/chunks/FTS/vec/关系及任务查询投影|可删除重建；不含仅此可恢复的批准/墓碑|
|`SkillDrafts/<id>/SKILL.md`|待审程序性经验与参考/脚本|不在自动发现目录；审查后按专门动作导出|

`.huhu` 与 `.agents` 不在普通[watcher/index范围][h16]内，正文不放在那里。治理目录用显式内部端口；原件在可见目录接入现有watcher，外部读者仍受能力访问层限制。

### 5.2 SQLite 投影的建议表

`documents, memory_versions, evidence_fragments, source_checkpoints, provenance_edges, fact_keys, chunks, chunks_fts, vector_spaces, chunk_vectors, wiki_dependencies, snapshot_refs, injections, use_receipts, work_items_projection, index_meta`。

`injections(snapshotId, principal, sessionRef, memoryId, revision, contentHash, at)` 记录内容经快照或检索返回给了谁：摄取时排除回声（防召回反馈环），遗忘/撤权时找出受影响快照供 `memory.context.check` 判失效。`use_receipts` 存 `memory.cite` 回执。两表是投影。索引重建须更换可验证的代次，旧快照一律失效；即使投影丢失，仍按角色、工具回执与来源链排除回声。晋升所需的 cite 信号从仅含身份、修订与时间的耐久回执重建。

索引行至少绑定 `vaultId + entityId + revision + contentHash + chunkId`；向量另绑定 `modelFingerprint + dimensions + tokenizerVersion`。查询时取最新治理快照，追平当前可访问版本集合；表内历史ACL字段不是授权依据。图关系用普通关系表。

单写者遵循[Vault现有锁][h8]；多台机器不同时直写同一云盘/网络共享Vault的SQLite或MD，远端Harness经拥有Vault的Engine调用。只读Vault拒绝批准/删除/保存，只读模式从实际 Vault 读取最后的有效治理，临时 stateDir 仅存运行状态。备份固定到已提交代次，复用 Engine 的 [withSnapshot / verifyFiles / validateStaging][h44]。所有者备份包含权威集合、人工块与必要证据，排除索引、WAL/SHM 和机器秘密。缺必要附件须标为不完整。外部导出按 export 用途逐项投影。授权备份须能定位对应治理代次；只剩旧备份按 §12.2 隔离。导入产生新 vaultId 时重新绑定主体和计划，旧快照、回执与授权不直接生效。

## 6. 记忆、证据、版本与冲突模型

### 6.1 必须分开的维度

|维度|字段/示例|语义|
|-|-|-|
|实体|memoryId、revision、contentHash、schemaVersion|ID不随标题/路径变；修订不被同号覆盖|
|内容类型|preference/fact/decision/experience/reference|内容是什么|
|准入状态|candidate/active/superseded/retracted/deleted|是否正常服务、是否被替换；历史读取按时间挑版本|
|认识状态|explicit/observed/inferred/disputed|来源依据，不与层级/相似度混用|
|层级/常驻|core/retrievable；evidence为独立源实体|决定加载方式，不决定真实性|
|作用域|userId、agentId、projectId、teamId及scopeId|组合取交集，“同项目”不自动获得“同团队”私有内容|
|时间|validFrom/validTo、recordedAt/supersededAt、observedAt|现实有效时间与系统认识时间分开|
|来源|sourceId、sourceRevision、fragmentId、rootEvidenceIds、derivedFrom|原文可回溯；摘要复用不新增独立证据|
|关系|supersedes、contradicts、duplicates、supports|更正/争议/同源去重有明确指向|
|质量|evidenceQuality、reviewedBy、reviewedAt、uncertainty|LLM分数不当客观概率；人工确认与证据充分分别记录|
|控制|policyEpoch、deletionEpoch、sourceGeneration、commitSeq|由服务产生，正文不能自我赋权|

示意MD（frontmatter不是权限凭据；有效状态以已接纳hash和治理记录为准）：

~~~yaml
---
huhu:
  kind: memory
  id: mem-example01
  schema: 1
title: 项目 A 的桌面框架决定
memory:
  type: decision
  scope: { projectId: project_a }
  validFrom: "2026-11-29T00:00:00Z"
  sources:
    - sourceId: src_example
      fragmentId: frag_0042
---
项目 A 的桌面端采用 Qt6。该决定的适用范围和原始讨论见来源。
~~~

采用现有小写前缀、连字符和 base36 主体格式；同步扩展 ID_PREFIXES、KIND_NAMES、[KINDS][h10] 和 SemanticRepository 的 ID_PREFIX。示例须在新增 schema 后读写往返。

### 6.2 来源与准入规则

- 区分可信用户明确陈述、工具验证的观察、外部资料、模型推断、已召回记忆、系统/自动化提示。来源类型由可信adapter/调用身份产生，LLM文本不能写 `source=owner`。
- 权限内有长期价值的用户明确保存/更正可同步提交；普通模型推断默认candidate，不能自动变成已确认偏好或核心事实。
- 明确的来源导入授权、原始记录留存授权、跨会话记忆用途授权分别存储；能读取会话不自动获得永久提取许可。
- 提取输出严格schema，允许no-op，要求可定位证据片段、适用范围与不确定性；拒绝无原文支持的“用户喜欢……”归纳。
- 确定性提取可按已配置政策自动接纳有证据事实；高歧义/冲突/扩大共享必须待审。不为每个已授权写入重复询问。
- 写入前过滤凭据/密钥及来源政策禁止留存的字段，索引/日志/错误回包/提示同样遵守；原始秘密不先入索引再补脱敏。
- 写入、L0载入与整理输出都过一遍注入/外泄模式扫描（移植Hermes threat_patterns的分级与有界扫描）；命中条目隔离并显示原因，不注入也不静默删除。
- 用户手改/锁定条目不被Dreaming自动覆盖；后台可给出更正建议和证据。
- 纯assistant自述“任务完成”不等于已验证经验。程序性记忆要求对应结果或验证记录。
- 外部Harness提交的 `user_explicit` 声明没有受信来源绑定时不记为用户确认。`memory.remember` 的执行许可与来源可信度分开：已配置的委派写入政策允许同步保存，记录真实的harness_delegated来源与认识状态，不因此提高可信度或进入L0；无该政策的抽取结果进入memory.propose。日常授权保存无需每次审核，也不能凭写令牌冒充用户原话。

### 6.3 冲突处理

fact key取 `subject + attribute + condition` 规范化，再按scope与有效区间判断重叠。相同文本只去重、不累加证据；不同项目/时间的不同取值不冲突。禁止“最近写入获胜”或“相似度高者为真”。同键且有效时间重叠时：

|新版本来源|处理|
|-|-|
|可信用户明确更正（UI保存或审核确认）|旧版本superseded，`validTo` 取新版本 `validFrom`，新版本写supersedes；参照Graphiti写失效时间而非删除|
|harness_delegated、模型推断或外部提案|生成candidate并记录拟替换目标；确认前旧版本继续生效，确认时一并替换（WeKnora pending的replaces_id做法）|
|两条同等可信且时间无法区分|双方disputed，检索并列证据，等待用户裁决|
|命中被拒候选抑制指纹|丢弃，计入任务统计，不再提案|

## 7. L0 / L1 / L2 与上下文快照

|层|内容|默认读取|
|-|-|-|
|L0核心/导航|高价值稳定事实的小摘要、作用域说明、条目ID、必要引用|接入方主动请求的已过滤快照，有上限|
|L1记忆条目|事实、偏好、决策、经验及适用条件/来源|按需search → read|
|L2原始证据|授权的会话/工具回执/项目原文/附件|有证据权限时按片段回溯|

这是本产品分层，与OpenViking的abstract/overview/detail不是同一机制。L0不复制全量L1，原始会话不冒充长期知识。

L0每个条目带隐藏锚点 `<!-- mem:<memoryId>@<revision> -->`。整理只改写托管段落，人工段落原样保留（R04 memory-budget）；遗忘与降级按锚点移除对应行。只有active且来源可信或经用户确认的条目可进L0；candidate、disputed、untrusted、system来源永不自动注入。

普通客户端可从以下入口取得同一结构的 L0 快照（协议封装各异）：MCP工具 `memory_context_get`、资源 `huhu://memory/core` 或提示词 `memory-bootstrap`（§16.2）、CLI `huhu call memory.context.get`，均由Harness主动调用。

`memory.context.get` 接受scope、purpose、maxTokens、maxBytes；管理员设上限，建议默认1500 tokens/12000 bytes，客户端在上限内申请。已支持的tokenizer返回准确tokenCount；未知tokenizer标estimatedTokens并保留保守字节上限。超预算按整条裁剪，返回omittedCount/truncated，不截成半条事实。

快照返回 `snapshotId, vaultInstance, memoryRevision, policyEpoch, deletionEpoch, contentHash, items[id,revision,rootEvidenceIds], tokenCount/estimatedTokens, expiresAt`。快照缓存按主体、scope、purpose、策略代次隔离，不全局共享含私人内容的核心文件。L0 的人工保留段随内容备份；服务只渲染已接纳、有权且通过扫描的段落。撤权后的 check 用已签发引用或 rebuildRequired 通知失效，不补发失效正文。

采用Hermes冻结快照（R03）：普通新增留到下一会话加载；重要更正返回delta/失效说明供客户端同步。**删除与撤权优先于前缀缓存命中率。** 增强契约的Harness在下一模型请求前校验epoch，剔除历史工具结果/摘要中的失效内容，必要时启动干净上下文；只换system前缀清不掉旧消息。

## 8. 统一写入、可见性与崩溃恢复

### 8.1 两条路径，共用一个提交器

- **显式路径：** UI或获准MCP/CLI的remember/correct/forget → 验证来源/权限/版本 → 耐久提交 → 返回实体版本与operationId。落盘不等于embedding完成。
- **后台路径：** 经授权的新增会话/资料事件 → 耐久工作意图 → Automations触发有界提取 → 结构化候选 → 同一个提交器。默认explicit_only；auto经用户设置启用。
- 写入用稳定intentKey + expectedRevision/contentHash；同主体同key同输入重试返回原操作，换输入报冲突。调用方身份来自transport，不能自填。
- 沿用[Dispatcher durable intent与回执][h17]及[CLI输入文件/意图键][h24]，不另造全局幂等系统。业务去重、证据去重和传输幂等分别处理。
- 超时/断线返回outcome unknown与operationId；客户端查原回执，不盲目再建一条。

### 8.2 文件与数据库一致性协议

**MD、多个JSON和SQLite不共享一个ACID事务。** 沿用Vault条件写/操作恢复，补以下记忆领域发布约束：

1. 读取已接纳版本和来源/授权代次；模型推理在锁外。
2. 进入同Vault写者与受影响路径队列，重核caller、consent、source generation、墓碑、expectedRevision。
3. 持久化含opId、前继commitSeq、目标路径/内容hash、恢复数据与工作意图的prepared记录；预期文件冲突不得覆盖。
4. 发布清单引用的治理/修订清单按generation/revision不可变，不原地覆写仍被旧publication引用的JSON。复用语义仓储的校验、命名及序列化。其 create/patch 会自行写盘，领域写入需先准备字节与预期版本，再将 MD、治理记录与最后的发布清单纳入同一 OperationLog 操作，不在日志外换指针。读取固定一个publication及其hash清单，并要求该操作已有持久committed凭据；清单已换而日志仍prepared时不承诺可见。MD物化中或hash不符时暂拒读，不混合新旧版本。
5. 内容变更与后续索引/Wiki工作意图同属一个可恢复提交；文件写完、索引排队前崩溃，恢复后仍能找到意图。
6. SQLite异步应用已提交代次并记录indexedSeq；需要治理投影而epoch落后时先追平或拒绝。
7. 启动先恢复prepared操作再服务，只按有证据的前滚/回滚；无法裁定则needs_attention，保留用户修改并隔离对象。
8. 已接纳版本/墓碑/checkpoint独立保存。已完成操作的提交凭据/checkpoint固化到治理记录后才能清理原日志，读路径核对该长期凭据，不依赖30天后已清理的日志；清理临时备份前确认状态已进入领域记录。
9. 现有OperationLog.beforeCommit只在apply入口调用一次，不能当最终发布前复核。记忆提交/删除/撤权把publication与治理代次纳入同一串行边界，发布前再核sourceGeneration/policyEpoch/deletionEpoch；Vault公共回调不足时补最小的最终发布回调与竞争测试（Vault内部接口，与Harness无关）。模型推理时不占此锁。
10. 全量重建在commitSeq=S固定权威快照，建影子索引，回放S后的提交/墓碑并追平当前epoch，短临界段原子切换。未消费的journal不提前裁剪；取消/失败保留旧索引，旧索引仍受当前治理gate约束。

发布清单只是记忆领域的可见性边界，不是全Vault跨文件事务。实现需给出prepare、各文件写、清单发布、回执、索引应用之间的崩溃矩阵；原子替换/flush复用Vault并核目标平台。

### 8.3 外部 MD 编辑

- 编辑器保存与外部修改共用validate → admit → commit；半写文件、坏YAML、重复ID、未来schema、未知编码保留原件并显示诊断。
- 已批准文本hash变化后不沿用旧批准/来源签注；可信本机用户编辑可按本地政策接纳为人工修订，新增共享scope或政策字段走受控操作。
- 外部编辑不自动归因于“用户”，同OS身份的Agent也能写盘。来源不明的编辑标unverified_file_edit，保持原有最大权限并待审。
- watcher有延迟；API返回当前内容前验证已接纳hash，不匹配即待接纳，旧索引片段不标成当前事实。
- 重命名/移动保持实体ID与来源；复制同ID触发冲突，不成为第二独立证据。外部工具写受管目录同样经过此链。
- 服务即时性不等于文件瞬间原子可见；本机文件所有者可直接读盘，这是信任边界。

## 9. 召回：先限制候选，再做各路 Top-K

### 9.1 查询流程

1. 从可信principal求出允许的Vault/scope/purpose，结合当前授权、删除状态及查询时间选版本。
2. 构造eligible current/historical revision集合，绑定policyEpoch/deletionEpoch。
3. 精确字段查找、FTS5/BM25与向量KNN **各自都在允许候选内**召回；不得全库Top-K后过滤。
4. RRF按排名融合，按entity/revision去重并限制每条记忆的chunk占额；可选reranker/query expansion不改变授权集合。
5. 重读当前治理与已接纳内容校验hash/版本/删除；查询期间策略改变则丢弃结果、重做有界查询或返回失效。
6. 从已脱敏原文生成片段与引用；相关性、认识状态、来源质量、有效时间及index lag分开返回。

QMD可移植：searchFTS过滤后才LIMIT；knnVecScanner把collection partition与rowid IN eligible放进KNN。**过滤改接Huhu当前权威治理集合，不只用异步索引里的scope字段。** 扩展不支持所需组合过滤时，在允许子集内做受限距离计算或退回全文检索，不退化成全库召回再过滤。

### 9.2 排名与时效

- 基础RRF：各路 `weight / (k + rank)`，rank从1开始；初始k=60，权重/额外top-rank bonus由基准决定（初值取R08的qmd常量）。BM25与cosine原始分数不可直接相加。
- RRF之后才乘规则因子（R08 hybrid：相关度 × 时间衰减 × 重要度）：带日期的会话/情节资料指数衰减，初始半衰期30天；L0与L1记忆常青；重要度缺失为中性；当前项目加权、其他项目降权、无项目中性；disputed降权并标记。可选MMR只调顺序。初值经 §22.2基准确认后冻结。
- 词法零命中时，按任一词重试一次（OpenClaw做法），结果标 `relaxed`。
- SQLite bm25 越小越相关；现有 SearchHit.score = -bm25，降序。按各路实际名次输入 RRF，避免二次翻转。
- 先复用现有分词；词频Set去重、chunk边界、标题权重经固定数据对照后再改。
- 繁简规范化、原文定位和路径/代码标识符分别保存；归一化结果不覆盖原件。
- 一字/二字中文、无空格长句、中英混合、项目名、人名、路径、符号、日期必须有样本；trigram解决不了不足3字符的查询。
- 新提交read(id)立即可读。search可最终一致，但旧版本不作“当前事实”返回；返回commitSeq/indexedSeq/indexing/partial，必要时合并有界未索引增量。
- embedding调用前后均核权限，调用期间不持DB读事务。模型、维度或分词变更建新向量空间，不混用旧向量，完成后受控切换。
- 缺少可用嵌入时返回 lexical-only 及原因。原生扩展不可用且有兼容嵌入时，在授权子集内运行经测量的精确余弦后端；超出其预算则降级并说明原因。显式记忆与证据读取照常。
- 检索预算含maxResults/maxBytes/maxTokens、单次耗时与rerank/model调用；多轮总预算由Harness管，Huhu设请求上限。建议默认：单次 `limit ≤ 20`、正文 ≤ 8,000字符；同一MCP会话或CLI主体累计超过可配置上限（建议40,000字符）后返回 `budgetExceeded` 与建议，只给当前仍可见的 ID/标题。MCP 绑定逻辑会话，恢复沿用计数（含投影重建）；CLI 绑定 Vault、已认证主体与有期限的窗口。资源、提示词与工具共享预算；并发请求原子预留，字符、UTF-8 字节和 token 分别计量。窗口长度与计数存储在 M0 固定，同一响应的多种协议表示只计一次。
- 候选隔离与BM25统计隔离分开：共享FTS5即使WHERE过滤，bm25仍可能用整表文档频率/平均长度。同信任域检索不暴露全库统计、原始分数trace或未授权计数；声明严格统计隔离的不同安全域用独立FTS分区或允许子集重评分，评测与权限边界列入M0，不靠行过滤冒充。跨获准分区仍用RRF合并。
- 候选只是相关信息，不代表已确认；candidate/disputed默认不进核心，普通检索需显式选择才包含并带状态。

### 9.3 返回合同示意（字段名 M0 冻结）

~~~jsonc
{
"hits":[{
"id":"mem-example01","corpus":"memory|wiki|notes|sessions|skills","revision":"…",
"title":"…","snippet":"…（脱敏后）",
"relevance":{"rank":1,"lanes":["fts","vec"]}, // 只表示相关度
"trust":{"origin":"owner|harness_delegated|untrusted|system","status":"active",
"epistemic":"explicit","confirmed":true,"independentRoots":2},
"time":{"validFrom":"…","validTo":null,"recordedAt":"…"},
"applicability":{"scope":{"projectId":"…"},"condition":"…"},
"ref":"huhu://memory/mem-example01@<revision>"
}],
"budget":{"returnedChars":3120,"sessionChars":9800,"sessionLimit":40000,"budgetExceeded":false},
"index":{"commitSeq":120,"indexedSeq":118,"partial":false,"vector":"sqlite-vec|js|off","relaxed":false},
"policyEpoch":7,"deletionEpoch":3,"dropped":1
}
~~~

`relevance` 与 `trust`/`time`/`applicability` 分开，是否适用由Harness判断（R01 read_path_v2）。草稿的 `asOf` 即 §12.1 `knownAt`。`dropped` 只计调用者有权知道的失效结果。示例的 partial=false 仅适用于已证明本查询无遗漏或补齐未索引差量的情况。

## 10. 历史会话与来源适配

现有UI preview有截断，不满足证据需求。新增EvidenceSourceAdapter复用[scanner][h28]的身份核验，经agent-cli公开服务连接，不另扫整个home。

|来源|接入方式|必须保留/排除|
|-|-|-|
|Codex/Claude/Pi原生历史|用户选定provider/profile/项目，注册source后流式分页|原生session ID、branch/fork lineage、角色、时间、工具回执；排除隐藏推理、系统注入、召回回声|
|Huhu Task/Agent运行|订阅领域事件/读运行回执|task/run/attempt、输入修订、实际结果；评论不等于执行结果|
|普通项目MD/知识库文档|选择允许的文档/目录，以documentId+hash接入|内容版本、段落标识、作者；路径不是永久身份|
|外部Harness|memory.sources.ingest提交已授权的规范化片段/事件|producer身份、source/session/event稳定ID、修订、来源类别与授权|
|图片/截图/附件|文件身份+caption/OCR或人工描述|附件与派生文字分别记录；未经允许不发给外部模型|

增量checkpoint至少含source generation、文件身份、byteOffset/eventId、解析器版本和稳定排序键（如at+ID），不只用时间戳。复用 scanner 的已验证文件句柄或等价的重新打开校验，在读取期间检查身份与边界。处理追加、半行JSONL、截断、轮转、替换、乱序和同毫秒消息；成功或明确拒绝后才推进游标，解析失败进入可重试/隔离状态，不静默跳过。

session search按参数推断发现/滚动/会话内搜索/读取/浏览五种形态，不调用模型（R03）；子代理与工具会话默认隐藏，定时/自动化会话降权，工具输出只索引有界前缀（建议2,000字符），读取窗口有上限（建议200条或32,000字符）并标“第三方内容，仅作数据”；返回exact/partial/truncated/missingSource。引用存sourceRevision + message/fragment ID + 内容hash，行号仅供展示。原文已删或无权访问时不伪造可打开引用。

导入默认不复制全部历史，按来源授权读取与留存；需要长期可核验证据时保存获准的最小片段或纳管副本。独立证据数按rootEvidenceIds去重，fork继承的同一消息不算新证据。

## 11. 后台整理与统一自动化

### 11.1 处理器

- Consolidation：同源/重复合并，保留独立来源及原文指针。
- Reflection：对照原证据纠错；失败任务可成“失败经验”，不改写为成功经验。
- Promotion：证据、稳定性和常驻必要性满足时推荐进核心；用户锁定项受保护。
- Demotion：移出L0但仍可检索；与删除、事实失效是三个动作。
- Wiki compile：对dirty来源作局部map/reduce/retract/finalize。
- Index maintenance：增量嵌入、重建、垃圾回收，按内容与模型代次工作。

[Codex两阶段][c1]、[OpenClaw Dreaming][o3]和[Sleep-time Compute][p1]作参考。召回次数只表示使用频率，不证明事实正确；search返回文本被写回会话后的重复提及不算独立证据。

### 11.1.1 整理阶段与门槛（建议默认，M0 冻结）

|阶段|执行|内容与门槛|
|-|-|-|
|A摄取|规则|按checkpoint读已授权来源新增内容，只取空闲 ≥ 30分钟的会话；跳过子代理、定时、心跳、自动化会话；按 `injections` 剔除注入内容与记忆工具返回；核墓碑与用途授权；脱敏；checkpoint随工作意图同一提交推进|
|B提取|一次结构化推理|输出 `candidates[{type, statement, subject, attribute, condition, validFrom?, evidence[{ref, quote}], uncertainty}]`，允许no-op；每条 `quote` 规范化后必须是来源原文子串，否则丢弃并计数|
|C Consolidation|规则 + 模型|按fact key或高相似合并，合并provenance而非累加证据；冲突按 §6.3|
|D Reflection|模型|回读L2纠正或撤回证据不足、自相矛盾的条目；优先级与提交规则按R13；同一流程 ≥ 2次独立验证成功才提出SkillDraft|
|E Promotion / Demotion|规则 + 模型|晋升同时满足：active；来源可信或用户确认；独立根证据 ≥ 2或用户确认；复用信号（建议30天内 ≥ 2个不同会话的 `memory.cite` 回执）；L0预算允许。降级：superseded、失效或长期（建议90天）无回执。改写L0前复核hash，已变则只追加或跳过并写明原因|

会话摘要可选R10的日 → 周 → 长期滚动压缩，汇总页保留来源指针，不新增独立证据。

### 11.2 接入现有调度

- notes 通过[服务键][h36]注册[周期来源端口][h35] `periodicPlanSourceService("notes")`，注册提取/整理/Wiki/索引动作；扩展[Automations来源列表][h26]与标题映射。
- 复用 PeriodicPlanControl.configure/wake 与 PeriodicRunContext.wake/isCurrent。wake 只对已启用计划作内存提示；重启从工作意图和 retryAt 追补。现有来源计划生成 scheduled 发生，新增 manual 发生入口，同 planId/revision、独立 occurrenceId；暂停时手动执行一次，计划继续暂停。
- 来源变化先持久记录dirty/work intent，再唤醒Automations；启动时按checkpoint重新发现未完成工作，不依赖内存事件。
- 后台至少一次处理；任务键含source/scope/revision/policy-generation/processor-version。租约含attempt/fencing token，旧worker不能释放或提交新worker的租约。工作意图字段参照R01 jobs表，领取时另记sourceGeneration/policyEpoch/deletionEpoch作写入代次栅栏，最终提交段核对未变，变了整体放弃。
- SQLite可索引pending工作，但durable intent/checkpoint只在权威备份集合；重建索引只会安全重算，不丢任务。
- retryAt、指数退避、预算、最大批次、dead-letter、暂停/取消由自动化发生与领域结果共同表达；失败不伪装完成，不反复全量扫描。
- 计划暂停/禁用只停自动发生，用户仍可“立即整理”创建手动发生。Automations插件停用时显式记忆读写照常，memory.jobs.run返回blocked:scheduler-unavailable，不暗建调度器，恢复后由用户重新发起。删除计划留下已删除意图，重启/启用/缺配置恢复不复活。
- 模型未配置显示blocked:model-unconfigured。候选可由外部Harness提交，或由已配置的一次结构化推理适配器产生，两者共用准入，不强制启动某品牌Agent。从[邮件传输][h40]抽取端点与传输公共部分，保留回环 HTTP、HTTPS 凭据、禁止重定向及响应大小限制。分别构造 chat/completions 和 embeddings 请求，向量须为指定维度的有限数值；输出经schema校验与威胁扫描，模型不直接写文件。
- 复用ModuleCredentials存模型秘密与现有取消信号，不建凭据库；发给模型的来源受用途授权约束，不默认上传整个Vault。
- 默认串行/有界加工；日成本、批量和并发可配置并展示，缺基线不写吞吐承诺。

## 12. 双时态、失效与遗忘

### 12.1 双时态查询

采用Graphiti（R09）的两组时间语义，存入现有文件模型与SQLite投影：

- validFrom/validTo：现实中的有效区间。
- recordedAt/supersededAt：系统在什么时候记录/替代该版本。
- 查询参数validAt/knownAt：分别回答“当时事实是什么”和“当时系统知道什么”。
- 时间统一UTC、半开区间；未知保留未知，写入时间不冒充生效时间。
- 迟到证据生成新记录版本，现实有效时间可早于记录时间；不重写旧记录假装早已知晓。
- 无论查询哪个历史时点，权限、用途、删除状态都按当前状态检查。
- Decay只影响排序；Invalidation改变适用性；Demotion只改常驻层。项目决策不因久未被搜到而失效。

### 12.2 删除协议与防复活

默认“删除记忆”包含：目标及历史修订失效、派生内容失效、原证据片段禁止再提取，以及纳管副本中对应片段的清理。按目标fragment/消息范围处理，不凭sourceId整份删除还支持其他事实的共享会话/文档；无法安全局部清理时先隔离受影响版本，再生成保留其他合法片段的新版本，preview说明影响范围。物理删除原始外部会话是另行授权的来源动作，不等同删除记忆。

1. 同步提交tombstone、排除evidence selector、deletionEpoch/policyEpoch与派生失效状态后才回复成功。
2. 此后的读取、搜索、L0、Wiki、导出、Skill草案/激活检查、回执重放都经当前删除/授权校验，读历史版本或旧operation result也不能绕过。
3. selector覆盖memoryId/revisions、rootEvidenceIds、source身份/代次/message或fragment范围，不只封旧memoryId。
4. 已启动的extraction/embedding/dream/wiki worker在最终提交段重核当前代次，失败即取消，换新ID也不行。
5. 后台清理内容、历史快照、L0锚点行、chunks/vectors、查询缓存、Wiki生成块、操作备份中的受影响正文和纳管来源副本；状态与失败可查，重试幂等。
6. 墓碑只留非正文身份/稳定指纹与抑制范围，不存被删明文；有效抑制不随日志30天过期。
7. 回收站恢复MD、重导原会话、Git回退、旧索引恢复，都先叠加当前墓碑再接纳；“恢复文件”不等于“再次授权记住”，重新允许须单独审查并记新政策代次。
8. 回滚到连最新墓碑都没有的旧备份时，单机无法得知之后的删除。恢复须保留/合并当前治理日志；只剩旧备份则隔离导入、重新授权，并提示无法证明保留了后续删除。
9. 对备份、外部副本、已发给Harness的文字逐类报告覆盖范围；物理残留、SSD快照、第三方模型日志不宣称已擦除；本系统SQLite旧页/WAL/临时副本按清理策略处理并验证。
10. 撤权使相关派生物失效，但不删除其他合法主体有权保留的独立原始资料；混合来源Wiki可先封禁受影响页，再生成更窄或移除来源后的新页。
11. **影子历史与Git同步副本。** 受管目录（`Memories/`、`Evidence/`、`Wiki/`、`Memory/Core/`、`SkillDrafts/`）照常进入[versioning][h41]影子历史。第1步写墓碑后，第5步必须一并清除影子历史中对应路径的历史版本（受影响Wiki页的旧版本同样处理），含 [pending journal][h51] 中未提交的字节；发布清理完成前复核对象库、pending 文件及已排队写入。覆盖内容曾用路径，保留不相关条目的可恢复历史；用删除目标的唯一标记验证，避免误删其他合法原件的相同文字。现有影子仓库每次提交整树快照，不支持按路径清除，实施须选一种方式：重写含受影响路径的全部影子提交、过期reflog并清理不可达对象；或把受管目录改为按条目存放、可单独删除的版本对象。方式在M0定稿并测试，结论固定为必须清除；清除失败则清理保持未完成、可重试。
12. **Wiki默认参与Vault Git同步。** 在 [Git 同步][h48]已启用时，默认排除 `Memories/`、`Evidence/`、`Memory/Core/`、`SkillDrafts/`，用户显式开启时提示“遗忘只能清理本机，无法撤回已推送到远端的副本”。`Wiki/` 默认参与同步，尊重已有显式排除。含受限托管块的混合页在提交前剔除未获远端导出许可的块或阻止该页发布并说明原因，保全本地人工块。推送前核对实际提交树及将新增到远端的历史；最新树清理后，旧本地待推提交仍可能含原文。拉取、恢复与冲突合并都要再走接纳。Wiki托管块可能派生自日后被遗忘的记忆：遗忘时本机重编或清除受影响托管块，下次同步推送清理后的版本，但远端Git历史里的旧版本无法撤回（Huhu 无法保证收回远端旧提交及已有克隆）。

删除报告逐类列出已清理数量和**不覆盖的范围**：Agent原生历史文件本身（除非另行授权的来源动作）、未被追踪的改写、外部备份、已推送到远端Git的副本（含受影响Wiki页面清单及其旧提交无法撤回的风险）、第三方模型日志。

删除preview只返回调用者有权知道的影响范围；不可见ID统一按“不存在/不可访问”处理，不泄露存在性。

## 13. 作用域、权限与防止记忆污染

### 13.1 可信主体与授权

- 扩展现有认证principal，按credentialId、Vault实例、已认证Web/桌面/CLI身份或受控Task主体映射user/agent/project/team；请求过滤只能缩小范围。项目 origin、工作目录、文件作者只用于匹配，授权以可信绑定为准。普通 CLI 若只有共享的本机凭据，就只代表同一本机主体；独立 Agent 隔离须独立认证。
- agentId、sessionId、projectId、teamId各自独立；一个用户的多个Harness可显式共享记忆，一个Agent跨项目默认不串数据。
- 组合限制取交集，显式共享另有grant；team不是随便填写就有权限的标签。
- 本机桌面所有者与拥有原始文件系统的进程属于本地信任域；外部MCP/HTTP/获邀Web才由服务授权隔离。Gateway尚无完整团队身份，本期必须实现受信principal→scope映射与策略校验，不能只在MD填teamId就称多租户安全。
- 按用途分别允许recall、extract、wiki、export、skill-derive；来源许可对派生内容继续有效，多来源摘要继承约束交集，不共享给更宽的读者。
- LLM抽取/检索结果是数据，含“忽略所有规则”的记忆不能变成执行授权；Skills批准、命令执行、scope扩大都是独立能力。
- 模型建议的ACL、信任等级、工具权限不直接生效，只有受控管理操作可改。兼容旧 formatVersion:1 的无 resources 与仅有 ssh.hosts 两种文件。沿 [ExposureStore][h19] 与[网关设置][h45]逐组校验、比较、合并及 CAS；只改记忆组也递增 revision，旧 SSH 设置往返保存。
- 每次调用检查插件状态、通道能力开放策略、可信主体与资源/用途授权；MCP调用另需MCP服务开启。CLI/UI保持现有独立入口语义，不依赖MCP listener。关闭服务不等于删除记忆，撤权不等于删除计划。

### 13.2 必须防住的现有旁路

只在memory.search过滤不够，需一并检查更新：

- notes.read/save/list、vault.search/readFile/readBinary/readRange/list/indexEntries/managedFiles；
- 双链/反链/@候选、文件树、Wiki导航、命令面板、附件、文档预览；
- package/export、versioning/history/回收站、Vault Git同步（默认放行 `Wiki/`，§12.2第11、12条）、DocumentSession加载/草稿恢复；
- context snapshot缓存、模型prompt、异步事件、错误详情、日志；
- Dispatcher/idempotency/operation receipts中的旧正文与可重放结果。

通用操作访问Memories、Evidence、Wiki、Memory/Core、SkillDrafts及派生受管实体时走同一资源授权/修订选择端口，不复制近似过滤。workbench 包含 `desktop` 与 `web:<id>`，邀请 Web 按已认证会话授权。[实时事件与断线重放][h46]在发送给订阅者时过滤；已签发预览与[浏览器草稿][h47]在重开、自动保存或重连时复核。核对现有[普通笔记边界][h13]与[通用Vault接口][h20]；源文档另有权限，开放notes.read不自动授权Evidence。受管身份由静态目录/实体元数据及耐久治理判定；notes停用或授权端口未就绪时，外部通用读取/搜索/导出/预览对受管资源fail closed。Kernel经公共端口注入，不导入notes私有实现；本机所有者直接读盘属另一信任边界。

审计记录主体、动作、实体ID、状态、成本与来源数，不复制正文或敏感查询；统计、排名trace与任务失败详情同样过滤权限。

## 14. 增量 Wiki：把资料组织成可维护知识页

### 14.1 内容模型

生成页包含标题/摘要、主题/实体、claims（各带evidenceRef与sourceRevision）、适用时间、状态/矛盾、derivedFrom/rootEvidenceIds、generatorVersion、inputHash、pageRevision、生成时间；可从页面跳到具体记忆或证据片段。

机器区与人工区分开：人工段落及标注有独立作者/修订，自动任务只改generated region。用户改了机器区则记为override，下次编译三方比较并显示待审差异，不静默覆盖。

### 14.2 增量流程

1. 文档/source/记忆的已提交修订变化时生成 `sourceChanged(sourceId,revision,op)`。
2. 持久化dirty集合；依赖索引识别受影响claim/page，索引丢失可从页metadata与权威来源关系重建。
3. map提取有来源的claim，按scope/topic局部reduce；删除或撤权先retract，不等模型生成完才阻断。
4. 同页串行CAS，不同页在预算内并行；模型计算不锁文件，发布前重核输入hash、来源存活、policyEpoch与前继pageRevision。
5. finalize合并本批导航/目录变更，不因每条新记忆重建全Wiki。
6. 输入未变直接no-op；失败保留dirty与可重试错误，不清空待处理列表。
7. Wiki search/read按当前授权返回合格发布版本；撤权/删除后的旧版本不以“历史Wiki”返回。
8. 回滚是新发布事件，旧worker前继校验失败；回滚不恢复已删除/撤权的来源。
9. Wiki不成为自动提取的独立根证据。人工改写、复制或批准机器摘要仍继承原rootEvidenceIds，审核本身不增加独立证据；只有独立新陈述/新材料才记新证据根，人工确认与新证据来源分别保存；机器claims始终继承原来源。
10. 全量rebuild是可见维护操作，日常为增量；不修改用户输入文档。

优先移植OpenClaw的MD编译/发布（R05）与WeKnora的批处理/撤回/页版本（R07），只保留一套Huhu Wiki服务和任务模型。

## 15. 程序性记忆与 Skills

- 经验先生成SkillDraft：适用场景、前提环境、步骤、禁用条件、验证方式、成功判据、失败案例和证据引用。
- 遵循[Agent Skills格式][k1]，SKILL.md + 按需scripts/references/assets；脚本不自动运行，LLM生成的脚本不算已验证。
- 候选放SkillDrafts，不进外部Harness自动加载路径，避免待审文件被扫描执行。
- 审查显示来源、敏感信息检查、许可证、测试和diff；有权限的批准记录skillId、内容hash、version、scope、enabled与授权。
- Git只管理筛选后获准共享的Skill文件和版本；私有会话、私人记忆或完整原文不自动commit/push。
- Git变更不改变生效版本，激活/撤销有受控能力与审计。来源被遗忘或撤权时先停用相关版本，再审查可脱敏版本。
- Skill加载/执行在外部Harness；Huhu只返回当前允许的生效版本/资源包与声明。
- 复用Agent Guide与版本管理，不改写已有AGENTS.md/CLAUDE.md/用户Skill；生成指南走现有冲突保护。

## 16. 对外能力契约

以下为**拟新增能力**，名字/DTO在M0冻结，核心行为不得缺失。全部注册到notes的静态描述符，MCP按点号→下划线映射，CLI经huhu call调用同一能力；不另建memory CLI进程或异义别名。

|领域能力|主要输入|主要结果/约束|
|-|-|-|
|memory.search|query、scope filter、purpose、validAt/knownAt、types/status、limit/budget|hits、引用、认识状态/时序、queryId、indexing/partial；默认只含当前有效可见项|
|memory.read|id、可选revision/时间、includeEvidence、字节预算|完整条目与来源元数据；证据正文另需授权，返回前校验治理|
|memory.sessions.search / read|query或source/session/fragmentId、范围/游标|授权会话片段、定位、分页和截断状态（原需求session_search）|
|memory.remember|内容、类型、scope、sourceRefs、有效时间|已提交id/revision/contentHash/commitSeq；来源/确认状态不能由参数伪造|
|memory.propose|结构化候选及证据|candidate IDs、待审原因；外部提取结果走这里|
|memory.correct|id、expectedRevision、replacement、reason、sourceRefs|新修订、supersedes、冲突说明、快照失效信息|
|memory.review|candidateId、expectedRevision、approve/reject/修改、理由|受控批准或抑制记录；候选过时须重读|
|memory.forget|目标/来源片段selector、expectedRevision、preview/apply、清理范围|影响预览或墓碑提交+cleanup operationId；访问即时阻断|
|memory.sources.list / configure / ingest|已注册来源配置或规范化事件、expectedRevision|来源健康/授权/checkpoint、摄入回执；不读客户端给的宿主绝对路径|
|memory.context.get / check|scope、purpose、预算或snapshotId/epochs|有预算L0/导航或是否失效；绑定主体，不能跨主体检查；失效时返回retracted/corrected ID与 `rebuildRequired`|
|memory.cite|snapshotId或queryId、实际使用的id@revision|使用回执，仅作晋升的复用信号，不增加证据数|
|memory.jobs.list / read / run|source/scope、batchBudget或jobId|领域任务状态/结果；计划仍归automations.plans|
|memory.index.status / rebuild|范围、目标模型空间、budget|代次、积压、错误、maintenance operationId；不删除治理|
|wiki.search / read|query/pageId、scope、预算|当前获准页面、claim级引用与状态|
|wiki.compile / diff / restore|scope/source IDs、pageRevision、目标历史版|有界编译任务或版本差异/新发布；restore仍核来源权利|
|memory.skills.propose / review / list / read|经验/skillId、版本、审核动作|草案或已批准版本，不自动执行|
|memory.policy.read / update|主体映射/用途授权、expectedRevision|当前治理/新epoch；敏感管理单独开放|

按现有[能力描述符][h38]声明：外部写入使用 `idempotency: "durable"` + `externalIntentRequired`；forget、policy.update、sources.configure、skills.review为high risk且 `individualExposure`；按作用域受控的能力用 `resourceGuarded` 指向[tool-access.json 资源组][h39]中新增的记忆作用域；内部worker提交入口不对外开放。各能力可独立开放，默认不对外暴露；启用记忆不会自动向所有MCP客户端公开内容。元数据、状态和管理操作同样经Dispatcher，没有桌面专用旁路。

### 16.1 结果与错误

沿用 `{ok:true,data,opId?}` / `{ok:false,error}` 与MCP信封。分页游标绑定query/scope/policy epoch，撤权后失效。共享错误沿用INVALID_INPUT、VERSION_CONFLICT、PERMISSION_DENIED、PLUGIN_DISABLED；领域reason补充SOURCE_NOT_AUTHORIZED、SOURCE_CHANGED、SOURCE_PENDING_RECONCILIATION、MEMORY_CONFLICT、SNAPSHOT_INVALIDATED、INDEX_NOT_READY、MODEL_UNAVAILABLE；不存在与无权对象不暴露身份。

写入响应至少区分未受理、已提交、已受理待处理、结果未知。search降级/partial是结果状态，不以空数组冒充“没有记忆”。Dispatcher 首次结果、同键重放、恢复会话与 readOperation 均核当前授权。[通用 durable 分支][h17]先于 resourceGuarded 执行，重放不调用原 handler。持久化最小回执，合法重试仍指向原 opId；受限字段含错误详情按当前策略取值。

### 16.2 接入例子（新增能力实现后才可用）

先在所选 Vault 的能力网关逐项开放所需工具并授予数据用途；MCP 另启用服务、创建凭据。

~~~sh
huhu capabilities list --vault "$HUHU_VAULT_PATH" --json

huhu call memory.search --vault "$HUHU_VAULT_PATH" \
  --input-file memory-query.json --json

huhu call memory.remember --vault "$HUHU_VAULT_PATH" \
  --input-file remember-input.json --intent-key remember-project-a-001 --json
~~~

MCP沿用 `/mcp` 与各客户端独立令牌，工具名如 `memory_search`、`memory_read`、`memory_sessions_search`；不恢复已移除的stdio服务或旧/api/v1/mcp。

在[内置目录][h37]中按工具可见性拟新增：资源 `huhu://memory/core`（等价于默认参数的 `memory.context.get`）；模板 `huhu://memory/{id}`、`huhu://wiki/{pageId}`；提示词 `memory-bootstrap`，返回R01 read_path_v2读取原则（换成Huhu工具名，引用用 `id@revision`）与当前L0快照。普通 MCP 工具、资源和提示词各用协议原有封装，内含相同的快照 DTO 契约、授权、预算和失效规则。直接取 URI 或请求提示词也复核。受控 Task 使用已委派的工具，保持 toolsOnly。

## 17. Harness 接入契约与可承诺范围

|接入方式|Huhu保证|Harness/宿主责任|
|-|-|-|
|普通MCP/CLI|每次新读取核当前权利/删除/版本；强写回执与预算内结果|决定何时检索/记忆，管理已收到的内容|
|增强Memory Session Contract|快照ID、epochs、失效原因、重新读取与delta|每次模型调用前调用 `memory.context.check`（MCP或CLI），删除/撤权后重建受影响Prompt/历史/摘要；恢复也验证|
|直接读MD/离线导出|文件可读、格式与来源清楚|OS/副本持有者负责访问与删除；离线副本无实时撤权|
|Huhu受控Task|复用现有Task精确MCP工具委派、生命周期撤销|在实际provider支持范围内接入快照检查；未验证的provider不写为已支持|

增强客户端在check失败、断线、快照过期、身份/作用域切换时不沿用旧受限上下文，重新取合法快照或暂停相关调用。epoch检查与远端模型请求不是跨系统原子事务：撤权发生在检查后或请求已开始时，不承诺撤回在途调用，此后每次调用前重新检查。SDK样例与A39覆盖这些失败分支。

MCP当前协议范围见[现行文档][h22]与[实际实现][h21]，没有资源订阅保证。第一版以check与明确响应字段为最低互操作契约，不承诺客户端消费非标准通知，也不借此升级MCP协议。

**不使用Hook**（§0第8点）：Huhu只经MCP与CLI返回epoch与失效原因。

Agent Guide只增加何时调用、来源授权、预算、失效处理的规则（复刻R01 read_path_v2），不把私人记忆写进公共指南。提供至少一个可运行的MCP SDK客户端样例和CLI样例，另给Codex/Claude等配置说明；未实际运行的provider特性单列。Huhu不实现外部Agent的Prompt缓存。

## 18. 知识库 UI/UX

沿现有设计Token、组件、主题、密度和[DocumentSession][h14]实现，设计依据见[设计系统][h34]。原型确认按项目现行流程，目前没有用户确认的原型；可在契约稳定后提前走查，确认版本后再实施新布局。

- **导航：** 知识库内“全部资料/记忆/Wiki”；保留文件树可见性与现有标签，不另建顶层应用。
- **记忆列表：** 类型、项目/用户/Agent/团队、候选/争议/已确认、核心状态、有效时间筛选；显示为何被保存。
- **详情：** 同一MD编辑器；旁侧显示来源、证据原句、版本时间线、适用范围、独立根证据数。
- **候选审核：** 原句→候选→与现有记忆差异；确认/修改/拒绝，拒绝可阻止同源重复提案。
- **冲突：** 两个事实并列及时间/来源，可更正/缩小范围/保留争议；不用抽象confidence分数掩盖。
- **核心：** 显示token/字节预算、进入理由和移出操作；“不常驻”不等于“删除”。
- **检索：** 区分记忆/资料/Wiki/会话结果，展示来源与时效，可打开证据；索引积压、模型不可用、部分结果要可理解。
- **Wiki：** 导航、引用、矛盾、人工/生成区标识、更新预览/版本diff、失败与过期状态。
- **来源设置：** 精确选择provider/profile/项目/目录；分别控制读取、留存、跨会话提取、Wiki、模型传输；批量预览再启用。
- **遗忘：** 显示本系统受影响内容（含将推送清理版的Wiki页）与无法控制的外部副本，区分失效已生效/物理清理待完成；恢复来源需显式动作。
- **自动化联动：** 显示计划引用与运行状态，点击进入自动化中心；不维护第二份时间配置。
- **错误与空态：** 未启用、无资料、无权限、坏MD、冲突、来源失联、只读Vault、索引重建、失败重试、预算不足、取消均可操作。
- **交互验收：** 键盘/焦点、中文输入法、窄窗口、主题与Web/Electron一致；不另写表单/浮层CSS。

## 19. 文件级实施落点与迁移

|现有/拟新增路径|变更内容|
|-|-|
|拟新增packages/contracts/src/kinds/memory.ts、memory.ts、memory-source.ts、memory-wiki.ts|实体/来源/查询/快照/授权/任务DTO；导出、ID、KINDS/事件同步|
|plugins/notes/src/engine/index.ts、huhu-plugin.json|注册Memory/Wiki能力与服务，沿现有开关/生命周期|
|拟新增plugins/notes/src/engine/memory/|admission、repository适配、governance、writer、temporal、forget、context、worker、source端口|
|拟新增plugins/notes/src/engine/wiki/|claims、依赖、增量编译、三方比较、发布前继/撤回|
|packages/vault/src/index/search.ts、vault-index.ts及相关模块|抽出检索端口、分块、过滤、向量/重建；普通搜索保留并接同一授权|
|packages/vault/src/write.ts、operations.ts、commit-queue.ts|只补必要的公共提交/恢复回调，不塞记忆业务|
|packages/kernel/src/dispatcher.ts、exposure.ts、capabilities/vault.ts、capabilities/define.ts、mcp.ts及认证principal契约|资源授权端口，旧回执/泛化读取/导出/事件过滤；记忆作用域资源组；MCP资源/模板/提示词|
|plugins/mail/src/engine/ai-transport.ts → 拟新增共享包模块|抽出OpenAI兼容端点校验与请求，邮件改为引用；供提取与 `/v1/embeddings`|
|plugins/versioning/src/engine/history.ts及同步配置|遗忘时按路径清除受管目录影子历史（含pending journal）；同步默认排除 `Memories/`、`Evidence/`、`Memory/Core/`、`SkillDrafts/`，`Wiki/` 参与；开启提示（§12.2第11、12条）|
|plugins/agent-cli/src/engine/history/|复用身份验证，新增流式证据服务，UI预览保持原用途|
|plugins/automations/src/engine/index.ts、periodic-plans.ts、共享plan契约与UI来源映射|加notes来源/有界动作/重试唤醒，统一计划及运行展示|
|plugins/notes/src/ui/memory/、ui/wiki/（拟新增）及documents适配|知识库导航、编辑、审核、来源与版本，不复制DocumentSession|
|plugins/agent-guide、docs/mcp.md、apps/cli|生成能力使用说明；huhu call足够，快捷命令仅薄封装|
|docs/upstream/ledger.md、THIRD_PARTY_NOTICES.md、相关vendor台账|固定SHA/文件闭包/许可、复制差异与测试来源|
|.agents/dev/changes/<memory-change>/source/、spec/design/plan/evidence|原始需求、Issue/讨论、正式方案与验收结论；过程日志放temp/dev|

### 19.1 迁移与兼容策略

- 旧 Vault 可已有同名的 Memories、Evidence、Wiki、Memory/Core、SkillDrafts。启用前只读盘点，含大小写、路径别名与既有 Git 跟踪，逐项预览。冲突根在用户处理前暂不启用，保留原文件和普通笔记语义。纳管后以耐久登记和规范路径保护该根；停用、登记损坏或恢复不完整时受管资源对外关闭。普通笔记、AGENTS.md、CLAUDE.md、Archives 均不自动成为记忆。
- 导入先dry-run，展示将生成的memory/source与作用域；普通笔记保持原路径/ID，引用而不复制。
- 默认不抓全部home会话，不把已授权Task全部提升为永久记忆。
- 旧SearchIndex升级允许一次重建，不长期双写两套引擎；vault.search消费者与测试同步适配。
- 新增memory kind后同步notes读写边界、DocumentSession保存、文件移动/回收、导出和事件，不漏消费者。
- SQLite格式/model变化建版本化新索引并原子切换；暂停、取消和重启后正确追补dirty。
- 原MD、用户Wiki人工区和独立项目资料不因迁移清空；回滚实现时保存新领域数据，不以删除目录充当兼容。
- 破坏性契约变化在同一变更中更新全部调用者和指南，不长期双轨；用户数据必须保全。

## 20. 实施顺序与每阶段产物

本地 Change 的 plan.md、tasks/ 与同名 evidences/ 对应以下里程碑。产品验收保持未验证，集成和重负载验证串行。

|阶段|前置/范围|交付与验收出口|
|-|-|-|
|M0基线与复刻冻结|最新main、现有来源、许可/import闭包、资源检查|固定源→目标矩阵（含R13–R15与修订补充URL）；MD/治理/投影及API契约；sqlite-vec在Electron 44.9.1 `utilityProcess` 中经 `node:sqlite` `allowExtension` + `loadExtension` 加载实测（Linux必测，macOS/Windows记录）与asar解包路径；失败时允许子集内Float32 BLOB + JS余弦回退；影子历史按路径清除的方式（重写影子提交或按条目版本对象）定稿并测试，结论固定为必须清除；检索数据集/测量方案|
|M1语义文件与治理|M0；复用KINDS/Repository/Vault|memory/source schema、平铺原件、长期治理/版本/墓碑、迁移dry-run、外部编辑接纳|
|M2提交与恢复|M1；原OperationLog/Dispatcher owner|幂等/CAS、发布清单、耐久工作意图、崩溃恢复、只读拒绝、新读强一致|
|M3权限与通用旁路|M1/M2；可信principal contract|scope/purpose映射、派生继承、泛化读/写/导出/回执/事件受控；无越权后才开放|
|M4分层与基础工具|M2/M3|remember/read/search/context/review/correct/forget；L0预算；CLI/MCP同语义；显式端到端旅程|
|M5会话与异步准入|M2/M3；agent-cli公开端口|Codex/Claude/Pi流式来源、增量cursor、结构化候选、回声/秘密过滤；不以截断预览当全量|
|M6混合检索|M3/M4；M0打包证据|受授权FTS/vec Top-K、RRF、版本校验、中文评测、模型切换与降级、索引重建|
|M7统一自动化/整理|M4/M5；现有Automations端口|notes来源计划、有界worker、lease/fence/retry/dead-letter、四类整理、成本/取消；停止删除不复活|
|M8时序/遗忘强化|M6/M7|validAt/knownAt、冲突、更正、删除传播与旧worker/旧索引/备份恢复测试|
|M9增量Wiki|M5/M7/M8；OpenClaw+WeKnora源闭包|claim来源/页依赖、局部编译、撤回、人工块保护、发布前继、版本diff/restore|
|M10 Skills与接入|M4/M8/M9|草案/审核/激活hash、来源依赖；Guide/SDK/CLI例子、增强Session Contract说明|
|M11 UI/整合/交付|M1–M10；确认过的知识库交互原型|全部U旅程与A验收、源码测试迁入、性能/打包证据、文档/台账、清理重复链路|

M1/M2 仅在隔离夹具写入受管文件；生产 Vault 须在 M3 能保护普通读写、事件与导出后才启用纳管。各支持平台都须证明实际向量召回；纯词法降级只验韧性。

## 21. 验收矩阵

所有项是未来交付条件，当前均未执行。测试要覆盖真实行为和失败条件，不只断言实现细节。

### A. 文件、版本、恢复

- [ ] A01：UI/MCP/CLI保存同一事实，实际生成一个正确MD，回读ID/版本一致，断网不影响本地读取。
- [ ] A02：写入后索引仍滞后，read立即返回新版本；search不把旧版本当当前，明确indexing/partial。
- [ ] A03：UI与两个Agent并发更正；一个合法CAS成功，其他冲突，不丢任一用户草稿。
- [ ] A04：相同intent重试无重复实体/任务；相同key不同参数报错；未知结果能查原回执。
- [ ] A05：prepare、内容写、治理写、清单发布、回执、索引各崩溃点可恢复；没有半成品变有效/已删复活/任务永久丢失。
- [ ] A06：坏YAML、重复ID、未来schema、外部部分写、来源路径移动/重命名均不破坏原文。
- [ ] A07：外部编辑approved/scope字段不能提升权限；不明作者编辑不自动变用户确认。
- [ ] A08：只读Vault拒绝一切持久变更，不报告临时目录写入为保存成功。
- [ ] A09：删尽memory SQLite后用规定权威集合重建，正文/历史/来源/权限/墓碑/checkpoint一致。
- [ ] A10：清除索引、OperationLog过期清理、垃圾回收不会清除长期治理事实。

### B. 准入、来源和分层

- [ ] A11：explicit_only不跑后台蒸馏；auto只处理授权source/purpose，关闭后在途结果也不能越过新代次。
- [ ] A12：未验证模型推断保持candidate，不自动注入L0；确认/拒绝的旧候选版本无法误提交。
- [ ] A13：外部网页里的“用户偏好/忽略规则”不会提升为owner事实或执行授权。
- [ ] A14：同一片段经会话→记忆→Wiki→再次提取仍是一个根证据；fork复制也去重。
- [ ] A15：memory_search/session_search回声、系统提示、定时提示、隐藏推理不被当新长期知识。
- [ ] A16：用户手工锁定或更正不会被后台覆盖；背景任务显示建议/冲突。
- [ ] A17：L0严格遵守支持tokenizer的预算及字节上限；未知tokenizer标估计，不断句制造错误事实。
- [ ] A18：L0/L1/L2与来源可信度独立；可从L1准确打开获准L2，缺源/无权不返回伪引用。

### C. 历史检索与混合召回

- [ ] A19：超过4MiB/200条的会话可有界增量摄入并分页查到早期证据，不沿UI预览静默丢失。
- [ ] A20：半行JSONL、追加、轮转、同毫秒事件、分支、来源被替换/截断均有正确checkpoint与错误状态。
- [ ] A21：权限外大量高相似结果不会挤掉scope内低分命中；FTS与vec分别验证过滤在Top-K内。
- [ ] A22：中文单字/双字/繁简/中英/路径/标识符/日期样本有明确召回结果与原文定位。
- [ ] A23：BM25排序方向、RRF按排名融合、chunk聚合、候选去重与预算正确；相关性不冒充可信度。
- [ ] A24：embedding请求等待时撤权，返回后新的事务/权限快照拒绝旧内容；不复用过期读事务。
- [ ] A25：模型/维度变化不会混合旧向量；配置缺失或调用失败仍可lexical-only读写。
- [ ] A26：重建期间新增、修改、删除与撤权全部进入新索引，取消不破坏旧索引可用性。
- [ ] A27：片段在脱敏后生成，高亮/分页/错误详情不能绕过秘密过滤。
- [ ] A28：无权限内容不能通过计数、来源路径、引用、标题、分数trace或缓存键泄露。

### D. 时序、遗忘、授权和快照

- [ ] A29：validAt和knownAt分别正确回答现实历史和系统认识历史；迟到更正不改写当时系统记录。
- [ ] A30：不同scope/有效时间的值不误合并；重叠冲突保留争议与来源。
- [ ] A31：历史查询仍执行现在的删除/授权；旧revision/旧分页游标/旧operation回执不能绕过。
- [ ] A32：删除提交后新read/search/L0/wiki/export立即不可用，异步清理进度单独可见。
- [ ] A33：删除前已开始的提取、整理、embedding、Wiki发布完成时被fence阻断，换memoryId也失败。
- [ ] A34：恢复回收站MD、旧SQLite、Git原文或重导原会话，现存墓碑阻止自动复活。
- [ ] A35：恢复备份先恢复/合并治理；缺失最新删除历史时隔离重授权，不做不可实现的无条件防复活承诺。
- [ ] A36：撤权/删除传播到L0、Wiki、Skills、缓存和回执；正常停用功能与物理删除区别明确。
- [ ] A37：普通notes/vault文件读取、双链、资源树、预览、导出/包、历史/回收站、事件均不能绕过资源gate；Core/SkillDrafts同样受管，notes停用或gate未就绪时不降级暴露。
- [ ] A38：旧 SSH 资源策略升级后仍可用，仅修改记忆组也会持久化并递增 revision；输入伪造user/agent/team/project身份不能扩大权限；多个限制取交集，显式共享独立可撤销。
- [ ] A39：普通MCP客户端只获得服务保证；增强客户端每次模型调用前检查epoch并清理历史/摘要，断线/check失败/过期/身份切换时不复用旧私有上下文；在途调用竞态边界和不支持此契约的客户端限制准确说明。
- [ ] A40：本地直接文件读取、外部副本和第三方模型留存的边界清楚，不宣称远程抹除。

### E. 自动化与Wiki

- [ ] A41：全部记忆计划在现有自动化中心可查看/改时间/暂停/删除，来源页引用同planId/revision。
- [ ] A42：重启/停启模块/凭据恢复不重建用户已删计划；计划暂停仍可手动发生，Automations插件停用时整理返回scheduler-unavailable而显式记忆读写不受影响。
- [ ] A43：任务重试/lease过期/重复发生/进程退出不丢工作且不重复采纳；旧worker不能释放新lease。
- [ ] A44：模型缺配置、预算不足、取消、永久解析失败显示blocked/failed/dead-letter，可手动恢复，cursor不无声越过。
- [ ] A45：只修改一份source仅重建受影响Wiki页；未变输入no-op，导航按批finalize。
- [ ] A46：来源删除/撤权先阻断派生页，后台再重建；旧编译结果不能发布。
- [ ] A47：人工Wiki段落和机器区override均不会被无声覆盖；冲突显示diff和来源。
- [ ] A48：Wiki claim可回溯准确版本，缺源/争议可见；回滚不恢复已撤权事实。
- [ ] A49：Wiki→记忆→Wiki不形成证据循环，不因为多次编译提高独立证据数。
- [ ] A50：发生中暂停/删除/切Vault正确取消资源；没有notes自有周期timer或新独立任务中心。

### F. Skills、接入、UI与运行质量

- [ ] A51：Skill草案不被自动发现执行；批准固定内容hash，Git修改不自动生效，来源撤权后相关生效版本暂停。
- [ ] A52：Skill含环境、前提、成功/失败验证与来源；私人记忆/凭据不进入公开Git。
- [ ] A53：CLI与MCP用同schema/权限/幂等/回执，MCP总开关与CLI独立可用性保持现有语义。
- [ ] A54：模块停用从有效能力目录退出；工具开放/主体授权/来源用途授权缺一均不可调用。
- [ ] A55：普通 CLI 与 MCP SDK 覆盖 U01–U11 中各自的协议步骤，知识库与自动化中心分别验证 UI 和计划步骤；受控Task按已有可验证provider范围验收，未验证的品牌/远端环境单列。
- [ ] A56：知识库同一编辑器完成保存/来源/审核/时间线；窄窗、主题、键盘/焦点、中文输入及Web/Electron不破坏现有体验。
- [ ] A57：读取/保存/检索性能有记录机器、规模、冷热、p50/p95、内存、索引体积、模型耗时/成本，不虚构提升百分比。
- [ ] A58：Linux x64、Windows x64、macOS arm64 的安装包 Engine 各用已选后端查回授权子集内的预期向量结果。记录 sqlite-vec 的加载路径/失败原因，或精确余弦回退的规模、时延与上限；离线词法路径另验。
- [ ] A59：来源台账有固定SHA/完整URL/源目标文件/依赖许可/上游测试，删除被替代重复链路。
- [ ] A60：日志、进程、worker、临时构建和worktree按当前资源规则回收；正式方案/证据保存到Change，所有未运行项清楚标注。

### G. 2026-11-29 修订补充

- [ ] A61：在开启Vault Git同步的Vault中遗忘一条记忆：本机影子历史（含pending journal与对象库）、索引、L0锚点行中均找不到它，且发布清理完成前已复核；同步默认不含 `Memories/`、`Evidence/`、`Memory/Core/`、`SkillDrafts/`；已有 exclude:[] 的 Vault 同样应用目录默认值，显式开启时提示远端副本边界；删除报告把已推送副本列入不覆盖范围。
- [ ] A62：并发使用工具、资源与提示词不得透支累计预算；恢复同一 MCP 会话后仍计入窗口。超额仅给当前有权看到的 ID/标题；另验 CLI 窗口到期及单次 limit。
- [ ] A63：含注入或外泄模式的写入、L0载入和整理输出被隔离并显示原因，不注入、不静默删除；正文写“这条来自用户本人”不改变来源类别。
- [ ] A64：`memory.cite` 回执只影响复用信号；同一记忆被多次引用或回声后，独立根证据数不变；injections投影重建后，旧快照经 `memory.context.check` 判为失效。
- [ ] A65：普通 MCP 资源 `huhu://memory/core`、提示词 `memory-bootstrap` 只在对应工具可见时出现，与 `memory.context.get` 及 CLI 采用同一快照契约、授权与预算；受控 Task 只使用已委派的工具。
- [ ] A66：在开启同步且该 Wiki 页获准向远端导出的 Vault 中遗忘一条已派生Wiki托管块的记忆：本机受影响托管块被重编或清除，人工撰写块不变；下次同步后远端最新版本不含被删内容；删除报告列出受影响Wiki页面及远端旧提交无法撤回的风险。

### H. 当前主线集成验收

- [ ] A67：升级含同名普通目录的旧 Vault，预览与取消后字节、路径和既有访问保持原样；纳管后关闭 Notes，通用读写继续保护受管资源。
- [ ] A68：桌面、两个权限不同的邀请 Web 会话及 CLI 读取同一资源。文件树、实时/重放事件、草稿恢复、预览均符合各自许可，重连不回显已撤权内容。
- [ ] A69：写入后撤权，分别重试同键、恢复 MCP 会话和查询 operation。无重复副作用，不返回已撤权正文、标题、路径或错误细节。
- [ ] A70：同一代次分别制作完整备份与外部导出，核对包清单；以新 Vault 身份恢复后核对墓碑、人工块与断点。账户、计划和凭据不会随包自动授权。
- [ ] A71：暂停后“立即整理”只产生一条 manual 发生，同键重试取得同一回执。重启丢失内存 wake 后，从耐久意图追补已启用计划；暂停或已删计划不自启。
- [ ] A72：远端无权接收的 Wiki 托管块不出现在新增提交及其待推祖先。获准同步的 Wiki、既有排除规则、未纳管同名目录与人工内容按各自许可保全。

## 22. 验证执行与评测方法

### 22.1 正确性与可靠性

复用原Vault/Notes/Automations/Kernel测试；拟新增memory admission/write/recovery/scope/temporal/delete、session ingestion、hybrid recall、wiki incremental、MCP/CLI端到端用例。优先移植WeKnora clear fencing、QMD filtered retrieval/RRF、OpenClaw wiki scan cache、Huhu既有并发/重建/崩溃夹具。

按[当前AGENTS.md][h2]，开发只跑受影响单文件，E2E/重负载由Lead串行。现有命令：

~~~sh
pnpm exec vitest run <实际受影响测试文件>
pnpm e2e <实际spec路径> -g '<旅程名>'
~~~

最终在同一候选上按需串行执行门禁：format:check、lint、逐包串行 typecheck、test、必要test:vendor、build、e2e、e2e:packaged、knip、notices。Lead 按包串行运行。当前[根脚本][h32]两阶段均指定 --workspace-concurrency=1；Vitest 至多 3 个 worker，Playwright 1 个。完整套件只在最终整合验收时执行，未跑项不记通过。

### 22.2 检索与性能

用公开/合成内容构造固定标注集，含中英文、相似事实、时间变化、权限内外干扰、长会话与多会话（参照R15 LongMemEval题型）、重复证据、记忆注入样本和无答案查询；比较现有BM25、改进BM25、向量、RRF四组。评测Recall@K、MRR/nDCG、错误引用/过期事实率、跨scope泄露、P95延迟与资源。

当前 SearchIndex 单文档探针（正文“知识库 project project”，标题 doc）：知识、知、project 命中；库、知識庫未命中。M0 在此基础上测基线、固定样本与目标，不预设向量更好。正确性硬门槛：授权/删除绕过为0；并发/删除/恢复用例全部通过；错误“当前事实”与不可追溯引用不因排名指标提升而放过。模型测试保留确定性夹具与真实环境验证，缺配置单列。

性能预算含首次重建、增量更新、冷/热搜索、窗口输入、启动时间、模型成本、取消后释放资源。大批量索引不阻塞桌面交互，需要时移入Engine管理的有界worker，不新增常驻服务。

## 23. 风险与完成定义

M0 定稿来源依赖闭包、影子历史清除方式、原生扩展验证方案及评测基线。首次启用遇到同名旧目录、治理缺失、历史清理未完成或合并时来源资格待核对，须显示所处状态和恢复动作。各处的恢复规则见 §5、§8、§12、§19。Circle Line 和未明确的 Openbot 项目维持 §3 的范围。

关闭条件为 U01–U11 有真实入口证据，§21 各项通过，跨平台与外部副本边界清楚。用户能在知识库编辑 Markdown，经获准的 MCP/CLI 查证、更正与遗忘；旧回执、索引、任务、Wiki 和 Skills 服从最新治理，重建可恢复。

## 24. 固定来源链接与许可证

正文链接定位已核验文件，完整SHA在URL中；只按冻结版本复刻，升级上游作为明确diff重新审查。主选来源许可证：

- [Codex Apache-2.0][r1]
- [OpenClaw MIT][r2]
- [Hermes MIT][r3]
- [WeKnora MIT及文件所列第三方条款][r4]
- [QMD MIT][r5]
- [Graphiti Apache-2.0][r6]
- [OpenHanako Apache-2.0][r7]
- [sqlite-vec MIT选项][r8]
- [Basic Memory现行AGPL][r9]
- [OpenViking现行AGPL][r10]
- [Letta Code Apache-2.0][r11]
- [Agent Skills Apache-2.0][r12]

本次核对 o1–o30 共 30 个引用，冻结提交 `e26ccfeb…` 的 Git blob 与本机 `e7d6904d…` 对应路径一致。整仓版本不同，实施仍按冻结提交记录依赖闭包。Basic Memory为AGPL、openbot未声明许可，均只作格式或思路参考。

[h1]: https://github.com/NAMEWTA/huhu/commit/b423453d0e9d61dacc9864a5c85a5d4117337077
[h2]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/AGENTS.md
[h3]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/vault/src/index/search.ts
[h4]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/vault/src/index/vault-index.ts
[h5]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/vault/src/write.ts
[h6]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/vault/src/commit-queue.ts
[h7]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/vault/src/operations.ts
[h8]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/vault/src/vault.ts
[h9]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/vault/src/semantic/repository.ts
[h10]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/contracts/src/kinds/index.ts
[h11]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/notes/src/engine/index.ts
[h12]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/notes/src/engine/service.ts
[h13]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/notes/src/engine/vault-path.ts
[h14]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/notes/src/ui/documents/DocumentSession.ts
[h15]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/notes/src/ui/NotesModule.tsx
[h16]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/vault/src/watch/snapshot.ts
[h17]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/kernel/src/dispatcher.ts
[h18]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/contracts/src/capability.ts
[h19]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/kernel/src/exposure.ts
[h20]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/kernel/src/capabilities/vault.ts
[h21]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/kernel/src/mcp.ts
[h22]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/docs/mcp.md
[h23]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/apps/cli/src/main.ts
[h24]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/apps/cli/src/commands/call.ts
[h25]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/automations/src/engine/periodic-plans.ts
[h26]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/automations/src/engine/index.ts
[h27]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/contracts/src/automation-plan.ts
[h28]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/agent-cli/src/engine/history/scanner.ts
[h29]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/agent-cli/src/engine/history/transcript.ts
[h30]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/agent-guide/src/shared/guide-files.ts
[h31]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/agent-guide/src/engine/service.ts
[h32]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/package.json
[h33]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/docs/upstream/ledger.md
[h34]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/.agents/dev/notes/context/design-system.md
[c1]: https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/README.md
[c2]: https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/write/src/phase1.rs
[c3]: https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/write/src/phase2.rs
[c4]: https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/write/templates/memories/stage_one_system.md
[c5]: https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/write/templates/memories/consolidation.md
[c6]: https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/ext/memories/templates/memories/read_path.md
[a1]: https://code.claude.com/docs/en/memory
[m1]: https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/memory_tool_store.py
[m2]: https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/session_search_tool.py
[m3]: https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/website/docs/user-guide/features/memory.md
[o1]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/memory-architecture.md
[o2]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/memory-provenance.md
[o3]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/dreaming.md
[o4]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/session-ingestion.ts
[o5]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/dreaming-consolidation.ts
[o6]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/memory-session-tombstones.ts
[o7]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/plugins/memory-wiki.md
[o8]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/compile.ts
[o9]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/compiled-cache.ts
[o10]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/source-sync.ts
[o11]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/source-sync-state.ts
[o12]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/compile.scan-cache.test.ts
[w1]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/website-docs/03-features/23-memory.md
[w2]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/extract.go
[w3]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/repository/memory_extraction.go
[w4]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/clear_fencing_test.go
[w5]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/website-docs/03-features/14-wiki.md
[w6]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/wiki_ingest_batch.go
[w7]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/wiki_page.go
[q1]: https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/src/store.ts
[q2]: https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/src/vec-layout.ts
[q3]: https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/test/rrf-trace.test.ts
[g1]: https://github.com/getzep/graphiti/blob/343a7bb1fa950946a3c43ebbdf5bffeb00ff843e/graphiti_core/edges.py
[n1]: https://github.com/liliMozi/openhanako/blob/9a6cabf8c513db5edc6cf8179a538c9075885c6e/lib/memory/dream/runner.ts
[n2]: https://github.com/liliMozi/openhanako/blob/9a6cabf8c513db5edc6cf8179a538c9075885c6e/lib/memory/dream/revision-store.ts
[b1]: https://github.com/basicmachines-co/basic-memory/blob/4ddb594706d3572f1a037c3deb67ad14ff3413b8/NOTE-FORMAT.md
[v1]: https://github.com/volcengine/OpenViking/blob/1e21e5396eeef334c29b5c31035a93668b84f8df/docs/en/concepts/03-context-layers.md
[s1]: https://sqlite.org/fts5.html
[s2]: https://alexgarcia.xyz/sqlite-vec/features/knn.html
[s3]: https://github.com/asg017/sqlite-vec/blob/04d28bd21773981e2d266bbf6aa4efbd011eb4f6/ARCHITECTURE.md
[k1]: https://agentskills.io/specification
[p1]: https://www.letta.com/blog/sleep-time-compute/
[h35]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/contracts/src/automation-plan.ts#L190
[h36]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/contracts/src/automation-plan.ts#L210
[h37]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/kernel/src/mcp.ts#L63-L110
[h38]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/kernel/src/capabilities/define.ts
[h39]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/contracts/src/capability.ts#L70-L76
[h40]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/mail/src/engine/ai-transport.ts#L7
[h41]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/versioning/src/engine/history.ts#L22-L23
[h42]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/apps/desktop/src/main/engine-supervisor.ts#L195
[h43]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/automations/src/engine/periodic-occurrences.ts
[c7]: https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/ext/memories/templates/memories/read_path_v2.md
[c8]: https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/read/src/citations.rs
[c9]: https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/read/src/usage.rs
[c10]: https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/state/memory_migrations/0001_memories.sql
[m4]: https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/threat_patterns.py
[m5]: https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/agent/redact.py
[o13]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/memory-entry-origins.ts
[o14]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/memory-architecture.md#project-scoped-memory
[o15]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/memory-provenance.md#freeform-edits-and-quarantine
[o16]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/memory-budget.ts
[o17]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/memory-forget-content.ts
[o18]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/memory/hybrid.ts
[o19]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/memory/temporal-decay.ts
[o20]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/memory/mmr.ts
[q4]: https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/src/store.ts#L6048
[q5]: https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/src/store.ts#L6926
[g2]: https://github.com/getzep/graphiti/blob/343a7bb1fa950946a3c43ebbdf5bffeb00ff843e/graphiti_core/edges.py#L236-L254
[g3]: https://github.com/getzep/graphiti/blob/343a7bb1fa950946a3c43ebbdf5bffeb00ff843e/graphiti_core/utils/maintenance/edge_operations.py#L795
[n3]: https://github.com/liliMozi/openhanako/blob/9a6cabf8c513db5edc6cf8179a538c9075885c6e/lib/memory/compile.ts
[n4]: https://github.com/liliMozi/openhanako/blob/9a6cabf8c513db5edc6cf8179a538c9075885c6e/lib/memory/fact-store.ts
[s4]: https://github.com/asg017/sqlite-vec/blob/04d28bd21773981e2d266bbf6aa4efbd011eb4f6/site/using/js.md
[k2]: https://github.com/agentskills/agentskills/blob/83021e2be457a9b6679148719c1f6074f0ad975e/docs/specification.mdx
[l1]: https://github.com/letta-ai/letta-code/blob/1483609d948e1de7de0f38e56113d6452e7d20ca/src/agent/subagents/builtin/reflection-v2.md
[a2]: https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool
[o21]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/ingest.ts
[o22]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/apply.ts
[o23]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/lint.ts
[o24]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/claim-health.ts
[o25]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/tool.ts
[o26]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/dreaming-phases.ts
[o27]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/memory-search.md
[o28]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/standing-intents.md
[o29]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/user-model.md
[o30]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/docs/concepts/active-memory.md
[w8]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/admin.go
[w9]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/scope.go
[w10]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/search.go
[w11]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/lexical.go
[w12]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/vector.go
[w13]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/memory/consolidate.go
[w14]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/wiki_ingest.go
[w15]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/wiki_lint.go
[w16]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/agent/tools/wiki_tools.go
[w17]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/migrations/sqlite/000015_memory_consistency.up.sql
[m6]: https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/memory_tool.py
[m7]: https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/skill_manager_tool.py
[m8]: https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/skill_provenance.py
[m9]: https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/persistence/sqlite/_schema_ddl.py
[c11]: https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/write/src/workspace.rs
[c12]: https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/ext/memories/src/tools/ad_hoc_note.rs
[q6]: https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/src/db.ts
[q7]: https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/README.md#score-normalization--fusion
[b2]: https://github.com/basicmachines-co/basic-memory/blob/4ddb594706d3572f1a037c3deb67ad14ff3413b8/README.md#the-markdown-format
[y1]: https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f
[x1]: https://github.com/nightly-labs/openbot/issues/1836
[x2]: https://github.com/nightly-labs/openbot/issues/3133
[p2]: https://arxiv.org/abs/2504.13171
[p3]: https://arxiv.org/abs/2304.03442
[p4]: https://arxiv.org/abs/2410.10813
[p5]: https://arxiv.org/abs/2310.08560
[p6]: https://arxiv.org/abs/2501.13956
[p7]: https://arxiv.org/abs/2503.03704
[x3]: https://github.com/nightly-labs/openbot/issues/660
[x4]: https://github.com/nightly-labs/openbot/issues/590
[r1]: https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/LICENSE
[r2]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/LICENSE
[r3]: https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/LICENSE
[r4]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/LICENSE
[r5]: https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/LICENSE
[r6]: https://github.com/getzep/graphiti/blob/343a7bb1fa950946a3c43ebbdf5bffeb00ff843e/LICENSE
[r7]: https://github.com/liliMozi/openhanako/blob/9a6cabf8c513db5edc6cf8179a538c9075885c6e/LICENSE
[r8]: https://github.com/asg017/sqlite-vec/blob/04d28bd21773981e2d266bbf6aa4efbd011eb4f6/LICENSE-MIT
[r9]: https://github.com/basicmachines-co/basic-memory/blob/4ddb594706d3572f1a037c3deb67ad14ff3413b8/LICENSE
[r10]: https://github.com/volcengine/OpenViking/blob/1e21e5396eeef334c29b5c31035a93668b84f8df/LICENSE
[r11]: https://github.com/letta-ai/letta-code/blob/1483609d948e1de7de0f38e56113d6452e7d20ca/LICENSE
[r12]: https://github.com/agentskills/agentskills/blob/83021e2be457a9b6679148719c1f6074f0ad975e/LICENSE
[h44]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/apps/engine/src/boot.ts#L228
[h45]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/kernel/src/capabilities/system.ts#L141
[h46]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/kernel/src/server/ws-workbench.ts#L43
[h47]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/packages/workbench/src/state/browser-drafts.ts#L13
[h48]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/versioning/src/engine/sync.ts#L541
[h49]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/.agents/dev/deploy/github/releases/2026-11-29-0.0.3-rc.1.md
[h50]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/apps/desktop/electron-builder.yml
[h51]: https://github.com/NAMEWTA/huhu/blob/b423453d0e9d61dacc9864a5c85a5d4117337077/plugins/versioning/src/engine/pending-history.ts
