# M7 整理计划、手动发生与重试

为 notes 注册来源与目录映射，支持审查和修改计划、在暂停时手动发生。摄取、归并、反思、升降级及维护各用有界工作，保留 lease/fence/checkpoint/cite 信号。

- 规格定位为 §11、§16、U09，行为及验收定义以[正式规格](../spec.md)为准。
- 责任范围为Automations 来源与有界整理。直接依赖为[M4 从显式保存到核心快照](M04-explicit-memory.md)、[M5 从已授权历史得到可审核候选](M05-evidence-ingestion.md)。
- 对应验收为 A41、A42、A43、A44、A50、A71。跨入口最终签收归 M11。

## 实施入口

[automation-plan.ts](../../../../../packages/contracts/src/automation-plan.ts) · [index.ts](../../../../../plugins/automations/src/engine/index.ts) · [periodic-plans.ts](../../../../../plugins/automations/src/engine/periodic-plans.ts) · [PlanDirectory.tsx](../../../../../plugins/automations/src/ui/PlanDirectory.tsx)

## 验收

- [ ] 同一计划暂停后运行一次，重试拿同一 occurrence，计划保持暂停；删计划并重启后不再生成。停用 Automations 时写读可用，手动整理显示 blocked。
- [ ] 模拟崩溃、旧租约返回、取消、缺模型及预算不足。重启从耐久待办接续，核实仅一次接纳、失败可重试或进入 dead-letter，旧工作者不能释放新租约。

[本票验收报告](../evidences/M07-automation.md)
