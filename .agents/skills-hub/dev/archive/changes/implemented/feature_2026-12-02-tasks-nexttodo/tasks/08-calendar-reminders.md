# 08　按选中日建待办，再从详情管理提醒

在月历选日期添加待办，再为同一份待办设置多条统一提醒。

| 实施约定 | 内容 |
| --- | --- |
| 规格 | S4 的月历、S6 的提醒、S7。[行为契约](../spec.md) · [产品决定](../decisions.md) |
| 直接前置 | [01](01-binary-completion.md)、[02](02-folder-library.md) |
| 复刻依据 | [固定提交与复用台账](../reuse.md) · [界面映射](../design.md) |
| 原型位置 | 月历选日、详情提醒和演练推进时间。[已确认的 v2 入口](../prototype/index.html) · [走查与确认范围](../prototype-review.md) |

拥有月历截止/完成日投影、选日预填、全局时区刷新和提醒联动。删除旧任务内提醒字段与导入分支，计划由 Automations 管理。

### 可观察验收

1. 跨月及 UTC 和台北跨日时，完成日随全局设置投影，自身截止的日历日稳定。继承截止不进入月格，同日完成/截止只列一次。
2. 从 12 月 4 日选中格录入并读回 due，点开详情多次设置提醒，暂停、修改可从中心定位同一计划及修订。
3. 同意图重交只有一个 planId。已完成、删除或暂停时不新递送，重开不能重复消费已递送或未知的发生。

### 接手位置与验证

[calendar.ts](../../../../../../../../plugins/tasks/src/shared/calendar.ts) · [TaskReminderPlans.tsx](../../../../../../../../plugins/tasks/src/ui/TaskReminderPlans.tsx) · [task-reminder-plans.ts](../../../../../../../../plugins/automations/src/engine/task-reminder-plans.ts) · [useTaskToday.ts](../../../../../../../../plugins/tasks/src/ui/useTaskToday.ts)

实施者可从 `pnpm exec vitest run plugins/tasks/test/tasks-module-time-zone.test.tsx` 开始，按行为缺口补定向用例，一次只运行一个文件。Lead 的实际 E2E 入口为 [automation-center.spec.ts](../../../../../../../../tests/e2e/workflows/automation-center.spec.ts)，场景「任务月历选日创建和统一提醒」为拟增或修订的用例名。相关布局落地前核对具体原型确认范围。真实结果回填 [同名报告](../evidences/08-calendar-reminders.md)。
