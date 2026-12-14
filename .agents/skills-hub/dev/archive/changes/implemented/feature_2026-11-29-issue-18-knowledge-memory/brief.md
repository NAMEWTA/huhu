# Issue #18 现状分析与修订依据

2026-11-30 14:34（台北）再次从 GitHub 读取 #18：用户已把正文改写为“统一知识库：原始资料 + 持续更新的 Wiki + 长期记忆”，标题改为“[知识库统一架构] 原始资料 + 持续更新的 Wiki + 长期记忆，复刻 Knowledge Wiki 并统一 MCP / CLI”，`updatedAt` 2026-11-30T04:28:22Z，状态 OPEN，评论 0。新正文 121,963 字节，另存为[快照](source/issue-18-20261130T063431Z.md)；`spec.md` 据此同步，`plan.md` 与票据按新 §20、§21 重排。新正文对照 main@aa5c2c19，与上次分析所用的 06684d78 之间只有文档提交，下方的代码分析仍然有效。[决策记录](decisions.md#2026-11-30-issue-方案修订统一知识库) · [来源记录](source/issue-18.json)

上一轮（08:04 读取）正文 108,940 字节，等于当时的 `spec.md`，现保留为 [11/29 发布版](source/issue-18-20261129T145625Z.md)，[发布摘要](source/publication.json)记录了那次发布与回读。

Huhu 已具备保存 Markdown、编辑笔记、搜索 Vault、运行周期计划及向外部工具开放能力的基础。用户想让不同会话记住同一项决定，还需要回答三个问题：哪一版已经被接纳、当前调用者能否把它用于这次请求、依据被撤回后哪些副本仍会返回它。这三项责任目前分散在文件、能力网关、索引和各插件中。本 Change 将它们写成同一份知识库行为契约。[正式规格](spec.md) · [实施计划](plan.md)

## 本次交付与基线

