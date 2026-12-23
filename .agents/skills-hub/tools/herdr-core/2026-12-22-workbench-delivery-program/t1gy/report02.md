# A12 Round 2 独立只读对抗性复审

**结论为 REQUEST_CHANGES。** 九项中五项可关闭。B1、B2、B3、M1 的首轮具体复现已有修复，但仍有未覆盖的写前核对、持久清理、检索授权和删除确认风险。另确认一项由本轮改变清理失败语义引入的回归，涉及外部版本校验及工作台提示。未发现越界文件。

## 审查对象与方法

- Windows 检出 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支 `feat/a12-restricted-search-and-read-models`，检查时工作区干净。
- 基线 `a4a190e3ea43e696263e3464df6e663187f1db19` → 首轮 `c2bd9a9a12ee67a418af39b042877930c98d8ee6` → 复审目标 `da184713ca6325f52ef6516c17bd8b3bb3e24ecc`。两段均为直接单亲关系。目标树为 `0ef33d1f23cbf25d6e65b65037e3a0c6238f1c78`。
- 对照同目录 `task02.md`、`report01.md` 和相邻 `t1gw/task02.md`、`t1gw/report02.md`。用 `git status --short --branch`、`git worktree list --porcelain`、`git rev-parse`、`git merge-base`、`git diff`、`git show`、`git grep` 核对两个范围、调用方和断言。首轮至目标共 24 文件，+965/−84。基线至目标共 35 文件，+2668/−254。两段 `git diff --check` 均无输出。
- 下列行号均指目标提交。反例是按源码逐步推演的复验方案，未在检出中注入故障或执行用例。实施者自报结果单列，不计作独立实跑。

## 逐项裁定

| 编号 | 首轮复现与本轮证据 | 是否彻底关闭 |
| --- | --- | --- |
| B1 · Blocker | 批量重排、跨分类移动和回滚已隔离中间状态。单文件改依赖的最终核对仍可使用旧图 | 否，见 1 |
| B2 · Blocker | 已知撤回路径先回滚重建再独立清理。墓碑不可核实时，全清失败仍可被后续刷新误判 | 否，见 2、3 |
| B3 · Blocker | 四种动态回调在评分后失权均有整页复核。授权文件与实际入库字节仍可错位 | 否，见 4 |
| M1 · Major | 正常回收、永久删除、单份同 ID 重现和回执丢失已有处理。多份同 ID 冲突仍可误确认删除 | 否，见 5 |
| M2 · Major | 坏记录按原执行号隔离，其他计划可补足空位，连接错误继续上抛 | 是 |
| M3 · Major | 恢复原行号，主库和可见分区均按分数、行号排序 | 是 |
| M4 · Major | 五类存储的指定补证及允许复用的同提交邮件用例均可定位 | 是，限派单要求的证据范围 |
| N1 · Major | 写前目录指纹实时导出，同对象元数据变更与二次核对有断言 | 是 |
| N2 · Minor | 外改后先量测展示读取，独立选择读取另用一次替换 | 是 |

## 仍需修正的行为

### 1. B1 · Blocker · 单文件改依赖可以提交已经成环的读集

**已修部分。** `packages/vault/src/operations.ts:294–301,365–379,811–814` 在操作中不提供稳定修订，退出和回滚推进修订。`packages/vault/src/semantic/repository.ts:123–136,165–176` 只复用相同稳定修订下的干净模型。`apps/engine/src/boot-vault.ts:99–116` 接入事件失效与降级核盘。`plugins/tasks/test/persistence-http.test.ts:568–609,1339–1367`、`plugins/tasks/test/service.test.ts:1136–1156,1214` 和 `packages/vault/test/storage-recovery-matrix.test.ts:426–510` 覆盖批量操作、邻项冲突、中间诊断、回滚、目录变化与重开。

**遗漏路径。** `plugins/tasks/src/engine/service.ts:378–405` 的 `editDependency` 只改后置任务。`repository.ts:270–285` 先用 `lookup(..., true)` 扫描并保存干净模型，路径不变时直接调用 `files.write`，成功后才调用 `written`。这段写入没有进入 `OperationLog.run`。`packages/vault/src/write.ts:469–506` 发布前调用授权钩子并校验目标文件。`plugins/tasks/src/engine/task-dependencies.ts:73–95` 的 `assertVersion` 又从普通 `list/problemList` 计算图版本。

