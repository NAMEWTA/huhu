# 隐式不变量、证明与剩余义务

对固定版本做发现，对具体命题做证明。每个命题都应给出量词、初态、有效输入、状态转移/原子边界和观测点。源码、运行时注册、持久化形态、宿主平台、调用者或外部协议变化会产生新义务。下表是当前审计覆盖集，加一条未登记的入口或写入者，就须重新求差。

## 本轮可以复核的证明

**P1 · 清单能力拥有者。** 令 `D` 为这 11 份内置清单所有声明的有序对 `(plugin,name)`，`T(name)` 为生产函数 `mcpToolName(name)`。命题是对每个可用工具名，`D` 中恰好有一项映射到它，且真实注册表的 `knownPlugin(name)` 等于清单 ID。逐份调用 `CapabilityRegistry.declare`，同时以 `T(name)` 为键检查是否重复，最后比对基数。有限全集 628 项全部检查。把首个插件的一项再声明给另一插件，生产注册表报 `NAME_CONFLICT`。范围是这次仓库内置清单；Kernel 自有能力、后装外部插件和启用后 handler 的实现要另验。[注册表](../../../../../../../packages/kernel/src/capabilities/define.ts)

**P2 · 暂停门控。** 对同一 Vault、同一串行配置队列、成功持久化的 `set` 操作，令 `P` 为最近一次有效设定的暂停位，`C` 为最近一次实际切换时间（初态为空）。对任意标准化 UTC 槽 `s`，自动受理判定为 `¬P ∧ (C 为空 ∨ s > C)`。初态未暂停，重复设置在修订检查后返回原视图。真正切换在写入成功后才替换内存状态，重启由同一文件恢复 `P,C`。因此对任意成功的串行操作序列按长度归纳，谓词保持；持久化/崩溃原子性依赖 Vault 的写入契约。等于恢复瞬间的旧槽仍拒绝。真实类的有限检验覆盖 4 个时刻的 16 种布尔历史，每一步重新打开状态，共 64 次设定及重开、9,792 次槽与日历成员判定。把 `>` 改成 `>=`，先暂停再恢复后，等时槽出现反例。[门控](../../../../../../../plugins/automations/src/engine/schedule-gate.ts)

**P3 · 计划日历。** 对一个非空半开启用窗 `W=[l,r)`（右端可无限），和由单调 UTC 时钟产生、按起点排序且互不交叠的暂停窗 `P₁,…,Pₙ`，`calendarWindows([W])` 的并集等于 `W ∖ ⋃Pᵢ`。循环不变量是已输出段恰等于当前游标左侧应保留的部分。结束在游标前的暂停直接跳过；始于窗口末端以后的暂停可终止扫描；交叠时先发射左侧间隙，随后将游标移到暂停结束点或到达窗口结尾。最后发射右侧余段。每一步保留半开端点与次序。对多窗逐窗成立；输出全局不交叠还要求输入启用窗彼此不交叠。倒拨时钟、无效历史或非规范时间串不在此前提内；需实际核对写入与恢复能否保证前提。日历成员资格与 P2 对恢复瞬间的受理条件分别核对。

**P4 · 同次发生的持久行。** 对一个数据库中任意合法 `occurrenceId=k`，起始表为空，`claim(k)`、`settle(k)` 与关闭重开之后相同 ID 的行数始终小于等于一。SQLite 的唯一列保证 `INSERT OR IGNORE` 在已有键时不新增，`UPDATE ... WHERE id=?` 只改已有行内容，重开同一数据库保持记录。在 SQLite 单条语句原子提交且外部没有篡改表的条件下，按提交序列归纳，对任意长度的序列成立。实际 `PeriodicOccurrences` 的 2 个 ID、1 个计划、受理/完成以及重开模型覆盖每个可达持久状态的每条边。检查 claim 返回值、行数、原数据、最近插入顺序。删除生产建表语句的唯一约束，序列 `claim(a), claim(a)` 即失败。这个命题的对象是本地日志；外部发送是否只发生一次还取决于原发生 ID、来源幂等和已受理未回执时的核实。[发生日志](../../../../../../../plugins/automations/src/engine/periodic-occurrences.ts) · [执行与恢复](../../../../../../../plugins/automations/src/engine/periodic-plans.ts)

