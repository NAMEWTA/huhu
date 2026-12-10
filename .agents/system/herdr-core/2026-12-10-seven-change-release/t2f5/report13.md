# Task13 · 计划回归用例迁移

t2f5 在 `batch/seven-plan-test-consumers` 提交 `33b19ca3b7542301cd06df421132895f78b6e30a`，父提交为 task12 的 `5d91dd08a19b0f2e9f020cdd3a5f9ba5d993dc53`。改动限于票内五个测试文件，工作树干净。

## 已交付

- Shell 首页和 Engine F32 用真实专注计划的修订执行 update，修改 trigger.at。保留到点通知、正常暂停与停机跨过截止时间后结算一次的断言。验收文件中另一处 F32 同时修正了请求的幂等键位置。中心写能力采用 handler 幂等，操作标识在输入 intentId 中，传输层另用 idempotencyKey。领域知识任务仍使用持久 intentKey 验证重复请求。
- GitPlan 在临时裸仓库和真实 Vault Git 仓库上配置完整同步。目录分别核对拉取 60 秒、完整同步 120 秒。暂停拉取后用旧修订恢复须返回当前修订冲突，来源页读取的另一个计划保持原身份、修订及启用意图。
- CLI 常驻引擎用一次性排期启动真实在线通知；再创建两个任务提醒、暂停其中一个、关机跨过到期时间并重开，核对实际通知。ACC-TK-07 通过 reminderTaskId 查询同一任务计划、修订和已完成发生。Herdr 等待观察改用 homecli.observe.status，并从通知链接回读同一修订的定时发生，保留通知和任务各一次的断言。AW6 使用固定提示词用户计划及 policy.allowedOperations。
- 知识用例以来源、目标和真实修订识别四个内置计划，按允许修改的秒数字段调整为 30 分钟。回读发生和效果分别核对 no-change 与 completed，保留并发重试、真实 HTTP 请求关闭、跨 Vault、停机脏队列唤醒和禁用调度器等断言。内置计划禁止删除，因此在同一真实引擎上增加一个用户抽取计划，授权新资料后删除正在处理它的计划，核对中断、重启后的 retired 状态以及拒绝再次运行。

## 实际验证及待复验

五个 TypeScript 文件分别通过语法解析，git diff --check 通过。未获测试时段，未运行 Vitest、Playwright、构建或全仓检查。建议 Lead 串行执行 apps/cli/test/engine-lifecycle.test.ts 的常驻 Engine 用例、apps/engine/test/engine.test.ts 的 ACC-TK-07／F32／B04a/B07／AW6、plugins/notes/test/knowledge-jobs.engine.test.ts；桌面验收执行 tests/e2e/shell.spec.ts 的 ACC-WB-06 和 tests/e2e/workflows/acceptance.spec.ts 的 GitPlan、F32。B04a/B07 需真实 Herdr。

两项产品风险已告知 Lead，保留原回归要求，尚无运行结论。

- AW6 要求停用绑定的 provider 后同一计划立即显示不可用。workbench-plans.ts 的 prompt availability 只调用 sessions.hasSpace；只要工作区仍在，静态实现将报告 ready。
- 知识任务要求显式取消、暂停或删除后中止正在等待的模型请求并投影 cancelled。jobs.ts 显式取消会 abort 活跃 controller，但执行者把 skipped 回执投影为 no-op；plan-records.ts 的 replacePlan 直接取消的仅有 claimed/waiting 发生。需要分别观察正在网络等待的请求是否关闭，以及发生的最终状态。内置计划本身的删除拒绝符合登记的操作策略。

## 范围外的旧消费者

- tests/e2e/workflows/engine-lifecycle.spec.ts 仍调用 createTaskReminder，并按旧 PlanSummary 和顶层 PlanOccurrence 读取跨客户端重启结果。
- tests/e2e/knowledge/knowledge-plans.spec.ts 仍断言顶层 timing/plan 并尝试从 UI 删除内置计划。tests/e2e/ssh/monitoring.spec.ts 用空输入调用现要求 limit 的 plans.list。tests/e2e/agents/homecli-machines.spec.ts 调用已无注册的 plans.readObservation。
- tests/e2e/workflows/t3-ui-03-tables.spec.ts 仍拦截旧 runs.list/read。packages/workbench/test/engine-client.test.ts 出现旧 read/preview 缓存键；plugins/automations/test/plan-directory.test.ts 构建旧 PlanSummary。后二者是测试夹具引用，需按对应组件或缓存职责判断。
- plugins/tasks/test/automation-task-chain.test.ts、plugins/automations/test/fixed-terminal-plan.test.ts 以及本票 engine.test.ts 的相关否定断言均在检查退役能力不存在，应保留。
