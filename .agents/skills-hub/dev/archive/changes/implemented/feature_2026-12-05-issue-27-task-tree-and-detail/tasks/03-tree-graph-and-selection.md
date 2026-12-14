# 03 从分类树浏览、看图与批选

**规格与来源**　T01–T05。使用 [T1–T6 共同样例](../spec.md#共同样例)、[Issue 原文的分类浏览与批选要求](../source/issue-27.md#一让分类树成为任务的浏览入口最高优先级)及[决策记录](../decisions.md)。

**直接依赖**　[01](01-subtree-scope.md) 提供子树读模型。[02](02-folder-color-allocation.md) 交出 TaskFolderEditor.tsx 与 TasksNav.tsx 的新契约提交。03 接手该 SHA 后再改这两个文件的排序和树导航；纯读模型和批选判据可先准备。树和批选可见交互按 12 月 6 日已签原型验收。

**交付与验收**　名称或 Enter 选中，箭头只折叠。同步计数、空态、分组、图和批选。保留父级移动，去除分类内所有手工排序入口，检查 TaskFolderEditor 的位置选项及右键菜单。测试单任务批更新、拒绝混合分类排序、移动同名分支和异常后无写入。

聚合根上的未知分类归属显示「分类不可用」，由可写详情显式重分配。

**主要写入范围**　plugins/tasks/src/ui/task-lists.ts、TasksModule.tsx、TasksNav.tsx、TaskFolderViews.tsx、TaskGraphView.tsx、TaskFolderMenu.tsx、TaskFolderEditor.tsx、useTaskOrdering.ts。跨票写同一文件时使用[批次交接顺序](../../process_2026-12-05-program-issues-21-24-25/program.md)。

**验证入口**　[task-graph-scene.test.ts](../../../../../../../../plugins/tasks/test/task-graph-scene.test.ts)覆盖范围和图外部节点，[tasks-module.test.tsx](../../../../../../../../plugins/tasks/test/tasks-module.test.tsx)覆盖批选输入，[service.test.ts](../../../../../../../../plugins/tasks/test/service.test.ts)覆盖拒绝后的任务原件。可见交互还使用 [task-folder-views.test.tsx](../../../../../../../../plugins/tasks/test/task-folder-views.test.tsx) 和 [task-graph-view.test.tsx](../../../../../../../../plugins/tasks/test/task-graph-view.test.tsx)。实施者每次只运行一份受影响单测。E2E 与截图由 Lead 统一执行。 [原型路线与确认范围](../prototype-review.md)
