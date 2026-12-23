# A12 第二轮实施与定向验证回执

2026-12-23，Asia/Taipei。已逐项对照同项目 `t1gy/report01.md` 和 `t1gw/task02.md`。本回执仅涵盖第二轮增量，第一轮原件保留在 `t1gw/report01.md`。

## 交付结论

- 工作树为 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支为 `feat/a12-restricted-search-and-read-models`。开始时分支正确、工作区干净。
- 父提交为 `c2bd9a9a12ee67a418af39b042877930c98d8ee6`。新增提交为 **`da184713ca6325f52ef6516c17bd8b3bb3e24ecc`**，提交树为 `0ef33d1f23cbf25d6e65b65037e3a0c6238f1c78`。24 个文件，新增 965 行，删除 84 行。提交前核对了暂存清单和树，提交后工作区干净。未合并或推送。
- B1、B2、B3、M1、M2、M3、M4、N1、N2 均已实施并有定向证据。按文件、所选用例去重，24 个测试文件共 **536 通过、0 失败、5 个平台跳过、64 个未选中**。其中四个存储矩阵文件共 **52 通过**，含 35 个基础组合和 17 条附加验证。
- 仅改动本轮所需的后端和测试。除派单点名的接入点外，`health.ts` 用于 B2 的清理告警，`plan-journal.ts` 用于 M2 的原始行批读，任务删除及其测试用于 B1、M1。A13 独占路径、`external.ts`、`exposure.ts`、`write.ts` 均未改动。未派发子代理。

## 逐项修复与证据

### B1　事务中与回滚后的语义读模型（F07）

`OperationLog.run` 从准入前起计数，全部并发操作结束前不给出稳定修订。成功、异常、补偿与独立回滚都会使旧修订失效。`SemanticRepository` 只有在监听可用、目录相同、未标脏且修订相同时才直接复用列表。事务中的 `list`、`read`、`problemList` 逐文件核盘，解析结果仅在内容版本一致时重用。临时读到的版本、缺项和诊断不能在回滚后作为干净快照交付。监听降级后轮询间隙也核盘。

- `plugins/tasks/test/persistence-http.test.ts:568` 通过真实 Engine 和 HTTP 首次重排、完整顺序回读、旧版本冲突，再跨分类批量移动，核对目标顺序、来源清空和旧版本冲突。另两项排序在途测试在 `withOperation` 的实际首步写盘后暂停，核对发送准入及 MCP 撤权。
- `plugins/tasks/test/service.test.ts` 的监听夹具覆盖未写邻项外部变化导致回滚、跨夹追加和已有任务顺序。`packages/vault/test/storage-recovery-matrix.test.ts:426` 在写前观察邻项外改，发布后读临时正文与 BAD_YAML，主动中止后核对旧版本、邻项最终正文及诊断清空。还覆盖真实 VaultWatcher 强制轮询、目录移出移回和关闭 Vault 后整库重开。

### B2　清除墓碑与遗忘投影（K09）

撤回或必须清除的路径与可取消重建交错时，先取消并回滚重建，再独立取得 SQLite 写事务，删除并提交，提交后复查。重复的同一撤回集合仍会核对磁盘。首建前删除的原路径也会尝试打开旧磁盘库。无墓碑证据时暂停写入语料并请求清空。重开时沿用 Engine 的知识发布快照补偿。

- 打开、持锁、删除、提交或确认失败时，`invalidateVisibility` 返回 false，`refreshPaths` 返回未确认路径，`vault.clearIndex` 返回 `cleared: false`。遗忘流程沿用原清理记录标记 index 待重试。内存先撤回，磁盘未确认期间 `health.run` 的 index 项显示 warning。无关的增量刷新不能消掉待清告警。成功清理或完成全量重建对账后解除对应状态。
- `packages/vault/test/storage-recovery-matrix.test.ts:280,316` 覆盖首建前 EXCLUSIVE 阻止打开、55 个邻项重建让出后撤回再取消、IMMEDIATE 持锁、模拟 COMMIT 的 ENOSPC、原路径重试与重开。独立连接确认失败时旧行仍在，成功后该路径零残留，全清后表为空。`packages/kernel/test/kernel-exposure.test.ts:318` 验证真实 HTTP 清理结果及健康告警的持续与解除。`plugins/notes/test/knowledge-forget.engine.test.ts` 四个 Engine 遗忘用例通过。

