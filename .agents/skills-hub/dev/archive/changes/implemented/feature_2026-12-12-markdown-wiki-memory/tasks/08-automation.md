# 08 通过自动化中心按时归档并核对结果

**待实施。** [A2 触发与资格](../archive.md#a2-触发与资格) · [A5 验收时间线](../archive.md#a5-验收时间线) · [调度选择](../decisions.md#d4-调度与整理资格分开)

**直接依赖**　[07](07-consolidation.md) 的可重试归档批次、状态和业务回执。交付无人操作时的周期处理，以及工作台和自动化中心对应同一发生的记录。

**代码入口**　`plugins/notes/src/engine/knowledge/{jobs,run-context}.ts`、`packages/contracts/src/knowledge-capabilities.ts`、`plugins/notes/src/ui/KnowledgeJobs.tsx`，沿用 `plugins/automations/src/engine/{plan-service,plan-scheduler,plan-journal}.ts`。使用现有内置目标和动作、可信的手动标志与执行前复核。去掉有记忆行就触发整理或整理落回提取的路径。保留任务暂停、调间隔、单次运行、取消和查看结果。计划启用与来源授权分别处理。

## 验收

- [ ] 在[工作台自动化详情](../../feature_2026-12-12-workbench-ui-ux/tasks/11-automations.md)和 `KnowledgeJobs` 核对同一计划和发生，开插件后内置整理仍初始暂停。交给[性能 08](../../refactor_2026-12-08-whole-system-performance/tasks/08-terminal-ssh-and-automation.md)检查、真实归档和重试三类输入，按窗口分别核算耗时和资源。
- [ ] 以真实调度服务和可控时钟执行 A5 各行，含首次起算、恰好达到阈值、同范围去重、跨时区、休眠或重启后有限补跑，及新会话不依赖打开知识库页面。
- [ ] 调度器、模型或权限不可用时给出可理解原因。两个入口的手动操作均可在暂停时运行一次，不修改排期。用户另建计划不会绕过资格或重复消费。
- [ ] 两边核对计划 ID、发生 ID、成功时间、操作计数、等待与重试结果。运行中改计划、切库、禁用或撤权后，迟到结果不提交。检查没有新增定时器或外发原文的日志。

**验证入口**　扩展 `plugins/notes/test/knowledge-jobs.engine.test.ts`，拟新增 `plugins/notes/test/knowledge-archive-schedule.engine.test.ts`。联合现有 `plugins/automations/test/plan-journal-recovery.test.ts` 校验发生恢复。更新 `tests/e2e/knowledge/knowledge-plans.spec.ts`，补“自动归档达到双门槛后只发布一次”和“暂停时从两个入口立即整理”。
