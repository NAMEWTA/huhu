# UI03 · 任务快速添加、分类与收件箱操作

任务与收件箱的页面、设置与已注册贡献消费核心控件，保留任务树深度、稳定分类色以及收件箱的批量和转任务行为。

[规格 AC1、AC2、AC3、AC5](../spec.md#实际验收) · 已签版本 `aceeaddf9a42` [P1](../prototype-review.md#p1) · [七项统一编排](../../process_2026-12-05-program-issues-21-24-25/program.md)

## 接手与写入边界

UI01、UI02；#27 05 的内联详情和离开保护、#21 09 的窄屏导航/过期处理。#24 08 的任务来源视图随前置交接。

同一模块写者同时承接 UX06（Tasks）、UX08（Inbox）。沿现有 TaskQuickAdd 保留 IME、失败草稿及成功清空语义；树缩进和局部滚动归自有容器。移除重复按钮、伪造控件与按下/折叠私有动画。提醒计划、内联编辑与会话冻结沿已交的业务 API。

关联票据（含合做或交接） [UI01](./01-public-controls-and-author-contract.md) · [UI02](./02-menus-feedback-and-focus.md) · [#27 05](../../feature_2026-12-05-issue-27-task-tree-and-detail/tasks/05-inline-detail.md) · [#21 09](../../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/09-deep-links-and-h5.md) · [#24 08](../../feature_2026-12-05-issue-24-automations-refactor/tasks/08-workbench-ui-and-source-views.md) · [UX 06](../../feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/06-tasks-ux-and-state-motion.md) · [UX 08](../../feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/08-inbox-ux-and-state-motion.md)。

当前代码入口 [TaskQuickAdd.tsx](../../../../../../../../plugins/tasks/src/ui/TaskQuickAdd.tsx) · [TasksNav.tsx](../../../../../../../../plugins/tasks/src/ui/TasksNav.tsx) · [TaskDetail.tsx](../../../../../../../../plugins/tasks/src/ui/TaskDetail.tsx) · [tasks.css](../../../../../../../../plugins/tasks/src/ui/tasks.css) · [InboxModule.tsx](../../../../../../../../plugins/inbox/src/ui/InboxModule.tsx)。

## 通过条件

- [ ] 用中文选词、再提交、故意失败、重试并快速连按，只新增一条任务，原文与焦点符合 P1。
- [ ] 父分类、筛选、批量与过期草稿按 #27/#21 走通；收件箱勾选和转任务各只作用于所选项，窄屏返回恢复当前行。
- [ ] 逐项对照 UI01 登记的两个插件贡献。#27 的 Plus 打开详细新建，右侧圆形箭头提交草稿，任务行完成操作保有原轮廓与可访问状态。320/390px 粗指针下命中区至少 44 × 44 CSS px，长分类和标签可换行或展开，附件与分类色只影响对应内容。

实施者完善受影响用例并只运行定向单测。浏览器、全仓检查及共享验收由 Lead 串行执行。已有验证入口 [task-quick-add.test.tsx](../../../../../../../../plugins/tasks/test/task-quick-add.test.tsx) · [inbox-actions.test.tsx](../../../../../../../../plugins/inbox/test/inbox-actions.test.tsx) · [task-journey.spec.ts](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts)。
