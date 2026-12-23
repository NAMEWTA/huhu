# A12 独立只读对抗性审查

**结论为 REQUEST_CHANGES。** 有三项阻断问题。任务批量重排会把自己的新版本视为冲突，重建取消能撤销已确认的遗忘清理，在途搜索能交付仍受失权文档影响的分数。以下均为指定快照的静态代码证据与复现设计，没有执行故障注入或改动产品文件。

## 范围与证据

- 审查日期为 2026-12-23，Windows / PowerShell。审查树为 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支为 `feat/a12-restricted-search-and-read-models`。报告放在主检出 `t1gy/report01.md`。主检出为 `main`，领先远端 1 个提交，审查开始时派单目录已存在且未被 Git 跟踪。
- 基线为 `a4a190e3ea43e696263e3464df6e663187f1db19`，目标为 `c2bd9a9a12ee67a418af39b042877930c98d8ee6`，树为 `a15b07e23c404d693035c0a35623d94d45a17cb5`。目标单亲，父提交与合并基点均为基线，目标检出干净。下文行号均指目标提交，包含为追踪影响读取的未修改调用方。
- 依据为本目录 `task01.md`、`../t1gw/task01.md` 独占范围与交付条款、`../t1gw/report01.md`、Change `2026-12-22-product-perfection-overhaul` 的 `tasks/12-restricted-search-bm25-and-read-models.md`、`performance-engineering.md:50–77`、`spec.md:29,50` 及根 `AGENTS.md`。实施回执在审查过程中到位，已核对提交、树和清单。
- 执行了 `git status --short --branch`、`git worktree list --porcelain`、`git merge-base`、`git log -1`、`git diff --stat`、`git diff --name-only`、分路径 `git diff`、`git show` 和只读调用方检索。`git diff --check` 退出码为 0。总计 27 文件，+1745 / −212。未将主检出或其他分支差异混入。
- 严重度按实际影响划分。Blocker 阻断合入，Major 要求修复或补证，Minor 为局部风险。以下复现步骤供后续定向验证，均未在本次审查中执行。

## 规格

### B1 · Blocker · F07 任务批量重排和移动在最终核对时读到写前快照

**位置**　`apps/engine/src/boot-vault.ts:64–68`，`packages/vault/src/semantic/repository.ts:117–121,166–175`，`plugins/tasks/src/engine/task-batch.ts:69–107,117–125,173–211,215–272`，`packages/vault/src/operations.ts:469–491,513–539`。

**复现与影响**　用真实 Engine 创建同分类甲、乙，顺序分别为 1、2。用它们当前版本调用 `tasks.batch.reorder` 把乙移到甲前。起始 `snapshot()` 用 `repo.list("task")` 填好监听模式缓存。文件已写入后，`beforeFinalize` 调用 `validateOrder(true)`，期望读到 `changedVersions` 的新版本。此时 `repo.onWritten` 要等 `operations.run` 返回才触发，回声又由 `watch/watcher.ts:250–251,309–314` 过滤。没有其他事件使缓存变脏时，读到旧版本，事务回滚并转换成 `VERSION_CONFLICT`。实际改变分类的 `tasks.batch.move` 共用此逻辑。独立仓储默认关闭监听，无法代表 Engine。

同一缺口也影响写前读集。临近提交时，若另一个任务在 watcher 批次前被外部修改，`plugins/tasks/src/engine/task-dependencies.ts:73–95` 的 `assertVersion` 仍可依赖旧图。只核对本次要写的文件无法证明依赖图或邻项未变。

**修复与验收**　为事务中的读集和诊断提供强制磁盘核对，覆盖提交前、发布后最终核对、失败回滚与成功完成。事务中途读取的临时状态不得成为回滚后的干净缓存。若要保持现有写入边界，可在仓储接入操作生命周期，不能只在成功后通知。复验 `plugins/tasks/test/persistence-http.test.ts:568–591` 的首次成功、顺序回读和旧输入重试冲突，补实际跨分类移动、未写邻项外改和回滚回读。