### B3　按整组评分文档复核交付（K01、F05）

`vault.search` 在本次调用内记录搜索代次及实际扫描的候选路径、可见性与文件身份。当前主体和 recall 用途仍走真实授权，磁盘身份取规范化实际路径、设备、文件编号、长度和纳秒时间，作为变化证据。检查涵盖链接、缺失和动态回调。Dispatcher 在执行结果投影及最终返回前重新取守卫并逐项复查，同时检查索引代次。任一变化整页按 NOT_FOUND 拒绝。证明只保存在调用上下文，不进入对外 DTO、审计或回执。

`packages/kernel/test/search-restricted.test.ts:28,70` 固定静态修订与 epoch，每个 `current`、`externalRestricted`、`permits`、`allowUnregistered` 都在微任务中撤销一行。分别选非命中、limit 5 之外以及命中行。旧页拒绝且不泄漏路径，新查询按纯可见语料核对字段、顺序和 BM25。另测非命中行被同内容原子替换，授权不变时同样拒绝旧页。

### M1　系统删除回执与同 ID 核实（F07）

`boot-vault.ts` 同步订阅 `vault.files.receipts.onRemoval` 并用 `defer` 解除。清依赖边前，任务删除按原路径再使相应读模型失效，核对当前同 ID 文件和诊断，覆盖丢回执情形。监听模式的 service 测试覆盖成功清边、永久删除确认沿用原操作、另一处同 ID 重现后保留依赖、丢回执后重启冻结。矩阵另以真实 SystemDeletion 将原文件改名，回执后立即按 ID 读到新路径。

### M2　单条坏计划记录隔离（K10）

同一只读事务批量取得 occurrence_id、plan_id、payload、frozen_input。事务外逐条解码、校验摘要及两种 ID。异常按原 occurrenceId 诊断，只在本轮排除该计划并补取剩余空位。不覆写坏行，不把未确定动作重新发送。连接级异常沿数据库错误路径整批上抛，待派发集合收齐前不启动动作。未改变表结构或 22 个索引。

`plugins/automations/test/storage-recovery-matrix.test.ts:95` 将 frozen_input 改成摘要不符的数据，分别落在首、中、尾及一个空位时的首行。好计划各执行一次，坏行保留 waiting 并可按原号诊断，后加入的计划能被心跳推进。另有执行记录恢复和注册表计划存储两文件覆盖未知结果、重开及并发场景。

### M3　同分快照顺序（K01）

主 FTS 与可见分区显式使用相同 rowid。撤回删除正文、标题和分词，只保留路径与原顺序号。还原重新读盘，重复刷新沿用同一行号。实际移除路径时释放对应序号。`packages/vault/test/storage-recovery-matrix.test.ts:390` 撤回首行 a.md 后检查 b.md 排首位，分别验证直接恢复及重建后恢复并再刷新。对两篇可见、三篇全可见和无过滤查询，逐个 limit 1、2、4 与新建纯可见库完整数组 `toStrictEqual`。

### M4　五类存储的恢复证据

下表是本次四个 `storage-recovery-matrix.test.ts` 文件的七种基础条件。测试使用实际打开的库、第二连接锁、受控异常或取消。模拟只读介质、ENOSPC 和中断不代表物理断电或实盘写满。