**反例。** 在监听模式下创建互不依赖的 A、B，取图版本，要求把 A 加为 B 的前置。在 `service.ts:399` 已有的 `beforeCommit` 回调中，直接把 A 的合法文件改成依赖 B，保持 B 原样。第 400 行同步核图时监听通知尚未到达，修订与干净标记都没变，旧图可通过。B 的单文件版本也能通过，落盘后 A、B 互相依赖。这里无需在异步测试里碰运气等待监听窗口。该缺口来自整分支的监听缓存，首轮多文件修复没有覆盖它。

**修复与验收。** 对依赖图的最终写前检查强制重新核对完整读集和诊断，覆盖直接写入与创建路径。按上例断言 `VERSION_CONFLICT`、B 字节不变、A 的外改保留，另测 A 被移走或变成坏文件。成功路径仍须核对图版本与回读。

### 2. B2 · Blocker · 墓碑不可核实时，全清失败后重连可以返回空失败集

**已修部分。** `packages/vault/src/index/search-corpus.ts:103–149` 先回滚未发布重建，再独立删除、提交并查询残留。`packages/vault/src/index/vault-index.ts:105–127,394–408` 对明确的撤回集取消在建代次、移除内存行并传播失败。`packages/vault/test/storage-recovery-matrix.test.ts:280–388` 包含首建前打开失败、撤回与取消交错、持锁、模拟提交 ENOSPC、原路径重试、独立连接和重开。原先删除随取消回滚的问题在这些路径上已消除。

**反例。** 先建好含 `a.md` 的持久库，原撤回集为空，文件仍存在。另一连接持有 `BEGIN IMMEDIATE`，调用 `invalidateVisibility(null)`。这是 `apps/engine/src/boot-vault.ts:41–54` 在快照不可用或读取抛错时的真实分支。此时 `verified=false`，全清返回 false，`clearPending=true`。释放锁后直接调用 `refreshPaths(["a.md"])`。

1. 没有明确撤回项，已完成首建，也没有正在重建的代次，故跳过 `purge`。
2. `search-corpus.ts:75–86,151–153` 的 `retry` 只重连，成功后清掉 `failure`。第 168–169 行因尚未核实墓碑跳过持久词表操作。
3. 内存刷新可以成功。`vault-index.ts:403–408` 只判断本次 `purged` 与 `failure`，返回空失败集。独立连接仍能查到旧行，`cleanupPending` 仍为真。若随后仅恢复为空撤回集，第 124–127 行也能在没有执行全清的情况下返回 true。

健康告警仍在，无法替调用方证明这次清理已完成。此反例针对仍存在的投影路径，不推断所有已物理删除的文件都会残留。尤其应核对 `plugins/notes/src/engine/knowledge/forget.ts:536–544,585–595` 对失败集的使用。

**修复与验收。** 区分连接恢复和清理完成。尚未核实墓碑且全清待处理时，应重放全清并核对，否则向受影响的调用返回失败。恢复有效快照时也要显式对账。补测上述顺序，逐步检查返回值、待清状态和独立连接中的行，验证锁未释放、释放后重试与重开三条出口。

### 3. 新回归 · Major · 显式清理失败已经改变内存索引，外部版本不变，工作台误报重建

`packages/vault/src/index/vault-index.ts:155–160` 在执行磁盘清理前已经清空内存并设置 `searchCleared`。本轮新增了磁盘失败也返回 false 的路径。`packages/kernel/src/capabilities/vault.ts:134–140,159–166,490–495` 只在 true 时更新外部 `indexGeneration`。`packages/workbench/src/settings/StoragePage.tsx:148–165` 把所有 false 作为成功样式的“正在重建索引，完成后再清除”。

**反例。** 沿用 `packages/kernel/test/kernel-exposure.test.ts:318–337` 的持锁夹具，先让外部调用方读到版本 G 和有结果的查询。桌面执行清理得到 `cleared:false`，此时没有重建，内存命中已消失，磁盘仍有旧行。再读 `vault.info(includeVersions=true)` 仍为 G，另一调用方持 G 可以通过版本门禁。现有测试只验证 false、健康告警和重试，未验证这一变化。

**修复与验收。** 显式清理可以在确认磁盘成功后再切换内存，或在发生部分改变时推进版本并给出可重试的清理错误。保持强制撤回立即隐藏。区分重建占用和持久失败，让工作台显示真实失败与重试方式。补两个调用方的版本冲突、查询回读、错误提示及解除锁后重试断言。

### 4. B3 · Blocker · 评分前已换文件时，新文件的授权可覆盖旧索引行

