# 独立长期记忆插件（`plugins/memory`）与旧知识模块清除规格（C3）

[总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

## 本批交接与行为边界

记忆默认启用，HomeCLI 仍默认关闭。此时手工写入、全文与词检索、原文查看和导出可用，形成与需要 AI 的巩固明确受阻，不推进游标。可选嵌入服务只产生向量，远程模式必须明确配置并说明会传送的文本，生成任务只走 homecli.ai。C1.02 提供已授权历史，C1.04 提供结构化执行。数据库提交与文件发布以 run_id 记录进度，中断按版本恢复，不能用单一 SQLite 事务承诺跨文件原子性。

## 问题

当前 Huhu 的 Wiki 与记忆功能耦合在 `plugins/notes`（「知识库」）内部，通过自建 HTTP 客户端和繁琐的 5 步 epoch 读取协议工作，既污染了笔记插件边界，又缺少工业级长期记忆自动形成、去重、时间锚点防漂移与生物睡眠巩固能力，更无法作为简洁、通用的外置长期记忆底座供各类 AI CLI Harness 在 Bash 中高效调用。

## 目标体验

- **纯净的「知识库（`plugins/notes`）」插件（保留原名）**：继续作为知识笔记编辑器与文件/档案资源中心（Markdown 笔记、档案、批注、模板、文件树与 Tiptap 编辑器），彻底清空并移除其中全部后期形成型的 Knowledge / Wiki / Memory 界面与代码。
- **独立外置长期记忆插件（`plugins/memory`）**：
  - 全部持久化数据统一存放在当前 Vault 的 `<vault>/.huhu/memory/` 下；启用插件后可在「设置 → 长期记忆」中指定本插件默认使用的 AI CLI（与 HomeCLI 统一选择器，默认继承 HomeCLI 默认配置），所有旁路 AI 调用均严格经 **C1 `homecli.ai`** 以 **`cwd = <vault>/.huhu/memory/`** 走 AI CLI / `herdr-core` 执行；
  - 自动从 HomeCLI 会话、任务结案事件与主动记录中提取高质量长期记忆、人物档案与主题 Wiki；
  - 参考 Alma 实现三档 Embedding（内置本地 `q8` Worker + 可选远程 `/embeddings` + 无向量 `words-rank` & FTS5 降级，本地模型权重存全局 `<userData>/memory/models/` 跨 Vault 复用）；任何外部 AI CLI Harness（Claude Code / Codex / Pi / AGY / OpenCode 等）无需安装任何 Hook 或 `.agents/skills` 文件，只需运行 `huhu skills get huhu-memory` 与 `huhu memory search / grep / context / add / people / wiki` 即可开箱使用。
  - 每天离峰自动执行三层生物睡眠巩固（去重、过期清理、主题综合与 Wiki 蒸馏），全部被淘汰项软归档保留 30 天支持一键无损恢复。

## 来源与约束

- 用户 2026-12-27 需求：将 Wiki 和记忆完全独立为全新「长期记忆模块」并把旧知识模块删干净；深度学习 Alma 的长期记忆形成与记录方式；所有 AI 调用通过 HomeCLI；做成外置插件供所有 AI CLI Harness 以 CLI 模式搜索；零历史兼容。
- 上游依赖：C1（`HomecliAiService` `homecli.ai` + `homecli` 历史扫描）、C2（`AgentToolRegistry`、`packages/agent-surface`、`apps/cli` 与 `huhu skills`）。
- 参考源码（固定提交）：
  - Alma `df7b74cbd`：`server-go/internal/memories/{memories,retrieve,extract,search,writes,sleep,words,extracthealth,project,embed_cache,g404_rewriterest}.go`、`electron/memory-chronology.ts`、`electron/dailyNotes.ts`、`electron/skills/bundled/memory-management/SKILL.md`。
- 项目约束：根 `AGENTS.md` 零兼容原则；Node 24 原生 `node:sqlite STRICT`（零原生 C++ 扩展）；所有周期调度经 `plugins/automations`（过 `oxlint` `huhu-scheduling`）；UI 严格遵循 `design-system.md` 并先经 `dev-prototype` 确认。

## 影响关系

- **彻底删除的旧路径与模块**：
  - `plugins/notes/src/engine/knowledge/`、`plugins/notes/src/engine/wiki/`、`plugins/notes/src/ui/Knowledge*.tsx` 及全部 46 项旧 `knowledge.*`/`wiki.*`/`memory.*` 能力；
  - `packages/contracts/src/{knowledge,knowledge-access,knowledge-capabilities,knowledge-job-model,knowledge-properties,knowledge-read,knowledge-skills}.ts`、`kinds/knowledge.ts`；
  - `packages/kernel/src/{knowledge-access,knowledge-binding,knowledge-path-aliases,knowledge-search-policy,model-transport}.ts`；
  - `packages/vault/src/paths.ts` 中的 `isKnowledgeWikiPath`；
  - `apps/engine/src/builtin-engine-registry.ts` 与 `boot.ts` 中的旧 `knowledgeWriter`、`knowledgePackageSelection`、`prepareKnowledgeRestore`；
  - `plugins/automations` 中的旧 `KnowledgeReceipt` 与知识计划类型、`plugins/versioning` 中的旧 `knowledgeSyncPolicy`。
- **新增与接入模块**：`plugins/memory`、`packages/contracts/src/builtin-plugin-meta.ts`（新增 `memory`）、`packages/agent-surface/src/tools/memory.ts`、`apps/cli/src/commands/agent/memory.ts`、`skills/huhu-memory/`。

## 场景与行为契约

### 场景 1：彻底清除旧 Knowledge / Wiki / Memory 模块并保持 `plugins/notes` 原名纯净
- 条件：在整合分支移除全部后期形成型 Knowledge / Wiki / Memory 实现（47 个 `engine/knowledge/` + 18 个 `engine/wiki/`（含 10 个 prompts 文件） + 29 个界面候选文件与跨包引用）。
- 行为：打开 Vault，使用「知识库」内的笔记列表、新建/编辑/保存笔记、档案与文件资源管理、批注、标签与双向链接。
- 结果：
  1. `plugins/notes` **保持原名「知识库」**，仅贡献 `notes.*`、`archives.*`、`comments.*`、`folders.create`，顶栏不再出现旧 Wiki/记忆切换条；
  2. 全仓不再存在旧 `knowledge.*` 能力、`model-transport.ts`、`KnowledgeModel` 或 `.huhu/knowledge` 读写逻辑；
  3. 仅验证删除路径触及的笔记编辑、档案和文件资源操作，读写及重开结果一致。

### 场景 2：长期记忆形成闭环（经 `homecli.ai` 提取、去重、时间锚点与零静默失忆）
- 条件：HomeCLI 存在新的会话轮次记录，或用户/外部 Harness 执行 `huhu memory ingest` / `huhu memory add`。
- 行为：触发记忆提取与写入管线。
- 结果：
  1. **语种锁定**：先剥离三重反引号代码块、文件路径、URL 与标识符再统计 CJK/拉丁比例；若本轮全是代码则依次回退到整段会话用户消息 → 存量记忆多数语种，并在 Prompt 末尾硬指令锁定输出语种；
  2. **单次 AI 提取（经 `homecli.ai`）**：输出 `ADD(permanent|temporary)`、`DELETE`（需经 Top-10 候选 LLM 二次审核确认序号后才归档删除）、`PERSON:<name>:<fact>`（自动路由至 `.huhu/memory/people/<name>.md`，不混入主人事实表）或 `NO_MEMORY`；
  3. **写入两阶段去重**：对每条 `ADD`，先宽阈值检索 Top-5 候选（`threshold=0.3` 或 `words-rank`），再经 `homecli.ai` 判定是否同义/子集/噪声复述；命中遗忘墓碑 `memory_tombstones` 直接拒绝防复活；
  4. **时间锚点与主权防污染**：强制记录 `originAnchors`（原始消息 `sentAt` + `timeZone`），注入 `MEMORY_TIME_RULES` 区分发送日/保存日/事件日/截止日/完成日；标记 `WRITTEN_BY_AGENT` 防止助手自写指令被误存为用户偏好；
  5. **临时记忆清理**：捞取本轮相关 Top-20 `temporary` 记忆，保守归档已过时/已完成的项；
  6. **零静默失忆（PM-474/549）**：仅当提取实际成功完成时才推进 `memory_extract_cursors`；若 `homecli.ai` 全部失败，绝不推进游标，更新 `memory_extract_health`（不可重试错误立即告警，可重试错误连续 3 次告警，错误信息自动剥离 URL 查询串防 Key 泄漏）。

### 协作来源与人工结案

同一句“用户已同意”可能来自本人、Lead 的转述、worker 的报告或插入到 CLI 中的控制消息。进入语种统计、候选检索、模型提示和归档前都须按来源区分。禁止只凭转录中的 `role=user` 判断作者。依据[原生会话反例](../../notes/errors/agent-orchestration-pitfalls.md)与 [C1 共享协议](../2026-12-27-homecli-unified-ai-herdr-substrate/collaboration.md)。

| 来源 | 允许进入的内容 | 触发与去重 |
| --- | --- | --- |
| 获准的用户会话 | 可核实为本人输入的原始消息及获准的必要上下文。保留原语言、发送时间、时区和项目范围 | 按授权来源、原始消息和轮次去重。不能因为换检出、转发或图中多次引用重复采集 |
| 模式启动和 worker 会话 | 模式正文、系统指引、自动派发、`<hc from=…>`、worker 转述、工具输出、审批与鉴权内容、内部提取会话均排除。身份不明不归为用户 | 不监听主题目录，不按 OSC 或 TSV 的 done 触发，不用文件路径或内容补猜缺失来源。用户主动提交的产物走显式输入，仍保留作者与授权边界 |
| 关联 Tasks 的结果 | 只取允许沉淀的已结案摘要及业务事件引用。不得展开派发单、报告、终端或注入的 Skill | 以库、任务和本次完成事件去重。8 秒可撤销期后重读当前版本与关联撤销，仍有效才消费。撤销、重放、乱序和重启不导致重复形成 |

**验收**。用一段混有用户原话、worker 伪用户消息与内部 AI 回声的记录，检查传给 `homecli.ai` 的实际输入。只有获准的用户事实出现一次。单纯旁观权限不能开启提取。受阻、授权无法核实或处理失败不得推进待提取范围。确定排除项可记录过滤结果，不能让后续合法轮次永久饥饿。对 `grep / context / 导出 / Wiki` 反查，均不泄露被排除内容。

### 场景 3：外置 CLI 双层检索、无向量优雅降级与项目隔离
- 条件：外部 AI CLI Harness（如 Claude Code、Codex、Pi、AGY）在任意项目目录调用 `huhu memory` CLI（无论用户是否配置了 Embedding 端点）。
- 行为：依次执行 `huhu memory search`、`huhu memory grep`、`huhu memory context`。
- 结果：
  1. **Alma 式三档 Embedding 与无向量开箱可用**：
     - **本地 `q8` Worker**：在隔离 `worker_threads` 运行本地量化模型（如 `multilingual-e5-small` `dtype: "q8"`，`worker.unref()`），支持 LRU=2、3 分钟空闲卸载释放内存、可用内存 `< 1200 MB` 低内存熔断、以及主线程代理与自定义 CA 透传；
     - **可选远程 `/embeddings`**：支持 OpenAI 兼容、Gemini `:embedContent` 与 Ollama/LM Studio，对聚合网关显式探测嵌入模型列表不盲猜默认名（防 PM-526）；
     - **无向量优雅降级与自动回填**：本地/远程均未启用或临时失败时，写入照常落库文本，检索无缝降级为 `words-rank`（CJK bigram 1.0 + 单字 0.3 + 拉丁词干 + IDF + 过滤 `user`/`用户` 停用词）+ FTS5；Embedding 就绪后后台自动批量 `fillVectors`（每轮最多 200 条、限时 30s、连败 2 次退避 10m），模型变更或首次写入按真实首条向量 `.length` 动态重建向量维度（防 PM-024）；
  2. **Query Rewrite 熔断保护**：空库直接跳过改写与嵌入；启用改写时加 `1.5s` 硬预算，超时立即用原话搜；连续 3 次超时熔断休眠 30 分钟；
  3. **四维隔离与项目加权**：按 `project_scope` 扩大 4 倍候选召回，同项目 `+0.05` 标 `(this project)`，异项目 `-0.15` 标 `(from another project: <name>)` 并附防串台警告；扫描 `people/*.md` frontmatter 自动合并跨平台 `linkedUserIDs` 加上全局记忆；
  4. **输出格式与双层兜底**：每条结果附加时间锚点提示（`saved-at is NOT event/due/completion time`）并声明“仅切片非全量，精确查词请用 `huhu memory grep`”；`huhu memory grep` 无损检索归档会话、每日笔记与 Wiki 原文；`huhu memory context` 输出 Prompt-Cache 友好的 `USER.md` + `MEMORY.md` + 尾部截断（今天 12k / 昨天 6k）每日笔记。

### 场景 4：每日三层生物睡眠巩固、主题 Wiki 蒸馏与 30 天可回滚软归档
- 条件：`plugins/automations` 触发每日 03:00 睡眠计划（开机发现当日未跑自动补跑；同日连败 3 次当日退避），或用户执行 `huhu memory sleep preview / run`。
- 行为：运行三层漏斗巩固引擎（支持 `AbortSignal` 随时中止与开机自愈僵尸 `running` 记录）。
- 结果：
  1. **Layer 1（纯规则，0 AI 成本）**：Unicode NFC + 空白归一 + `temporalDuplicateIdentity`（同文不同日期锚点不判重）精确去重，按 `pickSurvivorScore` 留最强幸存者；归档已过 `expires_at` 或创建超 30 天且 `access_count == 0` 的 `temporary` 记忆；
  2. **Layer 2（纯向量聚类，0 AI 成本）**：按 `namespace` 与 `source_kind` 隔离；精确 Cauchy-Schwarz 四段后缀范数剪枝求 `>= 0.75` 边并用 Union-Find 聚类；超 `50` 人巨簇执行 Kruskal 风格 `splitCluster` 拆分交 L3（Hub Defense）；含 `temporary` 或 `originAnchors` 的簇交 L3（Temporal Mediation）；仅对与更高分幸存者直接满足 `>= 0.95` 的近邻执行 `nearDuplicates` 自动吸收；
  3. **Layer 3（经 `homecli.ai` 集群综合 + Wiki 蒸馏）**：每批 20 条执行 `KEEP / DELETE / SYNTHESIZE` 并按需更新 `.huhu/memory/wiki/<slug>.md` 主题页；严守**零信息丢失与簇不归零**（试图删空全簇无替代则整批拒收）；严守 **PM-508 原子替换铁律**（先算好全部新向量并在单事务中写入全部新记忆，任一失败即全滚、原记忆一条不动；全成功后才将旧记忆写入 `memory_archive`）；
  4. **30 天软归档与一键回滚**：支持按单条 `archive_id` 或按整次 `sleep_run_id` 恢复，恢复时清除合并指针并按需重算向量；导出功能使用独立无分页全量接口（防 PM-505）；用户界面列表严格按 `created_at_ms DESC, id DESC` 排序（防 `updated_at` 霸榜假象）。

### 场景 5：独立长期记忆工作台 UI
- 条件：用户在左侧功能栏点击「长期记忆」模块。
- 行为：浏览记忆流、查看/编辑 `USER.md` / `MEMORY.md` / 每日笔记 / 人物档案 / 主题 Wiki、查看提取健康告警、预览与运行睡眠巩固、恢复 30 天内归档项。
- 结果：所有视图严格遵循 `design-system.md` 与待确认原型，且每次保存或恢复可立即在 `huhu memory search` 与重新打开页面中回读生效。

## 验收

- [ ] 全仓检索旧 `knowledge.describe`、`knowledge.context.get`、`KnowledgeModel`、`model-transport.ts`、`isKnowledgeWikiPath` 结果均为 0；`plugins/notes` 全部笔记与档案测试通过。
- [ ] `plugins/memory` 内零直接 HTTP LLM 调用代码；Mock `homecli.ai` 验证提取、语种锁定（纯代码/路径三级回退）、两阶段去重、`PERSON:` 分流、删除二次审核与 `memory_tombstones` 防复活全部生效。
- [ ] 模拟 `homecli.ai` 持续返回 403 时，提取游标绝不推进，`huhu memory stats` 暴露脱敏故障信息；恢复后补提成功并清除告警（PM-474/549 回归）。
- [ ] 未配置 Embedding 时，写入 150 条中英混合记忆并验证：`rankByWords` + FTS5 准确召回、项目加权 `+0.05/-0.15` 生效、列表按 `created_at DESC` 排且全量导出返回精确 150 条（PM-505 回归）、Query Rewrite 连超时 3 次熔断 30 分钟。
- [ ] 睡眠巩固单测验证：同文不同 `originAnchors` 不被 L1 误合并；80 条高底噪各向异性向量簇被 Hub Defense 拆分为 `<= 50` 子簇；L3 模拟第 2 条写入失败时整批回滚且原记忆零归档（PM-508 回归）；成功后可按 `run_id` 一键无损恢复并同步产出主题 Wiki 页。
- [ ] 外部 CLI 实测 `huhu skills get huhu-memory`、`huhu memory search/grep/context/add/people/wiki/sleep/stats` 与右轨 MCP `memory_*` 工具结果一致且遵守输出预算。
- [ ] 通过 `oxlint`（零私有业务定时器、`check-ui-authors`）、`check-plugin-manifests` 与本次变更涉及的主题、密度和宽窄布局验收。

## 实现决定

- 插件元数据在 `packages/contracts/src/builtin-plugin-meta.ts` 注册 `memory: builtin("memory", true, "lru", ["homecli", "automations", "notes"])`，并贡献独立设置页 `settingsPages: ["memory"]`（复选与 HomeCLI 一致的默认 AI CLI/模型/档位、Embedding 模式与睡眠策略）。
- `plugins/memory` 所有通过 `homecli.ai` 发起的旁路 AI 调用均将 `workingDirectory` 锁定为当前 Vault 的 `<vault>/.huhu/memory/`，并优先采用插件设置中指定的默认 AI CLI（缺省继承 HomeCLI 默认 AI CLI）。
- `plugins/memory` 的每日睡眠与后台会话增量提取计划全部通过 `plugins/automations` 注册与触发，不私建 `setInterval`。
- 右轨 Agent Surface（`packages/agent-surface/src/tools/memory.ts`）仅暴露 5 个高内聚工具：`memory_search`、`memory_grep`、`memory_context`、`memory_add`、`memory_forget`，全部复用 `plugins/memory` 服务与 `budget.ts`。

## 验证决定

- 真实入口：`plugins/memory` 引擎单测、CLI 端到端单测、与 C1 `homecli.ai` 契约联调测试、以及工作台 UI 组件与 Playwright E2E 测试。
- 重要回归风险：删除旧知识模块波及 `packages/contracts`、`packages/kernel`、`packages/vault`、`plugins/notes`、`plugins/automations`、`plugins/versioning` 与打包备份勾子，须在 T01 后即刻验证受影响插件的类型与定向用例。

## UI（适用时）

- 新增独立「长期记忆」工作台模块（记忆流、Wiki 主题页、人物档案、文件层 `USER.md`/`MEMORY.md`/`daily`、睡眠巩固与 30 天归档恢复、提取健康告警）。
- 实施 T05 UI 前必须先执行 `zh-modern-web-guidance` 并通过 `dev-prototype` 完成交互原型确认。

## 范围之外

- 不实现屏幕实时录屏 OCR 视觉记忆（Alma L5）。
- 不写任何旧 `.huhu/knowledge` 数据迁移器或兼容读取层。
- 不对 `plugins/notes` 更名，不删改其普通笔记编辑器、档案、批注、模板与文件资源能力。

## 现状证据

- `plugins/notes/huhu-plugin.json`：含 46 项旧 `knowledge.*`/`memory.*`/`wiki.*` 能力与 `fileKinds: ["memory","wiki"]`；观察于 `8a90cb28b`（2026-12-27）。
- `plugins/notes/src/engine/knowledge/model.ts`、`packages/kernel/src/model-transport.ts`：旧自建 HTTP 模型客户端；观察于 `8a90cb28b`（2026-12-27）。
- `packages/vault/src/paths.ts`：`isKnowledgeWikiPath`；`apps/engine/src/builtin-engine-registry.ts`：`knowledgeWriter`、`knowledgePackageSelection`、`prepareKnowledgeRestore`；观察于 `8a90cb28b`（2026-12-27）。