| 存储与文件目录 | 可写 | 原库只读 | 介质或普通目录 | 占用 | 空间不足 | 中断 | 重开 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 计划，plugins/automations/test | 建计划、执行、挂起 | 拒写、字节和 PID | 普通目录无第二库 | IMMEDIATE | 更新后 ENOSPC | 提交前抛错 | 历史、挂起及不重复执行 |
| 账本，apps/engine/test | 转账、附件、贷款 | 只读回读、无写锁 | 模拟 EROFS | EXCLUSIVE | COMMIT 失败 | 投影提交中断 | 跨日、原 JSON、原确认重放 |
| 全文与语义，packages/vault/test | 编辑、改名、清库 | 内存查询、拒写 | 普通目录无 .huhu | EXCLUSIVE、IMMEDIATE | 提交 ENOSPC | 取消、撤回和回滚 | 整库重开、墓碑补偿和目录变化 |
| 意图回执，packages/kernel/test | 领取、完成、清缓存 | 接真实 ledger 拒写 | 普通目录 scratch | 追加 EBUSY | 首次与完成追加失败 | 半截尾行、受理后掉线 | 同库按原键和操作号查询 |
| 邮件，apps/engine/test | 清消息 | 拒清、原件保留 | 模拟 EROFS | unlink EBUSY | 写失败 | 写后中止 | 新建 VaultFiles 和 handler 回读 |

- **计划与全文**见 M2、B1、B2、M1、M3 的交错测试。四个文件实际分别为计划 12 条、全文 17 条、回执 9 条、账本及邮件 14 条。
- **账本**见 `apps/engine/test/storage-recovery-matrix.test.ts:47`。先成功写入 JSON，再删除或阻断派生投影。在七个条件下核对转账 75、过期版本拒绝、附件元数据和原始 base64、贷款第 2 期 10200、两条记录、余额 -10275 与 275。UTC 4 月 10 日切到 11 日，重开后同一贷款确认返回原结果，原 JSON 逐字节不变。另跑 `plugins/ledger/test/import-engine.test.ts:95`，验证取消导入、过期映射、相同提交去重、状态和重开重放。
- **回执**见 `packages/kernel/test/storage-recovery-matrix.test.ts:25,142`。只读 Dispatcher 即使挂有真实 ledger 也在 claim 前拒绝。实际 CLI Dispatcher 用持久意图进入 handler 后查到 accepted，断开后得到 unknown。关库重开按原 intentKey 和 operationId 查询一致，跨实例查不到。同一未知请求、只读原库与普通目录 scratch 都未重复执行，调用计数为 1，回执字节不变。删除派生缓存不动持久回执，普通幂等过期后仍可查询。
- **邮件**按 task02 允许的方式映射同提交原有用例，全部实际执行。引擎矩阵 `apps/engine/test/storage-recovery-matrix.test.ts:229` 证明消息清理保留草稿、已读覆盖和原投递记录。以下测试补足传输与同步证据。
  - `plugins/mail/test/outbox-engine.test.ts:204–329` 的「确认清理隔离旧同步，重开后保留已读覆盖、附件、认证和未知投递」模拟 SMTP 回包丢失，用 `unknown.operationId` 调 `mail.outbox.status`。清理、关闭、重开及刷新后在 318、322 行核对 `smtp.counts.data === 1`。
  - `plugins/mail/test/sync-engine.test.ts:69–446` 的「IMAP bounds initial history, recovers at the next plan slot and retains exact notice targets」在 289–370 行覆盖远端已删 UID、低于水位的恢复、超预算正文下载占位、离线重抓失败、重连重复请求及 UIDVALIDITY 改变。200 条窗口补回 UID 150 的 3 MiB 正文，只有新 UID 201 触发一次通知。另跑 messages-engine 全文件。使用测试 IMAP 和 SMTP 服务，无真实邮件发送。

### N1　目录版本写前核对（K12）