### B2 · Blocker · K09 遗忘删除会随重建回滚，失败仍可报清理完成

**位置**　`packages/vault/src/index/search-corpus.ts:57–66,82–119,147–158`，`packages/vault/src/index/vault-index.ts:93–113,142–146,188–221,380–409`，`packages/vault/src/index/search.ts:124–133`，`plugins/notes/src/engine/knowledge/forget.ts:527–544,585–595`。

**复现与影响**　先完成一份含 `b.md` 的可写索引。用至少 50 个文件启动 `reindex()`，在让出执行权时调用 `invalidateVisibility(new Set(["b.md"]))` 并刷新该投影，再取消重建。重建从 `BEGIN IMMEDIATE` 到 `finish(false)` 共用同一连接。当前主索引的删除与清理重试都进入重建事务，回滚会恢复磁盘旧词表。内存仍记录该路径已撤回，重复同一撤回集合还会命中 `previous.has`。此时检查磁盘 `corpus` 仍可见旧行，内存查不到不能证明本机副本已清除。

另一路是在既有索引上使删除遇到锁忙或磁盘不足。`attempt` 记下错误并关闭连接，后续删除在无连接时直接返回。`refreshPaths` 的失败集只反映文件刷新，遗忘流程据此能将 index 标为 `cleared`。`vault.clearIndex` 也直接报告成功（`packages/kernel/src/capabilities/vault.ts:474–478`）。`searchCacheFailure` 仅被测试读取。下次成功全建可补清，期间磁盘残留及错误回执仍然成立。没有据此断言普通查询可直接读出撤回内容。

**修复与验收**　使必须清除的路径独立于可取消代次。可先终止并回滚重建，再在独立事务删除并核对，或在提交和回滚两条出口都重放待清清单。清理完成必须等待持久化确认，打开、删除、提交失败应向清理流程和健康状态返回待重试，重开时按墓碑补偿。补重建中撤回后取消、清理时锁忙或磁盘满、原记录重试、独立连接回读及重启验证。现有 `packages/vault/test/storage-recovery-matrix.test.ts:76–91,200–235` 分开验证取消和成功清理，未覆盖交错。

### B3 · Blocker · K01 / F05 非命中行在途失权时，旧 BM25 仍能交付

**位置**　`packages/kernel/src/capabilities/vault.ts:363–392`，`packages/vault/src/index/search.ts:154–168,196–218`，`packages/kernel/src/dispatcher.ts:193–200,951–986`，`packages/kernel/src/knowledge-access.ts:228–264,287–300,468–479,550–575`。

**复现与影响**　三个等长、同权重的文档 A、B、C 初始都可见，仅 A 含查询词。让 C 的 `current()` 当次返回 true，并安排微任务在 handler 返回后、Dispatcher 完成 `await` 前切换为 false。保持规则字段、revision、两种 epoch 及 grants 不变。也可用 `externalRestricted()` 或 `permits()` 表达相同变化。首次评分有 3 篇，交付时只有 2 篇。C 从未进入 hits，返回阶段只重验 A，静态 stamp 相等，旧分数能通过两次投影。纯可见库的词频统计已改变。若 C 在上限之外，同样可能影响截断。后续新查询会重算集合，无法挽回本次交付。

这是端到端验收缺口，基线的结果投影已有这一限制。分区算法本身没有全局 Top-K 后过滤。现有 `packages/kernel/test/search-restricted.test.ts:97–111` 同时改变 revision 和 grants，`knowledge-access.test.ts:426–462` 在两次独立访问间换回调，都不能排除本例。

**修复与验收**　为排序页在内部保存实际评分代次和完整有序可见集合的证明，最终交付时以当前主体、用途、动态授权和文件身份复核。证明失效就拒绝整页或按新集合重新评分，不能只核对返回行或把函数引用编入摘要。补四种静态字段保持不变的变化，包括上述三种回调及 `allowUnregistered`，覆盖非命中、截断外和命中行，核对拒绝或纯可见库的逐项相等。

