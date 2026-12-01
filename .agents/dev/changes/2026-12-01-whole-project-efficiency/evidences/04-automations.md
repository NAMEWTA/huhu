# 04 从来源设置到一次业务发生的验收记录

部分验证。真实门控、日历窗口、SQLite 发生日志与定向周期计划用例见不变量报告。固定提交上 103 个文件的 174 个字面计时命中已分组登记。间接计时、休眠/回拨、全部来源运行时行为与空载收益仍待验证。[逐文件清点](../scheduling-audit.md)

[实施票](../tasks/04-automations.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

定向命令 `pnpm exec vitest run plugins/automations/test/periodic-plans.test.ts`，1/1 通过。同计划不同修订的受理、停用、发生所有者及 tombstone 均进入现有用例。另以真实门控覆盖 16 条历史、64 次设置与重新打开、9,792 次时间槽/日历成员判定；SQLite 两个 ID 有 13 个可达状态、65 条转移。恢复等时槽和重复占用均有故意破坏后的反例。
