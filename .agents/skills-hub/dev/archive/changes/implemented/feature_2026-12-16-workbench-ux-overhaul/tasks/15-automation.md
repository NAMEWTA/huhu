# 15 计划和触发记录可读可改

**已确认，待实施。** 计划抽屉打开即见下一次和可执行动作，改期、暂停、查看记录与安全删除形成闭环。

- 对照[规格 P](../spec.md#p)及[决定 D02、D09](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 直接依赖[05](05-reminders.md) 交付的共享排期字段、提醒规则与失效协议。先按前票验收入口复核实际产物。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S01 提醒入口](../prototype/index.html#S01)、[S14 计划与触发记录](../prototype/index.html#S14)。
- 见[设计 `04、05`](../design.md)与[plans.js](../prototype/js/plans.js)、[pages.css](../prototype/css/pages.css)、[layers.css](../prototype/css/layers.css)、[review.js](../prototype/js/review.js) 的 reminders、showPlan。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 plugins/automations/src/ui/{NewPlanDialog,PlanDirectory,OccurrenceDetail}.tsx，packages/workbench/src/AutomationPlanFields.tsx、PlanPreviewSave.tsx，packages/ui/src/components/SlideDrawer.tsx。 [审计](../audit.md)记录了当前差距和调用方。

沿用 05 的字段和写入边界，不重建任务规则。去编号修订和技术折叠，创建模板进弹层。保持内置限制、授权和执行记录。用记录发生时数据，切换详情时维持单一焦点锁。

按审计表的分类负责 `NewPlanDialog.tsx:56`、`NewPlanDialog.tsx:317`、`OccurrenceDetail.tsx:91`、`PlanDirectory.tsx:682`。行号取自基线，合入前按符号复核。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/tasks-and-automations.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 先编辑再暂停，查看无记录及成功、失败、跳过记录；返回保留筛选和滚动。任务属性与目录同步，历史不随排期被改写。
- [ ] 只读、来源删除和旧修订不误写，取消删除安全，未保存改动不丢。跨年中文时间，窗控不遮标题或关闭，Esc 回列表。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run plugins/automations/test/plan-directory.test.ts
pnpm exec vitest run plugins/automations/test/plan-presentation.test.ts
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/automation-center.spec.ts -g '计划改期后核对原触发记录'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