### M1 · Major · F07 系统删除成功后被旧实体误判为结果未知

**位置**　`apps/engine/src/boot-vault.ts:64–68,99–112`，`packages/vault/src/system-deletion.ts:84–115`，`packages/vault/src/receipts.ts:20–30`，`packages/vault/src/watch/watcher.ts:59–72,189–195`，`plugins/tasks/src/engine/task-deletion.ts:156–185,227–243,315–322,399–414,450–461,518–525`。

**复现与影响**　先读取任务 A，令 B 依赖 A。在真实 Engine 使用立即成功的回收站适配器移走 A，或完成永久删除确认。删除回执只让 watcher 排队，默认延迟 250 ms。紧接着 `taskPresent` 发现原文件不存在，但缓存 `repo.list` 仍有 A，于是将 `removed` 改记为 `uncertain`。单删可报 `WRITE_PARTIAL`，清边代码只处理 removed，依赖和分类清理会停下。稍后 watcher 失效无法自动改写已持久化的判定。

**修复与验收**　在 Engine 同步订阅 `vault.files.receipts.onRemoval` 并注册取消订阅，对受影响路径立即失效。删除回执核对与清边必须读取最新同 ID 文件和诊断，避免误删真正复现的同 ID 依赖。用监听模式复验 `plugins/tasks/test/service.test.ts:1222,1419,1589` 对应情形，覆盖成功、确认永久删除、同 ID 在另一处出现和真实回执丢失。

### M2 · Major · K10 合并读取把一条坏记录扩大为整批停止

**位置**　`plugins/automations/src/engine/plan-scheduler.ts:139–147,267–278,335–353`，`plan-journal.ts:35–46,121–143` 和 `plan-database.ts:57–74,153–162,247–253`（后两处同目录）。

**复现与影响**　使两个不同计划各有一条到期 waiting 实例，顺序 A、B，空位至少两个。B 的 frozen_input 为可存入 TEXT 列但与引用不符的内容。查询 ID 正常，第二个 `journalEntry` 解码抛错。新实现先在同一事务内完成整个 `map`，因此连 A 都到不了 `process`，后面的逐项 catch 无效。坏行继续占据靠前位置时，心跳可反复失败。基线至少会先启动 A。与第四节单计划失败不吞同批的要求冲突。

**修复与验收**　保留合并只读查询，在事务内取原始行，在逐项边界解码与验证。对坏行按原 occurrenceId 报告并隔离或延迟重试，不得把不确定动作重新发送。连接级错误应整批失败。测试坏行在首、中、尾和空位仅一个，核对好行可推进且只执行一次，坏行可诊断，后续批次不饥饿。

### M3 · Major · K01 撤回再恢复改变同分顺序

**位置**　`packages/vault/src/index/vault-index.ts:97–113,340–366`，`packages/vault/src/index/search.ts:107–127,154–177,207–211`。

**复现与影响**　固定快照顺序为 a.md、b.md，标题和正文相同，路径词数相等。对两篇都允许的查询取 limit 1，初始返回 a。撤回 a，再解除撤回，期间两个文件内容、路径、目录次序均不变。a 被删除后通过 `refreshPaths` 重新插到 b 后面，Map 和 SQLite rowid 均把它放到末尾。同分首条变成 b，同一快照现建的纯可见库仍返回 a。还可加入一篇始终隐藏的 c，强制走部分可见分区。现有墓碑测试只按不同词检查恢复，无法捕捉这一差异。

**修复与验收**　为同一份文件快照维护稳定的语料顺序，策略变化只影响成员资格，恢复时使用原顺序构建行与分区。也可按相同快照顺序重建后原子切换。不得为保序保留已遗忘正文。测试撤回首行、恢复、不同 limit、部分可见和全可见，并与全新可见库做完整数组比较。

