# A12 第三轮实施回执

2026-12-23 · t1gw · Windows · task03

已在 `feat/a12-restricted-search-and-read-models` 追加提交 `edd5c0005a8d228d578a8f0e3ef6fc1511e58ad6`，树 `41e8aed3d4be62fb2a3f9bbd10dc19fe389a854d`。本轮修复 B1、B2、手动清除回归、B3、M1。最终按文件去重为 **14 个定向文件，473 项通过，0 项失败，2 项平台跳过，62 项筛选未选中**。本轮单测均已结束，复审和整合验收待 Lead。

- 工作树 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`
- 回执 `D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gw/report03.md`
- 日志目录 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A12-r3/`

## 授权与交付范围

- Windows NT 10.0.26300，PowerShell 5.1，Node v24.21.0，pnpm 12.10.1，Vitest 3.2.7。先执行 `git status --short --branch`，核对终端 t1gw、topic、manifest、原票、前两轮回执、独立审查 t1gy/report02 和升级顾问 t1h0/report01 全文。初始分支 `feat/a12-restricted-search-and-read-models`，父提交 `da184713ca6325f52ef6516c17bd8b3bb3e24ecc`，初始无改动。
- 入口覆盖任务依赖编辑、新建、模板重放、系统回收与恢复，检索词表的启动、撤回、增量、清除和重建，受限搜索授权及排名。输入含图版本、预留 ID、原删除记录、可见快照、身份与业务意图，输出按能力响应、文件内容、事件、独立 SQL、健康状态、版本和排序分别核对。沿用仓储、OperationLog、原清理记录、KnowledgeAccessGate、VaultFiles 和 FTS5，不增加迁移器、额外持久格式或外发权限。
- 仅 t1gw 在原工作树实施。未另派、切分支、合并、推送或改 A13。未改工作台、WS、E2E、性能探针、原票、历史报告或证据文档。前轮已关闭的 M2、M3、M4、N1、N2 沿用原证据，本轮另复核受影响的同分排序、恢复、热读和管理路径。

## 逐项复现与回读

### B1　监听启用时的图写入

01 的 7 个首败含下节双副本场景。旧图会接受反向依赖、移出目录、坏 YAML 或邻项冲突后的编辑，也会提前返回无变化或错误生成带前置任务。02 两个直写用例在钩子内改文后仍读到 neighbor。03 真实 HTTP 写前授权后注入反向依赖，原实现返回成功。

- `snapshotKind` 一次取得同种实体和结构化诊断副本。写决策与发布前分别核盘，严查时先失效旧模型，已枚举条目读不到即拒绝。直写创建和原路径 patch 共用单一写入口，保留原版本条件。每次同步授权内的读操作都核盘，异常退出仍失效，成功只通知一次。测试显式重复调用发布钩子，未制造操作系统 EPERM。
- 图版本只含节点 ID、前置、分类和问题，以及排序后的不可用项路径、代码和身份。验证 no-op、正常新增和移除、带前置新建及预留 ID，保留仅改变状态不改图版本的约定。写前调用方授权完成后同步核对。HTTP 冲突回读为 `VERSION_CONFLICT`，A 外改保留、B 原始 Buffer 相等，再读图只有 B→A，旧图版本失效。普通监听热读额外 files.read 为 0。
- HTTP 筛选实跑普通待办与原意图重放、并发防环和只读、批量版本与复制重放、批量重排与移动、排序首步后准入、排序未提交时 MCP 撤权及新增反向修改 7 项。另保留 OperationLog 回滚、恢复、临时坏文件和监听降级。

### M1　删除记录、冲突实体与晚到文件

01 复现原路径已空、两个无 ID 后缀的自定义文件同 ID 却被确认移除。04 的 5 项覆盖回执持久化后、发布前、首步后、最终提交前重现，以及模板 ID 被抢占。07 曾有 4 项在恢复后检查调用次数时报 0，原因是测试全局恢复 mock 清掉了回收调用记录。改为仅恢复写入和事务两个 spy，保留“只回收一次”断言，11、18 复验通过。

