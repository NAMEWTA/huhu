# B13 一次拖动覆盖全天

[规格](../spec.md) S00、S13 · [来源](../source/feedback.md) image-7.png、image-8.png · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A15](../../2026-12-22-product-perfection-overhaul/tasks/15-design-system-v2-themes-and-typography.md)、[A18](../../2026-12-22-product-perfection-overhaul/tasks/18-command-palette-q2a-dynamic-island-and-motion.md) 和[计划中的交接条件](../plan.md)。无 B 内前置。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

调整共享 TimeArc 及其样式，时段只从 Vault 本地分钟派生，DateFields 仍处理日期与时区。同步日历、任务、自动化和知识周期计划调用者。

统一共享组件和调用者，避免更改计划调度算法。更新时区与步长说明，B12 随后复用此控件做组合走查。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`）。从[修订原型](../prototype/index.html#time)进入，对照[四时段渲染](../source/time-arc-B2.png)与[技能原件](../../../../../skills/dev-ui-motion/assets/components/date-time/sunrise-time-picker/guide.md)。[editTime](../prototype/workspace.js) 连接 [horizon、mountTimeArc、rollDigits](../prototype/time-arc.js) 和 [#sky、.orb、.sky-shortcuts](../prototype/time-arc.css)。只复核受本次精修影响的体验。沿用 A15 和 A18 的共享组件、令牌与降动效策略，保留生产时分分段编辑、空值、只读和每实例 ID。

## 验收

- [ ] 一次拖过四时段，19:00 为月亮，检查轴、底色、文字同步，键盘、精确输入、吸附和快捷按钮均可用。
- [ ] 弧图直接操作，投影、光晕和刻度对齐。关闭吸附点 18 时须为 18:00。数字只滚变化位，反向不排队，降动效静态显示。核对近端光点和键盘焦点不被截断，静止时无持续动画。
- [ ] 三个快捷项显示目标时刻，超界禁用。重复开关弹层、纵向滚动、异常丢失捕获、强制颜色和同屏多实例不串值。分别交付 07:15、13:30、18:00、19:00 与原型同状态的真实控件对照。
- [ ] 首末分钟不跨日，取消手势不误提交，DST、时区变化与只读沿用现有约束。保存后重开核对分钟。
- [ ] 依[验收矩阵](../verification.md) T、U 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

扩充现有文件，实施者逐个文件运行 `pnpm exec vitest run packages/ui/test/date-fields.test.tsx`。在现有 spec 补用例，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/workflows/tasks-motion-combo.spec.ts -g '全天拖动与夜间月亮'`。按最新整合位置调整路径并回填本票。

原规划现已有 [#502 历史双入口与四态视觉核对](../evidences/13-time-arc.md)；发现强制颜色轴标签偏淡，最终同 SHA 仍待验。实施时在本票维护进展，取得结果后写 `evidences/13-time-arc.md`，由[计划](../plan.md)回查。