### M4 · Major · 五类存储有 35 组参数，尚不足以证明第四节完整恢复行为

以下均为 `storage-recovery-matrix.test.ts`。用例有实际操作与断言。表中“重开”按代码真实重建的对象记载，取消、抛错和模拟介质均按实施派单允许的方式认定，不等同于强制断电。

| 文件及行号 | 可写 | 原库只读 | 介质或普通目录 | 占用 | 空间不足 | 中断 | 重开 |
|---|---|---|---|---|---|---|---|
| `plugins/automations/test/` 8–75 | 建计划、执行、挂起 | 拒写、库字节与 PID | 普通目录无第二库 | 第二连接 IMMEDIATE | 更新后抛 ENOSPC | 提交前抛错 | 挂起值、历史、不重执 |
| `apps/engine/test/` 45–146 | 转账、删投影 | 无缓存、无 PID | W_OK 抛 EROFS | EXCLUSIVE | COMMIT 抛错 | COMMIT 抛错 | 两端余额和 JSON 字节 |
| `packages/vault/test/` 26–148 | 改名、删除、清库 | 内存查询、拒写 | 普通目录无 .huhu | EXCLUSIVE | COMMIT 抛错 | 首建取消、磁盘零行 | 同一 Vault 新建 VaultIndex，等长等 mtime 改写 |
| `packages/kernel/test/` 25–139 | claim、完成、清缓存 | Dispatcher 拒写 | 普通目录拒写 | 完成追加 EBUSY | 首次及完成追加失败 | 半截尾行 | 重建三个存储对象，原键查回 |
| `apps/engine/test/` 164–269 | 清一封消息 | 拒清、原件保留 | W_OK 抛 EROFS | unlink EBUSY | write 拒绝 | 写后 abort | 新 VaultFiles 与 handler 回读 |

**反例与补测**　

- 计划测试只改已完成计划的 suspended，无法发现 M2。另有 `plugins/automations/test/plan-journal-recovery.test.ts:43,148,199,237,290,368,483` 涵盖时区、重开、未知、挂起等独立场景。补单条解码失败下的多计划恢复和心跳推进。
- 账本 90、96–99 行固定空附件及两个余额。附件丢失、跨日、去重、贷款、导入中断即使坏了本表仍能通过。增加含附件和贷款的固定账本、重复意图与切日，写成功后让投影失败，再按原账本核对附件状态、借贷和转账。
- 全文测试 100–102 行手动调用失效，120–139 行只重开索引。语义读模型没有经真实 watcher、事务最终核对或完整重启，墓碑和锁忙也只单独出现。加入 B1、B2、M1 的交错场景及目录迁移、监听降级回读。
- 回执测试 78–125 行确实证明删除 `.huhu/cache` 不改变 `invocation-intents.ndjson` 字节，按原 intentKey 与 operationId 查得同一回执，换主体不可查，原键重复 claim 非 fresh，普通幂等 25 小时过期后业务回执仍在。首次写失败为 not-accepted，完成写失败为 unknown。只读分支 44–75 行未把已创建的 ledger 接入 Dispatcher。补真实入口受理后掉线、同库重开查询、跨实例隔离及只读 scratch 下已有回执不可触发外部重写，核对实际执行次数。
- 邮件 174–195、258–268 行验证 result 为空的原投递记录、草稿和已读覆盖仍在。即使发送恢复逻辑重复投递也能通过。补原操作号的恢复调用和发送次数断言，加入远端已删、超预算、重抓离线、同步水位与通知去重。已有其他测试若覆盖，可提供同提交的用例映射和结果。

四文件合计 40 条与回执相符。以上缺口是验收证据不足，不能推断未覆盖的账本、邮件功能已实际出错。

## 规范

### N1 · Major · K12 展示缓存参与工具开放策略的写前版本核对