`capabilities.list` 的展示缓存保持独立。目录预览、`gateway.policy.update` 入口和 `setMany` 提交前均用实时 `toJsonSchema` 分别导出输入与输出并计算目录指纹。`packages/kernel/test/kernel-exposure.test.ts:582` 先访问展示列表，再用 `z.globalRegistry.add` 对同一对象改元数据，测试预览后变化、落盘前再次变化、替换能力定义三次旧版本拒绝。版本未被拒写推进，重新预览后写成功并回读 selected 为 true。

### N2　展示缓存测试顺序（K12）

`packages/kernel/test/display-cache.test.ts` 同长度、同 mtime 原子替换后先直接调用 list。初次与批内复用读一次，外改后先读列表变为两次，再次复用仍为两次。独立再次替换后才调用 selection，读数为三次，最后核对正常写入结果。

## 提交文件

```text
apps/engine/src/boot-vault.ts
apps/engine/test/storage-recovery-matrix.test.ts
packages/kernel/src/capabilities/define.ts
packages/kernel/src/capabilities/health.ts
packages/kernel/src/capabilities/system.ts
packages/kernel/src/capabilities/vault.ts
packages/kernel/src/dispatcher.ts
packages/kernel/src/knowledge-access.ts
packages/kernel/test/display-cache.test.ts
packages/kernel/test/kernel-exposure.test.ts
packages/kernel/test/search-restricted.test.ts
packages/kernel/test/storage-recovery-matrix.test.ts
packages/vault/src/index/search-corpus.ts
packages/vault/src/index/search.ts
packages/vault/src/index/vault-index.ts
packages/vault/src/operations.ts
packages/vault/src/semantic/repository.ts
packages/vault/test/storage-recovery-matrix.test.ts
plugins/automations/src/engine/plan-journal.ts
plugins/automations/src/engine/plan-scheduler.ts
plugins/automations/test/storage-recovery-matrix.test.ts
plugins/tasks/src/engine/task-deletion.ts
plugins/tasks/test/persistence-http.test.ts
plugins/tasks/test/service.test.ts
```

## 验证环境与命令

Windows 11 Pro x64 10.0.26300，Node 24.21.0，pnpm 12.10.1，Vitest 3.2.7。按 Lead 的 topic.md 将程序目录的 bin 前置，TEMP 和 TMP 指向 D 盘。下列各行参数分别代入同一命令执行，每个进程只给一个测试文件。每次先检查物理内存、C/D 卷和占用情况，经共享验证锁串行运行。时间为本地 Vitest Start at。表中结果取本轮工作区实施中的最终完整文件运行或明确指定的选择范围，相关末次修正后又复跑受影响文件。没有在提交后重复整批，也未重复累计复验。

```powershell
$prog = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program'
$env:PATH = "$prog\bin;$env:PATH"
$env:TEMP = $env:TMP = 'D:\Document\code\huhu\temp\win-tmp'
node "$prog/with-verify-slot.mjs" -- pnpm --config.verify-deps-before-run=false exec vitest run <下表单行参数>
```

