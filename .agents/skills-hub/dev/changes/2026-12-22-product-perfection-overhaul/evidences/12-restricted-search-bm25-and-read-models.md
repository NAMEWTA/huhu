# A12 · 受限检索、读模型与恢复验证

状态：返修中，未验收。Windows，整合基线 `a4a190e3ea43e696263e3464df6e663187f1db19`，`feat/a12-restricted-search-and-read-models`，`wt-slot-1`。运行细节见主检出[协作记录](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/topic.md)，随 main 汇合。以下为执行者结果和静态复审，不代替整合复验。

- 第一轮 `c2bd9a9a1`：实施 `t1gw/report01.md`，独立审查 `t1gy/report01.md` 要求修正九项。
- 第二轮 `da184713ca6325f52ef6516c17bd8b3bb3e24ecc`：`t1gw/report02.md` 逐文件记录 `pnpm exec vitest run <文件>`、筛选、首次失败与复跑。24 文件 536 通过，0 失败，5 平台跳过，64 未选中。五类存储七种故障与邮件补证见该回执 M4。Lead 核对两段提交、35 文件分支差异与写入范围，`git diff --check` 无输出。`t1gy/report02.md` 静态复审仅关闭 M2/M3/M4/N1/N2。
- 返修依据：`t1h0/report01.md` 只读诊断，非故障实跑。依赖直写发布前仍可命中旧图，同 ID 多副本可能被误判已删，未知墓碑的全清失败可被重连掩盖，手动清理失败仍先改变内存，BM25 查询时身份未绑定入库字节。须在新提交上逐项回归并独立复审；不以单测计数冲抵反例。
- 待 Lead：核实四组验收项、整合与可见语料逐项等价、清理失败和重试真实工作台、同口径 L3 E2 双侧采样（含成功、失败、超时、p95、RSS）及 Wave 2 门禁。未合入，未作提速结论。

- 第三轮 `edd5c0005a8d228d578a8f0e3ef6fc1511e58ad6`，父 `da184713c`。本轮 20 个文件，累计 42 个，差异空白检查通过。t1gw/report03 记录 14 个定向文件末次 473 通过、0 失败、2 平台跳过、62 未选中。主检出本次 Change 临时目录 `A12-r3/` 中 `37-recovery.log` 及 `40-notes.log` 已抽查。未运行全量套件，t1hd/task01 独立复审中。
- t1hd/report01 确认原五个反例已修，另列八项尚待复现的路径。抽查 service.ts 的任务读取取默认图，health.ts 未读取已建索引持久化故障。任务凭据与发送、命名步骤和工具在途撤权、采集目录边界、完成确认、混合删除、分类及健康提示交 t1gw/task04 先补最小反例。不同于已关闭的原始路径。暂缓合并。
### Windows 第四轮复核

t1gw/report04 从 `edd5c0005` 至 `b393e917b6042b9c7dab9ca34b4ded5ef2734da5`，中点 `44a8670fb`，两段各 8 文件。A12-r4 的定向实跑包含故障矩阵 35/35、kernel-exposure 107/107、任务 service 101/101。vault-index 为 29 过 1 跳过，persistence-http 按筛选 1 过 69 跳过。首败、各轮改动与其余文件见分项回执和同名日志。
- t1hd/report06 覆盖 S2/3/4/8，t1hn/report01 确认两条相邻路径。只读库打开后根目录身份变化，重建取消时已更新文件未落盘却不再提示。交 t1gw/task05 用合成资料核实并返修。
- t1hp/report01 覆盖 S1/5/6/7，原反例已有修正，另见原生问题回答重放、单项提前完成的确认内容、同 ID 冲突后清边、分类回滚后的恢复入口。静态推演先交 t1hn/task03 核实。未宣告整票通过，待合入、E2 和实体故障验证。
### Windows 第五轮 S8

- t1hn/report01 核实原有文件在取消期间变更时，重建事务能回滚，已发布内存的词项却未必与磁盘一致。主检出 A 临时目录 A12-r5 中，01-S8-red 原矩阵单项失败 1、其余 34 跳过，02-health-red 为 4 过 4 失败。04-S8 健康用例 9/9，05-matrix 为 36/36。提交 `926c6af11`，四文件，t1hp/report03 独立静态复审通过。监听事件为注入，未覆盖所有原生时序。后续 S4 同改索引和健康状态，须在最终版本验证。
- 另一组 t1hn/report03 已核实四项任务场景。S1 新的连续旧读窗口影响原生问题回答，S5、S6 和 S7 有既有路径，S7 的定稿复查新引入一种可触发回滚的时序。已准备 t1gw/task06，待 S4 交回。
### S4 主机复验与证据

