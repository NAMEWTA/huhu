# ef20 T2/T3 可执行验证 · t299

工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，基线 `dd60c31b29e9d275a887703e76d57061d099ea6b`。共享工作树还有其他效率票的未提交改动。本次只负责证明脚本、T2/T3 登记和下列 Tasks 回归改动。

## T2 · 依赖图

令 `V` 是同一真实 Vault 路径下当前能按稳定 ID 唯一读取的任务，`E = {(a,b) | a,b ∈ V ∧ a ∈ b.prerequisiteIds}`。对任意有限合法初态 DAG、合法的新 ID 和受支持 Tasks 写入序列，任何可观察的发布/恢复前缀中，`E` 无环、边的端点均在 `V`。对任意不同的 A 与 B，从同一图版本并发加 A→B、B→A，实际关系提交数 ≤ 1。这里把重新读取已有边返回的 `changed=false` 视为幂等重放。

单边更新持 Vault 真实路径队列，从同一快照验证端点、版本与 B→A 的可达性，在文件替换前重验读集。基图无环时，加入 A→B 产生的每一新环必经过该边，去掉它便是旧的 B→A 路径。删边或暂缺端点只取子图。创建任务只给新节点接入现有前置。批量串联对整个叠加图判环，每个写入前缀只引入最终图的边。分类复制发布源子图的新 ID，前置先于后续，恢复时反序撤掉副本。以上是对任意规模状态的归纳条件，三任务有限搜索用于核对生产实现。

正常删除先写尝试记录，系统确认移除后才清引用。最小见证是 B 引用 A，宿主已移走 A 且尚未保存确认时，B 的 Markdown 仍含 A 的 ID。这遵循 S2 的保留及逐项核实语义。公开图不发布这条边，恢复标记使 B 保持不可派发，核实后清除引用。若把 T2 扩展为每个原始 Markdown 字节状态都要求端点存在，该命题在这条合法路径上不成立。

| 转移或观测 | 生产映射 |
| --- | --- |
| 正常 writer 锁、读写队列与图查询 | `packages/vault/src/vault.ts:195–225`，`plugins/tasks/src/engine/task-dependencies.ts:10–19,56–81`，`plugins/tasks/src/engine/service.ts:329–359` |
| 版本、端点和可达性 | `plugins/tasks/src/engine/task-dependencies.ts:84–101`，`plugins/tasks/src/shared/dependency-index.ts:18–55` |
| 任务创建与批量串联、复制 | `plugins/tasks/src/engine/service.ts:364–402`，`plugins/tasks/src/engine/task-batch.ts:63–104,224–343` |
| 同文件替换、日志逐步提交与重启恢复 | `packages/vault/src/semantic/repository.ts:152–165`，`packages/vault/src/write.ts:199–243`，`packages/vault/src/operations.ts:191–275,454–477,521–533`，`apps/engine/src/boot.ts:232` |
| 确认删除与恢复冻结 | `plugins/tasks/src/engine/task-deletion.ts:180–219,264–385`，`plugins/tasks/src/engine/task-recovery.ts:74–101` |

## T3 · 首发资格和至多一次投递

对同一 Vault 中任意合法且未送达的首次输入 `(taskId, inputRevision, inputHash)` 和任意 `dispatchId`，在开始提交输入的最终准入点，前置必须仍完成，当前时刻须达到 `startAt`，执行配置须有效。同一 `dispatchId` 的输入送达次数 ≤ 1。可以重新尝试有可靠证据为未送达的请求。一个迟到、重复或异绑定回执不能增加送达次数或给其他执行增加结果。

初始没有受理记录。发生冻结前在当前规则及图队列下重新选择。Tasks 使用 `dispatchId → eventId` 独占创建带请求摘要的密封文件。受理至 `pending`，`claimed` 持久化本机认领，`sending` 在外部开始前落盘。最终准入比较原任务、原轮次、原尝试、原输入和规则资格，并在提交点重查依赖、时间和配置。结果未知或进程中断后的 `sending/unknown` 走对账。只有确证未投递，状态才可回到 `claimed`。已确认状态在原执行绑定上单向推进。收件箱按回执 ID 独占写入，重开后检查原执行身份，消息按稳定派生 ID 写入。按这些转移归纳，已经产生送达的 ID 不再满足首次提交条件。