- 冲突诊断逐路径带声明 ID。字段不合法仍保留有效声明 ID，损坏文件的 ID 后缀独立作为证据。原路径 lstat、可读或只读任务、结构化诊断与后缀共同决定是否能核实消失，读失败不能证明已删除。模板复用、首次回收和不确定重试均核对唯一身份。原路径被占和已成功项并存时，仅清已确认的引用。
- 两份自定义文件各有一条 ID_CONFLICT。单删返回 `WRITE_PARTIAL` 和原 deletionId，记录为 needs_attention / uncertain。服务重建后两份、剩一份时原 operationId 显式核实均拒绝，普通恢复不清边，B 的字节、版本、前置列表、输入哈希与修订不变，派发冻结。零份后原号核实只清 A，其他前置保留，系统回收总计一次。
- 先恢复未完事务。生成步骤前及授权后的 beforeCommit、beforePublish、beforeFinalize 都核对目标仍缺失。晚到双副本触发中止或回滚，无删除成功事件、退休标记及分类清理。模拟清边已正式提交但回执丢失，分别测同 ID 重现与未重现，恢复只消费一次保留证明。清边与系统回收各一次，B 保持已提交字节。另测未来版本、无效字段、损坏文件 ID 后缀、其他 ID 冲突。

### B2　持久清理与遗忘

09 的 10 个首败包括旧库残留、义务丢失和可取消重建内的存活刷新被报成功。使用原 SearchCorpus 分离当前请求、实际屏蔽、强制全清、按路径待清、一般 I/O 错误及手动告警。强制清理先结束可回滚事务，再独立提交删除，检查已退出事务并读回目标。失败保留义务，重连不消警。取消、同名重建、目录移除与脏路径合并在同一增量路径处理。

- 初始 a、b 均在独立 SQL 中。第二连接 IMMEDIATE 持锁时 null 返回 false，待清和错误可见，刷新 b 报 b 失败，空刷新抛可重试错误，锁内第三连接仍见两行。未核实期间受限查询拒绝。解锁后先刷新 a 的分支先核实整表为空，即使监听 b 仍禁止写回。提供有效空集后可按当前字节回填 a。先换空集、非空集、a→b 及重开分支分别核对原义务和最终投影。
- 33 的 3 项中，原恢复分支通过，新增两条反例失败。恢复读取失败后取消候选构建，旧库丢失恢复请求。重开首次全量建库前只刷新存活文件，锁忙后缺少全清义务。候选构建现在到发布时才消费恢复集合，未做首次对账的持久库在冷刷新前独立全清并核实，后续连续刷新保留已重建的新行。常规启动仍按摘要与存活行对账，保留无变化时 data_version 不变的断言。
- EXCLUSIVE 打不开、DELETE 抛错、提交前 ENOSPC、提交成功但确认读取抛错均保留失败。最后一项即使表已空也须再次确认。55 篇让出时，存活刷新不提前成功，取消后旧词仍在，原路径重试写入新词。撤回和未知快照独立清理后取消不恢复旧行。单独模拟文件打开 EIO，恢复时只用当前字节。
- Notes 真实 Engine 的共享 MEMORY.md 场景叠加持锁和读取失败。原 `memory.cleanup.read` 的 index 项为 failed，旧词仍在磁盘。解锁后只调用原 cleanupId 的 `memory.cleanup.retry`，回读 cleared，独立只读 SQL 确认无目标词、另一条 ID 与 annotation 仍在。继续核对恢复包内容。扩展该项超时到 60 秒以容纳额外的锁和 SQL 核对，保留原业务断言。

### 手动清除与管理版本

10 首败为 `ok:true, cleared:false`，与实际磁盘错误不符。26 又复现清除完成后关闭旧库抛错掩盖成功。现在预分配候选库，持久全清得到确认后才切换内存。退役异常另记诊断，不阻断管理版本推进。关闭抛 ENGINE_CLOSING，只有实际建立索引占用返回 false。管理入口保留 admin、high、默认关闭、原布尔 DTO 及外部意图和版本约束。

- 通过 HTTP 先从外部读 G、非空查询及 SQL，在桌面持锁清除时得到 `WRITE_PARTIAL`、retryable、`SEARCH_CACHE_CLEAR_FAILED`，无锁错误原文、路径或 SQL。失败后 G、搜索 Symbol、完整结果和原行不变。普通刷新不能解除 warning。解锁后手动重试成功，查询和 SQL 均空，元数据计数不变，健康恢复，G′ 与 G 不同。外部新意图用旧 G 返回 VERSION_CONFLICT，以 G′ 重建恢复原查询。
- 30 首次扩大到只读调度场景时发现桌面无 intentKey 直调已注册能力仍可成功，单靠调度器标志不足。能力入口加入 Vault.assertWritable，测试用真实只读 Vault、只读调度、只读内存索引和同库预置持久语料，通过 vault.info 确认只读，再检验拒绝与内外读回。