**P5 · 知识快照的构造及枚举等价。** 令 `F` 为通过清单解析的稠密文件序列，`p` 为任意字符串。处理前 `k` 行后的 Map 对每个出现的逻辑路径保存其最后一条，持久状态与原 Map 构造器相同；处理下一行时两侧都对同键执行相同覆盖。两侧均以 Map 大小与序列长度比较，故拒绝恰好相同的重复路径。枚举循环的不变量为 `paths = [f.logicalPath | f ∈ F[0:k], f.logicalPath.startsWith(p)]`，`k=0` 两侧为空，每一步按同一布尔值追加一个元素或跳过。由序列长度归纳，对任意有效清单长度、任意前缀成立。每次仍返回新数组，保留原顺序，`a/b` 仍可匹配 `a/bc`。真实实现另对四个不同路径的有序子集（65 种）及 8 个前缀逐项比较，并验证重复清单被拒绝。将前缀改为任意位置包含会命中错误路径。读时校验、外部磁盘故障和整个发布事务属于其他命题。[快照](../../../../../../../plugins/notes/src/engine/knowledge/publication.ts)

**P6 · 索引正文相等。** 对任何 JavaScript 字符串 `s`，令 `D = splitDocument(s)`。该函数只读取字符串，正则没有 global/sticky 标志，拆分结果由输入确定。`parseFrontmatter(s)` 的两个返回分支都原样携带同一个 `doc = D`，YAML 解码只读取 `doc.yaml`。旧索引成功时再次求 `splitDocument(s).body`，按纯函数替换等于候选使用的 `doc.body`。若前一调用抛错，两版均在选择正文前退出。故在任意成功解析的字串上，BOM、LF/CRLF、未闭合围栏、空正文与坏 YAML 均按原拆分规则处理。未进入文本分支的文件走原路径。该推导证明传入后续索引器的正文相等；异步外部写与索引切换属于 V1–V4。22 项 Vault 索引用例补充覆盖监听刷新、元数据、大小限制和取消。[拆分与解析](../../../../../../../packages/vault/src/semantic/frontmatter.ts) · [索引消费点](../../../../../../../packages/vault/src/index/vault-index.ts)

**P7 · 转换结果查询归属调整保持可见结果。** 对任意合法种类 `k ∈ {task,note,archive}`、相同标识、仓储和文件快照，把调用结果视为 `返回字符串 / 返回 null / 抛错`。按种类穷尽：任务分支两版读同一仓储的 `task,id`，仅把 `NOT_FOUND` 转为空，其余异常原样抛出。笔记和档案分支两版以同一个 UUID 谓词产生同一路径或同一输入错误，文件缺失返回空，存在时用形状相同的 Zod schema 解析同一 JSON 并返回同一 `id`。两个定义的其余效果都是同步读取。故在同一读取观测点，两版可见结果相等。Engine 继续先从 Inbox 检查插件启用；受理后等待写入的同一次调用可以在中途停用后完成查询，新发起的恢复调用仍经过启用检查。跨进程精确一次和底层文件原子性留给 N5/V1；这项等价不以它们已证明为前提。[组合根](../../../../../../../apps/engine/src/boot.ts) · [Inbox 状态转换](../../../../../../../plugins/inbox/src/engine/service.ts) · [Notes](../../../../../../../plugins/notes/src/engine/service.ts) · [Tasks](../../../../../../../plugins/tasks/src/engine/service.ts)

