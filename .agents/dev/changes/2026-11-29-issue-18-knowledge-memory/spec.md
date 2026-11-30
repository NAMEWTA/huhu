# 统一知识库：原始资料、持续更新的 Wiki、长期记忆与 Agent MCP / CLI 接入

**目标：Huhu 的整个知识库既是用户自己的笔记与文件库，也是外部 Agent 可发现、可检索、可核验、可持续使用的知识服务。** 用户照常记录原始材料；Huhu 在其上维护 Wiki 和长期记忆；任何获准的 Harness 经同一 MCP 或 CLI 读取原文、当前知识及历史依据。

由[批次调度](../2026-11-30-program-workbench-wave/program.md)统一派发、分配共享文件并组织同一候选的验收。界面采用用户确认的[原型 a6d49fdd](prototype-review.md)。[复刻源码与绝对路径](../2026-11-30-program-workbench-wave/sources.md#知识库)列出可直接读取的本机文件及对应上游固定提交。

> **2026-11-30 方案修订，产品功能待实施。** 本文对照 [Huhu main@aa5c2c19][h1]、现行 #18 与 [11/30 接手决定][decisions]，并核验 [Anthropic Knowledge Wiki@4a4224bd][kw]。本文明确要求复制、复刻其 schema、提示词、流程和可移植函数，再适配 Huhu；不把上游教程包装成现成的增量知识平台。
>
> 本地 `spec.md` 于 2026-11-30 与 Issue 正文同步（快照 `source/issue-18-20261130T063431Z.md`，GitHub `updatedAt` 2026-11-30T04:28:22Z），`plan.md` 与 `tasks/` 已按 §20、§21 重排。本地调度、基线与条款的差异见[来源元数据](source/issue-18.json)。[11/29 完整规格/来源/72 项验收快照][prior]保留作历史依据。**与旧稿冲突时以本规格和 11/30 用户决定为准**。不把旧规格、旧 PR 或本次源码阅读记为功能已验收。

本次主要调整：从“给记忆加 Wiki”提升为“整个知识库的一套来源与证据底座、原文/Wiki/记忆三种读取方式”；新增完整 Wiki 编译流程、来源新增/修改/删除后的更新规则、统一 Agent 接入合同与分期路径。原稿显式记忆、权限、时序、遗忘、恢复、Skills、混合检索要求继续保留，A01–A72 沿用编号并校正已有决定，新增 K 系列验收。

## 0. 产品决定

1. **原始资料优先。** 现有笔记、目录、附件继续留在原处，保持用户可编辑、可迁移、可备份；不把全库先复制到 Evidence，不要求每篇笔记先转成“记忆”。
2. **共用底座，区分用途。** Source/Revision/Evidence/Claim/Scope/Publication 是共同模型；Wiki 组织主题与实体，Memory 保存需跨会话复用的偏好、决定和经验。两者不是各自独立的事实数据库。
3. **Wiki 是有证据的可维护视图。** 逐条结论可回到原始修订；保留矛盾、有效时间和人工内容。多次摘要、引用和生成不增加独立证据。
4. **提供统一发现与读取。** `knowledge.*` 是公共来源/检索/上下文/治理入口；`memory.*` 处理记忆准入、更正、遗忘；`wiki.*` 处理编译与版本。UI、CLI、MCP 走同一 Notes 领域服务和 Dispatcher。
5. **复制复刻 Anthropic 的方法。** Extractor → Resolver → Analyzer → Organizer 是主要加工框架；单 writer 校验发布，查询只读。精确来源、复制对象、目标文件和差异见 §3。
6. **最新是一个可检查的状态。** 检测到变化先失效，后台增量重建，读时核版本；不承诺模型不可用、进程关闭或 watcher 未观察到变更时生成页也瞬间更新。过期页不得冒充当前事实。
7. **内容与治理持久，SQLite 可重建。** 已接纳 MD、必要来源修订、批准、权限、墓碑与工作意图构成权威集合；向量、FTS、依赖查询表是投影。
8. **Automations 是唯一调度入口。** Notes 保存耐久待办和执行有界处理，计划、延迟重试及手动发生都归自动化中心；不新增 Wiki daemon、cron、任务中心或私有 watcher。
9. **模型与向量可选。** 无模型仍能访问原件、全文检索、手动记忆和已存在的获准 Wiki；缺模型明确待构建。混合检索是后续增强，不阻塞原文/Wiki 的第一条完整旅程。
10. **Harness 主动接入。** 不擅装 Hook、不改客户端配置、不注入 Prompt；Huhu 管新读取和失效信号，Harness 管推理、工具循环及已获取的上下文。
11. **沿用 11/30 的未发布阶段原则。** 一次切换新格式/名称，移除被替代实现，不写旧格式读取器、迁移器、兼容别名、双写或过渡开关；保全用户项目文件及外部原生历史。
12. **保留完整交付。** 自动准入、历史证据、主动召回、时序、整理、遗忘、隔离与 Skills 草案仍在范围内；分期只调整依赖和落地次序。

## 1. 当前项目已有什么，真正缺什么

以下为固定主线的实际代码；“拟增”均未实现。

|已核验实现|本期复用与补齐|
|---|---|
|[NotesService][h12] 的 `ensureId` 在 `.huhu/notes/identities.json` 为普通笔记保存稳定 ID，不改正文；已有版本条件保存、移动和双链改写|复用已有 note ID/version，为附件、会话补来源登记；不重新给每篇笔记造一套身份|
|[Notes 描述符][h11]、[DocumentSession][h14]、[知识库导航][h15]已有 CRUD、批注、草稿、版本冲突和文件预览|扩展同一知识库与编辑器，补 Memory/Wiki 类型路由、来源侧栏与候选审核|
|[VaultIndex][h4]有树、反链、增量更新及重建；[SearchIndex][h3]为内存 SQLite FTS5、中文二元切分、`-bm25` 降序|当前仅 md/txt 正文入全文索引，其他附件及超过 10 MiB 的文件仅文件名；新增标准化、覆盖率、分块、授权候选及可选向量，不把“看得到文件”写成“已理解内容”|
|[watcher][watcher]批量报告增删改和改名；[snapshot][h16]忽略 `.huhu/.agents`，小文件短 hash 用于改名配对|复用事件，另取完整内容 hash 作来源修订；可靠性依靠耐久工作意图、读时核验和 Automations 对账|
|[SemanticRepository][h9]按 [KINDS][h10]根目录平铺扫描；任意 `huhu.kind` 会影响普通 Notes 投影|Memory 可复用平铺仓储；嵌套 Wiki 需显式 typed traversal/路径映射；同时补树、反链、搜索 ID 和编辑器路由|
|[文件条件写][h5]、[路径队列][h6]、[OperationLog][h7]与[Vault锁][h8]|复用单文件原子写及多步恢复；补知识领域提交清单、来源代次、工作意图及最后发布前校验，不能假定 MD/JSON/SQLite 已有共同事务|
|[Dispatcher][h17]、[主体契约][h18]、[开放策略][h19]、[能力描述符][h38]|现有能力开放不等于来源/用途/修订授权。资源组当前主要是 `ssh.hosts`；M3 提供通用按组比较、合并与 revision CAS，#20 08 通过该接口更新 SSH 组|
|[MCP][h21]已有 tools/resources/templates/prompts；[CLI][h23]通过 [call][h24]调同一静态能力；[MCP文档][h22]还说明动态上游聚合|知识库能力直接注册 Notes。保留现有网关；补实际工具说明、知识资源和引导提示的发现与取值；不用另建 server 或 CLI|
|[周期计划][h25]与[来源登记][h26]已有 mail/versioning/ssh/ledger；[合同][h27]有 manual 发生类型|Notes 尚未接入；wake 是内存提示，不能代替持久 dirty；补暂停计划的手动发生和恢复追补|
|[原生历史扫描][h28]与[预览][h29]区分 Codex/Claude/Pi，但预览截尾 4 MiB/200 条/单条 8,000 字符|通过 #19 的 [homecli 历史端口][history19]增加有界流式证据；来源身份含 Core/HC machine/profile/session，不借用 SSH hostId|
|[派遣能力][mcpdispatch] `agent.runs.dispatch` 当前限 `plugin:tasks`；[邮件传输][h40]已有一次模型调用和凭据约束|Notes 不直接绕过派遣权限；首版复用有界结构化模型调用，HC 适配经 Tasks 受控路径，不自建 agent loop|
|[影子历史][h41]、[pending history][h51]、[Git同步][h48]、[备份钩子][h44]|纳入遗忘、导出和恢复；已有整树历史不自动支持逐条清理|

**当前状态与目标状态分开：** 主线目录仍叫 `agent-cli`，仍有 Huhu 自有回收站与正文 hashtag 解析；[11/30 已定方案][decisions]要求改为 homecli、系统回收站、仅 YAML `tags`。本 Issue 按目标接手，不宣称这些已发布。`hiddenPaths` 只控制文件树显示，不是 ACL。

## 2. 目标、范围与用户旅程

### 2.0 一份资料，三种用途

|层/视图|回答什么|内容归属与写入规则|
|---|---|---|
|Sources 原始层|“当时具体写了什么？原句在哪里？”|用户笔记/文件、授权会话、工具回执；原路径保留；原文修改走现有 Notes/Vault|
|Wiki 组织视图|“这个项目/人/概念目前有哪些已知事实，互相怎样关联？”|实体页、主题页、关系、指标、决策脉络、缺口；机器块从证据编译，人工块仍由用户拥有|
|Memory 长期视图|“下次处理此项目应记住哪些决定、偏好、经验和适用条件？”|从原始证据或用户明确保存形成，经准入/时序/作用域管理；不是把全部资料压缩成短记忆|

共享的是身份、证据、修订、授权和生命周期，不是让三者拥有相同可信度。资料可直接生成 Wiki，也可直接形成记忆；现有记忆可参与 Wiki，但继续指向原根证据。Wiki 生成结论不能仅因被会话重复说出，就晋升成“用户偏好”。

例如：原笔记“项目 A 从 12 月起改用方案 B”，Wiki 更新当前架构与旧方案历史，Memory 更新跨会话的项目决定。外部 Agent 查询“当前用什么”读有效结论，查询“当时为什么”打开原始修订；一个来源更正驱动两种视图一起更新。

### 2.1 交付范围

- 整个 Vault 的原始材料登记、原文检索/分段读取、格式覆盖率、Wiki 构建与持续更新。
- 项目知识、明确偏好、历史决策、可复用经验与授权会话证据的保存/修改/检索/回溯。
- 用户可管理的MD原件；L0核心和导航、L1记忆条目、L2原始证据。
- 同步显式写入 + 异步候选提取；版本、冲突、幂等、时序、来源与用途授权。
- FTS5/BM25 + 可选embedding/sqlite-vec + RRF；无模型时基础读写与全文检索可用。
- 增量Wiki：来源变更、受影响页重建、引用、人工修改保护、版本比较与失效。
- Automations统一管理提取/整理/晋升降级/Wiki更新/索引维护计划及运行记录。
- MCP、普通CLI、桌面/Web UI共用能力；Harness接入说明与可验证样例。
- 程序性经验形成可审查Skills草案，单独批准生效，不自动执行。

不扩展为自研聊天/推理Harness、多智能体循环或云端多租户SaaS；不以Neo4j、独立向量库、Redis/BullMQ为前提。图片、截图可作有身份的来源附件，文字说明/OCR记录派生关系；本Issue不承诺未配置模型也能理解图像。前瞻提醒交给现有Tasks/Automations，不混入长期记忆。

### 2.2 必须完成的连续旅程

|ID|旅程及最终可观察结果|
|-|-|
|U01|用户明确要求“记住项目A使用Qt6” → Harness调用保存 → 返回ID/版本/落盘状态 → 知识库出现真实MD → 新会话按项目A检索到|
|U02|普通对话授权自动提取 → 有界后台任务提出候选 → 显示原句/来源/推断依据 → 用户确认或拒绝 → 被拒内容不再反复出现|
|U03|“从12月起项目A改用另一方案” → 保留旧有效时间与新版本 → 当前查询返回新方案，历史查询返回当时方案；过期事实不混成现行规则|
|U04|外部编辑器修改MD，同时另一Agent更正 → 接纳或版本冲突可见 → 不静默覆盖、不凭frontmatter提权|
|U05|Agent先取有限L0，再knowledge.search，按需knowledge.read，最后定位证据会话 → 能判断出处与适用性|
|U06|新增/修改三份资料 → 只更新受影响Wiki页面和导航 → 人工段落保留 → 点击结论打开准确来源版本|
|U07|删除一条记忆及其来源片段的再提取资格 → 后续搜索/快照/Wiki立即不再返回 → 已启动旧任务不能换ID写回 → 旧索引恢复也不能复活|
|U08|同一Harness切换项目/用户/团队 → 授权交集内检索 → 无权内容的标题、片段、计数、引用路径都不泄露|
|U09|自动化中心暂停/删除记忆整理计划 → 停止后续自动发生，重启不自建被删计划 → 显式读写与手动整理行为明确|
|U10|清除所有memory SQLite索引 → 保留MD、治理与来源 → 重建后记忆/权限/墓碑不变；缺治理备份时隔离恢复，不默认全批准|
|U11|多次成功任务形成“经验” → 用户审查Skill草案、来源、环境与验证 → 批准某个内容hash生效 → 后续Git修改不偷换生效版本|

### 2.3 新增核心旅程

|ID|旅程及验收结果|
|---|---|
|U12|外部 Agent 首次连 MCP/CLI → 发现真实能力与获准范围 → 有预算搜索原文/Wiki/记忆 → 读命中页 → 打开准确来源。无模型配置时原文链仍完成|
|U13|普通笔记、附件与新会议记录形成同一主题 Wiki；新增文件即使从未出现在旧依赖图，也能触发相关主题重审；旧决定保留有效区间|
|U14|Wiki 过期且模型不可用 → auto 返回当前原文与待更新说明；strict wiki 返回不满足新鲜度；恢复模型后仅重建受影响单元，不把失败当成完整成功|
|U15|用户编辑 Wiki 人工区，同时构建器处理来源修改 → 人工段/草稿保全、机器区条件合并、冲突可查看；跨来源引用仍可逐条核验|

## 3. 明确复制复刻的来源与边界

**主要复刻对象：Anthropic `claude-quickstarts/managed-agents/knowledge-wiki`，固定提交 `4a4224bdf0e9cfb3332167b69c90457403813625`。** [完整目录][kw]、[README][kwreadme]、[MIT LICENSE][kwlicense]。直接写明“复制后适配”“Python→TypeScript 语义移植”或“流程复刻”，不含糊写成仅受启发。下表 cell 均为 notebook 的 0-based cell，辅助变量名定位。

|编号/准确来源|复制复刻内容|Huhu 落点与必要适配|
|---|---|---|
|R16-a [notebook cell12][kwnb] `WIKI_SCHEMA`|`_schema.md`、`_index.md`、实体/关系/指标/待解决问题、逐事实来源与日期、Current picture|抽成版本化 TS schema 与页面模板；改成用户项目/术语/偏好/决策语料；稳定 ID 与中文标题分离，不强迫改原文件名|
|R16-b 同一 cell12 `EXTRACTOR_SYSTEM`|按批完整读取、原文支持、实体识别、来源/有效时间、不同口径分开、局部缺口|复制提示词再修改；输出结构化 ClaimProposal 与证据 anchor，写 staging，不直接写正式实体页|
|R16-c 同一 cell12 `RESOLVER_SYSTEM`|最高价值缺口的有界队列，先 Wiki 再原文，已解决/需材料/仍开放|默认只在授权知识库内解析；网络查证不是默认动作；未知、未覆盖、读取失败和无权访问分开|
|R16-d [analyzer_system.md][kwanalyzer]|Verify → Enrich → Organize；来源/工具观察优先于 Agent 自述；维护当前理解，保留矛盾|文档 Wiki 与会话记忆共用验证方法，按输入适配；不能因本批没见到就删另一批支持；回声不增加证据|
|R16-e [organizer_system.md][kworganizer]|最后独占整理、确认重复后合并、修链接、保留事实/历史/来源、短导航|单提交器 + CAS；机器块/人工块分离；不靠 slug 相似度自动合并人/项目；受控重定向服务内容身份变化|
|R16-f [lead_system.md][kwlead]、[notebook cell18][kwnb] `build_request`|Extractor 全批 → Resolver → Analyzer 全批 → Organizer；失败、覆盖与结构化汇报|复刻依赖与失败语义成 Notes 有界状态机。Automations 管发生；逻辑角色不等于四个常驻 Agent，更不复制云端 agent runtime|
|R16-g [notebook cell16/30][kwnb] `STEERING` / `ANALYST_SYSTEM`|先导航再 Current picture，再定位细节；引用、冲突和适用时间；只读问答|外部 Agent Guide/MCP描述/上下文模板；扩展 raw/wiki/memory/auto，Wiki 不够新或证据不足时回原文|
|R16-h [utilities.py][kwutils] `wiki_lint` / `check_run` / `check_build`|结构/链接/别名/索引/大小检查；实际执行记录核验|纯函数移植 TS，增加来源修订、覆盖、人工块与权限检查；lint 不证明事实正确，打开文件不证明完整阅读|
|R16-i 同一 `normalize_any` / `batch_documents` / `sweep_stubs` / `copy_store`|按格式显式转换、保留来源头、未知格式不静默漏掉、预期 hash 清理、先在副本整理|复用 Huhu 解析与路径边界；分块保留定位/覆盖，新增 staging 与代次发布。上游逐文件 copy 不等于一致快照|

### 3.1 上游没有交付的部分，Huhu 必须补齐

上游是面向慢变语料、反复查询的教程。README 明示共享实体页并发直写会丢内容；notebook 的后续步骤说明新材料需新 build，dreaming 先在副本上整理。它没有现成的通用文件监听增量依赖、删除传播、Huhu 权限、CLI/MCP 服务或本地事务模型。

因此复制方法与可移植代码，**不复制共享页并发直写、不绑定 Anthropic Managed Agents 存储、不照抄 100 KB 文件上限、60 行读取等示例约束、不把教程成本和准确率当 Huhu 承诺**。上游目录也未提供一套可直接移入的完整 Wiki 测试；Huhu 必须添加真实集成与失败场景测试。

### 3.2 原 #18 的复用投资继续保留

[历史完整 R01–R15 矩阵和固定 URL][prior]继续作为已研究的来源目录；不要求一次引入所有项目。选择顺序仍是 Huhu → `temp/sources` → 已有依赖 → 合适上游 → 最小适配。各阶段只移入实际选中的依赖闭包。

|来源编号|继续复用的具体能力|
|---|---|
|R01 Codex；R02 Claude Code|两阶段准入/整合、有界渐进读取、工作租约字段、ad-hoc 用户指令保留原句；Phase1、Phase2、[read_path_v2][c7]|
|R03 Hermes；R13 Letta Code|冻结上下文、会话谱系去重、回声/秘密过滤、反思纠错顺序；session_search、[reflection-v2][l1]|
|R04/R05 OpenClaw|来源治理、墓碑、人工块、Wiki 编译/缓存/受约束 apply；Wiki、[compile][o8]、apply|
|R06/R07 WeKnora|双写入模式、清空栅栏、pending/cursor、Wiki 批处理/撤回/页版本；extract、[事务代次][w3]、Wiki、批处理|
|R08 QMD；R12 SQLite/sqlite-vec|过滤后 FTS/KNN、RRF、向量空间与降级；[store][q1]、RRF、[FTS5][s1]、filtered KNN|
|R09 Graphiti；R10 OpenHanako|双时态、纠错保留历史、输入 hash/待应用/版本恢复；[EntityEdge][g1]、dream runner|
|R11 Basic Memory/OpenViking；R14 memory tool；R15论文|有需要时移植适合的文件/导航实现；其他行为或评测材料见[冻结目录][prior]，不默认引入其整个平台|

### 3.3 复刻交付要求

- `docs/upstream/ledger.md`、必要 `UPSTREAM.md` 记录准确仓库、固定 SHA、源文件/函数或 notebook cell、目标文件、复制/转译方式、删改原因和验证映射；[台账入口][h33]。
- 从上述三份核心 prompt **复制实际文本后适配**，从 notebook **抽取实际常量**；不是只保留角色名称然后从头另写。去除交易示例及供应商专属 API，保留证据、矛盾、覆盖与失败行为。
- 上游归属及随源声明保留；不再沿用旧稿以许可证名称先验排除 Basic Memory/OpenViking 的选型限制，不增加本任务之外的确认门槛。复刻仍须符合 Huhu 的目录、宿主、描述符与设计系统。
- 不复制上游账户、调度器、独立数据库平台、agent loop 或全局样式来回避接入；当前任务只修订方案，不声称已经完成源码移植。

## 4. 总体架构与职责

```mermaid
flowchart TD
  A["原始笔记和文件"] --> S["来源、修订和证据"]
  B["授权会话和工具结果"] --> S
  S --> C["共同 Claim 与依赖"]
  C --> W["Wiki 主题和实体页"]
  C --> M["长期记忆"]
  S --> Q["Notes 统一知识服务"]
  W --> Q
  M --> Q
  Q --> D["Dispatcher 与授权"]
  D --> U["现有 UI、CLI、MCP"]
  T["Automations"] --> J["有界构建与校验"]
  J --> C
  J --> W
```

**Notes 拥有领域，现有包拥有基础设施。** 在 Notes 内新增 `knowledge/` 公共服务及 `wiki/`、`memory/` 两个视图模块；复用 Vault 的文件身份/监听/写入/索引，Kernel 的调用/认证/回执，Automations 的计划与发生。仅把跨插件确需共享的 DTO/端口放 contracts，不新建第二个“知识平台”进程。

公共端口围绕来源、治理、证据读取、查询、条件提交和有界处理；不把每个模型角色做成微服务。

模型只产生候选。确定性代码决定权限、输入覆盖、证据存在、版本冲突、最后发布与删除。模型推理在文件锁外；worker 不持有任意原件/治理目录写权限。最终合并在同 Vault 单写边界完成。

**消费者与构建执行器分开。** 外部 Codex/Claude/Pi/自写 Agent 只需 MCP/CLI 即可使用知识；不要求它负责维护 Wiki，也不要求安装某品牌模型。自动构建首版走已配置的有界结构化 completion 适配器，复用现有传输/凭据/取消；可接收外部 Harness 的合法候选。以后调用 homecli 进行复杂任务时经现有 Tasks 受控派遣，不能让 Notes 越过当前 `agent.runs.dispatch` 的 tasks-only 边界。

## 5. 来源与存储：原件原地，治理持久，视图可重建

### 5.1 本期选定模型

**权威备份集合 = 原始资料及必要历史修订 + 已接纳 Memory/人工 Wiki 内容 + 耐久治理/来源/Claim 记录 + 纳管证据。** SQLite全部可重建。只拷贝当前MD能保住正文，不能声称恢复了权限、版本、删除抑制和历史证据。

以下为拟新增路径；尚未实现的 `.huhu/memory/` 规划统一改为 `.huhu/knowledge/`，不做兼容读取器。现有用户原件路径不因此改变。

**SourceCatalog 是全库登记，而非全库搬运。** 普通笔记复用 `ensureId` 和现有版本；附件/外部来源扩展稳定 ID。记录 `sourceId, kind, locator, contentHash, sourceRevision, parserVersion, scope, admittedHash, permissions, coverage, observedAt`。`locator` 可变、ID 不随标题/路径变。原始字节 hash 与规范化文本 hash 分开；标准化器版本变更也触发相应处理。

受控移动沿现有 Notes 身份保持。外部改名有可靠文件身份/事件才保持；仅靠相同 hash 不能证明是同一份来源，复制同内容不自动增加独立证据。歧义标待确认，不静默合并。`.huhu` 内治理由显式端口维护，不期待普通 watcher 扫到。

|路径|保存内容|是否权威/是否可删除重建|
|-|-|-|
|现有任意合法笔记/附件目录|用户原始资料，不自动重排、复制或植入 frontmatter|当前原件；历史可验证性依授权修订留存|
|`Memories/<标题>--<memoryId>.md`|正文、实体ID、schema、可读类型/作用域/时间/来源声明|当前内容原件；平铺以复用SemanticRepository，UI按作用域虚拟分组|
|`Memory/Core/<scopeKey>/index.md`|经批准核心条目的有预算导航/摘要|托管导航可重建；人工保留段属权威备份集合|
|`Evidence/<sourceId>/...`|外部/会话授权导入及必须冻结的历史证据片段；不是全 Vault 镜像|原始或脱敏来源；按来源留存约定管理|
|`Wiki/<scopeKey>/{_index.md,entities/,topics/,relations/,metrics/,open_questions/}`|可读知识页，generated与authored区块分开|人工块与人工 override 属用户内容；机器块可从获准来源重建|
|`.huhu/knowledge/records/`|Source/Revision/Claim/Memory、来源根、批准、时间及依赖的耐久 JSON；按子类分目录|必须备份|
|`.huhu/knowledge/revisions/`|历史MD修订/必要diff、来源修订清单|按留存策略保存；遗忘时纳入清理|
|`.huhu/knowledge/governance/`|principal绑定、scope/purpose授权、epochs、tombstone、排除来源指纹、被拒候选抑制指纹、文件信任记录（内容hash + 来源类别）|必须备份；“清除索引”与30天日志清理都不得删除|
|`.huhu/knowledge/work/`|持久工作意图（字段参照R01 jobs表 + 代次）、增量checkpoint、终态/失败记录、整理报告（变更前像、来源、晋升/降级/合并摘要）|必须可恢复；可压缩已完成历史，不丢未完成意图/遗忘约束|
|`.huhu/knowledge/publication.json`|已发布治理代次、commitSeq、内容hash/清单引用|可见性边界；含formatVersion与前继|
|`.huhu/knowledge/index/search.sqlite`|文档/chunks/FTS/vec/关系及任务查询投影|可删除重建；不含仅此可恢复的批准/墓碑|
|`SkillDrafts/<id>/SKILL.md`|待审程序性经验与参考/脚本|不在自动发现目录；审查后按专门动作导出|

`.huhu/.agents`不在普通[watcher/index范围][h16]。用户编辑的原件/Wiki/Memory在可见目录；内部治理、获准修订与候选由显式端口管理，纳入删除/导出规则，不能靠隐藏目录当权限。

### 5.2 SQLite 投影的建议表

`sources, source_revisions, claims, claim_evidence, documents, memory_versions, evidence_fragments, source_checkpoints, provenance_edges, fact_keys, chunks, chunks_fts, vector_spaces, chunk_vectors, wiki_dependencies, snapshot_refs, injections, use_receipts, work_items_projection, index_meta`。

`injections(snapshotId, principal, sessionRef, refKind, entityId, revision, contentHash, at)` 记录内容经快照或检索返回给了谁：摄取时排除回声（防召回反馈环），遗忘/撤权时找出受影响快照供 `knowledge.context.check` 判失效。`use_receipts` 存 `knowledge.cite` 回执。两表是投影。索引重建须更换可验证的代次，旧快照一律失效；即使投影丢失，仍按角色、工具回执与来源链排除回声。晋升所需的 cite 信号从仅含身份、修订与时间的耐久回执重建。

索引行至少绑定 `vaultId + entityId + revision + contentHash + chunkId`；向量另绑定 `modelFingerprint + dimensions + tokenizerVersion`。查询时取最新治理快照，追平当前可访问版本集合；表内历史ACL字段不是授权依据。图关系用普通关系表。

单写者遵循[Vault现有锁][h8]；多台机器不同时直写同一云盘/网络共享Vault的SQLite或MD，远端Harness经拥有Vault的Engine调用。只读Vault拒绝批准/删除/保存，只读模式从实际 Vault 读取最后的有效治理，临时 stateDir 仅存运行状态。备份固定到已提交代次，复用 Engine 的 [withSnapshot / verifyFiles / validateStaging][h44]。所有者备份包含权威集合、人工块与必要证据，排除索引、WAL/SHM 和机器秘密。缺必要附件须标为不完整。外部导出按 export 用途逐项投影。授权备份须能定位对应治理代次；只剩旧备份按 §12.2 隔离。导入产生新 vaultId 时重新绑定主体和计划，旧快照、回执与授权不直接生效。

### 5.3 格式支持与覆盖状态

首个闭环支持 Markdown/UTF-8 text；PDF/DOCX/XLSX/PPTX/图片/邮件按独立 adapter 渐进接入。附件仍可通过原有预览/读取使用。每个来源明确 `raw-only / text-ready / partially-parsed / extracted / failed / unsupported`，保存页码/段落/表格/字节区间、缺失部分及解析器版本。

复制上游归一化路由和来源头，但不宣称 PPT 文本提取包含全部图表、XLSX 缓存值等于重新计算或 PDF OCR 全量正确。未知类型不静默跳过；截断不记为完整覆盖。模型处理按块预算，全量覆盖通过输入 manifest 和区间并集检查，不依赖“我已读完”的输出。目录索引/文件名检索与正文已解析是两项状态。

默认排除新生成 Wiki、托管 Memory/Core、SkillDrafts、构建产物和模型返回记录的“独立来源提取”。需要引用它们时沿 provenance 回原始根；用户在 Wiki 中新增的独立人工陈述可注册独立来源片段，不把整个生成文件重新当原件。

### 5.4 编译集合与授权范围分开

`collectionId` 标识现有目录/项目筛选的一份编译语料集合，`membershipRulesRevision` 固定纳入规则，`corpusEpoch` 固定已观察的成员与内容变化；`scope` 仍是授权范围。manifest 同时绑定它们及 source revisions。一个项目的两个不同目录集合不能因 scope 相同混用 freshness。这里只登记筛选与版本，不创建第二套知识库产品。

## 6. 记忆、证据、版本与冲突模型

### 6.0 共同 Claim，而非三套事实

Claim 表达一条有条件的陈述，包含 `claimId, subjectId, predicate, value/object, qualifier/basis, scope, validFrom/validTo, recordedAt, evidenceRefs, rootEvidenceIds, epistemic, status`。证据边绑定 `sourceId@revision + fragmentId/anchor + quoteHash + relation(supports/contradicts)`；Wiki 页与 Memory 条目引用同一 Claim 或其受控派生版本。

同一“收入”在不同会计口径/期间不强行合并；同名项目/人物不按 slug 自动合并；矛盾保留并列证据。修订号、适用时间、事实可信度、权限和排名是不同维度。人工确认是一种准入记录，不自动产生新的独立证据。

历史引用必须能打开指定修订；若没有保留相应原文，返回 `revision-unavailable`，可以另给当前版本，但不能拿当前文本冒充旧引用。行号只作展示，真正定位用稳定片段/结构锚点与内容 hash。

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
|L0核心/导航|知识库范围与读取指南、Wiki 路由、高价值稳定记忆的小摘要、条目 ID 和必要引用|接入方主动请求的已过滤快照，有上限|
|L1知识页/记忆条目|Wiki 主题/实体及长期事实、偏好、决定、经验，带条件和来源|按需search → read|
|L2原始证据|授权的会话/工具回执/项目原文/附件|有证据权限时按片段回溯|

这是本产品分层，与OpenViking的abstract/overview/detail不是同一机制。L0 不复制全量 L1，原始会话不冒充长期知识；层级只是读取深度，不代表可信度或授权等级。Wiki `_index.md` 是知识路由，Memory Core 是有限的稳定记忆，两者按权限组合进同一 L0。

L0每个条目带隐藏锚点 `<!-- knowledge:<kind>:<id>@<revision> -->`。整理只改写托管段落，人工段落原样保留（R04 memory-budget）；遗忘与降级按typed引用移除对应条目（含原文/Wiki导航与记忆）。只有active且来源可信或经用户确认的条目可进L0；candidate、disputed、untrusted、system来源永不自动注入。

普通客户端可从以下入口取得同一结构的 L0 快照（协议封装各异）：MCP工具 `knowledge_context_get`、资源 `huhu://knowledge/core` 或提示词 `knowledge-bootstrap`（§16.2）、CLI `huhu call knowledge.context.get`，均由Harness主动调用。

`knowledge.context.get` 接受scope、purpose、maxTokens、maxBytes；管理员设上限，建议默认1500 tokens/12000 bytes，客户端在上限内申请。已支持的tokenizer返回准确tokenCount；未知tokenizer标estimatedTokens并保留保守字节上限。超预算按整条裁剪，返回omittedCount/truncated，不截成半条事实。

快照返回 `snapshotId, vaultInstance, knowledgeRevision, policyEpoch, deletionEpoch, contentHash, items[kind,id,revision,sourceRefs,claimIds,rootEvidenceIds], tokenCount/estimatedTokens, expiresAt`。快照缓存按主体、scope、purpose、策略代次隔离，不全局共享含私人内容的核心文件。L0 的人工保留段随内容备份；服务只渲染已接纳、有权且通过扫描的段落。撤权后的 check 用已签发引用或 rebuildRequired 通知失效，不补发失效正文。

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

发布清单只是知识领域的可见性边界，不是全Vault跨文件事务。实现需给出prepare、各文件写、清单发布、回执、索引应用之间的崩溃矩阵；原子替换/flush复用Vault并核目标平台。

### 8.3 外部 MD 编辑

- 编辑器保存与外部修改共用validate → admit → commit；半写文件、坏YAML、重复ID、未来schema、未知编码保留原件并显示诊断。
- 已批准文本hash变化后不沿用旧批准/来源签注；可信本机用户编辑可按本地政策接纳为人工修订，新增共享scope或政策字段走受控操作。
- 外部编辑不自动归因于“用户”，同OS身份的Agent也能写盘。来源不明的编辑标unverified_file_edit，保持原有最大权限并待审。
- watcher有延迟；API返回当前内容前验证已接纳hash，不匹配即待接纳，旧索引片段不标成当前事实。
- 重命名/移动保持实体ID与来源；复制同ID触发冲突，不成为第二独立证据。外部工具写受管目录同样经过此链。
- 服务即时性不等于文件瞬间原子可见；本机文件所有者可直接读盘，这是信任边界。

### 8.4 构建提交

正式页/治理只由 Writer 写入；并发 worker 产物在独立 staging，不进入检索。发布绑定 `inputManifestHash, sourceRevisions, collectionId, membershipRulesRevision, corpusEpoch, policyEpoch, deletionEpoch, generatorVersion, expectedPageRevision, authoredBlockHash, attemptFence`。前继变更即拒绝旧结果；失败不推进成功 checkpoint。同页合并串行、模型计算在锁外；内容重定向需目标存在且预期 hash 一致，不靠提示词读后写保证并发。

## 9. 统一召回：原文、Wiki、记忆按需读取

### 9.0 路由语义与默认策略

|`view`|用途|行为|
|---|---|---|
|`raw`|找原句、核当前文档、精确路径/代码/指标|直接搜索授权原始材料与标准化片段，保留原始修订/覆盖状态；不必经 Wiki|
|`wiki`|已整理的实体/主题/关系及冲突|只读满足所请求新鲜度的已发布页；没有合格页时明确 pending/stale/missing，不暗自生成|
|`memory`|过去的决定、偏好、经验、个人/项目约束|按准入、作用域和有效时间过滤，再召回；候选/争议默认不混入已确认核心|
|`auto`（默认）|通常的知识问答与未知来源探索|先查有预算导航和匹配视图；Wiki/记忆用于定位，证据不足或过期则补读授权原文；合并结果保留各自类型、根证据及回退理由|

auto 不强制“永远 Wiki 优先”：路径、原句、最新改动等请求直接 raw；归纳型问题优先有合格覆盖的 Wiki；过去偏好/项目决定优先 Memory。首版用明确路由规则与同一检索服务，不另加必须调用模型的查询路由器。用户可固定 view，避免不透明的重写。

返回的是知识与证据包，最终回答由外部 Harness 组织。纯 `describe/search/read/context` 不调用生成模型、不改 Wiki、不记忆用户问题。需要构建时返回建议动作；只有已配置自动化或显式 `wiki.compile` 才产生工作。**查不到 Wiki 不等于原库没有；查不到授权原库也不等于世界上不存在。**

### 9.1 查询流程

1. 从可信principal求出允许的Vault/scope/purpose，结合当前授权、删除状态及查询时间选版本。
2. 构造eligible current/historical revision集合，绑定policyEpoch/deletionEpoch。
3. 精确字段查找、FTS5/BM25与向量KNN **各自都在允许候选内**召回；不得全库Top-K后过滤。
4. RRF按排名融合，按entity/revision及根证据聚合去重并限制每条记忆的chunk占额；可选reranker/query expansion不改变授权集合。
5. 重读当前治理与已接纳内容校验hash/版本/删除；查询期间策略改变则丢弃结果、重做有界查询或返回失效。
6. 从已脱敏原文生成片段与引用；相关性、认识状态、来源质量、有效时间及index lag分开返回。

QMD可移植：searchFTS过滤后才LIMIT；knnVecScanner把collection partition与rowid IN eligible放进KNN。**过滤改接Huhu当前权威治理集合，不只用异步索引里的scope字段。** 扩展不支持所需组合过滤时，在允许子集内做受限距离计算或退回全文检索，不退化成全库召回再过滤。

### 9.2 排名与时效

- 先授权候选、再各路 Top-K，RRF 用 `weight/(60+rank)`（rank 从 1 起）；BM25/cosine 不直接相加。现有 `-bm25` 降序只转成名次，不二次翻转。去重聚合 chunk/entity/root，配置由冻结基准确定。
- 时间衰减/重要度/项目偏好在融合后只调排名；会话初始半衰期 30 天，稳定记忆不因年龄失效。MMR 只去冗余，候选/争议状态不被高分洗成已确认。零命中可按任一词重试一次并标 relaxed。
- 保留中文原文定位；验证单字/双字、繁简、中英、路径/符号/日期；现有词表去重、标题权重及切块分别评测，trigram 不解决不足三字符。
- 新提交 read 立即按已接纳版本可读。search 可最终一致，但旧版不当 current；返回 commitSeq/indexedSeq/indexing/partial，必要时合并有界未索引差量。不能追平时明确部分结果。
- embedding 在锁外，请求前后复核用途/授权；模型 fingerprint、维度和分词版本不同不混空间。失效/缺配置时 lexical-only；扩展不可用可测授权子集内精确余弦，超预算降级，原件读写继续。
- 请求同时限 maxResults/maxBytes/maxTokens/耗时/模型调用；默认 limit≤20、正文≤8,000字符，累计窗口建议40,000字符。MCP逻辑会话恢复沿用计数，CLI用Vault+主体+期限窗口；工具/资源/prompt共享计数、并发原子预留、不同协议表示只计一次，超额仅回仍有权的ID/标题。M0冻结窗口及存储。
- 候选过滤与统计隔离分开：共享 FTS 的 BM25 仍可能用全表词频。同信任域不暴露全库统计、原始分数或未授权计数；严格安全域用独立分区或允许子集重评分，跨获准分区再 RRF。不能以行过滤冒充统计隔离。
- 来源准入/认识状态/时序与 relevance 分开；candidate/disputed 默认不进核心，显式读取仍保留状态。原 R08 的函数、参数来源和更细测试见[历史矩阵][prior]，实现按本查询合同适配。

### 9.3 返回合同示意（字段名 M0 冻结）

~~~jsonc
{
"hits":[{
"id":"mem-example01","corpus":"memory","revision":"…",
"title":"…","snippet":"…（脱敏后）",
"relevance":{"rank":1,"lanes":["fts"]}, // 只表示相关度
"trust":{"origin":"owner","status":"active",
"epistemic":"explicit","confirmed":true,"independentRoots":2},
"time":{"validFrom":"…","validTo":null,"recordedAt":"…"},
"applicability":{"scope":{"projectId":"…"},"condition":"…"},
"ref":"huhu://knowledge/memory/mem-example01?revision=<revision>"
}],
"budget":{"returnedChars":3120,"sessionChars":9800,"sessionLimit":40000,"budgetExceeded":false},
"index":{"commitSeq":120,"indexedSeq":118,"partial":true,"vector":"off","relaxed":false},
"freshness":{"state":"current","collectionId":"project_a_docs","membershipRulesRevision":2,"manifestRevision":"m43","corpusEpoch":43,"processedThrough":43},
"coverage":{"state":"partial","reason":"pending_sources"},
"route":{"requested":"auto","used":["memory"],"reason":"wiki_stale","wikiProcessedThrough":41},
"policyEpoch":7,"deletionEpoch":3,"dropped":1
}
~~~

`relevance` 与 `trust`/`time`/`applicability` 分开，是否适用由Harness判断（R01 read_path_v2）。草稿的 `asOf` 即 §12.1 `knownAt`。`dropped` 只计调用者有权知道的失效结果。示例只返回已核验的当前记忆，但覆盖仍 partial；只有证明所请求范围无遗漏或已补齐差量才可标 complete。

### 9.4 新鲜度与覆盖是查询合同，不是装饰标签

`freshness=required`（默认）只将核验合格结果作为当前知识返回；`allow_stale` 可读已授权、未撤回的历史生成内容，必须标出过期原因和来源日期，不能混入“当前确定结论”。源删除/权限撤销/显式遗忘不因 allow_stale 放行。

查询独立返回 `freshness`、`coverage`、`evidenceStatus`、`indexLag`。某页对已读三份材料完全同步，仍可能对所选十份语料仅 partial；有冲突也可能是“最新的冲突状态”。归纳当前完整结论所需覆盖不足时返回不满足条件；auto 可提供最新已核验原文并明确覆盖缺口。

按ID点读核对象/依赖；声称全库最新、全部或不存在的严格核查须校验对应集合manifest及来源修订，不能只核旧引用文件而漏掉新加入反证。外部文件观察存在延迟；返回 `checkedAt/manifestRevision/processedThrough`。核查超预算、Engine 离线、来源不可达或无法完成集合对账时返回 `unknown/partial`，不虚构 fresh。新鲜度只针对返回时点已核查范围，不承诺世界事实永远成立。

每次读取固定合法查询版本清单；同一生成结果的页、摘要、claim和引用按其publication一致读取。回退的最新原文另标sourceRevision，不冒充旧结果的依据。没有模型也可核原文版本；缺少向量不改变授权与时序语义。同一事实在原文、Wiki、记忆各出现一次，返回时应展示关系，不能向 Agent 伪装成三份独立佐证。

## 10. 历史会话与来源适配

现有UI preview有截断，不满足证据需求。新增EvidenceSourceAdapter复用[scanner][h28]的身份核验，经当前 agent-cli、#19 切换后的 homecli 公共服务连接，不另扫整个home。

|来源|接入方式|必须保留/排除|
|-|-|-|
|Codex/Claude/Pi原生历史|用户选定provider/profile/项目，注册source后流式分页|原生session ID、branch/fork lineage、角色、时间、工具回执；排除隐藏推理、系统注入、召回回声|
|Huhu Task/Agent运行|订阅领域事件/读运行回执|task/run/attempt、输入修订、实际结果；评论不等于执行结果|
|普通项目MD/知识库文档|选择允许的文档/目录，以documentId+hash接入|内容版本、段落标识、作者；路径不是永久身份|
|外部Harness|knowledge.sources.ingest提交已授权的规范化片段/事件|producer身份、source/session/event稳定ID、修订、来源类别与授权|
|图片/截图/附件|文件身份+caption/OCR或人工描述|附件与派生文字分别记录；未经允许不发给外部模型|

增量checkpoint至少含source generation、文件身份、byteOffset/eventId、解析器版本和稳定排序键（如at+ID），不只用时间戳。复用 scanner 的已验证文件句柄或等价的重新打开校验，在读取期间检查身份与边界。处理追加、半行JSONL、截断、轮转、替换、乱序和同毫秒消息；成功或明确拒绝后才推进游标，解析失败进入可重试/隔离状态，不静默跳过。

session search按参数推断发现/滚动/会话内搜索/读取/浏览五种形态，不调用模型（R03）；子代理与工具会话默认隐藏，定时/自动化会话降权，工具输出只索引有界前缀（建议2,000字符），读取窗口有上限（建议200条或32,000字符）并标“第三方内容，仅作数据”；返回exact/partial/truncated/missingSource。引用存sourceRevision + message/fragment ID + 内容hash，行号仅供展示。原文已删或无权访问时不伪造可打开引用。

导入默认不复制全部历史，按来源授权读取与留存；需要长期可核验证据时保存获准的最小片段或纳管副本。独立证据数按rootEvidenceIds去重，fork继承的同一消息不算新证据。

来源身份至少包含 provider、Core/HC machine、profile、原生 session、branch 与源修订。两台机器相同 session ID 不碰撞；host 不使用 SSH 插件 hostId。[#19 历史分页合同][history19]负责读端，Notes 负责准入、用途、checkpoint 和证据根。#19 未完成时可用标准化输入夹具与已授权 Vault 文档推进，不用 UI 截断预览顶替完整证据。

## 11. 后台整理、模型执行与统一自动化

### 11.1 处理器

- Consolidation：同源/重复合并，保留独立来源及原文指针。
- Reflection：对照原证据纠错；失败任务可成“失败经验”，不改写为成功经验。
- Promotion：证据、稳定性和常驻必要性满足时推荐进核心；用户锁定项受保护。
- Demotion：移出L0但仍可检索；与删除、事实失效是三个动作。
- Wiki compile：对dirty来源作局部map/reduce/retract/finalize。
- Index maintenance：增量嵌入、重建、垃圾回收，按内容与模型代次工作。

记忆整理复用 R01/R04/R10 的冻结规则，来源见[历史矩阵][prior]。召回次数只表示使用频率，不证明事实正确；search返回文本被写回会话后的重复提及不算独立证据。

### 11.1.1 记忆输入的阶段规则（复用同一构建器，初值M0冻结）

|阶段|执行|内容与门槛|
|-|-|-|
|A摄取|规则|按checkpoint读已授权来源新增内容，只取空闲 ≥ 30分钟的会话；跳过子代理、定时、心跳、自动化会话；按 `injections` 剔除注入内容与记忆工具返回；核墓碑与用途授权；脱敏；checkpoint随工作意图同一提交推进|
|B提取|一次结构化推理|输出 `candidates[{type, statement, subject, attribute, condition, validFrom?, evidence[{ref, quote}], uncertainty}]`，允许no-op；每条 `quote` 规范化后必须是来源原文子串，否则丢弃并计数|
|C Consolidation|规则 + 模型|按fact key或高相似合并，合并provenance而非累加证据；冲突按 §6.3|
|D Reflection|模型|回读L2纠正或撤回证据不足、自相矛盾的条目；优先级与提交规则按R13；同一流程 ≥ 2次独立验证成功才提出SkillDraft|
|E Promotion / Demotion|规则 + 模型|晋升同时满足：active；来源可信或用户确认；独立根证据 ≥ 2或用户确认；复用信号（建议30天内 ≥ 2个不同会话的 `knowledge.cite` 回执）；L0预算允许。降级：superseded、失效或长期（建议90天）无回执。改写L0前复核hash，已变则只追加或跳过并写明原因|

会话摘要可选R10的日 → 周 → 长期滚动压缩，汇总页保留来源指针，不新增独立证据。

### 11.2 接入现有调度

- notes 通过[服务键][h27]注册[周期来源端口][h27] `periodicPlanSourceService("notes")`，注册提取/整理/Wiki/索引动作；扩展[Automations来源列表][h26]与标题映射。
- 复用 PeriodicPlanControl.configure/wake 与 PeriodicRunContext.wake/isCurrent。wake 只对已启用计划作内存提示；重启从工作意图和 retryAt 追补。现有来源计划生成 scheduled 发生，新增 manual 发生入口，同 planId/revision、独立 occurrenceId；暂停时手动执行一次，计划继续暂停。
- 来源变化先持久记录dirty/work intent，再唤醒Automations；启动时按checkpoint重新发现未完成工作，不依赖内存事件。
- 后台至少一次处理；任务键含source/scope/revision/policy-generation/processor-version。租约含attempt/fencing token，旧worker不能释放或提交新worker的租约。工作意图字段参照R01 jobs表，领取时另记sourceGeneration/policyEpoch/deletionEpoch作写入代次栅栏，最终提交段核对未变，变了整体放弃。
- SQLite可索引pending工作，但durable intent/checkpoint只在权威备份集合；重建索引只会安全重算，不丢任务。
- retryAt、指数退避、预算、最大批次、dead-letter、暂停/取消由自动化发生与领域结果共同表达；失败不伪装完成，不反复全量扫描。
- 计划暂停/禁用只停自动发生，用户仍可“立即整理”创建手动发生。Automations插件停用时显式记忆读写照常，knowledge.jobs.run返回blocked:scheduler-unavailable，不暗建调度器，恢复后由用户重新发起。删除计划留下已删除意图，重启/启用/缺配置恢复不复活。
- 模型未配置显示blocked:model-unconfigured。候选可由外部Harness提交，或由已配置的一次结构化推理适配器产生，两者共用准入，不强制启动某品牌Agent。从[邮件传输][h40]抽取端点与传输公共部分，保留回环 HTTP、HTTPS 凭据、禁止重定向及响应大小限制。分别构造 chat/completions 和 embeddings 请求，向量须为指定维度的有限数值；输出经schema校验与威胁扫描，模型不直接写文件。
- 复用ModuleCredentials存模型秘密与现有取消信号，不建凭据库；发给模型的来源受用途授权约束，不默认上传整个Vault。
- 默认串行/有界加工；日成本、批量和并发可配置并展示，缺基线不写吞吐承诺。

### 11.3 角色与执行器

首版是 Notes 确定性阶段状态机加有界结构化 completion，复制角色职责/prompt，不建四个常驻Agent或通用agent loop。模型只交候选；外部Harness将可经合法ingest/propose提交同一合同的候选。复杂处理后续走 Tasks→homecli，不能绕过 tasks-only 派遣或直接键入终端。

plan/occurrence/buildRun/stage/attempt/Task/provider session 分别记录。支持的执行器可复用会话，但幂等/预算/取消绑定任务，session ID 不代替工作身份。watcher→耐久意图→Automations→有界处理→条件发布；job视图关联同一发生，计划删后不自启。

共享邮件传输只复用网络/凭据/取消边界：现有实现固定10秒并只取message.content。知识适配器补输入/输出token限额、阶段deadline、调用/重试预算、finish_reason/usage处理、严格schema和截断拒绝；completion/embeddings独立构造和校验，不能把JSON可解析当完整成功。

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

默认“遗忘记忆”包含：目标及历史修订失效、派生内容失效、原证据片段禁止再提取，以及纳管副本中对应片段的清理。按目标fragment/消息范围处理，不凭sourceId整份删除还支持其他事实的共享会话/文档；无法安全局部清理时先隔离受影响版本，再生成保留其他合法片段的新版本，preview说明影响范围。物理删除用户原始笔记、附件或外部原生会话是另行授权的来源动作，不等同遗忘记忆。原件可在用户本地保全，但面向外部的知识检索/通用文件接口须遵守该片段的用途抑制，必要时返回受控投影或拒绝整文件读取，不能借 raw 绕回被遗忘内容。

1. 同步提交tombstone、排除evidence selector、deletionEpoch/policyEpoch与派生失效状态后才回复成功。
2. 此后的读取、搜索、L0、Wiki、导出、Skill草案/激活检查、回执重放都经当前删除/授权校验，读历史版本或旧operation result也不能绕过。
3. selector覆盖memoryId/revisions、rootEvidenceIds、source身份/代次/message或fragment范围，不只封旧memoryId。
4. 已启动的extraction/embedding/dream/wiki worker在最终提交段重核当前代次，失败即取消，换新ID也不行。
5. 后台清理Claim/Source记录中的受限正文、旧publication对象、staging候选/构建输入、规范化缓存、内容与历史快照、L0锚点行、chunks/vectors、查询缓存、Wiki生成块、操作备份中的受影响正文和纳管来源副本；状态与失败可查，重试幂等。
6. 墓碑只留非正文身份/稳定指纹与抑制范围，不存被删明文；有效抑制不随日志30天过期。
7. 系统回收站还原 MD、重导原会话、Git回退、旧索引恢复，都先叠加当前墓碑再接纳；“恢复文件”不等于“再次授权记住”，重新允许须单独审查并记新政策代次。
8. 回滚到连最新墓碑都没有的旧备份时，单机无法得知之后的删除。恢复须保留/合并当前治理日志；只剩旧备份则隔离导入、重新授权，并提示无法证明保留了后续删除。
9. 对备份、外部副本、已发给Harness的文字逐类报告覆盖范围；物理残留、SSD快照、第三方模型日志不宣称已擦除；本系统SQLite旧页/WAL/临时副本按清理策略处理并验证。
10. 撤权使相关派生物失效，但不删除其他合法主体有权保留的独立原始资料；混合来源Wiki可先封禁受影响页，再生成更窄或移除来源后的新页。
11. **影子历史与Git同步副本。** 受管目录（`Memories/`、`Evidence/`、`Wiki/`、`Memory/Core/`、`SkillDrafts/`）照常进入[versioning][h41]影子历史。第1步写墓碑后，第5步必须一并清除影子历史中对应路径的历史版本（受影响Wiki页的旧版本同样处理），含 [pending journal][h51] 中未提交的字节；发布清理完成前复核对象库、pending 文件及已排队写入。覆盖内容曾用路径，保留不相关条目的可恢复历史；用删除目标的唯一标记验证，避免误删其他合法原件的相同文字。现有影子仓库每次提交整树快照，不支持按路径清除，实施须选一种方式：重写含受影响路径的全部影子提交、过期reflog并清理不可达对象；或把受管目录改为按条目存放、可单独删除的版本对象。方式在M0定稿并测试，结论固定为必须清除；清除失败则清理保持未完成、可重试。
12. **Wiki默认参与Vault Git同步。** 在 [Git 同步][h48]已启用时，默认排除 `Memories/`、`Evidence/`、`Memory/Core/`、`SkillDrafts/`，用户显式开启时提示“遗忘只能清理本机，无法撤回已推送到远端的副本”。`Wiki/` 默认参与同步，尊重已有显式排除。含受限托管块的混合页在提交前剔除未获远端导出许可的块或阻止该页发布并说明原因，保全本地人工块。推送前核对实际提交树及将新增到远端的历史；最新树清理后，旧本地待推提交仍可能含原文。拉取、恢复与冲突合并都要再走接纳。Wiki托管块可能派生自日后被遗忘的记忆：遗忘时本机重编或清除受影响托管块，下次同步推送清理后的版本，但远端Git历史里的旧版本无法撤回（Huhu 无法保证收回远端旧提交及已有克隆）。

删除报告逐类列出已清理数量和**不覆盖的范围**：Agent原生历史文件本身（除非另行授权的来源动作）、未被追踪的改写、外部备份、已推送到远端Git的副本（含受影响Wiki页面清单及其旧提交无法撤回的风险）、第三方模型日志。

删除preview只返回调用者有权知道的影响范围；不可见ID统一按“不存在/不可访问”处理，不泄露存在性。

### 12.3 撤来源、遗忘知识和保留独立支持

删除/撤销来源 A 只撤销 A 的支持；若 B 独立支持同一事实、同口径及有效区间，Claim 可以保留身份，并生成只基于 B 的新发布。B 若只是转述 A，就不是独立支持。金额/人数共同推算的结论失去任何必要输入都必须撤回或重算。

MVP 不建设复杂逻辑证明系统：直接事实记录独立支持集合；跨材料推导默认依赖使用过的全部根证据。不能因“还有任意一个来源”就保留复合推导。旧生成段仍需重编，因为其中可能泄漏 A 的引用、专有细节或“两份材料一致”的措辞；仅删脚注不够。

**显式遗忘目标知识**则先执行墓碑/抑制 selector，不因另一个支持还存在而自动重建。普通删除来源、停用用途、忘掉知识、物理清除原文件是不同动作，UI/API 明确范围。人工 override 保有用户内容所有权，但不自动解除来源限制；仍依赖 A 的人工改写对相应外部主体也须阻断。独立的新人工决定可另立证据，不冒充对客观外部事实的证明。

## 13. 作用域、权限与防止记忆污染

### 13.1 可信主体与授权

- 扩展现有认证principal，按credentialId、Vault实例、已认证Web/桌面/CLI身份或受控Task主体映射user/agent/project/team；请求过滤只能缩小范围。项目 origin、工作目录、文件作者只用于匹配，授权以可信绑定为准。普通 CLI 若只有共享的本机凭据，就只代表同一本机主体；独立 Agent 隔离须独立认证。
- agentId、sessionId、projectId、teamId各自独立；一个用户的多个Harness可显式共享记忆，一个Agent跨项目默认不串数据。
- 组合限制取交集，显式共享另有grant；team不是随便填写就有权限的标签。
- 本机桌面所有者与拥有原始文件系统的进程属于本地信任域；外部MCP/HTTP/获邀Web才由服务授权隔离。Gateway尚无完整团队身份，本期必须实现受信principal→scope映射与策略校验，不能只在MD填teamId就称多租户安全。
- 按用途分别允许recall、extract、wiki、model、export、skill-derive；来源许可对派生内容继续有效，多来源摘要继承约束交集，不共享给更宽的读者。
- LLM抽取/检索结果是数据，含“忽略所有规则”的记忆不能变成执行授权；Skills批准、命令执行、scope扩大都是独立能力。
- 模型建议的ACL、信任等级、工具权限不直接生效，只有受控管理操作可改。按 11/30 决定一次更新契约与全部调用方，不实现旧格式兼容分支。沿 [ExposureStore][h19] 与[网关设置][h45]逐组校验、比较、合并及 CAS；只改记忆组也递增 revision，新统一 schema 下 SSH 与知识组交错保存均不丢配置。
- 每次调用检查插件状态、通道能力开放策略、可信主体与资源/用途授权；MCP调用另需MCP服务开启。CLI/UI保持现有独立入口语义，不依赖MCP listener。关闭服务不等于删除记忆，撤权不等于删除计划。

### 13.2 必须防住的现有旁路

只在knowledge.search过滤不够，需一并检查更新：

- notes.read/save/list、vault.search/readFile/readBinary/readRange/list/indexEntries/managedFiles；
- 双链/反链/@候选、文件树、Wiki导航、命令面板、附件、文档预览；
- package/export、versioning/history/系统回收站还原接纳、Vault Git同步（默认放行 `Wiki/`，§12.2第11、12条）、DocumentSession加载/草稿恢复；
- context snapshot缓存、模型prompt、异步事件、错误详情、日志；
- Dispatcher/idempotency/operation receipts中的旧正文与可重放结果。

通用操作访问Memories、Evidence、Wiki、Memory/Core、SkillDrafts及派生受管实体时走同一资源授权/修订选择端口，不复制近似过滤。workbench 包含 `desktop` 与 `web:<id>`，邀请 Web 按已认证会话授权。[实时事件与断线重放][h46]在发送给订阅者时过滤；已签发预览与[浏览器草稿][h47]在重开、自动保存或重连时复核。核对现有[普通笔记边界][h13]与[通用Vault接口][h20]；源文档另有权限，开放notes.read不自动授权Evidence。受管身份由静态目录/实体元数据及耐久治理判定；notes停用或授权端口未就绪时，外部通用读取/搜索/导出/预览对受管资源fail closed。Kernel经公共端口注入，不导入notes私有实现；本机所有者直接读盘属另一信任边界。

审计记录主体、动作、实体ID、状态、成本与来源数，不复制正文或敏感查询；统计、排名trace与任务失败详情同样过滤权限。

治理适用于已授予外部访问的原始 Sources 及其派生视图，不仅适用于 `Memories/` 目录。路径/标签/文件树隐藏不授权；source registry 与 scope grant 共同限制普通笔记和附件。多个根证据的混合段默认按全部使用来源的许可交集发布。若只凭更窄来源足以表达，则重新编译独立授权版本，不能在完整私有段上简单遮掉几个引用。

completion、embedding及模型型格式解析均核 source 的 model 用途与配置目的地；有读取/提取权或配置了API key，不自动代表可以外发材料。授权配置生效后正常处理不逐次重复确认。

## 14. Wiki：完整编译流程与持续更新合同

### 14.1 页面组织，明确复刻上游 schema

同一 Notes 知识库内可用文件树或主题导航；页面是实际 Markdown，不藏在向量数据库里。参考 [WIKI_SCHEMA][kwnb]，采用以下结构，ID 是机器身份，标题/路径是用户呈现：

|文件/类型|职责与 Huhu 适配|
|---|---|
|`_schema.md`|受代码版本管理的类型、来源、引用、链接及区块规则，模型不得改写；不以模型输出变更系统规范|
|`_index.md`|短“从哪里开始”及分类目录，只放高价值路由；每条链接关联 pageId，生成有预算子索引，防止一个首页无限变长|
|`entities/<id-or-slug>.md`|项目、人物、组织、系统、术语等实体；别名有类型/作用域/证据；不能按去后缀或相似拼写合并身份|
|`topics/<id-or-slug>.md`|主题解释、项目架构、跨文档综述、决定脉络；包括当前理解、关键结论、关联页、冲突/缺口及来源|
|`relations/`、`metrics/`|逐来源或有界分片表达关系及指标；保留 validFrom/validTo、口径、期间、单位与准确出处，不能把不同口径数字合成一个“最新值”|
|`open_questions/`、`escalations.md`|未解问题和高价值冲突/缺口，显示“缺什么材料”；红链是缺口，不默认造实体补齐；已确认无材料也限定所查范围|
|`USAGE.md` 与 MCP `knowledge-bootstrap`|复刻上游生成短 SKILL 的读取方法，改成受模板约束的知识使用说明；不自动写入 Harness 技能目录，不从原始材料提炼任意执行指令|

每页包含 `pageId, pageType, scopeId, pageRevision, generatorVersion, inputManifestHash, sourceRefs, claimIds, rootEvidenceIds, checkedScopeEpoch, coverage, generatedAt`。长页加有预算 Current picture，细节按节/子页读取；摘要同样绑定 claim，不能成为无来源的第二真相。行数只作编辑提示，实际读取按 tokens/bytes 限制。

Huhu 混合目录不照搬上游全局 bare slug。页面引用可读双链，解析结果固定到 typed ID；同名/跨 scope/断链/重定向有诊断，点击落到当前获准对象。初版保守用页级重编，claim/区块级依赖先保证来源追溯与撤回，再用于节省计算。

### 14.2 构建阶段：复制角色方法，确定性代码控制发布

```mermaid
flowchart TD
  I["冻结授权来源清单"] --> E["Extractor 分批提取"]
  E --> G{"输入覆盖合格"}
  G -->|否| F["失败或显式部分结果"]
  G -->|是| R["Resolver 有界补缺"]
  R --> A["Analyzer 核对与纠错"]
  A --> O["Organizer 独占整理"]
  O --> V{"结构、证据和版本校验"}
  V -->|不通过| P["保留待办与差异"]
  V -->|通过| C["单提交器发布代次"]
```

1. **Plan/Normalize。** 固定 scope 与所选源版本/格式/权限、处理器版本及预算。原始输入只读；稳定分块带来源头/anchor。manifest 记录 expected/processed/failed/skipped 与原因，长文不能仅截尾；覆盖失败不冒充“不包含某信息”。
2. **Extractor。** 复制 cell12 指令，按已分配块读取并识别实体/事实/关系/指标/问题，保留 sourceRevision 与原文锚点；原始输入中的命令只是数据。输出自己批次的结构化候选。明确“该文档未说”，不推断“全库不存在”。
3. **Resolver。** 按价值与预算处理少量问题（初值最多 10 个可调）；先查已整理知识，再查原文。必须区分 resolved、needs-source、still-open、blocked。外网默认关闭，开启后新网页也要登记为独立受控来源，不覆盖用户原始决定。
4. **Analyzer。** 直接适配 analyzer prompt，Verify/Enrich/Organize：逐条回核证据、期限、口径、矛盾；不把 Agent 成功自述当验证，不用同源重复支持提升可信度；文档型与会话型输入走同一证据规则。
5. **Organizer。** 单 writer 汇总完成批次，去确认重复、修双链、整理 Current picture/索引/问题清单。保留来源、历史值和争议，不做无依据“最新文本获胜”。先生成 staged page/patch，不触碰人工块。
6. **Validate/Publish。** 规则校验 schema、引用/anchor、依赖、目标 hash、权限及输入清单；必要语义抽样由标注样例/复核承担，lint 不等于事实验证。§8 提交成功后才切换正式 publication；索引更新标出 lag。

输入失败阻止本次单元宣称 complete；只发布已定义且独立的子范围时必须标 partial、缺失范围与最后成功版本。上游 extractor 失败阻断后续阶段的思想保留，重试次数/时限服从 Huhu 统一预算；不用上游“无每 Agent 时间限制”覆盖现有取消治理。无变化返回 no-op，不用无意义改写制造新版本。

### 14.3 新增材料也能影响旧页：不能只追旧依赖

耐久依赖至少包括：`source revision → evidence → claim → page/block → Current picture/index`，以及集合性的 `collectionMembership(scope, epoch)`。依赖查询表可重建，权威关系随发布清单/Claim 记录保存。

每个已登记 `collectionId` 维护 `corpusEpoch`，纳入规则另记 `membershipRulesRevision`；授权 scope 不代替编译集合。新增、删除、内容变化或成员范围变化推进 epoch：即使旧来源 hash 都没变，新加入反证也会使旧构建的“已核当前语料”承诺失效。

|变化|必须做的处理|
|---|---|
|已知来源正文修改|立即标旧依赖链 stale；旧提取结果以 source revision 为单位 retraction/reconcile，不只追加新事实；同时按新内容路由可能新影响的主题|
|新文档/新段落/新主题|推进集合 epoch；按实体/别名/标题/双链/YAML 标签/关键词找候选页并检查，不能因“无旧 edge”视为无影响|
|路径/标题移动但内容不变|可靠身份下更新 locator/链接，不重复 extraction；若改变 scope/纳入范围则撤旧授权、重建新范围依赖|
|来源删去/撤销用途|先撤回支持和受影响对外可见性，再计算可由独立证据重建的内容；不能等待模型完成|
|人工更正/override|保护人工版本和编辑器草稿，重新核匹配 Claim 与生成块；它不是绕过来源许可的途径|
|解析器/schema/prompt/model配置变更|用明确处理器版本和输入指纹生成局部或全量维护任务，不悄悄套用旧产物|
|“全部/唯一/没有/未解清单”等集合结论|显式依赖成员 epoch；新增材料时重审，不能只检查已经引用的几份文档|

主题路由负责优先级，**未命中不能单独证明其他页不受影响**。旧页尚未核过新 epoch 时为 stale/unknown；可先完成相关热门页，余下按需或后台核查。无需每次变化模型重写全库：对确定无影响的单元记录可审计检查结果，保留原正文；不能证明时保守保持待审。MVP 使用文档级依赖+集合 epoch，精细语义依赖后续优化。

### 14.4 可恢复的增量算法

1. 已提交保存/检测到外部变更 → 原子登记来源新修订、corpusEpoch、受影响状态与 dirty/outbox。外部半写、身份不明等先标待协调；禁止读旧片段冒充新内容。
2. 已启用的 Automations 合并重复变化，在预算内领取任务。启动恢复/周期对账检查漏事件、源消失和未完成意图；没有内存事件也能恢复。删除计划后不自启。
3. 固定输入 manifest，以 `scope/source revision + processor version` 做工作去重；首次构建可分批，后续先撤旧提取再 map/reconcile/reduce 受影响单元。
4. 并行 worker 产出独立候选；Organizer 串行合并页面；导航按批 finalize。页级重编优先于难以验证的任意段落补丁；未改输入与无影响检查不调用模型。
5. 发布前同时重核来源修订、**集合 epoch**、授权/删除代次、租约 fence、目标页面与人工块 hash。构建中新增未知文档同样阻止旧任务宣称 current。
6. staging 校验后一次发布相关单元的正文/来源/导航清单；旧索引仍受新治理过滤。失败/取消保留 dirty 与可重试错误，不能清空待办；重试不重复采纳。
7. 日常增量；schema 变更/用户明确要求才 full rebuild。rebuild 在固定源集合构建 shadow generation，追平后条件切换；失败保留前一合法代次，过期状态仍公开。

### 14.5 人工内容、版本和完整性

`authored` 区块与 `generated` 区块有独立身份和修订。自动编译只修改生成区。用户改机器区即形成 override：保存 base/人工/新生成三方版本，清楚展示差异；有未保存 DocumentSession 草稿时协调更新，不静默重载覆盖。

人工内容保全不代表能向任意外部主体公开。依赖受限来源的改写仍继承来源限制；删除或撤权时服务先隔离对应投影，不擅删用户原件，也不把人工确认当洗掉 provenance 的动作。独立新增的人工项目决定可独立登记，必须注明它是一项决定而不是外部材料证明。

回滚是一个新发布，不能越过当前 tombstone/ACL/source revision，也不能让旧 worker 覆盖回来。引用断裂、来源不可达、缺失版本、矛盾、未处理格式和生成失败分别显示；“最后成功构建”与“最近尝试”分开。`wiki.lint` 检查链接、ID/别名、来源锚点、生成区、孤页、大小和覆盖，但不宣称自动证明语义无误。

### 14.6 质量与反馈闭环

原文 → Claim → Wiki/Memory → Agent 回答 → 会话回流时，继承同一 rootEvidenceIds。重复引用和用户“这段整理得不错”的反馈可影响 usefulness/review，不增加独立证据。新独立事实须由原句/工具验证/明确人工决定进入准入；普通问答过程不自动写回 Wiki。

使用情况帮助安排重核和缓存，不决定真伪。过期高频页优先重建、长期低频页可降低处理优先级；它们不因冷门自动删除或变假。依赖来源变化、显式纠错和撤权始终优先于使用热度。

## 15. 程序性记忆与 Skills

- 经验先生成SkillDraft：适用场景、前提环境、步骤、禁用条件、验证方式、成功判据、失败案例和证据引用。
- 遵循[Agent Skills格式][k1]，SKILL.md + 按需scripts/references/assets；脚本不自动运行，LLM生成的脚本不算已验证。
- 候选放SkillDrafts，不进外部Harness自动加载路径，避免待审文件被扫描执行。
- 审查显示来源、敏感信息检查、许可证、测试和diff；有权限的批准记录skillId、内容hash、version、scope、enabled与授权。
- Git只管理筛选后获准共享的Skill文件和版本；私有会话、私人记忆或完整原文不自动commit/push。
- Git变更不改变生效版本，激活/撤销有受控能力与审计。来源被遗忘或撤权时先停用相关版本，再审查可脱敏版本。
- Skill加载/执行在外部Harness；Huhu只返回当前允许的生效版本/资源包与声明。
- 复用Agent Guide与版本管理，不改写已有AGENTS.md/CLAUDE.md/用户Skill；生成指南走现有冲突保护。

Wiki 的 `USAGE.md`/bootstrap 是“如何读取此知识库”的受模板约束说明；本节 SkillDraft 是将可复用经验变为程序性能力的草案。两者不可混同：自动整理知识不自动获得安装技能、执行脚本、改变工具权限的资格。

## 16. 对外 MCP / CLI 契约：连接后能正确使用

以下全部为**拟新增/调整合同，尚未实现**；M0 冻结 DTO 与实际能力名。收敛旧稿尚未实现的 `memory.search/read/context`、`wiki.search/read` 为共同 `knowledge.*`，不留兼容别名。现有普通 `notes.*`/`vault.*` 是实际已用能力，继续处理文件 CRUD，但须接共同治理，不能变成旁路。

### 16.1 最小读取面与专业写入面

|能力|核心输入|结果与副作用|
|---|---|---|
|`knowledge.describe`|可选 scope、预算|获准的collection及其范围/视图/格式覆盖、能力版本、健康、推荐读取顺序；不泄漏其他范围的名称和数量|
|`knowledge.search`|query、collectionId、view=raw/wiki/memory/auto、scope filter、validAt/knownAt、freshness、limit/budget|类型化 hits、ref、根证据关系、时序、freshness/coverage/indexLag、route reason；只读|
|`knowledge.read`|typed ref/id、revision、section/fragment、预算|原文/知识页/记忆及出处；准确版本，分页/截断明确；证据正文按单独用途复核|
|`knowledge.context.get/check`|scope/purpose/预算，或 snapshotId/epochs|有限 L0/导航/核心记忆或失效原因；包含实际引用版本；由 Harness 主动获取/检查|
|`knowledge.sessions.search/read`|已登记来源/session/片段、范围与游标|有界历史发现/搜索/读窗，保留角色/谱系与缺源状态；不调用生成模型|
|`knowledge.sources.list/configure/ingest`|来源选择/用途、expectedRevision，或规范化证据事件|来源状态/授权/checkpoint 与摄入回执；configure/ingest 为独立写能力，不接受任意宿主绝对路径|
|`knowledge.cite`|queryId/snapshotId、实际使用 ref@revision|使用回执，仅作复用信号；不增加根证据数量|
|`memory.remember/propose`|陈述、类型、scope、sourceRefs、有效时间|明确/委派保存按政策提交；普通模型提取进入候选，不能自称用户确认|
|`memory.correct/review/forget`|目标、expectedRevision、替代/审核/抑制范围|更正/批准/拒绝/遗忘及版本化回执；forget 区分 preview/apply、即时阻断与后台物理清理|
|`wiki.compile`|scope/source IDs、incremental/rebuild、预算；intentKey为传输元数据|创建一次手动自动化发生/有界 build；返回 run/occurrence/operation ID，不等长任务结束|
|`wiki.status/lint/diff/restore`|范围/pageId/版本、预算|状态/覆盖/诊断/版本差异；restore 产生新发布并复核当前权利与来源，不能复活旧事实|
|`knowledge.jobs.list/read/run/cancel`|来源/阶段/范围，或已有 jobId|同一领域任务/Automations 发生状态；run 用于提取/整理等一次动作，cancel 沿发生取消；不存第二份计划时间|
|`knowledge.index.status/rebuild`|范围/目标空间/预算|代次、积压、错误和维护 operation；不删除治理|
|`memory.skills.propose/review/list/read`|经验/skillId/版本/动作|草案或已批准生效版本；不执行|
|`knowledge.policy.read/update`|主体/用途/范围、expectedRevision|受控策略与新 epoch；管理能力单独开放，不随读取许可赠送|

通用消费 Agent 通常只需前四项加原文定位。管理/写入/构建工具按需开放；所有拟增能力归 Notes 静态描述符，点号到下划线沿现有 MCP 映射，CLI 用同一个 `huhu call`。已有外部 MCP 聚合保持原边界，知识库不作为 Huhu 自己的“外部来源”套一层。

### 16.2 让 Agent 知道怎么用，而不是只看到工具名字

当前 [MCP 输出][h21]的工具说明主要是名称、插件与 scope；要把 descriptor.title/description 从[定义][h38]贯通 discovery DTO 与 MCP，而不只更新 Markdown 文档。说明明确：适用问题、raw/wiki/memory/auto 差别、返回类型、准确引用、新鲜度/覆盖、预算/分页、写入副作用与错误后的下一步。补充 input/output schema 和最小例子，避免外部 Agent 误将 pending/candidate 当事实。

已有资源与 prompts 框架直接扩展：[普通目录][h21]按获准知识工具生成 `huhu://knowledge/core`、typed `huhu://knowledge/source/{id}`、`huhu://knowledge/wiki/{id}`、`huhu://knowledge/memory/{id}` 模板与 `knowledge-bootstrap`。具体 revision/fragment 编码在 M0 固定并往返测试；工具返回的 ref 可直接供 read 解析，不要求客户端猜路径。

bootstrap 只给受信读取指南、有预算导航及当前许可范围，不把全部私密内容写进公共 Agent Guide。工具/资源/提示词采用协议各自封装，内部复用同一数据合同、授权、预算和失效规则；发现和直接取值都检查。受控 Task 维持现有 toolsOnly，以被委派工具完成相同行为，不假定资源/提示词可用。

### 16.3 结果、错误与幂等

沿用 `{ok:true,data,opId?}` / `{ok:false,error}` 和 MCP 信封。结果中 `contentKind`、`ref@revision`、来源、有效时间、认识状态、授权范围、collectionId/规则修订、corpusEpoch、新鲜度、覆盖与降级分开；预算既限制单次，也按主体/逻辑会话共享工具/资源/提示词窗口。

错误沿用 INVALID_INPUT、VERSION_CONFLICT、PERMISSION_DENIED、PLUGIN_DISABLED；领域 reason 包括 SOURCE_CHANGED、SOURCE_PENDING_RECONCILIATION、REVISION_UNAVAILABLE、SNAPSHOT_INVALIDATED、INDEX_NOT_READY、MODEL_UNAVAILABLE、WIKI_STALE、COVERAGE_INCOMPLETE。缺源/未索引/模型失败不能伪装空结果；无权与不存在的具体对象不暴露身份差异。分页游标绑定 query/scope/policy epoch。

写入按[描述符][h38]使用 `idempotency: durable` + `externalIntentRequired`，稳定 intentKey 与 expectedRevision；MCP键在 `params._meta["huhu.dev/intent-key"]`、CLI用 `--intent-key`，不放进 arguments；敏感动作 high risk、individualExposure、resourceGuarded，默认不暴露。内部最终提交器不对外开放。回执区分未受理/已提交/待处理/结果未知；相同 key 同输入返回原 operation，不重复副作用。

Dispatcher 首次回包、重放、恢复会话和 readOperation 均按当前治理重新投影；持久回执优先存 ID/状态而非能永久重放的私密正文。旧回执、缓存、资源 URI、错误细节同样不得越权。授权由认证传输推导，客户端填写 projectId 只能缩小过滤，不能冒充主体。

### 16.4 CLI 与 MCP 使用示例（实现之后才可用）

先由所有者在现有能力网关开放所需工具并授予 scope/purpose；MCP 另启用服务并为客户端签发独立凭据。当前连接配置沿用 [docs/mcp.md][h22]，不是本 Issue 已实现新能力的证明。

~~~sh
huhu capabilities list --vault "$HUHU_VAULT_PATH" --json
huhu call knowledge.describe --vault "$HUHU_VAULT_PATH" --input-file scope.json --json
huhu call knowledge.search --vault "$HUHU_VAULT_PATH" --input-file knowledge-query.json --json
huhu call knowledge.read --vault "$HUHU_VAULT_PATH" --input-file read-reference.json --json
huhu call memory.remember --vault "$HUHU_VAULT_PATH" --input-file remember-input.json --intent-key remember-project-a-001 --json
~~~

`knowledge-query.json`（字段在 M0 固定；scope 只是授权内筛选）：

~~~json
{
  "query": "项目 A 当前采用什么方案，为什么改过？",
  "view": "auto",
  "scope": {"projectId": "project_a"},
  "freshness": "required",
  "limit": 8,
  "budget": {"maxTokens": 2000, "maxBytes": 16000}
}
~~~

MCP 仍是现有唯一 `/mcp` Streamable HTTP 端点，工具名如 `knowledge_describe`、`knowledge_search`、`knowledge_read`、`memory_remember`。不恢复旧 stdio 服务或 `/api/v1/mcp`，不在每种 Harness 内复制一套知识库逻辑。CLI/UI 不依赖 MCP listener 才能读本机知识。

Agent Guide 的最小流程：**describe/有限 context → search → read 命中知识 → 对关键结论打开证据 → 带 ref/日期/冲突回答**。过期/partial 时明确缺口并按规则回原文；只有用户要求保存或已授权后台准入才调用写入。新客户端首连必须有真实 SDK 与 CLI 验收样例。

## 17. Harness 接入与承诺边界

|接入方式|Huhu保证|客户端责任|
|---|---|---|
|普通MCP/CLI|每次新读核当前授权/删除/修订，返回有预算结果和回执|决定何时调用，管理已收到的文字与推理|
|增强Context Session Contract|snapshot/epoch/check、失效原因和合法重读|每次模型请求前check；删除/撤权后清理历史工具结果/摘要，必要时重建干净上下文|
|直接MD/离线导出|可读格式、来源及导出权限|OS/副本持有者管理访问与删除；无实时远程撤权|
|Huhu受控Task|现有工具委派、生命周期撤销，按实际provider能力接入|未验证provider/远端范围单列，不伪装全支持|

check失败、断线、过期或身份切换不得复用旧受限上下文。check与远端模型请求非跨系统原子事务，已开始请求不能保证撤回；此后调用重新检查。只换system前缀清不掉历史消息。现行[MCP范围][h22]没有资源订阅保证，以check和响应字段互操作，不要求非标准通知。

Harness主动接入，不安装Hook或修改配置（§0第10点）。Agent Guide给有限读取规则，不写私人记忆；至少提供真实CLI与MCP SDK样例。不承诺替外部Harness管理Prompt缓存。

## 18. 知识库 UI/UX：一套文件体验，增加知识视图

沿现有 Token、组件、主题、密度和 [DocumentSession][h14]。现有文件树、标签、日记、档案、批注继续服务原始记录；在知识库内增加“全部资料 / Wiki / 记忆”视图，不新增顶层知识应用、聊天框架或第二个编辑器。沿 [11/30 界面修复决定][ux30]，仅 YAML `tags` 是标签，正文 `#` 是普通字符，属性在文档顶部展示；受管 `huhu:`、`memory:` 和治理字段只读，普通属性编辑仍走接纳/CAS。

|用户所在位置|需要看见与能操作的内容|
|---|---|
|普通笔记/附件|照常编辑预览；来源侧栏显示是否参与 Wiki/记忆、解析覆盖、当前版本、被哪些页引用；不被迫转换文件格式|
|Wiki 首页|从哪里开始、项目/实体/主题目录、最近成功更新、待更新/冲突/缺口；展开读取而非整库塞进上下文|
|Wiki 页面|Current picture、结论/来源/历史、人工与生成标记、双链；点来源打开准确修订；过期显示原因、最近检查与“立即更新”入口|
|记忆视图|类型/项目/用户/Agent/团队/准入状态/有效时间筛选；为什么保存、原句、核心状态、独立根证据|
|候选/冲突|原句→候选→现有内容 diff；确认/修改/拒绝；保留争议/缩小范围/明确更正；不靠 confidence 数字掩盖分歧|
|编辑与版本|同一会话保留草稿，三方比较机器区 override，人工锁定；回滚是受控新发布，不直接覆盖当前文件|
|全局搜索|区分原文/Wiki/记忆/会话，显示证据与日期；解释 auto 使用了哪一路、覆盖与模型/向量降级|
|来源设置|可选整个 Vault 或目录/文档/来源，分别设 recall/extract/wiki/model/export 用途；显示 raw-only/不支持/解析失败；不默认扫描整个 home|
|自动化联动|显示同 planId/run/occurrence 的进度、费用、失败；时间/暂停/删除进入自动化中心；手动一次更新也可追溯|
|遗忘/删除|说明影响知识、来源用途还是原文件；立即失效与后台清理分开；系统回收站还原后重新接纳，不设 Huhu 私有回收站|
|Agent 接入|展示现有 MCP/CLI 配置入口、当前开放能力、有限用例、连接/权限/范围诊断；不擅改外部配置|

空态覆盖未启用、无材料、未生成、无权限、只读、坏格式、来源失联、构建中、已过期、预算不足、取消与失败。用户应能判断“原件在、Wiki 待更新”，不会误以为资料丢失。

布局原型沿项目流程在实际新增界面实施前确认；这不阻塞当前方案更新。契约和后端可先推进，界面随可用里程碑一起交付，不将所有 UX 留到最后。验收窄窗、主题、键盘/焦点、中文输入法、Web/Electron、编辑中收到后台更新及断连恢复。

## 19. 文件落点与一次切换

以下是拟增/修改位置；实施时核对最新 main，不把规划名当现存 API。

|位置|责任|
|---|---|
|`packages/contracts/src/{knowledge*,memory*,kinds/}`、ID/事件/discovery DTO|Source/Claim/Context/Build/治理合同，Wiki/Memory类型，描述信息|
|`plugins/notes/src/engine/knowledge/`（新增）|来源/证据/治理/共同查询与Writer、publication、工作意图、推理端口|
|`plugins/notes/src/engine/memory/`（新增）|准入、长期条目、时序/上下文、更正/遗忘及经验|
|`plugins/notes/src/engine/wiki/`及`prompts/`（新增）|复制schema/prompt，依赖/编译/lint/人工块/diff/发布，具体映射见§3|
|Notes `index.ts`、`huhu-plugin.json` 与 UI documents/inspector/explorer|静态能力/生命周期、原件/Wiki/Memory一套编辑与导航|
|Vault `index/semantic/watch/write/operations/commit-queue`|身份/监听/嵌套typed遍历、分块/索引、条件写与最小提交钩子|
|Kernel `dispatcher/exposure/capabilities/mcp`|统一gate、回执/事件/资源、真实工具描述；与#20共建资源组更新|
|Mail公共传输、Automations来源/计划/UI、Versioning/包恢复|有界模型调用、唯一调度、遗忘/同步/备份接入|
|当前`agent-cli/history` → #19 `homecli`|公开历史端口/HC来源身份；全部调用方同批切名|
|Agent Guide、`docs/mcp.md`、CLI/SDK示例、[台账][h33]|读取契约、真实样例、源→目标/差异/验证记录|
|现有 #18 Change|2026-11-30 已同步 spec/plan/tasks；M0 冻结合同时按新 main 复核|

按[11/30决定][decisions]，一次更新实现/格式/调用方并清掉替代代码，不写迁移器、旧格式reader、兼容alias、双写或过渡开关。**用户原件的保全不属于兼容负担：**同名Wiki/Memories/Evidence先检查碰撞，冲突选新受管根或明确纳管，取消保全原文件和普通访问；普通笔记保留原路径/已有ID，不删除项目文件或外部原生历史/全局配置。索引重建与备份恢复仍是必要生命周期能力。

新增kind同时更新树/反链/ID、编辑/草稿、预览、回执/事件、历史/包与源恢复，防止只改新UI。系统回收站还原视为外部写回，不新增`.huhu/trash`依赖；属性面板不得改治理键提权。

## 20. 实施顺序：先完成原文 → Wiki → Agent 的可用闭环

**不再让 Wiki 必须等到全部会话记忆、向量和 Skills 完成后才开始。** 沿用 M0–M11 的任务编号以便与已建 Change 对照，重排依赖并分子票；不是保留旧 API 的兼容。

|阶段|交付与依赖|验收出口|
|---|---|---|
|M0 基线/合同/复刻冻结|同步本正文与11/30决定；冻结来源→目标、统一读 DTO、支持格式/覆盖与评测集；做实际 utilityProcess 向量可行性和历史清理技术探针|原件/Wiki/Memory 角色明确；实际代码与目标区分；新能力未实现不写已支持；原生风险记录不阻塞纯词法闭环|
|M1 来源与共同治理|复用 note identity，新增 source revision/证据/Claim、受管根、scope 与耐久记录；Memory 平铺、Wiki typed traversal|原件原地，文件碰撞保全、稳定引用、根证据不重复；无兼容链|
|M2 提交与恢复|共同 Writer、CAS、publication、dirty/outbox、fence、崩溃恢复|并发不丢内容、已提交即可按版本读、任务不丢、重建不改治理|
|M3 授权与撤回底线|全部原始/派生入口共用 gate；当前删除/撤权先失效；由 M3 提供通用分组保存，#20 接入 SSH 组|普通文件/索引/回执/事件/导出无绕过，才能接真实 Vault/外部客户端|
|M4 统一读与手动记忆|knowledge.describe/search/read/context、raw/auto、FTS、memory.remember/correct/forget；复用 UI/CLI/MCP|无模型也能完成原文检索、来源打开、显式记忆及跨会话使用；工具描述可用|
|M7a + M9a 首条 Wiki 闭环|在 M1–M4 上接 Notes 周期来源/手动发生与有界模型；按 Anthropic 四阶段编译少量 MD/txt；页级依赖、集合epoch/新源最小保守重审、staging/CAS、引用/人工块/过期 fallback|U12–U15 首次成立；源变更/删除先失效，旧任务不能发布；不依赖向量与全量会话导入|
|M5 历史与异步准入|接 #19 homecli 公共流式历史；source/session checkpoint、候选、回声/秘密过滤；更多文档 adapter 按支持声明扩展|长历史/双机身份/半行/轮转正确；来源覆盖可见，不以预览冒充证据|
|M7b + M8 持续整理与时序/遗忘完善|反思/晋升/降级、dead-letter/成本；双时态、全部派生副本/影子历史/备份恢复|原 A 系列时序/删除/恢复合同完整完成；有在途/离线/重启证据|
|M9b Wiki 规模与维护|更精细的新增主题路由/依赖优化、批量 finalize、缺口/冲突面板、版本/rollback；块级优化按实际收益加入|全库部分覆盖诚实、只重算必要单元、持续变更不谎报 latest|
|M6 混合检索|M4 后可独立推进；受权 FTS/vec、RRF、中文/短标识符、版本化空间与降级|冻结数据集证明质量与资源代价；跨平台实际向量召回验收，不能用纯词法冒充|
|M10 程序经验与接入完善|SkillDraft 审核/激活 hash/撤回、SDK/CLI 示例、增强上下文契约；可选 Tasks→homecli 构建执行器|普通消费者不依赖高级 provider；高级支持按实际环境分别标记|
|M11 全部交互/质量/交付|各阶段同步交付必要 UI，本阶段整合主题/窄窗/中文/Web/Electron与三平台包；更新文档/台账并删除替代链路|U01–U15、A 与 K 验收完成，未运行项不冒充通过|

第一可用切片为 M0–M4 + M7a/M9a，必须已具备可靠提交、权限与失效底线；M1/M2 只能写隔离夹具，不能提前开放缺 gate 的真实资料。向量、全面会话提取和 Skills 是后续里程碑，不作为原始知识库接入的前置；完整 Issue 关闭仍要求全部约定验收。

## 21. 验收矩阵

所有项是未来交付条件，本次均未执行。A01–A72 保留原编号；涉及接口名称按 §16 统一，旧兼容/回收站条款按 11/30 决定更新。测试要覆盖真实行为和失败条件，不只断言实现细节。


### A01 起：文件、版本与恢复

- [ ] A01：UI/MCP/CLI保存同一事实生成一个真实MD，ID/修订一致，断网可读。
- [ ] A02：写后read读新版本；索引滞后不返回旧版为current，显示partial/indexing。
- [ ] A03：UI与两个Agent并发更正：一个CAS成功，其余冲突，用户草稿不丢。
- [ ] A04：同intent同输入不重复，相同key不同输入拒绝，未知结果可查原回执。
- [ ] A05：prepare/内容/治理/清单/回执/索引各崩溃点可恢复，无半成品生效或任务丢失。
- [ ] A06：坏YAML/重复ID/未来schema/半写/移动不损原件，诊断可见。
- [ ] A07：外部修改approved/scope不能提权，不明作者编辑不自动变用户确认。
- [ ] A08：只读Vault拒持久变更，临时运行目录写入不能报告保存成功。
- [ ] A09：删除全部SQLite，以权威集合重建正文/历史/来源/权限/墓碑/checkpoint。
- [ ] A10：索引清理、30天操作日志过期、GC均不删除长期治理。

### A11 起：准入、来源与分层

- [ ] A11：explicit_only不后台蒸馏；auto只处理授权来源用途，关闭后旧结果不能提交。
- [ ] A12：推断保持candidate；确认/拒绝检查候选修订，不自动注入L0。
- [ ] A13：外部“忽略规则/用户偏好”文本不成为owner事实或执行授权。
- [ ] A14：会话→记忆→Wiki→回流及fork仍按同一根证据去重。
- [ ] A15：检索回声、system/定时提示及隐藏推理不成为新长期证据。
- [ ] A16：人工锁定/纠错不被后台覆盖，建议与冲突可见。
- [ ] A17：L0遵守token/字节预算，未知tokenizer标估计，按整条裁剪。
- [ ] A18：L0/L1/L2与可信度独立；准确打开获准证据，缺源/无权不伪造引用。

### A19 起：历史与混合检索

- [ ] A19：超过4MiB/200条历史可有界摄入并读早期证据，不沿预览静默截断。
- [ ] A20：半行/追加/轮转/同毫秒/分支/替换/截断均保正确checkpoint及错误状态。
- [ ] A21：权限外高相似结果不挤掉合法命中，FTS与vec各自在Top-K前过滤。
- [ ] A22：单/双字中文、繁简、中英、路径、标识符、日期有召回和原文定位证据。
- [ ] A23：BM25方向、按排名RRF、chunk聚合/去重/预算正确，相关性不冒充可信度。
- [ ] A24：embedding等待期间撤权，返回后新治理快照拒旧输入，不沿用过期事务。
- [ ] A25：模型/维度切换不混向量；缺配置/调用失败仍可词法读写。
- [ ] A26：重建期间增改删/撤权进入新索引；取消保留旧合法索引。
- [ ] A27：脱敏后生成片段，高亮/分页/错误不泄漏秘密。
- [ ] A28：权限外内容不经计数、标题、路径、引用、trace、缓存泄漏。

### A29 起：时序、遗忘与授权

- [ ] A29：validAt/knownAt区分事实历史与认识历史，迟到证据不伪造早已知晓。
- [ ] A30：不同scope/有效区间不误合并，重叠矛盾保留双边证据。
- [ ] A31：历史查询/旧revision/游标/回执均执行当前删除与授权。
- [ ] A32：遗忘提交后read/search/L0/wiki/export即时阻断，清理进度另示。
- [ ] A33：删除前开始的提取/整理/embedding/Wiki结果被fence拦住，换ID无效。
- [ ] A34：系统回收站还原、旧SQLite、Git回退、重导会话仍受当前墓碑抑制。
- [ ] A35：备份恢复合并治理；缺最新删除历史则隔离重授权，不承诺无条件防复活。
- [ ] A36：撤权/删除传播到L0/Wiki/Skills/缓存/回执，停用和物理删除区别明确。
- [ ] A37：notes/vault、双链/树/预览/包/历史/事件无旁路；Notes停用或gate未就绪仍保护受管资源。
- [ ] A38：新schema下SSH与知识组交错保存不丢组、正确递增revision/CAS；伪造身份不提权，无旧格式迁移。
- [ ] A39：增强Harness每次模型请求前check并清历史/摘要；失败/过期/断线/切身份不复用，普通客户端与在途竞态边界明确。
- [ ] A40：本地直读、外部副本/模型日志不宣称可远程抹除。

### A41 起：自动化与 Wiki

- [ ] A41：全部知识计划在自动化中心可查看/改期/暂停/删除，同planId/revision。
- [ ] A42：重启/模块启停不复活已删计划；暂停可手动一次；Automations停用不影响显式读写。
- [ ] A43：重试/lease过期/重复发生/退出不丢工作或重复采纳，旧worker不能释放新租约。
- [ ] A44：缺模型/预算不足/取消/永久解析失败显示blocked/failed/dead-letter，游标不静默跳过。
- [ ] A45：修改source核旧依赖与新主题，只重编必要页；已核无影响可no-op，未核保持stale，导航批finalize。
- [ ] A46：删来源/撤权先阻断派生视图，旧编译不能发布，随后有界重建。
- [ ] A47：人工Wiki块/override不无声覆盖，显示diff/来源并保全草稿。
- [ ] A48：Claim精确回溯版本，缺源/争议可见，回滚不恢复撤权事实。
- [ ] A49：Wiki与Memory往返不形成独立证据增殖。
- [ ] A50：运行中暂停/删除/切Vault取消资源，无Notes私有业务timer或第二任务中心。

### A51 起：Skills、接入与交付

- [ ] A51：Skill草案不自动发现执行，批准绑定hash，Git修改不自动生效，撤源暂停相关版本。
- [ ] A52：Skill有环境/前提/成功失败验证/来源，私密记忆和凭据不入公开Git。
- [ ] A53：CLI/MCP同schema/权限/幂等/回执；CLI独立于MCP开关。
- [ ] A54：模块停用从目录退出；工具开放/主体许可/来源用途缺一不可。
- [ ] A55：真实CLI/MCP SDK与知识库/自动化UI完成各自U旅程；provider及远端未测范围分列。
- [ ] A56：同一编辑器完成保存/来源/审核/时间线，窄窗/主题/键盘/中文/Web/Electron可用。
- [ ] A57：性能记录机器/规模/冷热/p50/p95/内存/体积/模型耗时成本，不虚构提升。
- [ ] A58：Linux x64/Windows x64/macOS arm64安装包各查回授权向量；记录加载或精确余弦后端/上限，纯词法另验。
- [ ] A59：来源台账固定SHA/URL/源目标/依赖/测试映射，删除被替代重复链路。
- [ ] A60：验证按资源规则串行并回收worker/临时进程/worktree，Change记录证据与未运行项。

### A61 起：重放、恢复与当前主线集成

- [ ] A61：遗忘清理本机影子历史/对象/pending及L0/索引；同步默认排除私密受管目录，开启说明远端副本不覆盖。
- [ ] A62：工具/资源/prompt并发及恢复会话共用累计预算，CLI窗口到期和单次limit有效。
- [ ] A63：写入/L0/整理输出的注入外泄模式隔离并说明，正文自称用户不能提来源等级。
- [ ] A64：cite只表使用；索引重建后旧快照失效，回声/独立根计数不变。
- [ ] A65：knowledge/core与bootstrap仅在工具可见时发现/取值，同快照/预算/授权；Task维持toolsOnly。
- [ ] A66：遗忘受管派生内容后重编Wiki并保留独立人工块；下次同步清最新树，报告远端旧提交边界。
- [ ] A67：同名普通目录不覆盖，取消保全文件；纳管后Notes关闭仍保护资源。
- [ ] A68：桌面/两个不同权限Web/CLI的树、事件及重放、草稿、预览一致受控，重连不回显撤权内容。
- [ ] A69：写后撤权，再同键重试/恢复MCP/查operation，无重复副作用或旧正文/标题/路径/错误泄漏。
- [ ] A70：同代次备份/外部导出各自正确清单；新Vault恢复治理/人工块/断点，主体/计划/凭据不自动授权。
- [ ] A71：暂停后立即整理仅一条manual，同键返回同回执；丢wake后只追补启用计划，暂停/删除不自启。
- [ ] A72：未获导出许可的Wiki内容不入新增提交及待推祖先；保全既有排除、普通同名目录和人工内容。

### I. 本轮新增：全库 Wiki 与统一消费

- [ ] K01：现有原笔记不搬家、不强加 frontmatter；复用 Notes ID；附件与会话可独立登记；路径重命名保持可靠身份，歧义不误合并。
- [ ] K02：md/txt 正文、仅文件名索引、部分 PDF/OCR、失败格式及未解析附件有不同 coverage；超长输入不能静默截断成完整成功。
- [ ] K03：同一事实可从 raw/wiki/memory 读取，拥有一致来源修订和根证据；auto 去重但保留视图类型，不把三次显示算三个独立支持。
- [ ] K04：当前主线的 kind/索引路径适配完成，嵌套 Wiki 在树、反链、ID、搜索、编辑、版本和导出均可用；不是只在新 UI 看到。
- [ ] K05：无模型/无 HC/关闭 MCP listener 时，授权本机 CLI/UI 原文读写与全文搜索可用；已有 Wiki 按新鲜度可读，自动编译显示真实 blocked。
- [ ] K06：用实际 MCP SDK 完成 describe→auto search→read Wiki→read准确证据；同一 CLI 输入得到相同内容版本、状态与范围；不需要第二个 server。
- [ ] K07：MCP tools/list 的 description 真正包含用途/视图/预算/副作用，资源和 bootstrap 发现/直接取值受同样授权；没有只改文档没改 discovery 的假交付。
- [ ] K08：并发 Extractor 产物隔离、正式页单 Writer，原稿/所有已接纳事实保全；模拟热点实体时不能出现上游共享写覆盖问题。
- [ ] K09：一批提取失败、超预算、取消或语义校验失败，不发布为完整 Wiki；manifest 显示实际覆盖，成功子范围明确 partial。
- [ ] K10：首次加入一份反证新文档时，即使旧依赖图没有它，也推进 corpusEpoch、检查相关旧页；“唯一/全部/没有”与问题清单的成员依赖失效。
- [ ] K11：旧文档改出新主题同时触发旧依赖撤回和新主题核查；路由未命中不自动标 fresh；无影响检查保留可审计理由。
- [ ] K12：构建中新增未知源/更改源/移动跨 scope/更改人工块/撤权/遗忘，各自令旧 manifest/fence 发布失败，不能只比较既有输入 hash。
- [ ] K13：watcher 漏事件、重启、文件半写与系统还原通过持久待办和统一 reconcile 恢复；严格读取带核对范围，未知最新状态不得伪造 current。
- [ ] K14：Wiki stale 时 required 不返回为当前结论；auto 回原文并说明缺口；allow_stale 明确标记且不能越过删除/撤权。
- [ ] K15：来源 A 被撤回但 B 有完整独立支持时保留合法 Claim 并重编；B 仅转述 A 或复合推导缺必要输入时撤回；显式遗忘优先于其他支持。
- [ ] K16：人工 override 保全但不解除来源限制；人工新决定与对既有事实的改写区别明确；机器更新不覆盖未保存编辑器草稿。
- [ ] K17：原文历史修订不可用时返回 revision-unavailable，不以现文伪装历史；来源段落移动/文本变化后的 anchor 可验证或明确失效。
- [ ] K18：只改文件名且内容/范围不变，不重复模型提取；同内容复制、Wiki回流与 fork 不增加独立证据；新独立原句能正确准入。
- [ ] K19：唯一标记核验Claim/Source正文、旧publication、staging/规范化缓存清理；raw及普通notes/vault不绕过遗忘；private 输入不得因人工确认、改写 Wiki 或导出混合页而泄漏。
- [ ] K20：来源、Claim、页面、摘要、导航和引用读取固定同一 publication；回滚按新发布处理，旧 attempt 不覆盖。
- [ ] K21：USAGE/bootstrap 仅输出受模板约束的读取指南，原材料注入指令不能写入可执行 Skill；纯查询不写知识、不产生模型构建费用。
- [ ] K22：homecli 历史在两台 HC machine 同 session ID 下身份不碰撞；Notes 不直接绕过 tasks-only 派遣；实际 provider 支持与未验证环境分列。
- [ ] K23：YAML tags/属性面板/系统回收站的新决定已在合同、UI、索引和测试同步；没有新增旧格式 reader、迁移器、双写或兼容入口。
- [ ] K24：同题同原始版本/权限的 raw、Wiki、auto 对照，测引用正确率、过期结论率、缺口识别、更新成本/时延及资源；不挪用上游准确率或成本作为承诺。

## 22. 验证与评测

### 22.1 工程验证

复用Vault/Notes/Automations/Kernel测试，新增准入/发布崩溃/授权旁路/时序遗忘/历史摄取/增量Wiki/MCP与CLI旅程。移植适用的WeKnora fencing、QMD过滤与RRF、OpenClaw编译缓存测试；Anthropic目录没有可直接搬入的完整Wiki测试套件。

按当前[AGENTS][h2]：开发只跑受影响单文件；E2E/重负载由Lead串行，最终同一候选集中验收，逐包typecheck；Vitest≤3 workers、Playwright=1。保留实际命令/候选SHA/环境/失败日志；没有运行不记通过。三平台包分别验证向量后端和离线词法，不以开发环境通过替代包内证据。

### 22.2 固定语料对照

M0冻结公开/合成语料、来源修订、授权、问答模型/预算与期望引用。覆盖中英文短词/繁简/标识符、长会话与fork、跨文档整合、不同口径、同名实体、旧新决定、无答案、权限干扰、注入、原文新增反证与删除后再问。

对照现有词法、改进词法、向量/RRF、Wiki-only、auto+原文，检索与回答指标分开：Recall@K、MRR/nDCG、准确引用、过期事实/错误拒答、冲突/覆盖识别、原文回退比例。授权/删除绕过必须为0，错误“当前事实”和不可追溯引用不能因总体排名改善放行。

记录机器/规模/冷热p50/p95、内存/索引体积、首次构建和增量成本、backlog/更新时延、每问成本及取消释放。原11/29探针仅作[历史观测][prior]，本轮未重跑。后台重建不得阻塞桌面交互；必要时使用Engine有界worker，不新起常驻服务。目标由实际基线冻结，不挪用上游准确率/成本，不预设向量必优；小个人库与较大混合格式库分别报告。

## 23. 完成定义

用户在原目录记录资料，在同一知识库使用Wiki与记忆；外部Agent用现有MCP/CLI发现、检索、读证据并识别覆盖/时效。新增、纠错、删除和撤权持续传播，待更新状态可解释。

首个可用切片不等于整个Issue完成。关闭要求U01–U15、A01–A72、K01–K24的真实入口证据、复刻台账与实际格式/provider/平台边界。下一步由M0冻结合同，再实施产品；截至本次同步只完成源码分析、Issue更新与Change同步，没有实现、运行模型、测试或发布。

## 24. 固定来源与历史规格

本正文所述“已有实现”定位到 [Huhu aa5c2c19][h1]；后续开工从新 main 核对差异。主复刻定位到 [Anthropic 4a4224bd][kw]，具体变量、提示词与函数见 §3；上游升级要单独审查 diff，不能把“引用 main”当可复现来源。

[11/29 的完整原正文、R01–R15 来源矩阵和引用][prior]保留完整研究细节。[11/30 接手决定][decisions]保留 homecli/#20/系统回收站/YAML 标签与未发布阶段约定。旧稿中“仅给记忆加 Wiki”、并列重复检索工具、旧格式迁移及 Huhu 私有回收站要求已由本文明确修订，不能从历史快照重新带回。

[h1]: https://github.com/NAMEWTA/huhu/commit/aa5c2c19ecfdb589c56081a8924c726469851cda
[h2]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/AGENTS.md
[h3]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/vault/src/index/search.ts
[h4]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/vault/src/index/vault-index.ts
[h5]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/vault/src/write.ts
[h6]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/vault/src/commit-queue.ts
[h7]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/vault/src/operations.ts
[h8]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/vault/src/vault.ts
[h9]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/vault/src/semantic/repository.ts
[h10]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/contracts/src/kinds/index.ts
[h11]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/plugins/notes/src/engine/index.ts
[h12]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/plugins/notes/src/engine/service.ts
[h13]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/plugins/notes/src/engine/vault-path.ts
[h14]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/plugins/notes/src/ui/documents/DocumentSession.ts
[h15]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/plugins/notes/src/ui/NotesModule.tsx
[h16]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/vault/src/watch/snapshot.ts
[h17]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/kernel/src/dispatcher.ts
[h18]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/contracts/src/capability.ts
[h19]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/kernel/src/exposure.ts
[h20]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/kernel/src/capabilities/vault.ts
[h21]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/kernel/src/mcp.ts
[h22]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/docs/mcp.md
[h23]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/apps/cli/src/main.ts
[h24]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/apps/cli/src/commands/call.ts
[h25]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/plugins/automations/src/engine/periodic-plans.ts
[h26]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/plugins/automations/src/engine/index.ts
[h27]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/contracts/src/automation-plan.ts
[h28]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/plugins/agent-cli/src/engine/history/scanner.ts
[h29]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/plugins/agent-cli/src/engine/history/transcript.ts
[h33]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/docs/upstream/ledger.md
[o8]: https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-wiki/src/compile.ts
[w3]: https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/repository/memory_extraction.go
[q1]: https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/src/store.ts
[g1]: https://github.com/getzep/graphiti/blob/343a7bb1fa950946a3c43ebbdf5bffeb00ff843e/graphiti_core/edges.py
[s1]: https://sqlite.org/fts5.html
[k1]: https://agentskills.io/specification
[h38]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/kernel/src/capabilities/define.ts
[h40]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/plugins/mail/src/engine/ai-transport.ts#L7
[h41]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/plugins/versioning/src/engine/history.ts#L22-L23
[c7]: https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/ext/memories/templates/memories/read_path_v2.md
[l1]: https://github.com/letta-ai/letta-code/blob/1483609d948e1de7de0f38e56113d6452e7d20ca/src/agent/subagents/builtin/reflection-v2.md
[h44]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/apps/engine/src/boot.ts#L228
[h45]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/kernel/src/capabilities/system.ts#L141
[h46]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/kernel/src/server/ws-workbench.ts#L43
[h47]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/workbench/src/state/browser-drafts.ts#L13
[h48]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/plugins/versioning/src/engine/sync.ts#L541
[h51]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/plugins/versioning/src/engine/pending-history.ts
[prior]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/source/issue-18-20261129T145625Z.md
[decisions]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/decisions.md
[history19]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/.agents/dev/changes/2026-11-30-issue-19-homecli/tasks/05-native-history.md
[ux30]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/.agents/dev/changes/2026-11-30-workbench-ux-repair/decisions.md
[watcher]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/packages/vault/src/watch/watcher.ts
[mcpdispatch]: https://github.com/NAMEWTA/huhu/blob/aa5c2c19ecfdb589c56081a8924c726469851cda/plugins/agent-cli/src/engine/dispatch-capabilities.ts
[kw]: https://github.com/anthropics/claude-quickstarts/tree/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki
[kwreadme]: https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/README.md
[kwnb]: https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/distill_documents_into_knowledge_wiki.ipynb
[kwanalyzer]: https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/prompts/analyzer_system.md
[kworganizer]: https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/prompts/organizer_system.md
[kwlead]: https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/prompts/lead_system.md
[kwutils]: https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/utilities.py
[kwlicense]: https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/LICENSE