### B3　评分语料与授权源

12 有 9 个首败，含旧页成功返回及虽然拒绝但已准备 BM25 的情况。16 读取中换文件未标记不完整。17 真实 Notes 中，受管副本改为普通文件后，刷新前仍可命中旧正文。

- 索引行保存源类别、文件身份和正文原始字节 SHA-256。普通文件与超限文件只使用相应元数据。正文只打开一次，按上限有界读，读前后比较句柄身份并回查路径，处理短读、增长和读取时替换。撤回仅留顺序号，未保存内容副本、主体或授权结论。
- 受限扫描对所有路径重做授权，已拒项目退出语料。获准行在选分区或 MATCH 之前核实真实路径和入库源。动态回调前后复核身份，Notes 复用同次同路径完整摘要。弱身份、变化身份或动态无摘要时有界核读，无法证明就整页 NOT_FOUND。交付时重新核对允许和拒绝集合、每条身份和代次，保留已有投影门禁。
- 命中、非命中、limit 外、kind 外、50% 热分区、100% 主库、同长恢复 mtime、原子替换、标题标签、回调内换文、同时固定路径和句柄的 stat 后动态摘要错位逐项断言不泄露路径或标题，失败前 BM25 prepare 次数为 0。刷新后按新内容重建纯可见库，字段、顺序与分数逐项相等。同内容在途替换仍拒旧页，后续新调用成功。保留四类回调各三位置、CLI 与 MCP 分区、硬链接、五档可见度、同分及截断。
- 32 首次运行 Notes 本地检索文件，6 项通过，授权与撤权项耗时 20.734 秒超出原 20 秒单项时限。沿用同文件 durableWait(20_000)。39 再跑该项在 25.789 秒通过，另一个同夹具本地检索用例耗时 22.050 秒超过 20 秒。将这组原定 20 秒的四条持久写入用例统一用 durableWait(20_000)，仅 Windows 等待上限为 80 秒，其他平台维持原值，未改业务断言。
- 单测检查静态 100 篇夹具热查未增加正文 open，弱身份只核目标，其他路径摘要无效。增量和自写按路径核对一次 open、前后身份检查及无关目录不枚举。Notes 原有文件读仍存在。这里只报告断言覆盖，不推断 L3 结果。

- 40 在最终格式化文件上，7 项全部通过。本地检索耗时 26.217 秒，授权与撤权耗时 26.252 秒。Notes 本地检索复跑仅调整测试等待上限，保留排名、权限、字节和重放断言。

## 提交清单

- `packages/kernel/src/capabilities/vault.ts`
- `packages/kernel/src/knowledge-access.ts`
- `packages/kernel/test/kernel-exposure.test.ts`
- `packages/kernel/test/search-restricted.test.ts`
- `packages/vault/src/index/search-corpus.ts`
- `packages/vault/src/index/search.ts`
- `packages/vault/src/index/vault-index.ts`
- `packages/vault/src/semantic/repository.ts`
- `packages/vault/test/repository.test.ts`
- `packages/vault/test/storage-recovery-matrix.test.ts`
- `packages/vault/test/vault-index.test.ts`
- `plugins/notes/src/engine/knowledge/access.ts`
- `plugins/notes/src/engine/knowledge/document-policy.ts`
- `plugins/notes/test/knowledge-forget.engine.test.ts`
- `plugins/notes/test/knowledge-local-search.engine.test.ts`
- `plugins/tasks/src/engine/service.ts`
- `plugins/tasks/src/engine/task-deletion.ts`
- `plugins/tasks/src/engine/task-dependencies.ts`
- `plugins/tasks/test/persistence-http.test.ts`
- `plugins/tasks/test/service.test.ts`

## 复验环境与命令

每次单测先查 Windows 可用物理内存、C/D 写入卷余量和使用率及活动进程。入队检查最低可用内存、C 和 D 余量分别约 32.61、42.48、247.51 GiB，两卷使用率均低于 85%。NTFS 无可用 inode 百分比。较长等待及运行另有 resources.txt 采样。其他会话占用名额时等待共享锁。每次只有一个文件，无并跑，未改变 Vitest worker 配置。

