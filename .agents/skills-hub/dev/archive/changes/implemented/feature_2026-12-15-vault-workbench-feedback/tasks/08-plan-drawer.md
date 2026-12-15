# 08　计划整行打开右侧详情

[实施记录](../evidences/08-plan-drawer.md) · [S4 规格](../spec.md#s4) · A1、A2 及 [S5](../spec.md#s5) 的 A4、A5 在计划页的行为。见[原始反馈](../brief.md)、[现状与复用依据](../baseline.md)及[统一约束](../plan.md#rules)。

直接依赖　无。

负责 PlanDirectory、计划页布局、响应式样式、选择和返回状态。复用 DataTable、SlideDrawer 和现有详情，移除旧的常驻分栏及其无用样式，保留操作确认框。同步自动化说明。

可见交互按[用户确认的 v1](../prototype-review.md)实施。

## 计划验收场景

下列为规划时的场景。实际运行范围、观察结果与限制见本票[实施记录](../evidences/08-plan-drawer.md)与[整合报告](../evidence.md)。

- 逐列点击首、中、末三条计划和单元格留白，以 planId 断言详情。不同状态及同名计划的原因、修订均匹配。
- 菜单、批选、选中文本、筛选与分页不误开。编辑后取消离开能保留草稿。未因查看触发执行。
- 宽窄屏、键盘、遮罩、Esc、焦点恢复、读取失败和关闭后迟到响应符合 A4、A5。

## 验证入口

- 现有单测入口为 `plugins/automations/test/plan-directory.test.ts`。补计划页真实组件交互断言。按改动补行为用例。
- 在 `tests/e2e/workflows/automation-center.spec.ts` 补充或调整“计划普通单元格与留白打开同一右抽屉”，由 Lead 串行执行。以界面操作和实际副作用为准。