**位置**　`packages/kernel/src/capabilities/define.ts:89–100,114–120`，`packages/kernel/src/capabilities/system.ts:133–169,446–475,589–590`，`packages/contracts/src/capability.ts:197–202`。

**复现与影响**　`describeSchema` 按 Zod 对象身份和输入输出方向永久复用，`catalog()` 用它生成 catalogRevision。`gateway.policy.update` 进入时及 `setMany` 提交前都调用该函数。描述符只有浅冻结。先取得目录版本，再在同一个 schema 上通过 Zod 的 `globalRegistry.add` 更新 description，直接调用 `toJsonSchema` 会读取新元数据（本机 `node_modules/zod/src/v4/core/to-json-schema.ts:173,274`），缓存仍给旧描述和旧目录摘要。持旧版本提交不能由该检查识别变化。对缓存结果再取 SHA-256 无法证明当前 schema 未变。这里能证明写前检查依赖展示缓存，未发现实际插件已利用此路径改变授权，也未发现绕过运行时 Zod 校验。

**修复与验收**　把展示导出与授权目录指纹分开。写前两次核对使用实时导出，或由注册表提供涵盖所有描述输入、可证明不可变的版本。补同一对象元数据改变、旧目录版本提交失败、替换描述符及正常写入回读。现有 `packages/kernel/test/display-cache.test.ts:10–17` 只改返回副本。

### N2 · Minor · 插件展示失效测试被提前读取刷新

**位置**　`packages/kernel/test/display-cache.test.ts:19–40`，`packages/kernel/src/plugin-preferences.ts:44–56,94–123`。

**复现与影响**　第二次 `stamp("tasks")` 后先调用独立的 `preferences.selection("notes")`。这次非展示读取会核对字节并更新共享快照，随后 `list()` 已经拿到新值。即使展示路径遗漏了同长度、同 mtime 替换的失效条件，这个顺序也可能通过。

**修复与验收**　外改后第一条断言直接调用 `list()`，验证读次数增加、选择变更和下一次相同展示命中。用独立实例或另一轮写入验证执行用 selection 始终读真实内容。若文件系统无法区分两次 stat，明确展示层的保证并使用可控元数据夹具。

## 八项清单的其余核对结果

### 1. K01 评分与分区

- `packages/vault/src/index/search.ts:81–99,107–141,154–218` 每次先逐路径执行 allow，空集返回空，全可见才直查主库，部分可见先按有序 ID 复制到独立 FTS5，再做 MATCH、kind、加权 BM25、同分 rowid 和 LIMIT。没有全局 Top-K 后过滤。授权抛错、增删、clear、close 都销毁分区。`vault-index.ts:299–325` 批量变化也先失效。
- 生产入口 `packages/kernel/src/capabilities/vault.ts:386–392` 只传 allow，未传 scopeKey 或 policyStamp。键相同还要求有序 ID 逐一相等，缓存的是同一组词表，没有复用旧主体的授权判定或结果。不同主体或同主体不同用途只要集合不同便不能复用。该入口按默认 recall 检查，未提供任意 purpose 入参。新调用未见串读证据。B3 发生在同一调用的评分与交付之间。
- `packages/vault/test/search-restricted.test.ts:4–49,112–156` 有 100 篇文档，37 与 100 互素，五档数量准确。前组有独立等分预期，后组对另建可见 FTS5 逐条 `toStrictEqual`，含五个查询、1/8/101 截断、task 过滤、有键、无键与热复用。101 覆盖全量候选。清空授权和换可见路径也有断言。没有验证 M3 的顺序恢复。
- `apps/engine/src/boot-vault.ts:41–54` 在策略事件重核撤回路径，插件状态改变也清分区。`packages/kernel/src/server/ws-workbench.ts:98–112` 对策略和 notes 状态变更重置事件回放并发 resync。能证实服务端信号，不能凭此宣称运行中工作台已清屏。

### 2. K09 重启、关闭、本机保护和排除