**P8 · 文件树偏好只有一个读取来源。** 对任意本 Vault 的 `stateDir`、任意其他文件集合，`hiddenPaths()` 的结果只取决于该目录中 `notes/ui-preferences.json` 的读取结果。读失败或解析失败得到空列表；存在数组时对每个元素保序选择字符串，其他形状得到空列表。函数没有写入。旧读取器在现行文件存在时执行相同的选择；新 Vault 缺文件时默认空。唯一有意取消的行为是把旧独立数组作为偏好或在改名时迁入。目标格式的内部改名仍走同一个 OperationLog；外部改名不写偏好。该结论以受支持的现行格式为输入，并不假设旧文件可以删除。[服务](../../../../../../../plugins/notes/src/engine/service.ts) · [定向用例](../../../../../../../plugins/notes/test/service.test.ts)

执行 `node .agents/skills/dev-formal-verify-huhu-domains/check.mjs`。程序调用真实注册表、VaultFiles、SQLite 和知识快照。故障变体写入临时目录，捕获预期反例后重跑正常实现。P1–P5 有有限机器检查，P6–P8 采用上面的等式替换和穷尽分支推导，用定向应用或单测核对实现映射。四种故障变体分别涉及跨插件所有者、恢复时的等时槽、重复发生标识、非前缀匹配。[可执行检查与漂移处理](../../../../../../skills/dev-formal-verify-huhu-domains/SKILL.md)

**T2 · Tasks 依赖图。** 对同一真实路径上的 Vault、任意合法且标识唯一的有限初态 DAG、任意受支持 Tasks 写入序列，取当前可读任务为顶点，`indexDependencies().edges` 为图的边。对同一图版本发起的 A→B 和 B→A 并发新增，至多一次提交关系变化。任一发布或恢复前缀的图保持无环，每条可查询边的两个端点都存在。单边新增持 Vault 图队列读版本、核对端点和从 B 到 A 的可达性，再在替换前复核图版本。新环必须经过新边，因此等价于此前存在 B 到 A 的路径。删边、删点或暂时看不到有效任务只会取子图。新建任务在新 ID 上接入存在的前置。批量串联验证最终图，每个写入前缀是该图的子图。分类副本为源子图的一组新 ID，按拓扑序发布，回滚按逆序撤回。因而在这些写入规则和 Vault 单写者前提下，可按每次发布归纳。单文件以替换或独占创建为发布点，多文件以 `OperationLog` 的准备、逐步发布和提交记录为恢复边界。