- t1gw/report05，`926c6af11` 后先在 `b939e3cec` 补齐模拟夹具，再以 `f8ded41af28a91cd97f42f462066c60e561d04e4` 保存只读库打开时的目录身份，贯穿加载、监听和发布。实施者末轮 9 个单测文件 136 过、0 失败、4 平台跳过、231 筛选未选中。原始指令和日志见 A12-r5。
- 03-root-red 为 1 过、13 失败。08-watcher 为 14 过、2 失败、3 跳过。首次失败在 watcher.test.ts:393 的初始 oldword 读，未到补扫。夹具旧版只对路径模拟粗粒度时钟，句柄读仍有真实时间。统一同一文件身份的修订模拟后 15-watcher 为 17 过、3 跳过。原有两种轮询和后续正文更新断言保留。
- t1hp/report04 静态复核已关闭错误目录和 S8 原反例。另见原目录返回后，快照读成功、正文临时打不开时可能漏项，监听基线却已前进，交 t1hr/task02。等待实证，暂不合并。
t1hp/report04 REQUEST_CHANGES，t1hr/report02 独立确认静态路径。原只读目录 A 的入口临时指向 B 再恢复时，若目录快照成功但正文开读一次失败，恢复可接受缺项的索引和新基线，后续文件未变时不能自行补齐，health 的 index 子项仍能正常。无证据表明 B 被索引或只读库落盘。已准备 t1gw/task07 故障注入与有限重试，待同一写者完成 task06。任务侧原生回答子提交 580de533b845ed617d5fc6dfd81cefa8fffcabf8 已交 t1hp/task05 固定范围独立复审。

t1hp/report05 对 580de533b 的发送前检查确认已能阻止已完成任务发送。远端原回答仍有基线缺口，helper 在问题关闭后即使已有签名确认也可能返回 stale，原回答被误报 expired。静态复审 REQUEST_CHANGES，未实测，待按原机原轮原问题原意图核实，禁止重发。

### 复核存储矩阵与后续补验范围

核对四份 storage-recovery-matrix.test.ts 的参数和 t1gy/report01、report02 的 M4。五类均有原库可写、只读、介质故障或普通目录、占用、空间不足、中断和重开七个参数。以下为测试及前轮证据位置，后续修改仍需按整合候选重跑。注入 I/O 故障、锁竞争、取消、半行或模拟抛错不能等同 Windows 真句柄、物理磁盘写满、杀进程或断电。

| 范围 | 同名矩阵与旁证 | 核对目标 |
| --- | --- | --- |
| 自动化 | plugins/automations/test，另查 plan-journal-recovery | 唯一原库、单行失败不吞同批、挂起与未决重启不重执 |
| 账本 | apps/engine/test，另查 plugins/ledger/test/import-engine | 源 JSON 落定后投影失败，附件、贷款、转账、去重和跨日回读 |
| 全文和语义 | packages/vault/test，另查 watcher 和 index-root | 外改、同时间等长、墓碑、撤权、原库恢复和同 ID 隔离 |
| 持久回执 | packages/kernel/test，另查真实 Dispatcher | claim 前拒写、受理后断线、同库双标识回执、跨实例隔离、执行一次 |
| 邮件 | apps/engine/test，另查 plugins/mail/test 的 outbox-engine、sync-engine | 清缓存保草稿、未知发送不重发、重抓与水位 |

S5 提交 a26caaf8a6b257b514b742a3bbd517b1f0281915。t1hp/report06 确认原因与 ID 绑定和旧布尔拒绝，另见明确拒绝与发送前断线都可能卡住同一客户端后续动作和离场。已列入 t1gw/task09 待复现。S1、S5 均保留独立复审拒绝，未结。

### 第六轮收尾与暂停边界