| 文件与参数 | 开始 | 通过 | 其他 |
| --- | --- | ---: | --- |
| `plugins/tasks/test/persistence-http.test.ts -t [批排][量序] --testTimeout=60000 --hookTimeout=30000` | 10:20:45 | 4 | 64 未选中 |
| `plugins/tasks/test/service.test.ts --testTimeout=30000` | 10:00:45 | 69 | 0 |
| `packages/vault/test/operations.test.ts --testTimeout=30000` | 10:01:42 | 98 | 0 |
| `packages/vault/test/repository.test.ts` | 10:02:55 | 21 | 1 平台跳过 |
| `packages/vault/test/watcher.test.ts --testTimeout=30000` | 10:03:04 | 16 | 3 平台跳过 |
| `packages/kernel/test/search-restricted.test.ts --testTimeout=30000` | 10:24:25 | 9 | 0 |
| `packages/kernel/test/display-cache.test.ts` | 10:03:30 | 4 | 0 |
| `packages/kernel/test/kernel-exposure.test.ts --testTimeout=30000` | 10:17:52 | 104 | 0 |
| `packages/kernel/test/knowledge-access.test.ts` | 10:20:37 | 6 | 0 |
| `packages/kernel/test/dispatcher.test.ts --testTimeout=30000` | 10:16:20 | 35 | 0 |
| `packages/vault/test/search-restricted.test.ts` | 10:23:56 | 11 | 0 |
| `packages/vault/test/search.test.ts` | 10:23:39 | 8 | 0 |
| `packages/vault/test/vault-index.test.ts --testTimeout=30000` | 10:24:09 | 28 | 1 平台跳过 |
| `plugins/automations/test/storage-recovery-matrix.test.ts --testTimeout=30000` | 10:19:51 | 12 | 0 |
| `plugins/automations/test/plan-journal-recovery.test.ts --testTimeout=30000` | 10:07:52 | 22 | 0 |
| `plugins/automations/test/registry-plan-store.test.ts --testTimeout=30000` | 10:08:55 | 13 | 0 |
| `plugins/mail/test/messages-engine.test.ts --testTimeout=30000` | 10:09:22 | 5 | 0 |
| `plugins/mail/test/outbox-engine.test.ts --testTimeout=30000` | 10:09:56 | 21 | 0 |
| `plugins/mail/test/sync-engine.test.ts --testTimeout=30000` | 10:11:50 | 2 | 0 |
| `packages/vault/test/storage-recovery-matrix.test.ts --testTimeout=30000` | 10:23:24 | 17 | 0 |
| `packages/kernel/test/storage-recovery-matrix.test.ts --testTimeout=30000` | 10:14:18 | 9 | 0 |
| `apps/engine/test/storage-recovery-matrix.test.ts --testTimeout=30000` | 10:14:26 | 14 | 0 |
| `plugins/ledger/test/import-engine.test.ts --testTimeout=30000` | 10:13:21 | 4 | 0 |
| `plugins/notes/test/knowledge-forget.engine.test.ts --testTimeout=60000 --hookTimeout=30000` | 10:21:36 | 4 | 0 |

- HTTP 文件先分别以 `-t 批量`、`-t 排序` 运行，最终合并筛选的四个用例为「批量能力严格校验逐项版本，复制意图跨重启重放且只读禁止写入」「HTTP 批量重排支持完整读集和一次发布，拒绝过期邻项及已退役的批量布尔确认」「排序首步落盘但未提交时，最终准入仍按当前前置状态拦截发送」「排序未提交时，撤销另一任务的 MCP 授权立即关闭原凭据」。其余 64 条未选中。
- `packages/kernel/test/kernel-exposure.test.ts` 另有 `-t 目录预览后 --testTimeout=30000` 和 `-t 磁盘锁忙时 --testTimeout=30000` 各 1 条通过。表中按 104 条完整文件运行计一次。
- 格式化与复查都使用上方相同的验证锁、pnpm 及参数。将表列 24 个提交文件作为 `$files` 传给 `exec oxfmt $files` 与 `exec oxfmt --check $files`，遵守 120 列配置。结果为 All matched files use the correct format。工作区、暂存区与提交差异分别通过 `git diff --check`、`git diff --cached --check`、`git diff HEAD^ HEAD --check`。现有 Vitest workspace 弃用提示与共享启动器的 DEP0190 提示不影响退出状态。

## 首次失败、修正与未覆盖范围

| 首次失败 | 处理依据与复验 |
| --- | --- |
| persistence-http 选排序的两条都没有到达等待点 | 原夹具拦截 withCommit，真实排序已经通过 withOperation 写入。改挂真实 scope.write 之后，保留等待与准入断言。排序 2 条及最终筛出的 4 条均通过。 |
| kernel-exposure 新增目录预览测试首次解析失败 | 没有显式选择时 selected 实际为 null。按真实契约接收 nullable，写后仍严格检查 true。单条及完整文件均通过。 |
| kernel 回执矩阵首次 3 失败、6 通过 | 接入真实 ledger 后两个只读入口仍受理，已有回执场景返回 INTERNAL。把只读拒绝提前至 claim 前。9 条复验通过，另有 Dispatcher 35 条通过。 |
| engine 账本矩阵首次 7 失败、7 通过 | 首账户读取为 -75，预期 -10275。夹具开户日期晚于还款，期初余额覆盖了早期扣款。固定 1 月 1 日开户，4 月 10 日确认，次日回读，保留原金额断言。14 条复验通过。 |