- `packages/vault/src/index/vault-index.ts:18–42,85–91,120–170,188–221,225–276,459–463` 与 `search-corpus.ts:123–144` 表明磁盘存放 path、digest、四个分词字段，实际 FTS5 为内存库。普通文本每次重开读当前字节，联合校验 SHA-256、元数据和词表，未走按 mtime 跳过的 `reconcile()`。非正文及超限文件仅索引相应元数据。首建进行中和取消后都阻止查询残片，独立索引从未 build 时仍支持增量使用。成功换代前后有 dirty 补读，读失败路径记入不完整状态。已有代次重建时仍允许查旧代次，这是基线的取消语义。
- `search-corpus.ts:10–37,57–102,155–159` 仅同根可写句柄尝试持久化。实际 Engine 的 `packages/vault/src/vault.ts:331–339,427–476` 只读分支不取 writer 锁，缓存也不另取 Vault 锁。打开、结构校验、独占锁或提交失败转内存，损坏文件未自动修复。正常关闭等待构建并关闭主库、分区和持久化连接。磁盘降级后的清理回执问题见 B2。
- 新目录 0700、新文件独占 0600，拒绝异常文件类型、主文件多硬链接、非 Windows 宽权限和异常旁文件，使用 trusted_schema=OFF、secure_delete=ON 与 DELETE。Windows 未显式限定 DACL，现存目录权限与日志权限未完整验证。本机保护取决于继承权限，不能把 POSIX mode 当作 Windows 上其他用户不可读的证据。整合验收应核对共享目录中主文件和日志的 ACL，不能保证时降级内存。
- `packages/vault/src/package/package.ts:58,68–85` 排除整个 cache 并单独排除计划库。`plugins/versioning/src/engine/sync.ts:111–127,151–160,929–932,982–1000,1274–1279` 白名单不含 cache 或计划库，推送前还遍历待发历史。产品同步未见纳入路径。边界是普通 Git 暂存。已有仓库若缺少忽略规则，`plugins/versioning/src/engine/repo.ts:59–71,146–153,248–275,299–300` 和 `index.ts:251–271` 的工作台手动 stage 没有为 search.sqlite 设置强排除。不能将内置同步的结论扩展到所有手工提交或外部 Git 推送。建议另在版本管理负责范围补主文件和旁文件的暂存排除及既有仓库用例。

### 3. F05 规则和跨 await 复核

`packages/kernel/src/dispatcher.ts:193–200,236–250,287–299,342–352,641–649,678–688,895–941,951–986` 保留入口、执行前、上下文提交围栏、handler 返回后、最外层交付和回执重放校验。只有执行路径传 true，重放和最外层走默认非复用。提交围栏仍须业务调用方实际调用。

`packages/kernel/src/knowledge-access.ts:179–194,213–299,301–417` 仅在执行中、状态可用且有 revision 时复用路径描述。摘要包含主体、凭据、可用性、选择、授权、策略和删除代次、修订、roots、sourceDirectories 及每条规则的路径、ID、scope、状态、修订、用途和 ownerEditable。active、scopedSources、allowUnregistered 与函数行为不在摘要中，前两者每次建 guard 重取，后者与规则回调从当前 state 取用。索引只存规范路径、序号和注册名。逻辑拒绝可提前返回，允许路径仍执行 realpath、lstat 和硬链接检查。owner 可编辑非 memory 规则跳过 current 是既有例外，externalRestricted 仅适用于非 owner。未见缓存旧函数。静态摘要不能代表动态可见集，见 B3。

### 4. F07 语义模型的其余契约

`packages/vault/src/semantic/repository.ts:61–78,80–153,156–175,248–262,297–337` 保留未来版本只读、冲突组全退出、三种解析诊断和期望版本，删除也拒绝未来版本。patch 和 delete 强制核盘，preparePatch 重新读文件、对版本且严格解码 UTF-8。list/read 深复制，Problem 为标量字段副本，未见调用者就地修改污染读缓存。每次核对 resolveDirectory，目录变更或 null 会重建。文件、祖先、子路径、根事件及改名两端有失效逻辑。动态知识目录实例 `plugins/notes/src/engine/knowledge/catalog.ts:98–100` 未开启 watched，会重新枚举。

