# 09　触发记录整行查看与跨页返回

[实施记录](../evidences/09-occurrence-drawer.md) · [S5 规格](../spec.md#s5) · A3–A5。见[原始反馈](../brief.md)、[现状与复用依据](../baseline.md)及[统一约束](../plan.md#rules)。

直接依赖　[08](08-plan-drawer.md) 的计划抽屉入口与返回约定，用于记录跳计划再返回。

负责 OccurrenceHistory、OccurrenceDetail、AutomationsModule 的触发记录分支和上下文恢复。保留查看按钮的键盘能力，避免影响独立运行结果与通知入口。同步相关导航说明。

可见交互按[用户确认的 v1](../prototype-review.md)实施。

## 计划验收场景

下列为规划时的场景。实际运行范围、观察结果与限制见本票[实施记录](../evidences/09-occurrence-drawer.md)与[整合报告](../evidence.md)。

- 同计划两次触发，逐列、留白及查看按钮打开同一 occurrenceId 的正确回执。失败和错过可读，不改变运行次数。
- 筛选排序后打开第二页记录，再查看所属计划并返回。无叠层，搜索、页码、滚动和焦点保留。
- 窄屏、Esc、减少动态效果、加载失败、迟到响应、已删除和无权限按 A4、A5 验收，运行结果和通知入口仍可用。

## 验证入口

- 现有单测入口为 `plugins/automations/test/plan-presentation.test.ts`。补触发记录页面交互断言。按改动补行为用例。
- 在 `tests/e2e/workflows/automation-center.spec.ts` 补充或调整“同计划不同触发记录从右侧查看并返回”，由 Lead 串行执行。以界面操作和实际副作用为准。
