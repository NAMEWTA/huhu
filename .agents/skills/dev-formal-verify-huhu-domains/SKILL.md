---
name: dev-formal-verify-huhu-domains
description: 在 Huhu 能力清单、自动化门控或发生日志、知识快照枚举、任务依赖和首次派发变更时，复核真实实现的有限状态检查、归纳前提与故障变体。
---

# 检查 Huhu 领域不变量

从仓库根执行 `node .agents/skills/dev-formal-verify-huhu-domains/check.mjs`，按当前 Change 的验证锁与根项目资源约定串行运行。依赖当前锁文件已有的 TypeScript loader、Node SQLite 和工作区依赖。临时 Vault 和源码变体在操作系统临时目录创建并清理。结果为 JSON，错误、断言和映射漂移以非零退出。

| 修改触发点 | 检查和范围 |
| --- | --- |
| `plugins/*/huhu-plugin.json`、Kernel `CapabilityRegistry.declare/knownPlugin`、`mcpToolName` | 遍历内置清单，检验能力名归属、外部工具名唯一性及完整登记。动态外部清单、活跃 handler 与权限策略另验 |
| `plugins/automations/src/engine/schedule-gate.ts` | 四个严格递增 UTC 时刻，每次可设暂停或恢复，覆盖重复设置，每步从实际文件重开。逐槽检查严格恢复边界、持久化的最后变更时刻，以及陈旧修订重放和反向操作的拒绝。旧周期来源的窗口已随其唯一生产调用者退役。并发写者、倒拨和崩溃落盘另验 |
| `plugins/automations/src/engine/plan-database.ts`、`plan-journal.ts` 和 `plan-records.ts` | 对同一计划的一次排期和一次手动请求枚举 25 个联合状态。从真实 SQLite 重开，逐边检查重复领取、发生阶段、单/双效果键、过时回执、冻结输入和历史。见 [#24 03/07 映射](plan-journal.md) |
| `plugins/notes/src/engine/knowledge/publication.ts` 的快照构造与 `entries` | 四个 Unicode/相邻路径的全部有序子集，八个前缀，外加重复路径拒绝。内容哈希、权限与任意发布事务另验 |
| Tasks `TaskDependencies`、`TasksService`、`TaskBatch`、`TaskDeletion` 和 Vault `OperationLog` | T2。以三顶点所有拓扑序为独立判定，检查所有可达 DAG 上的单边增删，在真实 Vault 重放反向并发、写后丢回复、串联、复制和确认删除的持久前缀 |
| Tasks `TaskDispatch`、`DispatchStore`、`TaskReceiptInbox`，Tasks `TaskAutomationRuns` 与 Automations `TaskScanSelector` | T3。真实扫描、受理、最后准入与恢复覆盖前置重开、未来 `startAt`、配置失效、可能送达、迟到及重复回执。执行端使用可观察的传输替身 |

同步起点为 `1646a500c1d6bb30fdd3cf09c8c002af010bbbf1`，另覆盖本次构造及枚举的直接循环改动。与该提交比较实际代码，先确认拥有者、动作原子性、谓词、标准 UTC 时间、SQLite 约束和输入范围，再更新同步记录。反例用控制台给出的动作和真实类重放。故障变体刻意绑定一处生产语句，源码改名或重构时先校准映射；若变体未被捕获，保留失败并检查属性遗漏。

T2/T3 的切点映射以阶段一 `dd60c31b29e9d275a887703e76d57061d099ea6b` 和同批已验证的任务、Vault 写入改动为依据。`task-invariants.mjs` 对真实日志完成的写入和文件发布取样，在同一目录上用新实例重开，保留 inode 以调用实际恢复。检查未模拟断电、任意外部文件改写或原生和远端收到输入。更新时核对三处源码变体均被属性断言捕获，撤回变体后计数一致。

各属性的推导、外部假设和后续证明义务在 Change 内维护。[属性与代码映射](../../skills-hub/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/invariants.md) · [检查程序](check.mjs)