| 转移或观测 | 生产映射 |
| --- | --- |
| 实时筛选、计划门控、冻结和重放 | `plugins/automations/src/engine/service.ts:355–403`，`plugins/automations/src/engine/task-scan-occurrences.ts:260–290,345–449,493–524`，`plugins/automations/src/engine/index.ts:359–360` |
| 受理、摘要核对与唯一派发文件 | `plugins/tasks/src/engine/dispatch.ts:675–683,723–815`，`plugins/tasks/src/engine/dispatch-store.ts:135–137,374–405` |
| 当前资格和最终检查 | `plugins/tasks/src/engine/service.ts:100–115`，`plugins/tasks/src/engine/index.ts:769–786,1005–1006`，`plugins/tasks/src/engine/dispatch.ts:1405–1538` |
| 重开、归属与对账 | `plugins/tasks/src/engine/dispatch.ts:1117–1167,1263–1273,1337–1364,1548–1588` |
| 迟到、重复与异绑定回执 | `plugins/tasks/src/engine/dispatch.ts:279–286,509–517`，`plugins/tasks/src/engine/receipt-inbox.ts:159–196,307–346` |
| 生产执行端调用和发送界线 | `plugins/tasks/src/engine/agent-dispatch-executor.ts:47–64,198–223`，`plugins/homecli/src/engine/index.ts:203–224`，`plugins/homecli/src/engine/dispatch.ts:290–292,387–425`，`plugins/homecli/src/engine/sessions.ts:1621–1653`，`plugins/homecli/src/engine/remote-task-dispatch.ts:291–317` |

## 故障模型与未覆盖前提

脚本只在私有临时 Vault 中写入。有限动作包含同 Vault 请求并发、重复提交、每个被枚举的持久写入之后进程中断、重启后重新受理/对账、迟到和重复结果。OperationLog 切点包括准备、暂存身份已入日志、发布后未确认、逐步确认和提交记录。中断时绕开旧实例的异常回滚，在同一目录用新实例运行真实恢复。系统删除以临时目录内移动作为替身。Tasks/Automations 的恢复在真实日志和文件上重开。T3 投递端口记录调用及接收次数，能控制未送达、确认丢失、未知和迟到；端口主动调用真实 `finalAdmission`。

仍依赖 Vault 单写者、无外部并发篡改或 ID 冲突、原子写入和正确的文件系统身份、可靠的 `not_sent` 以及实际执行器遵从最终准入。命题的发送观测点是提交首份输入，远端收到字节的时刻受传输影响。未注入底层任意指令间、绝电、磁盘损坏或外部写冲突。未重验真实 OS 回收站、跨进程锁争抢、HomeCLI/远端执行器、已有运行的续轮/显式重试，以及 S7 更广的跨文件 UI 快照原子可见性。

## 缺陷及回归

分类复制原先按仓储文件名顺序发布。最小案例中，`A dependent` 指向 `Z prerequisite`。复制时先发布 A 的新 ID 文件使其暂时指向尚不存在的 Z 副本。已有恢复日志能回滚整次复制，发布前缀仍会出现缺失前置。回归用例在真实 `OperationLog.afterPublish` 读取仓储，检查每次发布后所有副本前置已出现，并校验最终 ID 重映射。修复重用依赖索引的拓扑排序，在文件发布层先写前置，再写后续，保留各任务的原排序字段。T3 暂未发现已确认的产品缺陷。

修复前用例观察到 `[[ "A dependent" ], [], []]`，期望值为 `[[], [], []]`。Vitest 报 1 个失败，外层命令退出 126。修复后同一用例 1 项通过，退出 0。修复在 `plugins/tasks/src/engine/task-batch.ts:300–339`，复用 `plugins/tasks/src/shared/dependency-index.ts:82–97`。回归在 `plugins/tasks/test/task-folder-copy.test.ts:8–51`。

## 运行证据

Linux 本机使用 Node 24.22.1、pnpm 12.10.1 和 Vitest 3.2.7。每项验证通过共享锁串行运行。Vitest 使用一个线程 worker，每次一个文件。实际命令经本票 `verify.sh` 在取得锁后复核 12 GiB 内存和磁盘门槛，以下为等价的重跑命令。