t1gw/report06 的 580de533b、a26caaf8a、531d26c63b48ca8096bf6e5ee3c20b880aa52694 按组交回。9 个文件按各目标最后一次去重为 158 过、2 超时、201 未选中。A12-r6/25-final.log 为 service.test.ts 121/121。22-cli-integration、23-http-integration 均在 5000 ms 超时，随后 afterEach 遇 EPERM，退出后已按原路径核对并清理两份测试库。Lead 以原提交原入口，pnpm exec vitest run apps/cli/test/cli.test.ts -t "便捷命令：tasks" 和 plugins/tasks/test/persistence-http.test.ts -t "依赖能力并发防环" 逐个附加 --testTimeout=30000 做诊断。a12-cli-diag 和 a12-http-diag 各 1 过，17 和 70 未选中，分别耗时 9.608 秒和 8.002 秒。未修改默认时限，仍须验证正常门禁。

t1hp/report07 对最后一组要求返修。删除后原路径重现可能改写待核实的新文件，证明已消费后依赖恢复、字段校验失败的同 ID 带边文件、分类内同 ID 新成员也待核实。按失败升级规则已交 t1ht/task01，只读诊断后暂停。用户调整交付为先合入已完成分支，A12 分支另行保全，详见总编排 handoff.md。

### 第七轮回执与静态诊断

2026-12-23。原目录恢复修正 `7004475a1321d7a0e2d7995918c49f365c9dc916` 已提交至原分支。[t1gw/report07](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gw/report07.md) 的五个定向文件按各文件最后一次计，92 通过、0 失败、4 平台跳过、32 未选中。待 S4 独立复审，未合入。

[t1ht/report01](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1ht/report01.md) 对 `531d26c63` 的四条删除与恢复反例作静态核对，尚未实跑。优先复现同 ID 文件回到原路径后仍进写集，保存其原始字节并核对原删除回执。其余反例、S1 和 S5 见[总交接](../../2026-12-22-workbench-delivery-program/handoff.md)。保留首败，暂停期间未继续修正。

### 2026-12-24 Dot 重接（实际 Linux 定向复验）

原远端 `7004475a1` 固定恢复；首个本地历史对象不可见，重新生成差异、保留原分支。ORCA main 已有 `cfcd785d1` 迁入叶 `4fad65b01`，不代替最终双亲合并。独立审查指出终止回执、所选任务变更后的写边以及普通 I/O 异常公开文案问题。tests-only `fceac7761` 实跑原场景 17失败、5过、119未选；修复 `51aa45b97` 同文件正式 `pnpm exec vitest run plugins/tasks/test/service.test.ts --maxWorkers=1 --minWorkers=1` 141过，0失败/跳过。原 scoped proof/operation key 约束仍在。tests-only `ab22a4bf4`，`task-status-changes.test.tsx` 6失败19过；实现 `edda71ceb` 后正式整文件25过。原 native fixture `remote-task-dispatch.test.ts` 红绿两版均默认5s超时，不能记 S1 通过。CLI 原 `-t '便捷命令：tasks'` 与 HTTP 原 `-t '依赖能力并发防环'` 各1过（未选17与70），真正用例816ms/615ms；没有延长 testTimeout。取消语义在实际 Dispatcher 的普通 Error reason 仍待独立补证。A12未验收、不勾原4项、不合入。低资源执行范围与日志关联见 [总交接](../../2026-12-22-workbench-delivery-program/handoff.md)。

### 15:16 追加正式 Linux 红绿

取消边界 tests-only `aa710c524` 3红6过；运行时真实signal实现 `791a77376` 后全任务服务150/150。原树恢复首/后置摘要 tests-only `dbdebbff4` 8红2过，`c4acf5266` 修复后 index-root36、index-health16、watcher20、kernel-exposure107＝179过；另 vault-index30、vault-matrix36、kernel-matrix9、engine-matrix14、两 restricted11+20＝120过。初次真实可读/原文件不变、暂缺保持上次完整树并独立health warning、真实删除和再次丢根仍按原合同，不伪造变更。原十九文件K10/K12最终374成功/15 Windows平台skip（含package Win12、operations Win3），0执行失败；operations 原11失败因 tsx CLI wrapper非功能IPC EPERM，`b99a86a51`仅同一真实子进程改已用 Node --import loader，所有真实退出7/原字节/恢复断言保留，95成功3平台skip。C12实际 host.configure 初败，Node普通 interface enumeration直接返回 ERR_SYSTEM_ERROR uv_interface_addresses。真实回环/原LAN状态新增2红 `4c9797c8a`；`c258ce4d4`仅可选元数据缺失时不丢已经实际绑定地址与生命周期，未知动态LAN地址不授权；原 C12 write-boundaries 2/2、web-assets1/1。整server23/24与public-host-config13/14仅各一原IPv6真实回环超时；无产品改动的::1诊断真实bind成功但fetch3秒TimeoutError，保留为平台待验，不能替换IPv4或skip冒充。vault/kernel/engine最新类型检查通过。S1原两个5秒失败已定阶段：合成fixture实际Unix socket listen EPERM，长度77，未进入业务验证/不能签过。当前原叶 `c258ce4d4` 仍未通过全部原四项/真实宿主门禁，不合main。