- 最终无失败或仍在执行的本轮验证。平台跳过共 5 条。repository 有 1 条要求区分大小写的目录占位场景。watcher 有 2 条仅 Linux 的目录补订阅与完整目录移入，另有 1 条 Windows 跳过的自写回声。vault-index 有 1 条缺少创建文件符号链接权限。部分测试还包含按平台进入的分支，Windows 通过不能代表其他平台。
- 未选中范围仅见上述 HTTP 64 条。按派单未运行全量单测、全仓类型检查、全仓 lint、knip、构建、打包、安装包验证、Playwright E2E、视觉取证或性能基准。未打开桌面、浏览器或独立开发服务器。无双侧性能数据，不作提速结论。
- 本轮复用既有 E2E 供 Lead 整合后串行核对。建议选 `tests/e2e/knowledge/local-search.spec.ts` 的「W09 连续查知识时单页更新生效且撤权阻断旧结果」、`tests/e2e/workflows/tasks-ux06.spec.ts` 的「UX06 任务分类悬停、归属与日期就地操作、千条任务内查找依赖」、`tests/e2e/workflows/gateway-availability.spec.ts` 的「切换后的知识工具按开放名单登记，网关与插件授权均无向量工具」。另复核任务跨分类与永久删除确认、索引清理重试、真实只读介质和进程强制中断。整合后由 Lead 做类型与产物检查、跨平台补跑。
- 建议独立复审优先核对在途非命中行授权变化、已删除投影与重建取消、单槽坏计划和只读回执。E2 按 A01 同平台同一万篇 L3 语料、相同窗口及成功条件双侧复测，区分冷开、后台同步、热查询，记录不同可见比例及主体交替时的 p95、RSS、成功、失败与超时。重点观察整组复核的开销和事务结束后首次语义读盘。

## 资源与交接

- 入表各次验证的启动检查值中，可用物理内存最低 34.29 GiB，C 盘可用最低 42.60 GiB，D 盘可用最低约 247.59 GiB。末段复查用 Git 自带 df.exe 执行 `-h`、`-i`，C 盘 43 GiB 可用、使用率 83%，D 盘 248 GiB 可用、使用率 74%。两个 NTFS 卷均未提供 inode 数据。
- 已复核 `git worktree list --porcelain` 和 `hc ls --all`，主检出、集成、wt-slot-1、wt-slot-2 共 4 个工作树。保留 Lead 分配的 wt-slot-1 供集成。未新开检出或 Agent 会话。未发现本检出残留的验证进程。已有忽略依赖目录与共享缓存保留。
- 自动审批拒绝了对下面两处已核对测试目录的 PowerShell 递归清理，返回 `blocked by policy`，没有进一步原因。未绕过限制，复核目录仍在。两项共 46 个文件，596,033 字节，均在 Git 工作树外。
  - `D:\Document\code\huhu\temp\win-tmp\huhu-mail-sync-fOBLFw` 为测试 IMAP 夹具，45 个文件，595,322 字节。
  - `D:\Document\code\huhu\temp\win-tmp\huhu-readonly-9dadf9a50d17` 为首次失败的 fixture.write 只读测试回执，1 个文件，711 字节。
- 共享 TEMP 本轮时段另见 9 个无文件的 `huhu-readonly-*` 临时目录，无法仅按时间确认归属，保留未动。第一轮遗留的说明和清单见 report01.md，本轮未处理其他会话或前轮临时文件。
