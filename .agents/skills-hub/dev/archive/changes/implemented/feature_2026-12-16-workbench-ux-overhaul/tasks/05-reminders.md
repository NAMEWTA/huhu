# 05 提醒属性直接管理排期

**已确认，待实施。** 在任务顶部看齐所有提醒并增改停删，自动化中心以同一 ID 和修订读取。

- 对照[规格 R](../spec.md#r)及[决定 D02，Q4](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 直接依赖[01](01-surface.md) 交付的Vault 时间投影、焦点与弹层规则。先按前票验收入口复核实际产物。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S00 提醒列表](../prototype/index.html#S00)、[S01 提醒入口](../prototype/index.html#S01)、[S14 计划与触发记录](../prototype/index.html#S14)。
- 见[设计 `03、05`](../design.md)与[plans.js](../prototype/js/plans.js)、[layers.css](../prototype/css/layers.css)、[pages.css](../prototype/css/pages.css)、[review.js](../prototype/js/review.js) 的 reminders、showPlan。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 plugins/tasks/src/ui/{TaskReminderPlans,TaskDetail}.tsx、engine/automation-plans.ts:59,86，packages/workbench/src/AutomationPlanFields.tsx，plugins/automations/src/shared/schedule-summary.ts。 [审计](../audit.md)记录了当前差距和调用方。

接管任务提醒与共享排期字段。按 Q4 同批调整 reminder 触发限制和中心可编辑范围，锁定来源，跟进仍一次。删底部旧区、UTC 拼接和整块技术披露。按完整查询计数、事件失效和引擎去重。

按审计表的分类负责 `AutomationPlanFields.tsx:434`、`AutomationPlanFields.tsx:439`。行号取自基线，合入前按符号复核。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/tasks-and-automations.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 分别准备 0、1、21 项，暂停仍计数，删最后一项可再新建；改期后中心与首页同值。每周跨区按墙钟触发，重复回执不会二次通知。
- [ ] 空时刻、旧修订、禁用、只读、任务完成与删除有可验证结果；冲突保留输入，不能静默改规则。弹层 Esc 回提醒属性，窄屏末项可达。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run plugins/tasks/test/task-reminder-plans.test.tsx
pnpm exec vitest run plugins/tasks/test/automation-task-chain.test.ts
pnpm exec vitest run plugins/automations/test/plan-presentation.test.ts
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/automation-tasks-chain.spec.ts -g '任务提醒改期与中心同步'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