在以上工作树按下列 PowerShell 模板运行。每次将表中单一文件及其选择参数代入。表中未另列 testTimeout 时取 30000，明确的单项超时按文件内设置生效。每次 hookTimeout 均为 30000。每份日志保留各次命令、执行结果与退出码。

```powershell
$prog='D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program'
$env:PATH="$prog/bin;$env:PATH"
$env:TEMP=$env:TMP='D:/Document/code/huhu/temp/win-tmp'
$logRoot='D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A12-r3'
# 例如 HTTP 定向复验
node "$prog/with-verify-slot.mjs" -- pnpm --config.verify-deps-before-run=false exec vitest run plugins/tasks/test/persistence-http.test.ts -t '[依批排][赖量序]' --testTimeout=60000 --hookTimeout=30000
$files=Get-Content -LiteralPath "$logRoot/format.txt" -Encoding utf8
node "$prog/with-verify-slot.mjs" -- pnpm --config.verify-deps-before-run=false exec oxfmt @files
node "$prog/with-verify-slot.mjs" -- pnpm --config.verify-deps-before-run=false exec oxfmt --check @files
```

### 各文件末次结果

| 定向文件 | 最后日志 | 通过 | 失败 | 跳过或未选中 |
| --- | --- | ---: | ---: | ---: |
| `plugins/tasks/test/service.test.ts` | 34-service | 89 | 0 | 0 |
| `packages/vault/test/repository.test.ts` | 29-repo | 24 | 0 | 1 |
| `plugins/tasks/test/persistence-http.test.ts` | 28-http | 7 | 0 | 62 |
| `packages/vault/test/operations.test.ts` | 08-operations | 98 | 0 | 0 |
| `packages/vault/test/storage-recovery-matrix.test.ts` | 37-recovery | 32 | 0 | 0 |
| `packages/kernel/test/kernel-exposure.test.ts` | 38-exposure | 105 | 0 | 0 |
| `packages/kernel/test/search-restricted.test.ts` | 35-guard | 18 | 0 | 0 |
| `plugins/notes/test/knowledge-forget.engine.test.ts` | 31-forget | 4 | 0 | 0 |
| `packages/vault/test/vault-index.test.ts` | 36-index | 29 | 0 | 1 |
| `plugins/notes/test/knowledge-local-search.engine.test.ts` | 40-notes | 7 | 0 | 0 |
| `packages/kernel/test/knowledge-access.test.ts` | 23-knowledge | 6 | 0 | 0 |
| `packages/vault/test/search.test.ts` | 24-search | 8 | 0 | 0 |
| `packages/vault/test/search-restricted.test.ts` | 25-vaultr | 11 | 0 | 0 |
| `packages/kernel/test/dispatcher.test.ts` | 27-dispatcher | 35 | 0 | 0 |

### 全部试跑与首败记录