执行检查驱动真实 `TasksService`、`SemanticRepository` 和 `OperationLog`，覆盖三任务 25 个可达 DAG 的 450 条增删转移、两个相反队列次序，以及单边 2、串联 8、复制 14、删除 11 个中断与重开切点。移除生产环检查后，A→B 已提交时按新版本重试 B→A 出现反例。按 S2，系统回收站已移除 A 但删除尚待确认时，B 文件可保留 A 的 ID。查询图过滤该失踪端点，恢复日志冻结 B 的派发，核实后才清除引用。原始 Markdown 在这个窗口内存在悬空引用。外部编辑、磁盘损坏、断电、系统回收站真实实现，以及持久日志之间的底层原语切点另验。[关系写入](../../../../../../../plugins/tasks/src/engine/service.ts#L329-L359) · [Vault 图队列与环检查](../../../../../../../plugins/tasks/src/engine/task-dependencies.ts#L10-L19) · [边枚举](../../../../../../../plugins/tasks/src/shared/dependency-index.ts#L18-L55) · [批量串联与复制](../../../../../../../plugins/tasks/src/engine/task-batch.ts#L224) · [删除确认与清边](../../../../../../../plugins/tasks/src/engine/task-deletion.ts#L264-L384) · [持久操作与恢复](../../../../../../../packages/vault/src/operations.ts#L191-L272)

**T3 · 首发准入与派发身份。** 对同一 Vault 的任意未送达首次执行输入 `(taskId,inputRevision,inputHash)` 和任意 `dispatchId`，在最终开始提交输入时，前置必须仍完成、`startAt` 已到且配置仍有效。忽略目标可靠确认未送达的尝试，每个 `dispatchId` 至多发生一次送达。扫描计划在冻结发生前重读候选，Tasks 受理、领取和进入 `sending` 再查同一输入，执行端在提交前调用 `finalAdmission`。受理将 ID 映射到唯一事件文件并验证请求摘要，合法重交返回原运行。`sending` 先于执行器调用持久化。进程中断后对 `sending/unknown` 查询原身份，确认未送达才回到 `claimed`。确认送达后状态保持原绑定，回执接受校验完整绑定和载荷，重复 ACK 以及任务结果消息使用原标识。以此对任意受理、重放、重开和回执交错归纳，送达次数只可能在发出首份输入时从零增加为一。归纳依赖同一 Vault 单写者、回执身份与执行端的 `not_sent` 证据真实，以及执行端从最终检查到提交使用同一有效输入。

执行检查组合真实 Automations 冻结与重放、Tasks 派发和回执文件，以及可观察执行端。覆盖 36 种前置重开、`startAt` 推迟和配置失效与受理前、`pending`、`claimed` 重开和最终准入的交错，另有 11 个派发与回执切点、4 个扫描切点和 1 个冻结后撤销。移除执行端准入复核会放行已重开的前置，把对账改回发送会使同一 ID 送达两次。迟到结果在绑定建立前拒绝，在绑定恢复后按原身份接收，重复结果只写一次。实际 HomeCLI 目标、原生进程及远端传输未驱动，进程断点以同目录重开重放，未验证操作系统断电持久性或远端提供者的外部幂等。[扫描选择](../../../../../../../plugins/automations/src/engine/service.ts#L374-L403) · [发生落盘与受理](../../../../../../../plugins/automations/src/engine/task-scan-occurrences.ts#L391-L423) · [初次受理](../../../../../../../plugins/tasks/src/engine/dispatch.ts#L723-L815) · [领取、发送、对账](../../../../../../../plugins/tasks/src/engine/dispatch.ts#L1405-L1588) · [回执收件箱](../../../../../../../plugins/tasks/src/engine/receipt-inbox.ts#L159) · [本机输入提交](../../../../../../../plugins/homecli/src/engine/sessions.ts#L1621-L1653)

## 其他已发现的义务

以下是待证明的实现级义务。现有回归或应用验收为可信的代码映射和重放入口。“目标”表示预期合同，遇到可重放反例须保留差异和修复决定。

| ID | 断言或前置条件 | 代码、反例操作和证明路径 |
| --- | --- | --- |
| K1 | 对任一启停世代，一个能力至多有一个活动 handler；旧 disposer 无法注销新拥有者 | Kernel `define.ts`、`plugin-manager.ts`、`context.ts`。枚举 enable 失败、并发 disable、再 enable、外部安装失败与确认；对照 handler、known name 和 service 三种状态 |
| K2 | 同一 Vault 实例、主体、能力、意图和输入的持久重放复用受理结果；主体不同不可认领，未知结果不能盲重试 | `operation-receipts.ts`、`dispatcher.ts`、`apps/engine/test/write-boundaries.test.ts`。两主体、丢回复、受理后崩溃、重启及失效授权的状态模型 |
| K3 | 停用、撤权、删除、过期后，缓存和已受理操作在提交/返回/重放前执行对应的现行检查 | `kernel/src/knowledge-access.ts`、`exposure.ts`、Dispatcher。交错请求、收紧策略和提交；比较结果、事件以及普通查询/历史/回执三种观察口 |
| K4 | Vault 同一目录实例至多一个有写权的 Engine；只读模式不能写或发起业务发生 | `vault.ts`、`engine-endpoint.ts` 和 Engine supervisor。以独立进程覆盖锁、陈旧描述符、重启与关闭先后次序 |
| V1 | 相交路径上的并发写入按提交序交错；错版本拒绝，失败或取消不留下半次替换 | `commit-queue.ts`、`write.ts`、`operations.ts`。父子路径、文件改名与崩溃前后对照真实磁盘；区分同进程队列和跨进程写锁假设 |
| V2 | 建索引期间的自写及外部变化，完成后在新树、全文索引和元数据中可见；取消保留旧内容索引 | `vault-index.ts`、watcher。对快照/建索引/监听启动/dirty 重放逐步插入改名、删除、同大小写路径变动或失联目录 |
| V3 | 读取范围、字节上限、链接和目录边界对于各入口相同；源数据不能借通用 API 越过知识策略 | Vault `paths.ts`、`read-asset.ts`、Kernel 的 vault 能力。对拒绝、截断与碰到文件被替换时的返回建立谓词，并用现有拒绝用例重放 |
| V4 | 导出快照所有被承诺的文件有匹配散列；中止、冲突与恢复不污染当前目录 | `vault/src/package` 和 Engine `registerPackageCapabilities` 装配。对阶段性失败建立目录内容差分；行使各插件的选择/验证端口 |
| N1 | 知识发布可见时其清单、代次和证明匹配；已提交稳定意图只产出一份回执 | `KnowledgeWriter`、`OperationLog`。从 prepare、文档、指针、finalize、proof 各边界故障恢复；用现有 `knowledge-publication.test.ts` 重放 |
| N2 | 标识随允许的改名/移动保留；批注、附件、档案引用和文档标签仍绑定原文档 | Notes service、archives、comments。两个同名文件、大小写改名、打开标签、引用重写和回滚联合验证 |
| N3 | 可见搜索集合先于排序确定；不可见文档不改变该主体可见的分数、计数、摘要或引用 | `SearchIndex.query({allow})`、Notes `KnowledgeRecall`、Kernel 知识守卫。对同一公开语料任意增加受限语料做非干扰对照，分页、严格/宽松查询分支均查 |
| N4 | 来源撤回、忘记或换代后，旧向量、词法索引和历史输出不能复活旧内容；构建取消释放旧资源 | Notes `knowledge/search-index.ts`、`forget.ts`、Wiki history/sync。交错两代构建、撤权、旧任务完成与重启，检查所有派生视图 |
| N5 | Inbox 的一个未撤销转换意图至多关联一个目标；未知结果保留原绑定，显式撤销才建立新意图 | `InboxService.convert/change/undo`、Notes 原子回执、Tasks 保留 ID。模拟写目标后丢回复、回填冲突、不同输入、重启、停用。静态读写搬迁及本轮定向用例不能代替全序列证明 |
| S1 | 修订、来源启用、当前 owner、全局暂停和取消信号必须共同允许该次自动受理 | `PeriodicPlans.run/current`、`ScheduleGate`。两个 owner、两个修订、两种来源状态，在 claim 之前/之后分别撤销。P2/P4 各自只覆盖一个组成部分 |
| S2 | 同槽实时触发与补跑按原身份对账；手动发生有独立身份；未知外部结果重启后仍可核实 | Scheduler、periodic plans、reminder deliveries、task-scan occurrences。模拟睡眠/跨时区、动作已送达但回执丢失与暂停恢复 |
| S3 | 来源页与中心查同一计划；停用来源不制造私有计划，来源恢复后仅按有效窗口安排 | 5 个 `PeriodicPlanSource` 和任务跟进/提醒。清点动态端口并测双页面旧修订冲突；工作台全局时区、源业务账期、DST 和日期回拨分项建模 |
| T1 | Tasks 的输入修订、执行与回执身份相配，旧回执或重复回执不能改写另一次任务 | Tasks `dispatch.ts`、`receipt-inbox.ts`、homecli 回执端口。用两个任务、两个 dispatch、乱序答复/取消与重启做状态搜索 |
| T2 | 同一 Vault 中反向并发新增至多一个提交，任一可查询图的边都在现存端点间且无环 | 真实 Tasks 图、批量、系统删除端口与恢复日志。删除待核实的存储引用保留并门控派发。见 T2 证明 |
| T3 | 首发前重验前置、`startAt` 与配置，同一 `dispatchId` 至多送达一次 | 真实发生、派发与回执日志，执行端证据与最终提交相邻性是证明前提。见 T3 证明 |
| H1 | homecli 的 Vault、机器、Space、终端和附着租约一致；关闭一个观察者不终止其他使用者 | `terminal-bridge.ts`、`target-workspaces.ts`、`herdr-client`。交错共享附着、失联与重开，用终端尾序号及存活进程校验 |
| H2 | SSH 信任和资源授权按连接主体执行；流分片保持字节/顺序，重连、慢读和关闭回收拥有的资源 | SSH manager、terminal bridge、文件/转发/monitor 端口。记录身份绑定、序号、文件散列、FD 和外部进程；协议/OS 层行为标明假设 |
| L1 | 同一已入账身份不能重复记账；金额、币种和业务日期在导入、汇总、冲销中一致 | Ledger recurring、imports、reconciliation、reports 的数据库事务。用相同发生叠加重试，校验明细、余额和报表守恒 |
| M1 | Mail 的账号、邮箱/UID 身份、同步游标与缓存关联；未知发送不变成新的发送 | Mail 账号、同步来源、草稿和发件。用两个账号共享显示名、断线和部分同步重放；真实服务只在明示的环境验证 |
| G1 | 恢复的 Git 版本匹配用户选中的对象；待写历史不能失去，冲突和知识受管状态真实可见 | Versioning history、conflicts、pending-history、知识同步策略。交错外部写与快照，重启后按原版本核实 |
| C1 | 锁定/注销后不再返回明文；保险箱密文与私有模块凭据各有明确生命周期 | Safe store、Engine credential host、各领域专用操作。对锁定、并发读取、旧会话、导出和日志验证可观察输出；系统钥匙串作为外部假设 |
| W1 | 文档关闭、切库、断线重连只释放原实例，已保存状态与真实提交相配；IME/撤销/选择语义等价 | 桌面 exit 协议、Workbench client、Notes session、editor/host。两个文档、在途保存、点击关闭与断线组合；用 DOM/文件/回执三方核对 |
| W2 | 领域停用后核心仍能启动；受邀 Web、桌面、CLI、MCP 对同操作遵守各自权限和数据投影 | Engine、Web share/邀请、CLI main、Kernel MCP。冻结四种入口的成功/失败、复用不同主体和刷新后重放 |
| D1 | 每个分发平台的必需资源可离线访问，平台载入的 native 二进制及 CLI 与清单相符 | electron-builder、before-pack、ASAR、原生助手。机器可检查四种制品清单和散列；真实载入、字体、PDF、PTY、向量和签名/安装行为还需实机 |
| D2 | 外部插件作用域释放后无法继续发布或持有旧资源；冲突安装原子撤回，新安装不夺取现有名称 | Kernel external plugins 与样例清单，验证失败、卸载、重装和命令依赖；与 P1 的内置静态全集分别取证 |
| D3 | 增量生成和去冗余保留运行时动态入口、上游补丁、样式、离线资产和指南中的用户选择 | 生成指南、CSS/ASAR 检查、打包 extraResources、vendor replay。用真实包查动态加载，再以运行和 UI 对照补静态死代码分析的盲区 |

## 如何继续枚举与证明

从每个公开入口沿注册 → 准入 → 变更 → 持久化 → 投影/事件 → 恢复/释放追踪。检查 `beforeCommit`、队列、唯一键、时间比较、ID 映射、权限重验、缓存失效和错误分支；异步等待前后的状态分开记录。每个归属域回看其独立写者、备份/恢复及外部工具。把遗漏的动作用新 ID 补入上表，注明首个真实调用方。

有限清单可穷举；互斥、重试与崩溃序列以模型检查并用生产队列/SQLite 重放；对任意序列长度的性质用归纳并写清实现映射；外部服务、公平性、OS 和加密原语列为环境假设。反例先确定属于实现、模型或环境。状态/边预算耗尽、前提未证、未达分支和单元测试通过都要保留独立状态。每次分类结果记入对应票的同名报告。[计划](plan.md)