## 2026-12-24 16:39 · 同机真实性能与权限事件再优化（仍未签收）

- 原叶 `78dff74667103cf10e7674f36e5d625e7220d602` 连续五个双亲修复，保留原 `7004475a1` 历史：任务详情 read DTO 严格按实际模型身份，原写入/新鲜读取不缓存；检索原生真实身份核验、请求 partition scope/当前 policy、单请求纯语法去重，无授权或文件内容缓存；Notes 同一 watcher 控制批合并重复工作，不合并外部文件事件或省略授权。
- 试整合 `685cc2254b0962c97857c5f3f0c174ba29fda74e`（保留 15:43 最新主线交接，实际原整条 E2 四重采样）：75 读、255 dispatcher、200 restricted、11 watch 全业务断言通过；2000 外改均真实全回读，无重复/丢失。旧 `tasks.read` p95 477.93ms → 原首败 31.19ms → 2.51ms（目标≤15，当前此项达）；notes 5.61ms。watch 最大 805.04ms，仍远高于 <50ms。受限检索 0/1/10/50/100% 各 p95 53.8–82.54 / 64–113.58 / 126.67–171.44 / 484.4–580.01 / 831.94–1006.49ms，仍劣于原同机旧侧且未达≤25，不能签收 M2。实际原新版 625 物理审计批压缩与 500 逻辑保留逐项核验，未降审计或权限。诊断专用带观测 build 非验收证据：watch 同步 classify 620.33ms（自身26.39）、index.applyChanges 299.88ms、events.publish 317.47ms；真实2000次回放事件及2004次knowledge.snapshot，不能删真实 replay/auth。索引需另证安全持久分段，不能以 fast-return 掩盖不达门。
- A12 事件权限首败 tests-only `60089fd74`（32次 empty full snapshot、publication/pending实时读取32保持）；实现 `c2a118c174735237ec5e846cac308bfbac4d8cdb` 只对精确 owner/session缺省且每事件确认无发布代次、无 pending/roots/grants/保护规则的实时状态早返，已发布/损坏/缺凭据/撤回/普通外部真实文件权限完整保留。`knowledge-authorization`、recall、publication、gate 30/30，restricted/supplement/syntax 25/25，kernel+notes typecheck exit0。事件权限分支已双亲合回原A12 `89c1078ecdd26f0e6a6192f793779e1827fd7d8b`，再入本地 QA `05816d8fcbcba7012a918e154e2ce7210ab07424`。最新事件优化还未同E2重测，不可把上述685的性能当新结果。
- 原 `knowledge-jobs` 2失败在新旧两端同 `NODE_USE_ENV_PROXY=1` 策略真实拒绝，保持原 transport，不用改变代理策略假验。AF_UNIX 真listen EPERM、IPv6真实bind后fetch超时、Chromium下载403依旧，Windows A04 0/10 原生凭据、原四槽/双SSH及安全快返、E1/E3须合格宿主。

## 2026-12-24 17:41 原平台验收子项复测