```bash
flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 node .agents/skills/dev-formal-verify-huhu-domains/check.mjs
flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/tasks/test/task-folder-copy.test.ts --pool=threads --maxWorkers=1 --no-file-parallelism
flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/tasks/test/service.test.ts --pool=threads --maxWorkers=1 --no-file-parallelism -t '并发互连|复制分类|批量串联|分类系统删除|未收到系统回执'
flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1 pnpm exec vitest run plugins/tasks/test/agent-dispatch-executor.test.ts --pool=threads --maxWorkers=1 --no-file-parallelism
```

| 运行 | 输出 |
| --- | --- |
| T2 | 25 个可达 DAG、450 条增删转移、3 项 writer 检查、2 种反向并发顺序。单边 2 个切点、串联 8 个、复制 14 个、删除 11 个 |
| T3 | 36 种准入交错、11 个派发及回执切点、4 个扫描持久切点、1 次冻结后撤销 |
| 已有检查 | 11 个插件的 647 项能力归属、16 条暂停历史和 64 次状态落盘、9,792 次槽判定、13 个发生日志状态及 65 条转移、65 种快照次序与 520 次前缀判定 |
| 故障注入后复验 | 4 个既有变体和 3 个本票变体全部被拒绝，恢复正常源码后 `recheck: passed`，命令退出 0 |
| 定向单测 | 新回归 1 项通过。Tasks service 相邻路径 5 项通过、56 项按过滤器跳过。派发适配器 4 项通过。三次命令均退出 0 |

11 个派发及回执切点分别为签名密钥、pending、claimed、sending、执行端已收但确认未回、unknown、running、首次派发评论、结果收件箱 pending、结果评论、结果收件箱 delivered。4 个扫描切点分别是冻结后、Tasks pending 落盘后、发生明细已受理后、发生完成后。定向适配器用例另核对原生和远端模式的发送参数、原输入与回执证据匹配。

生产源码变体只在独立临时目录加载，运行后清除。失败输出如下。

```text
T2 移除 TaskDependencies.assertEdge 的可达性拒绝
Missing expected rejection: T2 A→B then B→A: cycle write must be rejected

T3 移除 TaskDispatch.finalAdmission 内的当前资格检查
T3 desktop prerequisite final-admission
+ actual - expected

+ 'running'
- 'blocked'

T3 将 TaskDispatch.advance 对 sending/unknown 的 inspect 改为 dispatch
T3 provider-accepted: same dispatchId delivered more than once

2 !== 1
```

证明首轮运行时，逐模块创建的 TypeScript 加载命名空间使 Tasks 与 Automations 取得不同的 `HuhuError` 类。冻结后的真实受理拒绝无法被 Automations 的 `instanceof` 识别。检查程序已使用与应用模块组合一致的共享命名空间重跑，该失败归属于检查夹具。源码未因此改变。

原始输出在 `/home/wta/projects/huhu-program-work/temp/dev/2026-12-01-whole-project-efficiency/t299/` 下的 `proof.log`、`proof-loader-initial.log`、`folder-copy-before.log`、`folder-copy-after.log`、`tasks-adjacent.log` 和 `dispatch-adapter.log`。同目录 `proof-sources.sha256` 记录运行时实际源文件摘要，复核一致。实际覆盖代码包含共享工作树当时已有的相关变更，详情以该摘要为准。

## 未运行的验证

本票未运行 E2E、构建、打包、全仓类型检查、lint 或 knip。系统回收站、独立进程争抢、断电和外部执行器的实机行为仍属上述未覆盖范围。临时 Vault、变体和本票验证进程已收回，未创建额外 worktree 或 worker。

## Lead 验收

- 2026-12-03 Lead 验收通过，清单标 `done`。核对了 t299 原始日志（proof.log `recheck: passed`）、invariants.md T2/T3 段与 task-batch.ts 拓扑发布修复及回归单测；结论将写入效率 Change 的 `evidences/20-proof-closure.md`，代码与登记随阶段二整批提交。终端回收。
