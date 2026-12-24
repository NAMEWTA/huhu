# t1hd · A12 第四轮独立复审 · 第一组

**REQUEST_CHANGES，仅限第一组。** S2、S3、S4、S8 原反例均有对应修复和静态断言。另有两处仍需处理，涉及资料库根目录身份变化时的采集归属，以及重建取消后的持久化告警。下文是固定版本的控制流结论，未实跑。S1、S5、S6、S7 和 A12 整票本次均不裁决。

## 固定范围

先查主检出 `git status --short --branch`，main 领先 origin/main 1 个提交，已有编排清单和任务回执改动，未纳入差异。终端 t1hd 与 [manifest](../manifest.tsv) 的 task06.md / active 一致。已核对 [topic](../topic.md)、根 AGENTS、[本单](task06.md)、[第三轮编号](report01.md)、[实施派单](../t1gw/task04.md)、Change A 的 `tasks/12-restricted-search-bm25-and-read-models.md`、`spec.md:14,29,45` 和 `performance-engineering.md:55–63`。按 dev-review 由同一审查者分别核查两轴，未派发。

只读 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1` 的 Git 对象。使用 `git -C <检出> merge-base`、`log --name-only`、`diff --stat`、`diff --numstat`、`diff edd5c0005a8d228d578a8f0e3ef6fc1511e58ad6..44a8670fb2d4326a3b4cc162d7056f34fcb670e8`、固定版本的 `show` 和 `grep`。合并基点等于指定起点，三笔逐级单亲，目标树为 `9832632bef6fbb0283077a9e9eb4e91adaae128d`。两轴均以该目标行号为准，未用实施工作区、后续提交或运行自述作放行证据。

| 提交与编号 | 文件 |
| --- | --- |
| 60d07f73ecf06d08b1324e7056f83bfec1ac1262 · S2、S3 | packages/kernel/src/dispatcher.ts、apps/engine/test/external-plugins.test.ts、packages/kernel/test/search-restricted.test.ts |
| 88737ac37c3b98e5cd426f302082db098c11f49d · S4 | packages/vault/src/index/vault-index.ts、packages/vault/test/storage-recovery-matrix.test.ts |
| 44a8670fb2d4326a3b4cc162d7056f34fcb670e8 · S8 | packages/vault/src/index/vault-index.ts、packages/vault/src/index/search-corpus.ts、packages/kernel/src/capabilities/health.ts、packages/kernel/test/kernel-exposure.test.ts |

3 + 2 + 4 个文件条目中 vault-index.ts 重复一次，净 **8 文件，+278 / −28**。下文 K、V、E 分别代表 packages/kernel/src、packages/vault/src、apps/engine/src。

## 规格轴 · 请求修改

### S4 延伸 · 高优先级 · 采集对照点会随库根一起改变

原例固定库根、替换下级父目录，已静态关闭。尚缺的是**同一会话始终对应打开时的资料库**。V/vault.ts:418–421,476–479 以 path.resolve 保留入口路径。V/watch/watcher.ts:83–84,107–117 明确允许链接根，原生监听按订阅时的真实目录工作。E/boot.ts:194–195,217 取得目录实例，E/boot-vault.ts:34,116 给 VaultIndex 的是根路径和文件接口。

在只读库首建已经取得快照、V/index/vault-index.ts:285–290 让出期间，若根入口的实际指向改变，后续采集可能面对另一目录中相同相对名的普通文件。第 41–43 行比较的两端都从**当前**根解析。第 339、446–449 行重新取得当前文件身份，第 47–76 行对同一个新目标前后核实仍可通过，未与打开或订阅时的目录实例比较。第 364–391、298–306 行能将其标题、正文词项发布到原会话内存。第 133–140 行只读会话没有持久库，故该判断限于采集和内存归属，不据此宣称写入 SQLite 或向 CLI 泄露。K/knowledge-access.ts:316–325 的查询守卫也以当时根路径作比较，且查询过滤无法撤销已发生的采集。

建议保留合法的链接根入口，结合 V/identity.ts:18–28 已有目录实例信息，在采集及发布时重新核对所属实例，无法证明仍属原库时停止接纳并明确未追平。不能只缓存根字符串。补只读库根身份变化和稳定链接根两种断言，分别检查开读、标题及词项、正常可检索性。平台是否允许在该时点改变目录及实际行为待测。此处是原路径边界的相邻缺口，不判为本组三笔新引入。

### S8 延伸 · Major · 取消重建会遗漏已经更新的存活路径

已有可复查的切入点。packages/vault/test/storage-recovery-matrix.test.ts:637–663 在 55 个文件上完成首建，重建期间刷新一个现存文件，返回未确认集合，取消后独立 SQL 仍见旧词，紧接着重试才变新。**第 661 与 662 行之间没有核对健康状态。**

- 实际入口为 K/capabilities/vault.ts:468–484,506–521 的重建与取消。E/boot-vault.ts:66–69 的写后刷新没有消费失败集合，103–106 行的监听增量也能在重建让出期间到达。V/index/vault-index.ts:420–435,455–481,559–577 会登记 dirty 并更新仍在服务的内存索引。
- 第 525–541 行在 indexing 时不启动独立事务，也不登记这批未持久化路径。V/index/search.ts:124–131 通过共享 corpus 使用候选事务。取消从 V/index/vault-index.ts:288–292 返回，跳过 307–309 的补刷。第 313–322 行 published 为假，只回滚，不记未提交范围。V/index/search-corpus.ts:129–150 正常回滚不产生 ioFailure。
- 在原先健康、仅更新现存文件、无撤回和其他错误时，indexing 已复位，searchCleanupPending 为假，searchCacheFailure 为空。K/capabilities/health.ts:105–116 仍返回 index=ok。原路径未重试时，内存有新词、磁盘留旧词。此项影响故障可见性，不推断旧词能参与受限排名。

建议把重建期间已更新在用索引、且未获得独立提交确认的路径保留到事务结算。取消或回滚后继续报告对应范围，原路径追平、成功全量对账或确认清理后再解除。不要对无变化取消发出告警。沿上述用例在重试前增加内存新词、独立 SQL 旧词及 health.run warning，另一路刷新后仍告警，重试原路径后 SQL 和健康同时恢复。补 applyChanges 入口。以上均待实跑。

### 原反例逐项复核

**S2 · 命名搜索重放，原例静态关闭。** K/plugins/external.ts:924,948–983 将真实命令上下文和步骤传给 K/dispatcher.ts:623–665。父命令、依赖、授权及输入先校验，668–685 沿用父 operationId 和步骤名派生键。360–389,391–418 先识别输入冲突、并发任务和已存结果。674–688 只在本次未执行且取到成功的命名 vault.search 时重新执行该读，未重发写步骤。K/capabilities/vault.ts:387–415 本次重新绑定全体可见性和代次，K/dispatcher.ts:239–262,960–971,1022–1028 及 664–665 复核投影和交付。K/knowledge-access.ts:440–470 与 V/index/vault-index.ts:636–656 核对动态身份及内容。

apps/engine/test/external-plugins.test.ts:1525–1575 通过真实授权插件覆盖非命中变化后分数改变、命名页等于本次无名页、同路径换文后并发两次空页或拒绝、异参拒绝、原意图结果不变及只创建一份笔记。父写命令再次返回原回执与在命令内重新搜索应分开判定。第 1551 行并发发生在已有完成回执后，没有强制第二次调用命中第 385 行首次仍在执行的任务。该分支有静态保护，建议加受控交叠断言。此文件未独立验证五档纯可见 FTS5 等价。

**S3 · 只关工具的在途读取，原例静态关闭。** K/dispatcher.ts:763–777 保留实际读定义，187–217 在 await 后按投影、交付、审计排序。545–572,594–619,888–905 对成功读重新检查原定义引用、插件运行、工具选择及适用的父命令和依赖。无名与命名子读均经 663–688，写结果不经过读拒绝分支。E/boot.ts:339–355 对接 K/exposure.ts:71–89,105–114 当前配置读取。K/server/capability-http.ts:138–150 另查会话撤销。

packages/kernel/test/search-restricted.test.ts:415–437 和 search-restricted-fixture.ts:115–131,145–170 覆盖 CLI 与携带 MCP HTTP principal 的 Dispatcher 调用。评分期间只关闭工具，断言 CAPABILITY_NOT_EXPOSED、无 data、审计同码、重开后新请求恢复。这里是 Dispatcher 入口，未穿过真实网络发送。委派期间只关父工具、替换定义与插件停用各分支仍待专项运行。

**S4 · 库根稳定时父目录替换，原例静态关闭。** V/index/vault-index.ts:285–290,339–356,433–449,559–580,601–618 覆盖首建、监听和自写刷新。V/paths.ts:54–64 规范化相对名，实际父目录须对应逻辑位置，第 47–76 行在打开前、句柄核对后读取前及读后复查。第 438–440、484–493、579–583 行撤下无法确认的旧投影。storage-recovery-matrix.test.ts:836–874 三种模式分别断言目标未打开、内外词及标题无命中、笔记计数为零、独立 SQL 无行和恢复后重新建库。独立只读连接见 269–278，openSync 观察见 514–516。未覆盖上述根身份变化。

**S8 · 已建库锁忙，原例静态关闭。** V/index/search-corpus.ts:62–75,107–150,171–196 将整代和具体路径分开记账。V/index/vault-index.ts:155–160,314–320,537–541 分别传递失败状态与提交范围。E/boot.ts:314 和 E/boot-health.ts:18–24 传递实际索引，K/capabilities/health.ts:105–116,144–158,224 以清理未完成、持久失败、正在建立的次序给出固定提示。packages/kernel/test/kernel-exposure.test.ts:1207–1250 用第二连接持锁和只读 SQL 对照重建与刷新两种情况，断言无清理义务也有告警、无关刷新不消警、原范围恢复后词项及状态同步恢复，报告不带数据库文件名和锁错误原文。该断言不覆盖正常回滚时未提交的存活刷新。

## 规范轴 · 请求修改

- **文件归属与授权**　根 AGENTS 的保留能力、核对实际调用方及 A12 K12 要求在安全边界使用当前有效证据。S4 的下级父目录已实时检查，但两端同时随根变化无法证明仍属原会话。按上文补实例核对，保留稳定链接入口及只读库不写盘能力。
- **结果与恢复**　A12 K09 和实施单要求未追平状态可见。S8 取消分支缺少从写后刷新到健康回读的闭环。修正范围应限于派生缓存的持久状态，不重放业务写入，不把清理义务、普通未同步、操作回执混作一类。
- **本组未发现其他明确规范违反**　S2 保留同一意图及步骤的输入校验与写回执，S3 将插件运行、工具开放和知识授权分别复核。八文件未引入兼容读取、扩大工具选择、改写业务文件格式、删除已有测试或放宽超时。未改 external.ts、exposure.ts、write.ts、PlanDatabase 或 A13 的传输与界面文件。K10 仅确认本组无差异。

**未运行**　按单只读，未运行上述四个测试文件、其他单测、故障注入、跨平台链接或句柄场景、真实 CLI/MCP 端到端、E2E、L3 五档基准、类型检查、lint、构建或打包。没有性能和运行通过结论。未改产品、Git 或共享清单，未派发，仅交回本文件。