`apps/engine/src/boot-vault.ts:99–115` 接入文件和目录回调，但 onDegraded 为空。`packages/vault/src/watch/watcher.ts:164–195` 降级默认 30 秒轮询，普通批次默认 250 ms。事件到达前不能把干净标记作为磁盘证明。新增 `packages/vault/test/repository.test.ts:310–358` 手动触发失效，未覆盖真实监听、嵌套迁移、动态换根及 B1、M1 的事务时序。

### 5. K10 连接与调度

`plugins/automations/src/engine/plan-database.ts:43–100,135–182,200–245,274–278` 静态计数为 22 条显式索引，含 2 条 UNIQUE。继续拒绝 WAL、异常旁文件和非 DELETE 模式。缓存按连接持有，普通单参数 prepare 按 SQL 文本复用，最多保留 128 项，额外参数直达原生方法。close 先清 Map 再关连接。未看到业务代码设置可变结果模式、跨 await 保留游标或缺参复用旧值。现有 `registry-plan-store.test.ts:809–822` 证明同连接同 SQL 的对象身份，未专门证明交替参数与跨连接隔离。建议增加两连接交替绑定、关闭再开和超容量回收用例。

`plan-scheduler.ts:267–353` 只保护同步选择阶段，四路 UNION、suspended 恢复、两处 INDEXED BY plans_wall_clock、时区比较、pendingOccurrences 和并发空位保留。外部动作在读取事务结束后启动。合并解码的失败范围见 M2。

### 6. K12 词典与轻缓存

- `packages/vault/src/index/knowledge-lexical.ts:1–29` 默认导入 `knowledge-dictionary.cjs:1–2`，第一次匹配汉字才调用函数内的静态相对 require，并缓存映射。词典内容和最长匹配未改。桥接声明 `knowledge-dictionary.d.cts:1–2` 用 export = 和 JSON 类型。A12 未新增 createRequire。`tsconfig.base.json` 开启 Bundler、esModuleInterop、resolveJsonModule 和 noEmit，`packages/vault/package.json` 导出 TS 源码，不存在本包 tsc 复制资源的构建步骤。
- `apps/desktop/electron.vite.config.ts:6–42` 将 vault 纳入主进程包，含 engine、serve 的 ES 输出。`apps/cli/scripts/build.mjs:5–27` 用 esbuild 打 ESM，已有 createRequire 横幅。静态引用可被打包器识别，未查到确定的路径错误。Vitest 通过无法证明 Electron/Vite 产物包含词典或生产包延迟解析 JSON，也无法替代类型检查。需在整合树串行执行 `pnpm typecheck`、`pnpm build`，在脱离源码目录的 engine/serve 产物验证首次非汉字、首次繁体词组与重复查询，并查有无悬空相对路径。
- `packages/kernel/src/plugin-preferences.ts:31–55,60–123` 展示批同步复用、finally 释放，独立 selection 和更新读真实字节。展示测试问题见 N2。`capabilities/system.ts:654–694,795–800,813–829` 工作台读按文件身份、大小、mtimeNs 和 ctimeNs，普通路径比对实际内容，写入后清缓存、返回副本。`server/web-listener.ts:85–121,184–188` 网卡复用至微任务或停止绑定。stat 完全相同的外改和微任务前的网卡变化仍可短时显示旧值，未发现据此授权。schema 例外见 N1。
- `packages/kernel/src/plugins/external.ts`、`packages/kernel/src/exposure.ts`、`packages/vault/src/write.ts` 在指定 diff 中均无修改。仍有包摘要、策略文件实时读取和路径解析。新增边界断言见 `apps/engine/test/external-plugins.test.ts:920–940`、`packages/kernel/test/knowledge-access.test.ts:278–309`、`packages/vault/test/storage-recovery-matrix.test.ts:180–198`。外部扩展测试使用精简示例技能，未验证完整随包技能同步。

