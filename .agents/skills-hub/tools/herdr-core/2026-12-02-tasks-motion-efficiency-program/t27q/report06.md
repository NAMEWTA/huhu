# Task 06 第二轮 Tasks 视觉复核回执

- 执行人 Herdr Core `t27q`，对应 [task06.md](task06.md)。
- 工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，基线 `58fcab16`。执行状态 `done`，改动留在共享工作树由 Lead 提交。实机验收及截图重采待 Lead。
- 修前依据为第二轮并排图和 b1、b2 审查，以及已确认原型 v2。 [b1](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r2/b1.md) · [b2](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r2/b2.md) · [原型 v2 确认](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype-review.md:57)

## 逐状态修正

| 状态 | 修前观察及改动 |
| --- | --- |
| `tasks-dispatch`（P0） | 取消 Agent 详情顶部的重复前置提示。Agent 执行卡依原型放置派发标记、最早派发、执行资格、按钮和一份可读原因。等待前置时「派发给 Agent」为灰色禁用，等待原因只显示任务标题。主动派发、提前派发、核对原请求、运行历史和授权入口继续使用现有流程。采集等待标记、原因和禁用按钮后把执行卡滚入视口。派发面板单测验证原因去重和禁用不写入。 [组件](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskDispatchPanel.tsx:125) · [原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:479) · [采集](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:351) |
| `tasks-graph`、`tasks-graph-narrow` | 连线由 ELK 输出直线段，三节点链各边为直线，复杂图仍能折线绕开节点。按原型使用 1.7px 细线并移除箭头。保留点边命中范围、方向布局、关系名称、连线列表及键盘操作。关系图单测验证仍有实际路径且没有箭头标记。 [排版](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/graph-layout.ts:70) · [边组件](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskGraphView.tsx:521) · [原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:510) |
| `tasks-completed` | 标题右侧换成原型的方框勾选图标，按钮仍以「批量选择」为可达名称。验证图标与实际批量入口都可用。 [批量页头](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskOrganization.tsx:57) · [原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:145) · [采集](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:242) |
| `tasks-detail`、`tasks-chain` | 父行保留原型的展开箭头。行操作在悬停、键盘焦点或菜单打开时出现，点击打开详情后清掉采集光标的悬停影响。触屏滑动入口保留。采集核对选中行可见的箭头，链式行用既有展开状态复验。 [行](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskRows.tsx:268) · [样式](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:862) · [原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:199) |
| `tasks-detail-narrow-dark` | 把共享返回按钮放在任务详情标题右侧，沿用左箭头和可达返回名称。收紧窄屏区块间距，首屏保留后续行的空间。进入详情时焦点到标题，返回后回到原行。采集等待正文完成渲染和后续任务进入首屏。 [标题焦点](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskDetail.tsx:114) · [窄屏布局](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:1249) · [采集](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:278) |
| `tasks-batch` | 选中态显示原型的描边勾选框，未选态显示加号。继续使用带任务名的原生复选框，键盘、禁用及勾选状态保持可用。触屏行首加到 44px，已选行保留底色。 [复选框](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskRows.tsx:240) · [样式](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/tasks.css:984) · [原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/app.js:202) |
| `tasks-copy` | 同一父级的副本插入源分类后面。复用现有分类定位和紧邻顺序压缩，树与副本任务同次写入。跨父级复制继续追加到目标末尾。复验包含同级无空隙、连续复制和跨父级。采集核对「网站改版 → 网站改版 副本 → 周报」，并将鼠标移出任务行，第三行恢复常态。 [复制排序](/home/wta/projects/huhu-program-work/plugins/tasks/src/engine/task-batch.ts:267) · [原型](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/model.js:273) · [采集](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:333) |

分类树和表单的视觉项归各自执行者。采集脚本只调整本票指定的状态块。

## 验证与 Lead 复跑

通过共享 `verify.lock` 逐个运行下列 6 个受影响单测文件，合计 155 项通过。

| 单测 | 通过数 |
| --- | ---: |
| `dispatch-panel.test.tsx` | 4 |
| `task-graph-layout.test.ts` | 7 |
| `task-graph-view.test.tsx` | 25 |
| `tasks-module.test.tsx` | 49 |
| `task-rows.test.tsx` | 10 |
| `service.test.ts` | 60 |

`node --check tests/e2e/visual-stage1.spec.ts` 和 `git diff --check` 通过。按派发约定，未运行 E2E、构建、lint、knip 或实机截图采集。请重采表中九个状态，并重点复跑以下既有用例。

- `workflows/tasks-layout.spec.ts` 的「分类轨道与关系图共用依赖」。
- `workflows/tasks-motion-combo.spec.ts` 的「阶段一组合：Tasks 窄屏转场、筛选、跨夹删除收行与 Inbox 即时入列」。
- `workflows/task-journey.spec.ts` 的「复制分类、批量串联和删除恢复」及「完成与重开独立于 Agent 回执」。
- `workflows/acceptance.spec.ts` 的「任务详情：提前派遣预检拒绝不可用目标，不生成派遣记录或会话」。

## Lead 验收