**已修部分。** `packages/kernel/src/capabilities/vault.ts:386–408` 在本次调用中记录代次和遍历的路径身份，包括非命中、截断外和不可见项。`packages/kernel/src/knowledge-access.ts:287–320,322–385,426–432` 重新执行规则与物理身份检查。`packages/kernel/src/dispatcher.ts:194–201,237–255,923–929,960–995` 将校验绑定到调用并在交付前执行。`packages/kernel/test/search-restricted.test.ts:28–87` 覆盖四种回调各三个位置，以及评分后同内容原子替换。原先只检查命中行的问题已修。

**相邻缺口。** 两次身份都取自查询期间的磁盘。`packages/vault/src/index/vault-index.ts:239–290,354–380,484–488` 建库时读入字节，`packages/vault/src/index/search.ts:114–121,175–208,229–233` 从已有 FTS 行取标题、词项和分数。入库源版本没有参与上述两次身份比较。持久词表的摘要仅在更新时校验，查索引时不会触发更新。

**反例。** 用 `packages/kernel/test/search-restricted-fixture.ts:30–40,65–116` 原夹具完成入库。将 `f.docs[0]` 在磁盘上换为不含 `rare` 的新正文，暂不调用 `index.refreshPaths`。在替换之后向 `policy(50)` 追加对应的 `verifiedRule`，再从 CLI 查 `rare`。规则摘要和两次身份均指向新文件，索引代次不变，只有旧文件才有的标记仍可命中。可再让初始规则明确拒绝旧字节，先验证旧行不可见，再做替换。在实际 Notes 中，`plugins/notes/src/engine/knowledge/document-policy.ts:46–62,76–89` 也是按当前文件判定受管副本。含受限标记的旧文件换成普通文件后，监听刷新前可能暴露旧标题、词项是否命中和旧语料分数。

**修复与验收。** 将评分行绑定到实际入库的源内容，在使用该行前证明它对应当前获准文件。无法证明时先刷新或拒绝整页，不能在已算完分数后仅丢掉命中。加测查询前换文、同长同时间替换、非命中及截断外旧行，和按当前获准字节新建的库比较。保留现有在途同内容换文件拒绝测试。此缺口针对整个候选版本，未归因为本轮新引入。

### 5. M1 · Major · 两份同 ID 文件重现可被当作该任务已消失

**已修部分。** `apps/engine/src/boot-vault.ts:64–69` 同步订阅移除并登记注销，`plugins/tasks/src/engine/task-deletion.ts:315–324` 在核实前主动使模型失效。`plugins/tasks/test/service.test.ts:1230,1428,1599–1630` 为删除和回执场景提供监听模式证据。单个 `returned.md` 重现可以从实体表中找到。

**反例。** 扩展第 1614 行用例。在回收回调中把目标移到同一任务目录的 `returned1.md`，再复制到 `returned2.md`，均保留合法的同一 `huhu.id`，返回成功。原路径已不存在。`packages/vault/src/semantic/repository.ts:154–175` 将冲突组全部排除出实体表，诊断仅在消息文字里带 ID。`taskPresent` 查诊断只用文件名，而 `packages/vault/src/semantic/filename.ts:23–26` 要求 `--id.md` 后缀，两份都匹配不到。

因此 `task-deletion.ts:412–416,454–478` 可将结果记成 removed，清边前复查也得到缺失。`plugins/tasks/src/shared/dependency-index.ts:17–30` 的 before 仍保留缺失目标 ID，后续任务的前置引用存在被删风险。这是原有冲突识别缺口，本轮增加核盘后仍在。

**修复与验收。** 让仓储按已解析 ID 查询冲突，或把声明 ID 作为结构化诊断提供给删除核对。不能证明消失时保持待核实，保留依赖。按上述双副本场景断言 `WRITE_PARTIAL/uncertain`、后续任务字节与引用不变、诊断可查，并复验正常删除仍清边。

## 其余五项的关闭依据

### M2 · 计划坏行隔离

`plugins/automations/src/engine/plan-journal.ts:35–46,121–143` 返回含数据库原始标识和冻结输入的候选行。`plugins/automations/src/engine/plan-scheduler.ts:336–374` 将读取留在逐行捕获之外，按剩余空位取数，先排除已取计划，再解码和核对摘要、执行号及计划号。坏行以数据库原执行号诊断，不修改状态、不被重新派发。收集结束后才派发，连接失败仍能中断整批。`plugins/automations/test/storage-recovery-matrix.test.ts:95–135` 覆盖首、中、尾和单空位，核对好行一次、坏行状态和后续进度。

### M3 · 同分排序