### 7. 存储矩阵及回执

逐格结果与缺口见 M4。回执与派生缓存分离有直接断言，无需通过更换业务键重发来验证恢复。审计测试调整与基线 `packages/kernel/src/gateway-audit.ts:57–83` 一致，内存及重开保留最近 500 条，物理文件第 626 条才压缩。没有把第 501 条追加误判为审计窗口扩大。

### 8. 写入范围和零兼容

按 `../t1gw/task01.md` 的实际派单逐项比对，27/27 在允许范围。Change 任务单的概括路径与实际目录有差异，以具体独占清单核对。下列名称均相对左列目录。

| 目录 | 文件 |
|---|---|
| `apps/engine/src` | boot-vault.ts |
| `apps/engine/test` | external-plugins.test.ts、storage-recovery-matrix.test.ts |
| `packages/kernel/src` | capabilities/define.ts、capabilities/system.ts、dispatcher.ts、knowledge-access.ts、plugin-preferences.ts、server/web-listener.ts |
| `packages/kernel/test` | display-cache.test.ts、knowledge-access.test.ts、search-restricted.test.ts、storage-recovery-matrix.test.ts |
| `packages/vault/src/index` | knowledge-dictionary.cjs、knowledge-dictionary.d.cts、knowledge-lexical.ts、search-corpus.ts、search.ts、vault-index.ts |
| `packages/vault/src/semantic` | repository.ts |
| `packages/vault/test` | repository.test.ts、search-restricted.test.ts、storage-recovery-matrix.test.ts |
| `plugins/automations/src/engine` | plan-database.ts、plan-scheduler.ts |
| `plugins/automations/test` | registry-plan-store.test.ts、storage-recovery-matrix.test.ts |

未触及 A13 禁区。未发现新增旧格式读取器、迁移、双写、兼容别名或明确不可达的新实现。独立索引、只读内存、无 watcher 仓储均有实际用途。scopeKey 与 policyStamp 由测试使用，生产入口依赖实际可见集合。K12 的授权边界单列于规范轴。如修复涉及任务、版本管理或遗忘模块，需由 Lead 协调相应写入范围。

## 验证状态和合入条件

- **本次独立验证**仅有上述只读检查。没有运行单测、构建、类型检查、打包、E2E、性能测量、界面取证或真实故障实验。本次没有测试通过数或失败数，没有跳过的已启动测试，也没有仍在执行的审查任务。未改源码、测试或任务单。
- **实施方回执**记录 Windows 11 x64、Node 24.21.0、pnpm 12.10.1，形成提交期间 24 个定向文件最终选定范围共 471 通过、0 失败、6 个平台跳过、8 个未选中，含矩阵 40 条。跳过涉及链接权限、大小写卷、IPv6、星号文件名和介质权限，未选中为 boot-rollback 其余场景。回执列出首轮失败和复验，未在最终 SHA 上重跑全部。以上为转述，不以实施者通过数抵销静态反例。
- **重新送审前**先验证 B1、M1 的真实 Engine 写后回读与回滚，再验证 B2 的独立磁盘回读、B3 和 M3 的纯可见库对照、M2 的多计划坏行隔离及 N1 的旧目录拒写。补齐 M4 与 N2 的证据。Lead 再按资源限制串行完成产物、平台和工作台验证，以及 A01 同条件 L3 一万篇 E2 双侧对照，分别记录 p95、RSS、成功数、失败和超时。当前无可比性能数据，不作提速结论。

**规格轴共 7 项，最高 Blocker，含 3 项 Blocker 和 4 项 Major。规范轴共 2 项，最高 Major，含 1 项 Major 和 1 项 Minor。**

REQUEST_CHANGES
