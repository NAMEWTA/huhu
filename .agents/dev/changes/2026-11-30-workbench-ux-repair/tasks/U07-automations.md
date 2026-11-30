# U07 自动化与提醒类表单

“新建/编辑自动化”按“做什么 / 何时 / 高级”三区排版，用一句话摘要代替 cron 原文；同一规则用于任务提醒计划和收件箱定时。

- **规格范围**　规格 §7，审计 F2。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　U01、U02。
- **实施范围**　`plugins/automations/src/ui` 的 RuleEditor、RuleDraftDialog、PlanScheduleControls、TaskReminderEditor，以及 Tasks、Inbox 中的同类对话框。

当前实现与参考：[RuleEditor](../../../../../plugins/automations/src/ui/RuleEditor.tsx#L239) · [RuleDraftDialog](../../../../../plugins/automations/src/ui/RuleDraftDialog.tsx#L85) · [cron 预设](../../../../../plugins/automations/src/ui/cron-presets.ts)。

## 验收

- [ ] 每种动作类型在 1280×800、125% 下无需滚动即可创建；高级区默认收起。
- [ ] 频率预设与摘要一致，自定义 cron 才出现输入框；保存的计划与改版前同输入的结果相同。

## 验证入口

定向单测；自动化 E2E 由 Lead 运行。不做兼容：被替换的旧实现、样式与测试在同一提交删除。

[本票验收报告](../evidences/U07-automations.md)
