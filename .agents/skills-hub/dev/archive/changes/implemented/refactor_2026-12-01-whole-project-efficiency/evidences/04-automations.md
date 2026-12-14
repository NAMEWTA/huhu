# 04 从来源设置到一次业务发生的验收记录

已验证优化。暖态的 250 项周期计划目录每次少预编译 500 条 SQLite 语句，列表完全一致。引擎入口 p50 从 11.794 ms 降至 9.512 ms，9 对均缩短。正式基线为 `d9b3eb9a`。Lead 已在阶段二候选复测，见文末。

[实施票](../tasks/04-automations.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

改动位于 `plugins/automations/src/engine/periodic-occurrences.ts` 与 `plugins/automations/test/periodic-plans.test.ts`。持共享验证锁执行 `plugins/automations/test/periodic-plans.test.ts`，2 项通过，覆盖数据库由缺失到创建、独立写端提交可见、最近插入顺序及关闭。`plugins/automations/test/scheduler.test.ts` 14 项通过。

原始 A/A 与 A/B 位于 `temp/dev/2026-12-01-whole-project-efficiency/t296/automations-{aa,ab}.out`。同一夹具 250 项计划、750 条发生，每侧 9 次正式样本，p95 为 15.533 → 10.868 ms，成对差为 −6.021 至 −0.926 ms。两侧每 60 次空闲周期检查均尝试读取 180 次且无计划文件，250 项未到期时均读取 120 次共 12,358,200 字节。真实系统唤醒、休眠或回拨以及五个来源的桌面/Web 和 D12 对照仍待验收。

阶段一前的真实门控、日历窗口、SQLite 发生日志与定向周期计划用例见不变量报告。固定提交上 103 个文件的 174 个字面计时命中已分组登记。[逐文件清点](../scheduling-audit.md)

定向命令 `pnpm exec vitest run plugins/automations/test/periodic-plans.test.ts`，1/1 通过。同计划不同修订的受理、停用、发生所有者及 tombstone 均进入现有用例。另以真实门控覆盖 16 条历史、64 次设置与重新打开、9,792 次时间槽/日历成员判定；SQLite 两个 ID 有 13 个可达状态、65 条转移。恢复等时槽和重复占用均有故意破坏后的反例。

## Lead 阶段二候选复测（2026-12-04）

同一探针在候选检出复测：暖态目录中位 11.950 → 7.566 ms（1.58×），空计划 1.04×，未到期 1.00×。改动文件散列与本票登记一致，完整套件通过。[21 结算](21-integration.md)
