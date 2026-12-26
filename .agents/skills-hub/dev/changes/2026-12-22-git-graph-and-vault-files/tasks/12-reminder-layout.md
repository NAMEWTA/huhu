# B12 让贴边提醒浮层完整可用

[规格](../spec.md) S00、S12 · [来源](../source/feedback.md) image-6.png · [设计](../design.md) · [源码入口](../reuse.md)

**前置产物**见 [A07](../../2026-12-22-product-perfection-overhaul/tasks/07-tasks-visual-conflict-and-host-drafts.md)、[A18](../../2026-12-22-product-perfection-overhaul/tasks/18-command-palette-q2a-dynamic-island-and-motion.md)、[A19](../../2026-12-22-product-perfection-overhaul/tasks/19-flagship-notes-tasks-automations-polish-and-split.md) 和[计划中的交接条件](../plan.md)。无 B 内前置。按[批次](../../2026-12-22-workbench-delivery-program/program.md)接收实际整合版本，A 优先。

## 实施范围

对照 TaskReminderPlans、拆分后的任务样式和 AnchoredPopover，测量定位边界与子表单的实际尺寸，保留重复规则、原计划幂等写和嵌套焦点。

只负责容器、弹层状态和焦点。时间显示由 B13 负责，表单可先用现有组件单独验。更新提醒帮助和失败恢复路径。

**体验定位**见 [B2 走查与认可范围](../prototype-review.md)（`60eba7ee23bf`），[workspace.js](../prototype/workspace.js) 的 reminders、editTime，对照[布局](../prototype/studio.css)。模拟数据不作为产品证据。

## 验收

- [ ] 右下角空态、长列表、添加与编辑无横滚。滚到底可操作，连续 Esc 逐层回焦。新增、修改、暂停、恢复及删除后重开状态正确。
- [ ] 撤权、重复时间、计划冲突、断线时不丢输入不重发。验证 DateTimeField 弹出时父层不会提前关。
- [ ] 依[验收矩阵](../verification.md) T、P、U 组核对真实入口，保留首个失败、最终回读、授权与副作用差异。更新受影响的文档、索引、示例和测试，删除被替换实现。

## 验证与进展

扩充现有文件，实施者逐个文件运行 `pnpm exec vitest run plugins/tasks/test/task-reminder-plans.test.tsx`。在现有 spec 补用例，写好后交 Lead 串行执行 `pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g '贴边提醒无横滚且可保存'`。按最新整合位置调整路径并回填本票。

**进展（未签收）**：[#499 固定回执](https://github.com/NAMEWTA/huhu/blob/19cb997275fc0eb1f007ba75570ac1c47f7fe2dc/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/recovery/20261225-linux-498-499/499-receipt.json)（990c0f0）原 Linux 窄屏提醒真实空态、读盘失败、长列表和嵌套日期回焦 1/1；[#544 固定回执](https://github.com/NAMEWTA/huhu/blob/74ecc96fb53326f855f788594536876f2a55e901/.agents/skills-hub/dev/changes/2026-12-22-workbench-delivery-program/evidence/ci-544/official-result.json)（2e132a5）任务提醒普通组 22/22，包含新关闭/忙态相关行为但并非同 SHA 原生提醒回执。仍须补最终宿的边侧新增、修改、暂停、恢复、删除重开、忙态/断线与子 DateTimeField 焦点/权限不误关的完整原旅程。 [本票证据](../evidences/12-reminder-layout.md)由[计划](../plan.md)回查。