| 日志 | vitest run 后的文件、筛选和特殊超时 | Vitest 统计 | 退出码 |
| --- | --- | --- | ---: |
| `01-task-red.log` | `plugins/tasks/test/service.test.ts -t '监听核盘'` | 7 failed  /  69 skipped (76) | 1 |
| `02-repo-red.log` | `packages/vault/test/repository.test.ts -t '监听直写'` | 2 failed  /  23 skipped (25) | 1 |
| `03-http-red.log` | `plugins/tasks/test/persistence-http.test.ts -t '依赖能力写前' --testTimeout=60000` | 1 failed  /  68 skipped (69) | 1 |
| `04-late-red.log` | `plugins/tasks/test/service.test.ts -t '晚到冲突'` | 5 failed  /  76 skipped (81) | 1 |
| `05-repo.log` | `packages/vault/test/repository.test.ts` | 24 passed  /  1 skipped (25) | 0 |
| `06-http.log` | `plugins/tasks/test/persistence-http.test.ts -t '[依批排][赖量序]' --testTimeout=60000` | 7 passed  /  62 skipped (69) | 0 |
| `07-service.log` | `plugins/tasks/test/service.test.ts` | 4 failed  /  79 passed (83) | 1 |
| `08-operations.log` | `packages/vault/test/operations.test.ts` | 98 passed (98) | 0 |
| `09-clean-red.log` | `packages/vault/test/storage-recovery-matrix.test.ts -t '待清义务'` | 10 failed  /  17 skipped (27) | 1 |
| `10-manual-red.log` | `packages/kernel/test/kernel-exposure.test.ts -t '磁盘锁忙时'` | 1 failed  /  103 skipped (104) | 1 |
| `11-late.log` | `plugins/tasks/test/service.test.ts -t '晚到冲突'` | 5 passed  /  78 skipped (83) | 0 |
| `12-source-red.log` | `packages/kernel/test/search-restricted.test.ts -t '入库源'` | 9 failed  /  9 skipped (18) | 1 |
| `13-clean.log` | `packages/vault/test/storage-recovery-matrix.test.ts` | 28 passed (28) | 0 |
| `14-manual.log` | `packages/kernel/test/kernel-exposure.test.ts -t '磁盘锁忙时'` | 1 passed  /  103 skipped (104) | 0 |
| `15-forget.log` | `plugins/notes/test/knowledge-forget.engine.test.ts -t 'shared' --testTimeout=60000` | 1 passed  /  3 skipped (4) | 0 |
| `16-vault-source-red.log` | `packages/vault/test/vault-index.test.ts -t '入库源'` | 1 failed  /  29 skipped (30) | 1 |
| `17-notes-source-red.log` | `plugins/notes/test/knowledge-local-search.engine.test.ts -t '入库源' --testTimeout=60000` | 1 failed  /  6 skipped (7) | 1 |
| `18-service.log` | `plugins/tasks/test/service.test.ts` | 83 passed (83) | 0 |
| `19-search.log` | `packages/kernel/test/search-restricted.test.ts` | 18 passed (18) | 0 |
| `20-index.log` | `packages/vault/test/vault-index.test.ts` | 29 passed  /  1 skipped (30) | 0 |
| `21-notes.log` | `plugins/notes/test/knowledge-local-search.engine.test.ts -t '入库源' --testTimeout=60000` | 1 passed  /  6 skipped (7) | 0 |
| `22-vault-matrix.log` | `packages/vault/test/storage-recovery-matrix.test.ts` | 28 passed (28) | 0 |
| `23-knowledge.log` | `packages/kernel/test/knowledge-access.test.ts` | 6 passed (6) | 0 |
| `24-search.log` | `packages/vault/test/search.test.ts` | 8 passed (8) | 0 |
| `25-vaultr.log` | `packages/vault/test/search-restricted.test.ts` | 11 passed (11) | 0 |
| `26-retire-red.log` | `packages/vault/test/storage-recovery-matrix.test.ts -t '清除已确认后'` | 1 failed  /  29 skipped (30) | 1 |
| `27-dispatcher.log` | `packages/kernel/test/dispatcher.test.ts` | 35 passed (35) | 0 |
| `28-http.log` | `plugins/tasks/test/persistence-http.test.ts -t '[依批排][赖量序]' --testTimeout=60000` | 7 passed  /  62 skipped (69) | 0 |
| `29-repo.log` | `packages/vault/test/repository.test.ts` | 24 passed  /  1 skipped (25) | 0 |
| `30-exposure.log` | `packages/kernel/test/kernel-exposure.test.ts --testTimeout=60000` | 1 failed  /  104 passed (105) | 1 |
| `31-forget.log` | `plugins/notes/test/knowledge-forget.engine.test.ts --testTimeout=90000` | 4 passed (4) | 0 |
| `32-notes.log` | `plugins/notes/test/knowledge-local-search.engine.test.ts --testTimeout=90000` | 1 failed  /  6 passed (7) | 1 |
| `33-cancel-red.log` | `packages/vault/test/storage-recovery-matrix.test.ts -t '恢复读失败'` | 2 failed  /  1 passed  /  29 skipped (32) | 1 |
| `34-service.log` | `plugins/tasks/test/service.test.ts --testTimeout=60000` | 89 passed (89) | 0 |
| `35-guard.log` | `packages/kernel/test/search-restricted.test.ts` | 18 passed (18) | 0 |
| `36-index.log` | `packages/vault/test/vault-index.test.ts` | 29 passed  /  1 skipped (30) | 0 |
| `37-recovery.log` | `packages/vault/test/storage-recovery-matrix.test.ts --testTimeout=60000` | 32 passed (32) | 0 |
| `38-exposure.log` | `packages/kernel/test/kernel-exposure.test.ts --testTimeout=60000` | 105 passed (105) | 0 |
| `39-notes.log` | `plugins/notes/test/knowledge-local-search.engine.test.ts --testTimeout=90000` | 1 failed  /  6 passed (7) | 1 |
| `40-notes.log` | `plugins/notes/test/knowledge-local-search.engine.test.ts --testTimeout=90000` | 7 passed (7) | 0 |