- 用户确认本次交付为分析、完整的本地 Change、修订 GitHub 正文。M0–M11 是后续产品工作。需求原文及当时可见的全部讨论随 Change 保存。[原文](source/issue-18.md) · [GitHub 对象、时间与摘要](source/issue-18.json)
- 2026-11-29 核对 `git ls-remote origin HEAD refs/heads/main`，远端默认分支、远端 main 与本地 HEAD 均为 `b423453d0e9d61dacc9864a5c85a5d4117337077`。原调查 `3827ea83` 至此有 7 个提交、41 个变动文件，涉及预览版版本号、README、CI、包内测试与发布记录。核心领域实现没有在这段差异中新增。查询时开放 PR 为零，Issue 为 OPEN，原文有 0 条评论。[基线差异](https://github.com/NAMEWTA/huhu/compare/3827ea8333f77a8f87a0ea0609eb1813e77bcc77...b423453d0e9d61dacc9864a5c85a5d4117337077)
- `KINDS` 当前注册 task、task-run、automation-rule、automation-run、capture、comment。Notes 清单已有 `archives.*`、`comments.*` 等不同名称前缀，`apps/engine` 在激活前按插件登记静态描述符。`memory.*`、`wiki.*` 均未在产品清单注册。Notes 可以拥有新能力，不需要建立第二个插件、MCP listener 或 CLI 进程。[类型清单](../../../../../../../packages/contracts/src/kinds/index.ts) · [Notes 清单](../../../../../../../plugins/notes/huhu-plugin.json) · [Engine 装配](../../../../../../../apps/engine/src/boot.ts)

- 已更新同一 GitHub Issue 的正文。2026-11-29 22:56（台北）发布后回读，108,940 字节与本地 `spec.md` 完全一致，标题与 OPEN 状态保留。[线上正文](https://github.com/NAMEWTA/huhu/issues/18) · [发布与回读记录](source/publication.json)

## 从用户路径反查实施条件

|用户或调用者的动作|主线代码的行为|对规格的实际影响|
|---|---|---|
|在使用多年的 Vault 启用记忆|语义仓储只读 kind 根目录第一层的 `.md`，建档名依赖 `semanticFilename` 与 ID 前缀；今天的 `Wiki/` 等可以是普通目录。[仓储](../../../../../../../packages/vault/src/semantic/repository.ts) · [ID](../../../../../../../packages/contracts/src/ids.ts) · [路径](../../../../../../../plugins/notes/src/engine/vault-path.ts)|同名目录先盘点，再显式接纳。取消保全原文件及普通笔记访问。纳管根登记须在 Notes 停用时仍能用于保护数据。覆盖 A06、A07、A37、A67。|
|存入一条项目决定，立即从另一入口读取|`create` 和部分 `patch` 直接调用 `files.write`；重命名可自建 OperationLog。`OperationLog.run` 取得路径队列，`beforeCommit` 在 apply 入口执行；操作备份与终态日志有保留期限。只读 Vault 的运行状态可使用临时目录。[语义仓储](../../../../../../../packages/vault/src/semantic/repository.ts) · [恢复](../../../../../../../packages/vault/src/operations.ts) · [只读处理](../../../../../../../packages/vault/src/vault.ts)|复用校验、命名、序列化与条件写，领域提交先准备字节，再一起发布版本、治理与意图。读者只认已承诺且 hash 匹配的修订。M2 必须区分清单替换、日志提交、回执与索引追平四个时刻。覆盖 A02–A05、A08–A10。|
|两个会话使用相同工具，但只有一个获准读取项目 A|`ToolAccessResourcesSchema` 是严格对象；现有资源组为 `ssh.hosts`。`ExposureStore.setMany` 对变更检测只比较该组，系统能力有 SSH 专门校验。`isWorkbenchCaller` 包含 desktop 和邀请 Web。[契约](../../../../../../../packages/contracts/src/capability.ts) · [保存](../../../../../../../packages/kernel/src/exposure.ts) · [网关配置](../../../../../../../packages/kernel/src/capabilities/system.ts)|工具开放、可信主体、有效资源、用途授权取交集。新增资源组同时修改读取、比较、CAS 与逐组保存；覆盖旧文件、保留 SSH 选择以及只变更记忆组。共享 CLI 凭据只能代表同一可信主体。覆盖 A28、A38、A54。|
|遗忘后查旧回执、刷新文件树或重新打开草稿|`Dispatcher.readOperation` 与持久意图重放重查能力并投影已存结果，不调用原 handler。`vault.indexEntries/indexSnapshot` 直接返回索引；Notes 外部读走 `resolveReadableAsset`，普通笔记写另有 `ordinaryNotePath`。WebSocket 当前广播并回放已编码事件，浏览器草稿按会话及路径缓存正文。[Dispatcher](../../../../../../../packages/kernel/src/dispatcher.ts) · [Vault 能力](../../../../../../../packages/kernel/src/capabilities/vault.ts) · [Notes](../../../../../../../plugins/notes/src/engine/index.ts) · [事件](../../../../../../../packages/kernel/src/server/ws-workbench.ts) · [草稿](../../../../../../../packages/workbench/src/state/browser-drafts.ts)|同键重试、恢复会话、operation 查询也要验证当前治理；错误详情和元数据同样受控。索引目录、资源树、正文、预览、实时推送与重放都接同一判断。M3 之前生产数据不得进入受管根。覆盖 A31、A37、A68、A69。|
|先看核心摘要，必要时打开来源|普通 MCP 自动从能力生成工具；内置资源目录与 `resources/read`、`prompts/get` 分别实现。现有两个固定提示词在目录构建时无条件加入。Task 在 `mcp-http` 以 `toolsOnly` 建服，按实际委派工具调用。[目录与处理器](../../../../../../../packages/kernel/src/mcp.ts) · [会话](../../../../../../../packages/kernel/src/server/mcp-http.ts) · [CLI](../../../../../../../apps/cli/src/main.ts)|普通 MCP 工具、资源、提示词与 CLI 共享快照语义；各自保留协议封装。发现与直接取值分别验权；Task 走获准工具。重连恢复与并发读取共用预算并按期失效。覆盖 A17、A39、A53、A62、A64、A65。|
|在中文知识库查当前版本|`SearchIndex.words` 对每个字段去重，查询词以 AND 前缀匹配；SQL 返回 `-bm25`，分数降序，查询只支持 kind/limit。`VaultIndex.query` 透传结果和索引状态。[检索实现](../../../../../../../packages/vault/src/index/search.ts) · [索引](../../../../../../../packages/vault/src/index/vault-index.ts)|增加分块、允许修订集合和向量分支；过滤先于各分支 Top-K，融合使用名次。保留普通搜索的正向分数含义，分别验证单字、繁简、短标识符、词频和授权统计。覆盖 A21–A28、A57、A58。|
|从以前的会话提取一条有依据的候选|`readSelectedHistory` 将已核实文件描述符交给投影函数；`readTranscript` 只取尾部 4 MiB、最近 200 条、每条至多 8,000 字符，只投影特定 user/assistant 消息。[身份核实](../../../../../../../plugins/homecli/src/engine/history/scanner.ts) · [预览](../../../../../../../plugins/homecli/src/engine/history/transcript.ts)|增量摄取复用身份边界，保存来源代次、完整事件偏移、角色、谱系与根证据。半行不提前推进，轮转/替换不以旧偏移读取。工具回声与隐藏推理不作为证据。覆盖 A11–A15、A19、A20。|
|用配置好的模型提取或向量化|`aiEndpoint` 输出聊天端点；`mailCompletion` 使用聊天请求/响应、禁用重定向、限制响应体大小、组合取消信号。仓库有 ModuleCredentials 管理模型秘密。[传输](../../../../../../../plugins/mail/src/engine/ai-transport.ts) · [凭据宿主](../../../../../../../apps/engine/src/module-credential-host.ts)|共用可信端点和传输约束，保留邮件端点行为；提取与 embeddings 分别验证 DTO，限定维度、有限数值与模型代次。向模型发送前及等待返回后复核用途，失败允许词法查询。覆盖 A24、A25、A44。|
|暂停整理，然后手动整理一次|Automations 有基于 `planId/revision` 的内存 `wake` 和设备所有权检查；`PeriodicPlans.summary` 没有为来源计划提供 run-now，运行时写 scheduled 发生，公共 `PlanOccurrence` 已有 manual 类型。来源表和 UI 筛选均枚举插件。[契约](../../../../../../../packages/contracts/src/automation-plan.ts) · [计划](../../../../../../../plugins/automations/src/engine/periodic-plans.ts) · [来源](../../../../../../../plugins/automations/src/engine/index.ts) · [目录](../../../../../../../plugins/automations/src/ui/PlanDirectory.tsx)|复用现有唤醒，补有幂等回执的手动发生与 notes 目录映射。重启追补从耐久意图开始；暂停或删除不能被旧 wake 逆转。覆盖 A41–A44、A50、A71。|
|遗忘一条已进入 Wiki 的记忆|本地影子仓库提交整树，pending journal 可恢复待记版本。Vault 同步另有 `.git`，默认 mode=off、exclude=[]，`planIncluded` 对变动路径与已跟踪树的清理采取不同规则。[影子历史](../../../../../../../plugins/versioning/src/engine/history.ts) · [待记队列](../../../../../../../plugins/versioning/src/engine/pending-history.ts) · [同步](../../../../../../../plugins/versioning/src/engine/sync.ts)|先撤销读取，再清除受管副本、旧路径与排队数据。保留无关历史。Wiki 默认可同步仍须满足导出许可，检查将推送的提交及祖先，不覆盖本地人工块；只能承诺远端最新清理版，已推送的副本另列。覆盖 A32–A36、A45–A49、A61、A66、A72。|
|制作可恢复备份，或把允许的资料交给另一个人|`collect` 会递归收集文件；`.huhu/memory/index` 未在通用排除表。Engine 已组合多领域的 `withSnapshot`、`includeFile`、`verifyFiles`、`validateStaging`。外部包有单独选择规则，导入能力使用 `regenerateId:true`。[打包与恢复](../../../../../../../packages/vault/src/package/package.ts) · [入口](../../../../../../../packages/kernel/src/capabilities/package.ts) · [装配](../../../../../../../apps/engine/src/boot.ts)|所有者恢复包绑定已发布代次并包含治理与必要证据；用途受限的导出只投影获准内容。缓存、机器凭据与 SQLite 旁路文件不入包，新 Vault 身份须重绑，旧备份缺墓碑时隔离。覆盖 A09、A35、A70。|
|使用安装包里的记忆检索|Engine 跑在 Electron 44.9.1 的 utilityProcess；现有 asarUnpack 明列 keyring 原生模块。rc.1 已有 Linux x64、Windows x64、macOS arm64 制品。锁文件尚无 sqlite-vec。[启动](../../../../../../../apps/desktop/src/main/engine-supervisor.ts) · [打包](../../../../../../../apps/desktop/electron-builder.yml) · [发布记录](../../../../deploy/github/releases/2026-11-29-0.0.3-rc.1.md)|M0 测真实宿主并选后端，M6 比较授权子集内召回，M11 逐平台查回已知结果。允许精确余弦作为向量实现；仅返回全文检索只能证明降级。覆盖 A25、A57、A58。|

## 可复查的调查结果

在本机 Node v26.11.1 直接从 `packages/vault/src/index/search.ts` 导入 `SearchIndex`。新建内存索引，写入一篇 `n/d.md`，kind 为 `note`，标题 `doc`，正文 `知识库 project project`，标签为空。逐个调用 `query` 后关闭索引。

|查询|知识|知|库|知識庫|project|
|---|---|---|---|---|---|
|返回路径数|1|1|0|0|1|

“知”能匹配“知识”的开头，“库”位于“识库”的末尾。当前实现没有繁简映射。这五次观测用于确定 M0 评测样本；混合检索质量、授权后排名与发布包性能仍待测。

上游保留原 Issue 的 R01–R15 及固定引用。针对 Codex、Hermes、WeKnora、QMD、Graphiti、OpenHanako、Basic Memory 的七个本地检出，用 `git cat-file -e <固定提交>:<路径>` 核对 54 项正文引用。OpenClaw 的本地 HEAD 是 `e7d6904d`，另对 o1–o30 在冻结提交 `e26ccfeb` 的 Git 树逐项核对 blob，30 项均与本地 HEAD 对应文件一致。Letta 的本地 checkout 与 R13 引用的 Letta Code 属不同仓库。上述核对证明所选路径与版本关系；许可、import 闭包、实际移植与上游测试归 M0 和各实施票。[来源矩阵与完整 URL](spec.md)

本次核对了产品源码、一次内存检索探针及文档一致性。产品代码、长期记忆功能测试、UI 原型、跨平台包内验证与真实性能评测均不属于本轮已完成项。新功能的逐票证据随未来实施更新。[待验证票据](plan.md)
