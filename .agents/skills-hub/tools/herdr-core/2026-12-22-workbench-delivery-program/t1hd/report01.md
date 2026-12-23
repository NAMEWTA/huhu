# A12 第三轮独立 Diff 审查

**REQUEST_CHANGES，暂缓合并。** 规格轴和项目规范轴均未通过。二轮列出的五个具体反例均已有针对性修复。受控任务撤权、搜索交付与重放、入库路径、任务完成确认及删除恢复仍有可达缺口。以下反例来自固定源码的控制流推演，本轮没有运行测试或注入故障。

## 审查范围

- 2026-12-23，Windows，终端 `t1hd` 与 manifest 中的 `task01.md active` 一致。核对了 topic、根 AGENTS 和 dev-review。主检出在 main，有其他会话的编排文件及回执改动，未计入审查。指定检出 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1` 在 `feat/a12-restricted-search-and-read-models`，前后均干净。
- 两轴共用基线 `a4a190e3ea43e696263e3464df6e663187f1db19` → `c2bd9a9a1` → `da184713ca6325f52ef6516c17bd8b3bb3e24ecc` → `edd5c0005a8d228d578a8f0e3ef6fc1511e58ad6`，逐级单亲。目标树 `41e8aed3d4be62fb2a3f9bbd10dc19fe389a854d`。整票 42 文件 +4467/−586，第三轮 20 文件 +1993/−526。行号指目标提交。
- 依据 Change A 的 `tasks/12-restricted-search-bm25-and-read-models.md`、`spec.md` 第一、三节、`performance-engineering.md` §3–4、`breakthrough.md`，以及 [实施派单](../t1gw/task03.md)、[二轮复审](../t1gy/report02.md)、[顾问意见](../t1h0/report01.md)。先核对实现、调用链和断言，后读 [第三轮实施回执](../t1gw/report03.md) 及日志。按派单由同一审查者分轴核对，未派发。
- 下文 K、V、T 分别指 `packages/kernel/src`、`packages/vault/src`、`plugins/tasks/src/engine`。问题按最终行为判定，另注明来自整票、第三轮或原流程。

## 规格轴 · 不可合

### S1 · Blocker · 任务 MCP 撤权和最终派遣仍信任监听缓存

整票引入的回归。基线仓储每次扫描。现有 `apps/engine/src/boot-vault.ts:64–69,100–116` 启用监听复用，V/`semantic/repository.ts:123–138,200–211` 在没有事务、检查或失效事件时直接返回旧模型。V/`watch/watcher.ts:189–195,304–305` 默认合批 250 ms。外部改文没有本进程的写成通知。

- T/`index.ts:815–817,890–892,1296` 接入同一服务。T/`dispatch.ts:300–324` 的 `currentMcpAuthorization` 调用 T/`service.ts:364–368` 的普通读，T/`task-dependencies.ts:78–80` 默认 read。以 `plugins/tasks/test/persistence-http.test.ts:1434–1485` 的活动凭据为例，在无排序事务时先查一次凭据，再直接从合法任务文件清除 `mcpAuthorization`，在监听批次前同步复查。派遣记录和旧 DTO 仍相符，旧凭据通过。现有测试通过服务撤权，且特意保持事务在途，两者都会绕开本反例。
- 真实入口为 `apps/engine/src/builtin-engine-registry.ts:351–369`、K/`server/task-mcp.ts:47–65,88–96`、K/`server/http-app.ts:94–99`、K/`server/mcp-http.ts:84–87,178–193`。入口与返回前都调用 active，也可能两次读到相同旧值。T/`dispatch.ts:1835–1841,2076–2106,2109–2127,2150–2169` 最终发送检查也走普通读，外部完成任务或更改输入时同样存在窗口。
- **修复与验收**　给授权、执行准入及最终发送提供基于 `snapshotForWrite()` 的实时 DTO，实体与依赖取自同一份核盘结果，读错或冲突拒绝。补无事务、无手动失效、无等待的撤权及最终发送用例，断言旧凭据立即失效、未发送、普通列表仍可热读。

### S2 · Blocker · 带步骤名的委派搜索重放缺少排名证明

原持久步骤路径仍绕过本轮 B3。K/`permissions.ts:41,53–59,70–79` 允许显式授予 `vault.read`。K/`plugins/command-descriptors.ts:86–98`、`plugins/host-script.ts:39–53`、`plugins/external.ts:975–983` 支持写命令声明搜索依赖并传步骤名。直接给普通 `vault.search` 带 intentKey 会被拒绝，不能用它复现本问题。

在同一已授权写命令中，对相同参数、相同步骤名先后调用两次搜索。第一次后使一篇非命中或 limit 外文档失权，命中行仍获准，保持命令和搜索工具开放。K/`dispatcher.ts:631–652` 只有无步骤名的读取直接执行。第二次新建 delegated，`durable` 在 370–387 行命中原回执，跳过 execute。K/`knowledge-access.ts:131–183` 对这种查询没有整组语料绑定，`verifySearch` 仅在执行时由 K/`dispatcher.ts:923–929` 注册。第 652 行虽重新投影，实际只检查现存 hits，见 K/`knowledge-access.ts:548–589,607–633`。旧分数可再次交付。若原命中路径已换为获准的新正文，也没有入库摘要比较。K/`operation-receipts.ts:111–142` 保存的是原输出。

**修复与验收**　排名读取有步骤名时也要有当前整页证明。可在不重放任何写步骤的前提下重新执行只读搜索，或缺少证明时拒绝交付旧页。沿用 `apps/engine/test/external-plugins.test.ts:1193–1237` 的真实命令与授权，补同一步骤串行及并发复用、非命中撤权和同路径换文，比较当前纯可见库或断言整页拒绝。保留原写入意图及副作用次数。

### S3 · Blocker · 工具关闭与知识授权变化没有共同覆盖交付时点

整票 K12 遗漏。K/`dispatcher.ts:670–688,850–866,931–960` 在执行前检查工具选择。评分后的 965–995 行及最外层 194–215、243–253 行复核知识权限，未再检查工具选择。K/`knowledge-access.ts:223–266` 的 stamp 覆盖知识范围、授权和代次，`apps/engine/src/boot-gateway.ts:40–43` 只传入知识范围。单独关闭搜索工具可以不改变这些值。K/`server/capability-http.ts:138–150` 另查会话撤销，不能代替工具选择。

用 `packages/kernel/test/search-restricted-fixture.ts:115–120,145–169`，在 `search-restricted.test.ts:39–79` 已有评分微任务中只把 `config.exposed` 改为 false，保留有效主体、文件和知识规则。当前 CLI 请求仍能得到成功页，下一次才拒绝。测试 100–126 行只切换两次调用之间的选择。这条路径与撤销会话、撤销知识 grant 分开判定。

**修复与验收**　对读结果在最终交付前再次核对原调用方、原能力定义、插件状态、工具选择及委派链。CLI 和 MCP 分别验证只关工具时在途旧页不可见、审计记录拒绝，重新开放后新请求可用。不得把已产生副作用的写入改报为未受理。

### S4 · Blocker · 入库前后核对只覆盖末级文件，未约束祖先目录

整票新增持久副本扩大了原索引读取的影响。V/`watch/snapshot.ts:70–99` 枚举时跳过目录链接，但 V/`index/vault-index.ts:258–264,310–329,418–423,524–546,566–584` 随后按逻辑路径重新访问。若快照后、该行第一次 stat 前，父目录已被指向库外同名普通文件的目录链接替代，末级 lstat、打开句柄及读后 lstat 可以始终指向同一文件。第 30–49 行的 NOFOLLOW 与身份比较不检查祖先。自写刷新逐层列名字也会跟随目录链接。V/`index/search.ts:124–131` 和 `index/search-corpus.ts:194–213` 可将库外词项写入本库。查询时 K/`knowledge-access.ts:319–325` 会排除越界实际路径，不能撤销已经发生的读取与持久化。这里没有推断受限 CLI 能直接得到该行。

**修复与验收**　复用 V/`paths.ts:70–88` 和现有无链接路径检查，在采集前后核对实际路径属于本库并对应原逻辑位置。对首建让出、增量和刷新补父目录替换场景，分开断言无越界正文读取、无内存标题或词项、独立 SQL 无该行、恢复后可重建。现有 `packages/vault/test/storage-recovery-matrix.test.ts:190–208` 验证的是文件写入，`vault-index.test.ts:386–420,714–744` 验证末级链接和读中换文件。

### S5 · Major · 完成任务可能绕过提前完成确认，批量无变化也可能使用旧图

整票读模型回归。T/`index.ts:1443,1449,1619–1621` 对应真实能力。把已完成的前置 A 和仍开放的后续 B 预热至 B 可做，随后直接在磁盘合法重开 A，B 的版本不变。在监听通知前完成 B，T/`service.ts:615–629` 先用旧实体和图检查等待原因，后续仓储 patch 虽核盘却只比较 B 版本。T/`task-batch.ts:117–125,135–160` 的批量确认也先读旧图，发布时的图版本刻意不含完成状态，见 T/`task-dependencies.ts:81–88`。于是可能未确认就完成。另在已有 A→B 时外部移除该边，再以旧版本请求相同串联，`task-batch.ts:76,276–305` 可因零步骤跳过最终核对。

**修复与验收**　单项和批量的首次判断使用写快照，包含 no-op。提交前按最新读集复核等待原因及已确认身份，保持单纯状态变化不改图版本。把 `plugins/tasks/test/service.test.ts:957–989` 的服务内重开改成另加外部写变体，断言整组拒绝、B 字节不变、无成功事件，另补批量空步骤冲突。

### S6 · Major · 混合删除恢复可能把部分清边证明当成整批证明

第三轮修改了确认集合，持久记录仍未绑定实际集合。T/`task-deletion.ts:289–291,462–503,523–555`，T/`task-recovery.ts:74–98`。可组合 `plugins/tasks/test/service.test.ts:1963–2032,2060–2086,2109–2151` 的三个注入点。

1. B 同时依赖 A 和 C。批删 A、C，在两条 removed 都已写入后、生成清边计划前让 A 以两份同 ID 文件重现。
2. 第 481–490 行只在内存把 A 改为 uncertain，仅清 C，B 仍引用 A。第 523 行事务正式提交后、551 行保存记录前丢失回执。此时磁盘删除记录仍有两条 removed，保留证明仅覆盖清 C 的操作。
3. 重启前移走两个副本。按原 operationId 恢复，第 270 行先消费证明，第 475–489 行重新计算缺失得到 A、C，因已有 proof 跳过生成步骤，第 550–554 行把两项均记为 cleaned、释放证明并发布删除。实际 B 仍引用 A，见 `plugins/tasks/src/shared/dependency-index.ts:17–27`。只查看可见边会漏掉残留 ID。

**修复与验收**　提交清边前持久保存被排除项及本次确认范围，跨 await 后重新核对，恢复只消费证明对应的集合。其余项留待原记录核实。验证 B 原始字节、前置 ID、恢复冻结、模板退休标记和回收次数。单项丢回执用例无法证明混合批次。

### S7 · Major · 分类清理仍可忽略晚到的同 ID 冲突

T/`task-deletion.ts:54–76,550–565,580–597`。清边成功后，在分类事务的 beforeCommit 或 beforePublish 中让原分类任务的两份同 ID 文件重现。核盘能得到两个 ID_CONFLICT，但 V/`semantic/repository.ts:160–176` 将其排除出实体表，preview 仅统计实体。树版本不变、taskCount 仍为零，分类可以被移除，幸存文件的分类引用悬空。此时不要求撤销早已提交的边。

**修复与验收**　分类删除前用同一严格快照复核原项路径、声明 ID 和诊断，冲突时保留分类，在原记录标明待核实。补分类发布前双副本和无关 ID 对照，核对分类树字节、待核实状态、事件和重开结果。

### S8 · Major · 已完成首建后的持久失败可在健康页显示正常

V/`index/search-corpus.ts:68–78,94–138,214–217` 区分 ioFailure 与待清义务，V/`index/vault-index.ts:116–134,243–293` 仅在首次发布且未持久化时补全清。已成功建库后持有第二连接的 IMMEDIATE 写锁，改一篇正文再显式重建，begin 失败，内存重建仍可返回 true。此时无撤回、无手动清除失败、无待删项，磁盘仍是旧词，searchCacheFailure 有值，searchCleanupPending 为假。K/`capabilities/health.ts:100–109` 只看待清与建立中，仍返回 ok。后续其他批次成功还会清掉 ioFailure。退役异常用例 `packages/vault/test/storage-recovery-matrix.test.ts:741–767` 也仅证明内部 getter 可读。

**修复与验收**　允许内存降级，向健康页报告脱敏的持久未追平状态，按失败范围重试成功后再解除。补第二次重建锁忙、无关路径刷新、解锁后完整重建的健康回读与 SQL 对照。此项是故障可见性问题，没有证据表明磁盘旧词直接获得查询权，也不等同于下文已修复的强制清理误报。

## 原问题逐项裁定

| 项目 | 固定提交的核对结果 |
| --- | --- |
| B1 | 单文件改依赖、直接新建及预留 ID 原反例关闭。T/`service.ts:382–408,425–465,477–501` 首次与授权后分别核盘，V/`semantic/repository.ts:219–242` 每次直写回调均进入严格模式，V/`operations.ts:294–300,365–372,811–814` 隔离事务及回滚。用例见 `plugins/tasks/test/service.test.ts:1844–1906,2034–2058`、`persistence-http.test.ts:4735`、`packages/vault/test/repository.test.ts:360–397`。重试用例手动重复调用回调，没有制造 Windows EPERM。其他消费者见 S1、S5。 |
| B2 | 二轮 null → 持锁失败 → 重连误报、换集合遗漏、取消回滚原例关闭。V/`index/search-corpus.ts:145–191` 先回滚候选事务，独立提交并查询残留，失败保留全清或路径并集。V/`index/vault-index.ts:140–161,467–521` 分离请求、屏蔽、恢复和本批确认。Vault 矩阵 524–740、769–834 覆盖空集、不同集合、确认失败、恢复读取失败、取消和重开。Notes 的 `knowledge/forget.ts:527–544,581–595` 按失败集写状态，`plugins/notes/test/knowledge-forget.engine.test.ts:421–486` 以原 cleanupId 重试并查旧词消失、其他条目及批注保留。普通持久降级见 S8。 |
| 手动清除回归 | 后端原例关闭。V/`index/vault-index.ts:189–202` 仅重建忙返回 false，关闭报 ENGINE_CLOSING，磁盘未确认抛可重试 WRITE_PARTIAL，成功才换搜索对象。K/`capabilities/vault.ts:134–140,458–503` 校验只读和管理版本，成功才推进 G。`packages/kernel/test/kernel-exposure.test.ts:329–411` 核对锁忙前后 G、Symbol、完整查询、独立 SQL、健康、旧 G 冲突及重建。提交后确认失败时磁盘可能已空，不承诺原行仍在。 |
| B3 | 普通直调的旧行借新授权原例关闭。V/`index/vault-index.ts:30–52,600–629` 绑定原字节，K/`knowledge-access.ts:294–329,440–471` 在动态授权前后比对真实身份，Notes `knowledge/access.ts:124–134`、`document-policy.ts:76–92` 传本次同路径摘要。K/`capabilities/vault.ts:387–415` 扫描全部行并记录拒绝项，前后复核代次及身份。V/`index/search.ts:183–240` 先选可见语料再 MATCH，无全局 Top-K 后过滤。Kernel 检索用例 39–98、240–413 含非命中、截断外、kind 外、同内容在途替换、动态摘要和失败前零 BM25 prepare。另见 S2–S4。 |
| M1 | 普通回收时两个自定义文件同 ID、模板占用、清边前及事务中重现的原例关闭。T/`task-deletion.ts:309–337,384–430,515–535`，`plugins/tasks/test/service.test.ts:1907–2175` 检查声明 ID、原路径、原号恢复、单项证明及回滚。组合和后续分类阶段见 S6、S7。 |
| M2、M3、M4、N1、N2 | 未见第三轮推翻二轮限定结论。计划逐行隔离、DELETE、索引和 pendingOccurrences 逻辑本轮未动。V/`index/search.ts:124–152,202–216,240` 复用原行号，Vault 矩阵 392–424 复核同分。四份 storage-recovery-matrix 仍有五类七档入口。K/`capabilities/system.ts:134–171,588–594` 与 `plugin-preferences.ts:34–55,92–116` 仍分开展示和真实选择。M4 只认可用例映射，故障模拟与真实平台验收分列。 |

## 项目规范轴 · 不可合

按根 `AGENTS.md`「按行为验收改动」及「直接替换旧实现，保留现有能力」独立核对，计两类明确偏差。

1. **Blocker，权限与实际调用方未同步**。S1 的任务凭据、S2 的命名步骤重放、S3 的工具关闭分别跨越实体缓存、持久回执和能力开放。只读模型命中、原意图命中和知识范围不变都不能替代当次授权。S4 的持久采集还须在写入派生库前证明文件归属。按各项建议补真实消费者断言。
2. **Major，写入和恢复结果不能由原件回读证实**。S5 的等待确认、S6 的部分提交证明和 S7 的分类清理均影响保留能力。S8 的内部错误与健康状态不一致。保持原业务 ID，不能换键重发，也不能仅凭列表没有实体或内存重建成功确认完成。

第三轮 20 个文件均在 task03 许可范围。与本次看到的 A13 `e230068aa` 相对共同基线的改动路径无重叠。未见新增兼容入口、迁移、双写、依赖、计划库 WAL、外发或削弱业务断言。Notes 四项超时改用已有 Windows 等待策略，不能据此判断性能。后续涉及 Dispatcher、TaskDispatch、TaskBatch、health 或跨插件测试的修改需由 Lead 协调范围，本审查未改产品。

## 证据分级和复验

- **本轮只读**　执行 `git status --short --branch`、`git worktree list --porcelain`、`git rev-parse`、`git merge-base`、`git log`、`git diff --stat`、`git show`、`rg`，两个比较范围的 `git diff --check` 均无输出。未运行单测、类型、构建、E2E、故障探针、截图或性能任务，本轮没有实跑通过、失败、跳过或在途验证。仅原子发布本报告。
- **实施者证据**　逐份核读主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A12-r3/` 的末次日志 08、23–25、27–29、31、34–38、40。Windows 分文件 `pnpm exec vitest run <文件>` 合计 473 通过、0 失败、2 平台跳过，HTTP 筛选 7 项另 62 未选中。首败包括 01–04 任务、09–10 清理、12/16/17 搜索、26 退役、30 只读、33 恢复，32/39 为 Notes 超时，40 最后通过。各次覆盖过程中的工作区，未在提交后统一重跑。未把日志计为本轮独立执行。
- **仅理论或未证实**　V/`index/vault-index.ts:608–619` 的静态免读依赖设备号、文件号、出生时间及亚毫秒 ctime 等字段。亚毫秒余数不证明所有卷都具有单调变更序列。尚无真实卷完整身份碰撞的证据，不能据此宣称已泄露。动态路径有摘要或核读，静态弱身份另测。读完最后一项后独立编辑器再写，不等同于上述读取前已经发生的外改。无声明且无 ID 后缀的损坏文件无法归属，未视为特定任务仍在的证据。
- **工作台待实跑**　按 zh-modern-web-guidance 用本地 CLI 完成 `search "confirm modal dialog"` 及 `retrieve dialog,accessibility,html`。静态核对 `packages/workbench/src/engine-client/client.ts:140–164,200–214,242–250`、`settings/StoragePage.tsx:148–165,325–357` 和 `packages/ui/src/components/Dialog.tsx:350–356`。业务失败走异常，原弹窗保留 alert，finally 解忙。Lead 应在 `tests/e2e/shell.spec.ts:2461`「设置：数据与存储」另补持锁失败、原框解锁重试、重建竞争、取消还焦及窄屏键盘路径，Web 和隔离桌面分别记录。
- **其余待实跑**　优先补 S1–S8 反例，复验 Linux/macOS 大小写、符号链接和 Windows 目录联接、实际句柄占用及崩溃重启。L3 由 Lead 在 A01 与同一整合候选按 10,000 篇、498 条审计种子、limit 5、预热一次、采样五次复测五档与 current-bytes。记录成功、失败、超时、p95、RSS、正文读取量，分开主库、分区、真实 Notes 授权读取。未取得同条件数据，不判定提速或达标。

**汇总**　规格轴 8 项，最高 Blocker。规范轴 2 类，最高 Blocker。建议返修后按同一提交复审。
