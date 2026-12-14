# #27 03 分类树、关系图与批选交付

生产接线、回归和 E2E 源已交付到共享主检出，以确认提交 `99e66069` 中记录的原型 `811a1dc4561e` 为依据。交付的是工作区差异，由 Lead 验收并提交。

## 已交付

- 分类名称支持原生按钮的点击和 Enter，独立的箭头仅展开或折叠子树。同名分支按 ID 定位，树行的可访问名称提供完整路径及未完成数。新增和移动分类后展开目标祖先。
- 分类列表、关系图和批选共用 `taskFolderScope`。列表按任务 ID 去重后分未完成与已完成，保留拓扑顺序和等待前置的任务。根包含原分类 ID 不可用的任务，行显示「分类不可用」。该 ID 随原任务保留，详情显式更改归属由 05 交付。
- 关系图默认显示已完成节点，开关同步控制相关连线和批选。直连的范围外节点使用虚线和「外部依赖」标记。列表与图切换时保留仍符合条件的勾选。切分类、完成过滤或分组折叠时清除失效勾选。批命令使用可写、可见且勾选的任务 ID 和版本。
- 移除树和分类列表的排序控件、位置选择及排序写入调用。创建或改父级使用服务端追加规则，同父移动无法提交。服务端混类排序校验及单分类能力继续由既有实现提供。重名、版本及写入失败的保护已通过回归。
- Modern Web Guidance 用于独立的原生树行按钮、展开与当前页语义、键盘焦点和图内原生复选框。

## 精确文件范围

| 范围 | 路径 |
| --- | --- |
| 分类树、查询、列表 | `plugins/tasks/src/ui/TasksNav.tsx`、`TasksModule.tsx`、`TaskPages.tsx`、`TaskFolderViews.tsx`、`task-lists.ts` |
| 分类维护和批量操作 | `plugins/tasks/src/ui/TaskFolderEditor.tsx`、`TaskFolderMenu.tsx`、`TaskOrganization.tsx`，删除 `useTaskOrdering.ts` |
| 关系图 | `plugins/tasks/src/shared/task-graph.ts`、`plugins/tasks/src/ui/TaskGraphView.tsx`、`graph-scene.ts`、`task-graph.css` |
| 任务行、文案和样式 | `plugins/tasks/src/ui/TaskRows.tsx`、`i18n.ts`、`tasks.css` |
| 修改的定向测试 | `plugins/tasks/test/task-folder-views.test.tsx`、`task-graph-scene.test.ts`、`task-graph-view.test.tsx`、`tasks-module.test.tsx` |
| E2E 源 | `tests/e2e/workflows/tasks-layout.spec.ts` |

## 实际验证

仅通过 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one` 逐文件运行 Vitest。八文件共 202 项通过。日志均在该脚本的 `runs/` 目录。

| 文件 | 通过 | 日志 |
| --- | ---: | --- |
| `task-graph-scene.test.ts` | 16 | `plugins_tasks_test_task-graph-scene.test.ts.1796511673388806752.log` |
| `task-graph-view.test.tsx` | 28 | `plugins_tasks_test_task-graph-view.test.tsx.1796511706383703301.log` |
| `task-folder-views.test.tsx` | 9 | `plugins_tasks_test_task-folder-views.test.tsx.1796511729577378645.log` |
| `task-lists.test.ts` | 7 | `plugins_tasks_test_task-lists.test.ts.1796511745414031702.log` |
| `task-board.test.ts` | 14 | `plugins_tasks_test_task-board.test.ts.1796511766800709521.log` |
| `task-rows.test.tsx` | 10 | `plugins_tasks_test_task-rows.test.tsx.1796511785429909704.log` |
| `service.test.ts` | 66 | `plugins_tasks_test_service.test.ts.1796511789709335017.log` |
| `tasks-module.test.tsx` | 52 | `plugins_tasks_test_tasks-module.test.tsx.1796511794942107325.log` |

首次图投影回归暴露两项旧样例预期遗漏 T3 显示时新增的直接外部邻居。已按实际 T3 → T4 边修正 A/a1 和 deep 的预期，复跑通过。服务回归核对了跨直属 ID 的排序请求遭拒后，任务文件字节和操作日志不变。单项批更新只有所选任务的文件发生变化。改动文件已格式化，`git diff --check` 通过。

## Lead 验收

运行 `tests/e2e/workflows/tasks-layout.spec.ts` 内的「父分类聚合与批选」「分类轨道与关系图共用依赖」「多级分类与任务移动」。新增用例从真实任务导航和任务能力进入，使用 `task-folder-link`、活动的 `task-list`、带 `data-scope` 的 `graph-node`、图复选框及分类移动对话框，覆盖 T1–T6 的集合、键盘折叠、图外邻居、仅移动 T2 和同父重名拒绝。现有 E2E 用例已同步完成状态开关和菜单焦点定位。

未运行 E2E、Electron/Chromium 视觉走查、类型检查或构建。Lead 负责这些验证及提交。任务期间使用主检出，定向测试命令已退出。
