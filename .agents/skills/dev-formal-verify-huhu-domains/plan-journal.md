# #24 03/07 发生与效果映射

生产基线为 `b79ec255b32806335021f80aaa7a04bdb59a8adb`。Lead 可在干净候选上运行 `node .agents/skills/dev-formal-verify-huhu-domains/check.mjs --plan-journal` 单验发生映射。默认入口还运行门控、知识、能力归属与 Tasks 的检查和故障变体。

[有限状态检查](plan-journal-invariants.mjs) 对同一计划修订使用一个排期槽、一个主体的手动意图。两者分别有未领取、已领取、已派发、已受理、已完成五态，受理和完成对应同一 acknowledged 阶段的两个状态。BFS 从两个请求都未领取出发，每个联合状态取最短前缀，在独立 Vault 的 SQLite DELETE 库上重放每条出边。重复领取、重复受理、拒绝错误回执和重开都是可观察的自环。非空前缀提交后也会先关库、重开再走出边。

| 属性 | 生产映射与比较 |
| --- | --- |
| 原始请求唯一 | [建表与事务](../../../plugins/automations/src/engine/plan-database.ts)、[insertOccurrence](../../../plugins/automations/src/engine/plan-journal.ts)。模型按请求名保存状态，真实 UUID 在首次领取时绑定，重复提交应返回空。验证两个键各自的身份、冻结输入引用及内容。 |
| 过时写入无副作用 | updateOccurrence 按原 phase/state 比较更新。用真实已派发快照在受理后提交、真实已受理快照在完成后提交，核对返回值、发生及效果明细。 |
| 效果身份与结果 | acknowledgeOccurrence 接收单效果回执或两个带子键的效果。完成时调换双效果顺序，对每个期望键独立推导摘要 ID，核对持久条数、归属与状态。已建立单/双键集后，替换同数量的键或给双效果追加第三键均应整笔拒绝。 |
| 重开后读取 | journalEntry、readHistoryPage 及 [readPlanOccurrence、latestPlanOccurrence](../../../plugins/automations/src/engine/plan-records.ts) 读取原库。每条边核对两个请求及全计划历史次序、最近发生与时间。 |

五个变体分别弱化排期唯一键、手动唯一键、CAS 阶段、CAS 状态、已有效果键集。预期反例分别以第二次相同领取、受理后使用派发快照、完成后使用受理快照、受理后换效果键触发。程序只接受命中相应轨迹的属性断言，输出实际轨迹并重跑原始实现。

前提为固定计划、修订、时区、合法主体及回执，两个互异时刻，每步一个完整事务，UUID 与哈希无碰撞。计划父行直接建样。有限枚举覆盖该动作表；SQLite 断电、并发持锁、同 phase/state 内元数据版本、调度器授权与外部执行端送达次数另验。Tasks T3 仍通过旧 AutomationsService.withTaskScanSelection 建立扫描夹具，C01 交权及旧服务移除时须同步核对 T3，再以默认全套入口复验。