[官方复验 attempt2](https://github.com/NAMEWTA/huhu/actions/runs/51554529426/attempts/2) 同产品619的 Linux真实 S1 AF_UNIX 1/1、server IPv6 24/24、public-host17/17、knowledge-jobs3/3，全无skip/失败，Windows真实S1 named pipe1/1、package58/58、operations98/98均0skip，严格实际资源+owned lifecycle通过。原Dot native/IPv6/环境代理缺口只在此产品/目标宿主证实，M2受限搜索/外改时延仍失败，最终同提交各门禁仍必验。[总交接](../../2026-12-22-workbench-delivery-program/handoff.md)。

## 2026-12-24 18:32 UTC+8 · 原分支固定排序 SQL 复用小切片

原远端开发检查点 `a7d226c35068e6f9f65b9b18ac5ce2432f98cd53`，不从主线重做。独立审查 warm FTS partition 已按精确当前可见集合复用，但每查询仍重新编译相同 SQL。叶 tests-only `71b5aaf3e` 真实 `node:sqlite` `DatabaseSync.prototype.prepare`：原 vault 普通/受限两文件19过1败（8次准备，目标2）；保全见域、非命中/limit、缩权重建及文档更新的实际BM25/排序断言。实现 `bb2b6f0864135a52aea1b7f03c184283ace0787c` 仅SQL形态，每活跃实际 FTS connection最多两种 Statement（kind/no kind），close分区解除记录，不缓存权限、文件身份、见域判断、语料行或结果。原 vault20/20，原 kernel restricted22+dispatcher35=57/57，共77/77，严格 `pnpm --filter @huhu/vault run typecheck` exit0。双亲 `7e0c74259ab947be26c8f9ec0767d68527358727` = a7d226c35 + bb2b6f086；no-file 开发保全 `c9ffe5f1b356aa12f2217faf3f8af6a9d6026e96` 已实际非强推远端回读，该head Actions[]，未正式合入。原A12老分支没有本最新主线evidence路径，因此只推原代码和叶历史，正式证据写入此较新 QA 记录，不覆盖新交接。

仅降低重复 SQL 编译，原E2实际 p95 25ms/watch 50ms 仍严重未达，必须同原driver、同原语料实际复测；旧逐prepare instrumentation不是现M2。受限所有文档的实际路径/根realpath、lstat、文件身份、即时授权及交付再次核验不许削弱。普通异步 watcher 无同步失效、overflow/restart、root mount、rename/原子corpus提交的完整证据；不以yield暴露部分索引或跨await持SQLite事务。原全票、最终验证仍未签收。

## 2026-12-26 · Windows 双宿主构建 cad96c923 与首败记录

cad96c923 Windows [固定 L3](../../2026-12-22-workbench-delivery-program/source/windows-e2-hot-cad96c923.json) 普通 75/75、受限 200/200。笔记、任务原入口各 30 成 0 败，p95 21.4 和 12.446 ms，仅任务达到 15 ms，受限读取不能代替检索。64 MiB 异步导入 9/9、无残余，取消单独通过。[外部 2000 项](../../2026-12-22-workbench-delivery-program/source/windows-e2-watch-cad96c923.json) 收齐且索引全量核对，最大心跳间隔 1324.456 ms。另一次[诊断](../../2026-12-22-workbench-delivery-program/source/windows-e2-diagnostics-cad96c923.json) 中 SearchCorpus.finish 的同步 COMMIT 耗时 18408.071 ms。单读读权限状态与物理路径核对不能用旧授权替代。仍须解决阻塞及受限检索预算。

## 2026-12-26 · 实际百页、目录中断与长文保存复核 9bec8ab27

[元数据与索引](../../2026-12-22-workbench-delivery-program/source/windows-unit-9bec8ab27.json) 输入反例在旧实现 3 败。新元数据供桌面与 Web，外部须先开放且无权读此视图，完整统计与含版本读取继续验证。旧测试把刚清空索引误判为健康，现分别验证锁忙待清理、清理完成仍待重建、重建后持久与查询恢复。内核复测 109/109。没有复用旧授权。热查和监听仍未达标。

## 2026-12-26 · 正文写权限、首开样式与故障回读 af29cfd2e

[Windows 分段验证](../../2026-12-22-workbench-delivery-program/source/windows-unit-af29cfd2e.json)。67fb1c6ab 不再为缺失的祖先名抛异常。权限、I/O 和链接环仍须立即拒绝，不复用授权结论。原测试 4 败 1 过，修复后缺失路径和实际路径 10/10。等待同口径热读和受限查询。

## 2026-12-26 · 独立桌面与 L3 逐项回读 af29cfd2e

[L3 普通读](../../2026-12-22-workbench-delivery-program/source/windows-e2-reads-af29cfd2e.json) 75 成 0 败 0 超时 0 跳过。笔记和任务热读各 30/30，p95 18.6694 与 10.4440 ms，仅任务达标。此处不含受限检索和监听。

## 2026-12-26 · A12 同机受限检索 af29cfd2e

[Windows L3 受限检索原探针](../../2026-12-22-workbench-delivery-program/source/windows-e2-dispatch-af29cfd2e.json) 正式模式合计 255 成、0 败、0 超时、0 跳过。按可见比例 0%、1%、10%、50%、100% 各取 40 次热请求，按 wallMs 升序第 38 个计，p95 分别 1.468、91.053、511.650、3088.821、11591.356 ms。非空四档共 160 次都超过 25 ms。保留逐次时长、原报告及事件散列。见[路径成本和权限反例](../../2026-12-22-workbench-delivery-program/source/windows-search-cost-20261226.md)。不能把可见比例 0% 一档代作其余档结论，也不能通过跳过权限复查降低耗时。

## 2026-12-26 · 目录与恢复机制 a0de99d2e

[治理目录与索引](../../2026-12-22-workbench-delivery-program/source/windows-unit-a0de99d2e.json) 旧版对不存在的父目录仍查 commits，新增反例失败。a0de99d2e 延用实时检查发布信息和未决记录，在父目录不存在时省去下层读取。权限测试 6/6，含同次运行中首次出现、待处理与撤回。标签文件 2/2，索引根和边界分别 36/36、1/1。计划规模读取首次失败，位置在测量脚本拦截语句后第一次 list。不能以通过的日志恢复和故障矩阵替代。需核对语句复用与复测。

## 2026-12-26 · Windows 整合版 62aff085f

[L3 普通单读](../../2026-12-22-workbench-delivery-program/source/windows-e2-reads-62aff085f.json) 75 成 0 败 0 超时 0 跳过。笔记和任务各 30/30，p95 分别为 14.6869 和 9.9887 ms。本轮低于 15 ms。先前笔记 18.6694 ms 仍记录。此处不含四档非空受限检索、监听、撤权与链接回归。

## 2026-12-26 · 凭据存储、计划与 Windows 独立桌面复核

[定向回读](../../2026-12-22-workbench-delivery-program/source/windows-unit-c4bf15152.json) 的 matrix33 共通过 160 例、跳过 1 例。Windows 五类文件占用通过。十六个测试文件并不覆盖全部性能门槛，布尔搜索与监听仍需优化。

## 2026-12-26 · Windows 实机与边界复验

部分。原生监听分片、回执时效与改写已复验。布尔查询四个非空可见档及 2000 项监听心跳仍未达标，需重测。 见[顺序与回执](../../2026-12-22-workbench-delivery-program/source/windows-unit-e87a34b10.json)。

## 2026-12-27 · Windows 工作台定向复核

[59162d3e7 的监听回执](../../2026-12-22-workbench-delivery-program/source/windows-e2-watch-59162d3e7.json)在原输入上结果正确。2000 个文件，最长心跳间隔 943.69 ms，预算未过。

## 2026-12-27 · 首建与独立桌面 e300ddd1b

[原始首建超时定位](../../2026-12-22-workbench-delivery-program/source/windows-initial-index-cost-1c8b83d02.json)及[定向复验](../../2026-12-22-workbench-delivery-program/source/windows-unit-e300ddd1b.json)。仅对 Windows 桌面首次打开大型可写库启用两个小文件读取线程，原文件身份检查、快照顺序和唯一写入者不变。11 个文件 87 过 4 跳过，含 3 项平台限定和 1 项符号链接权限不足。受限搜索与 2000 文件突发仍待。

## 2026-12-27 · Windows 进程恢复、来源和界面复验

`3a6245322` [五类存储定向复验](../../2026-12-22-workbench-delivery-program/source/windows-unit-3a6245322.json)含参数及相邻用例 72/72、强杀前后 11/11、Windows 真实句柄 5/5。保留普通目录回退、磁盘不足注入与进程中止的边界。另见[首建重入](../../2026-12-22-workbench-delivery-program/source/windows-unit-0690ece67.json) 12/12。检索与事件心跳仍超限。

## 2026-12-27 · 09:26 四槽、同步确认和减少动效

部分。2cd52c811 可见性、评分、祖先和撤权 44/44。e22cac033 批量监听事务首次 5 过 1 超时，原限重跑 6/6。保留 3a6245322 故障注入与真句柄的区别。2k 阻塞与热查仍超限。 [受限语料](../../2026-12-22-workbench-delivery-program/source/windows-unit-2cd52c811.json) [批量监听中断](../../2026-12-22-workbench-delivery-program/source/windows-unit-9f2b16efc.json)

## 2026-12-27 · 09:45 凭据迁移、派遣与界面验收

2cd52c811 的可见语料、祖先路径、撤权和评分测试共 44/44，五档含非匹配语料。检索源文件到 c516846b8 无变化。[仓库与调度](../../2026-12-22-workbench-delivery-program/source/windows-a12-a16-c516846b8.json)包括未来 schema 只读、ID_CONFLICT、条件更新与监听，25 过 1 NTFS 大小写跳过。计划存储 15/15、恢复 22/22。调度保留 plans_wall_clock 和 pendingOccurrences。实跑 A 推 B 拉 1/1，另 46 项未选。原备份用例现位于 package.test.ts:269，[全文件](../../2026-12-22-workbench-delivery-program/source/windows-unit-6bf1401a4.json) 59/59。故障测试的空间耗尽为注入，未填满物理磁盘。2k 阻塞、L3 检索性能仍未达标。

## 2026-12-27 · 11:31 计划导航、文档时间线与双仓库回程

逐文件核对[存储故障矩阵](../../2026-12-22-workbench-delivery-program/source/windows-unit-3a6245322.json)的最后十份回执。四组矩阵 72 过、五类真实进程中断 11 过、Windows 文件占用 5 过，覆盖不可删写入回执和可重建缓存。后续扩展的[搜索进程恢复](../../2026-12-22-workbench-delivery-program/source/windows-unit-9f2b16efc.json)第一次 5 过 1 超时，复验 6 过。受限搜索成本另计。

## 2026-12-27 · 12:13 图谱回焦、目录末页与随库凭证

[五档受限热查](../../2026-12-22-workbench-delivery-program/source/windows-e2-pairs-81ed9dc1d.json)与[权限检查次数](../../2026-12-22-workbench-delivery-program/source/windows-search-cost-20261226.md)对照。独立复核确认稳定查询复用可见分区，来源是 Map。全可见零命中最快仍为 4119.782 ms。冷建批量写入或减少切片恢复点的重复守卫不能消除逐项物理授权，25 ms 未通过。

## 2026-12-27 · 12:48 树返回、历史分页与受阻回执

独立复核了 [外部插件 29 过 1 跳](../../2026-12-22-workbench-delivery-program/source/windows-unit-c4bf15152.json)（等长、同 mtime 换包重信和在途撤权）及 [Vault 故障矩阵 36/36](../../2026-12-22-workbench-delivery-program/source/windows-unit-61173f04f.json)（写前真实 junction 替换拒绝）。[受限检索四文件 44/44](../../2026-12-22-workbench-delivery-program/source/windows-unit-2cd52c811.json)。仍保留 L3 五档热查超标、取消与全进程 RSS 差距。没有将不同构建的功能检查记作性能通过。

## 2026-12-27 · 16:49 · 深目录保存与图谱外观首测

[首轮反例](../../2026-12-22-workbench-delivery-program/source/windows-unit-boundary-72e459533.json)在 901679045 上只加测试，4 项全部失败。ae7021069 经 72e459533 合入。Web 大树首筛按时间及行数分批，恢复前复核信号、能力与授权戳。交付前读当前条目，补查动态拒绝和新行，保留两轮同步逐行投影、真实路径和正文检查。独立审查指出同戳恢复授权时可能丢掉前半段，已加入对应测试。大树中断、撤权、外部删除、动态恢复及投影、搜索语法[共 7 项通过](../../2026-12-22-workbench-delivery-program/source/windows-unit-72e459533.json)。内核类型、lint、格式与行数通过。

[原深目录同输入对照](../../2026-12-22-workbench-delivery-program/source/windows-l3-typing-72e459533.json)和[修后长文实测](../../2026-12-22-workbench-delivery-program/source/windows-e2-new197-72e459533.json)。Windows 独立桌面 10000 篇、2000 任务、50000 字节，原驱动、保留原期限。eaf77a8f0 超时未确认 20 次，72e459533 按时确认 20/20，p95 6.4 ms。保存后 28093.31 ms 内核对 API 与磁盘，修订已变。最长引擎心跳间隔仍有 15638.47 ms。首筛分片未解决同步交付耗时，也未证明五档搜索或两千文件监听达标。

## 2026-12-27 · 19:51 · 首次打开、组字和新一轮 Windows 分片

[逐档复算与连续证明要求](../../2026-12-22-workbench-delivery-program/source/windows-search-cost-20261226.md)。不能按事件代次跳过同步检查。