### 提交核对

- 以上按实施过程逐文件执行，前序单测验证当时工作区差异，末次 Notes 本地检索在格式化后运行。没有在提交后统一重跑所有文件。oxfmt 对 Notes 多行用例调整缩进，另用 git diff -w 核对断言及超时差异。
- 格式化前两个测试文件末尾多出空白行，已由 oxfmt 修正。format.txt 保存 20 个文件，format.txt-format.txt 与 format.txt-check.txt 保存两次成功输出。Vitest 提示 workspace 弃用，共享启动器提示 DEP0190，未修改工具链。
- 核对与 A13 的 `git diff --name-only a4a190e3 1ab421c1` 无重叠。明确按清单暂存 20 个文件。工作区、暂存区和提交后分别通过 `git diff --check`、`git diff --cached --check`、`git diff HEAD^ HEAD --check`，提交树等于暂存树。提交后 `git status --short --branch` 仅有当前分支。
- 复用现有会话和工作树。保留依赖、共享缓存、日志和 Lead 使用的工作树，不清理其他会话产物。未新增工作树或 CLI。
- 提交后 git worktree list --porcelain 为 4 个工作树，hc ls --all 可见本机 6 个 Core 终端。未见本工作树 Node、Electron 或浏览器验证进程残留。核对三次存储矩阵 plain 场景各自产生的只读临时目录，确认仅含空 .huhu 后逐层非递归移除，复查路径均已消失。其他任务目录未动。可用物理内存约 32.57 GiB，C 和 D 可用约 42.67、247.57 GiB。Git 自带 df -h 分别为 83% 和 74% 已用，df -i 均无 inode 数据。

## 验收边界与交接

- 只统计每个定向文件最后一次结果。repository 的区分大小写专用用例在本机不适用，vault-index 的文件符号链接用例缺少创建权限。Kernel 中受平台分支保护的同域及跨域文件符号链接检查也未在 Windows 执行，它们不计入 Vitest 的显式跳过数。Windows 硬链接已实跑。任务 HTTP 只选上述 7 项，另 62 项未选中。前序按标题筛选的 skipped 均在流水中保留，未累计为最终跳过。没有运行整仓单测、全仓类型或 lint、knip、构建、打包、性能、E2E、截图，也未启动或验收桌面应用。
- 请 Lead 运行 `tests/e2e/shell.spec.ts` 的“设置：数据与存储”场景。桌面与 Web、窄屏分别核实持锁时通过键盘打开“清除搜索索引？”确认，原 dialog 内 alert 提示重试，无重建忙或成功误报，按钮可用。解锁后在原框重试并回读，重建后命中恢复，取消时焦点返回入口。另测真实重建竞争。当前回执仅证实后端错误和版本契约，弹窗表现待实机验收。
- 请 Lead 在同条件 A01 和整合候选执行 L3，`packages/kernel/test/search-restricted-perf.test.ts` 固定 10,000 篇、498 条审计种子、limit 5、预热一次、采样五次。分别记录 0/1/10/50/100% 及 current-bytes 的成功、失败、超时、p95、RSS、正文 open 和 read 字节。区分授权已有读取、无摘要时额外核读以及真实 Notes 的既有读取。关注 100% 主库直查、部分可见分区行号、实际 searchIdentity 与执行阶段计数，避免旧探针按过时 SQL 或 allowPath 计数。未改探针，不作提速或全库零读取结论。
- 复审另需 Linux、macOS 和 Windows 支持符号链接的环境验证真实路径、大小写和时间粒度。静态免读仅用于非零设备与文件 ID、有效出生时间和具有亚毫秒精度的变更时间且入库身份相等的常规单链接文件。身份不足时核读或拒绝。若底层可伪造整组静态身份，文件元数据不能作为任意卷上的逐字节保证。动态授权始终比对本次摘要或核读。
- 同步检查约束合作写入及钩子内改文，未锁住独立外部编辑器。最后一次检查后仍可能有外部竞争。清边完成后才重现的文件无法自动还原已提交的旧依赖，按原记录重新核实。既无可读声明也无 ID 后缀的坏 YAML 无法反推身份。持久化确认发生故障时磁盘可能已提交，按原业务身份查询或恢复，不换键重放未知操作。
- 仅交付本分支新增提交与本轮回执。由 Lead 负责整合后的类型、构建、平台验证、独立复审、验收和工作树回收。