`packages/vault/src/index/search.ts:73–80,114–152,175–210,229–233` 撤回时删除搜索行，仅保留路径与顺序号。恢复重读当前文件，主库与分区使用同一 rowid，真实删除释放保留号。`packages/vault/test/storage-recovery-matrix.test.ts:390–424` 检查撤回首行、直接恢复和经重建恢复、重复刷新，两篇可见、三篇可见及无过滤查询按 limit 1、2、4 与纯可见库完整数组严格比较。未见先取全局前若干条再过滤。

### M4 · 五类存储与七类故障证据

| 存储 | 目标提交的可定位证据与核对边界 |
| --- | --- |
| 账本 | `apps/engine/test/storage-recovery-matrix.test.ts:47–210` 在原 JSON 写成后破坏派生投影，核对转账、附件原始内容、贷款、跨日余额 −10275 与 275、重开重放及源字节。旧版本拒绝单独计，重复确认另有 `plugins/ledger/test/import-engine.test.ts:95–165` |
| 持久回执 | `packages/kernel/test/storage-recovery-matrix.test.ts:25–139,142–241` 接真实 Dispatcher 与 ledger，受理、断线未知、同库重开按原双标识查询、跨实例隔离、只读不改写和执行计数 1。`packages/kernel/src/dispatcher.ts:365–370` 将只读拒绝放在 claim 前 |
| 邮件 | `apps/engine/test/storage-recovery-matrix.test.ts:229–334` 核对本地草稿、覆盖项和未知记录。按派单允许的同提交映射，`plugins/mail/test/outbox-engine.test.ts:204–329` 按原操作号恢复并检查 SMTP DATA 计数仍为 1，`plugins/mail/test/sync-engine.test.ts:289–370` 涵盖已删远端、预算占位、离线重抓、重连去重和水位 |
| 计划 | 自动化矩阵的基础组合加上述 M2 多计划与单空位交错 |
| 全文及语义读模型 | Vault 矩阵第 280–510 行加上述 B1、B2、M1 的 Engine、HTTP 与服务测试，覆盖取消、磁盘异常、回滚、换目录、降级与重开 |

四份矩阵按实施回执合计 52 条，含 35 个基础组合和 17 条附加用例。上述判定只回答指定缺证是否补齐，不代表每个交错都在七种故障下独立运行，也不抵消第 1–5 节的反例。

### N1、N2 · 展示缓存边界

- **N1**　`packages/kernel/src/capabilities/system.ts:134–171,418–424,459–475,589–592` 用实时 `toJsonSchema` 生成授权目录指纹，预览、提交入口及 `setMany` 落盘前再核对，展示缓存不参与。`packages/kernel/test/kernel-exposure.test.ts:582–642` 先预热展示，再对同一对象两次更改注册元数据并替换能力，检查旧版冲突、策略版本未变、新版写入和选中状态回读。
- **N2**　`packages/kernel/test/display-cache.test.ts:25–49` 固定时间、等长原子替换后先直接调用 `list()`，读取计数由 1 到 2，重复展示仍为 2。再次替换后才独立调用 `selection()`，计数为 3。

## 范围、验证状态与复审条件

相对首轮文件集合新增八个路径。内核 `capabilities/health.ts`、`capabilities/vault.ts` 和 `test/kernel-exposure.test.ts` 对应 B2、B3、N1，Vault `src/operations.ts` 对应 B1，自动化 `plan-journal.ts` 对应 M2，任务 `task-deletion.ts`、`persistence-http.test.ts`、`service.test.ts` 对应 B1、M1。均能对应本轮授权的必要接入或测试。未见 A13 独占文件、无关前端、旧格式迁移、双写或额外依赖。工作台提示文件仅作为未改动的消费方读取。

- **独立复审**仅执行只读 Git 与源码核对。两段差异检查通过。未运行单测、类型检查、构建、全仓检查、打包、E2E、视觉或性能验证，无本次启动且仍在执行的验证。唯一写入为本报告。
- **实施回执**记录 Windows 上逐文件执行 `pnpm exec vitest run <文件>` 等定向命令，24 个测试文件去重后 536 通过、最终 0 失败、5 个平台跳过。跳过含目录大小写 1、监听 3、符号链接 1。HTTP 最终筛选 4 条，其余 64 条未选中。回执列出的首轮失败涉及排序等待点、预览 nullable、只读 claim、账本开户日期，均有修改与复验说明。未独立重跑，不据此推断其他平台或性能结论。
- **再次送审**需覆盖单文件图校验、未核实墓碑的失败重试、显式清理的版本与提示、入库内容与授权内容一致性、重复 ID 删除核实五条路径。保留本轮已通过的批量事务、动态撤权和原操作号恢复断言。优先提供外部调用回读、独立 SQLite 连接和原文件字节证据。

REQUEST_CHANGES
