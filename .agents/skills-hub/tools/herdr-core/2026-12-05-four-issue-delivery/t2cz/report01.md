# #27 01 执行回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cz`，Lead `t2cw`
- task — `task01.md`，本目录的 [派发单](task01.md)
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report01.md`
- 原票 — [01-subtree-scope](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-27-task-tree-and-detail/tasks/01-subtree-scope.md)
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-27-task-tree-and-detail/evidences/01-subtree-scope.md`，由 Lead 写入
- 执行结果 — `done`，待 Lead 验收
- 工作版本 — `/home/wta/projects/huhu` 的 `main@1a02b18e6fd98f59c9db23369a3e3cb8bea6487c` 与下列未提交改动

## 成果与运行指针

- `taskFolderScope` 复用父优先的 `folderScope`。根包含 `null`、现存分类和任务引用的未知分类 ID。通过 `unavailableFolderIds` 单独标明「分类不可用」，任务 `folderId` 保持原值。已失效的具体选中 ID 投影为空。[plugins/tasks/src/shared/folders.ts](../../../../../../plugins/tasks/src/shared/folders.ts)
- `folderTasksInScope` 和 `sceneOf` 接收同一范围，按依赖索引中的唯一任务 ID 取成员。列表按现有拓扑排序未完成项、按完成时间倒序排序完成项。图一次筛选全部内部任务并统一排序，补直接相连的外部任务，保留完成显隐和冗余边处理。[plugins/tasks/src/ui/task-lists.ts](../../../../../../plugins/tasks/src/ui/task-lists.ts) · [plugins/tasks/src/ui/graph-scene.ts](../../../../../../plugins/tasks/src/ui/graph-scene.ts) · [plugins/tasks/src/shared/task-graph.ts](../../../../../../plugins/tasks/src/shared/task-graph.ts)
- `TaskFolderSnapshot.list` 对根汇总全部未完成项，含引用未知分类的任务。根的 `directOpenCount` 只计 `folderId === null` 的实际直属项。已有分类继续从后代向父级累计。[plugins/tasks/src/engine/folders.ts](../../../../../../plugins/tasks/src/engine/folders.ts)
- 模型夹具覆盖 A、a1、deep、a3、C 和根，核对列表、图内部节点及真实树快照计数。重复 ID 只出现一次。A 聚合时 T5 作为外部节点出现，经 T5 相连的 T6 不进图。跨分类前置 T2 排在 T1 前。新增失联分类后根未完成数从 5 变成 6、直属仍为 1，原始归属和完成分组保留。列表还验证完成时间并列的 ID 顺序及 20,000 层分类范围。[plugins/tasks/test/task-graph-scene.test.ts](../../../../../../plugins/tasks/test/task-graph-scene.test.ts) · [plugins/tasks/test/task-lists.test.ts](../../../../../../plugins/tasks/test/task-lists.test.ts)

用 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 逐个串行运行，四份定向单测共 44 项通过。

| 测试文件 | 结果 | 日志 |
| --- | --- | --- |
| `plugins/tasks/test/task-lists.test.ts` | 7 项通过 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_task-lists.test.ts.1796473460366743430.log) |
| `plugins/tasks/test/task-graph-scene.test.ts` | 14 项通过 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_task-graph-scene.test.ts.1796473467406147126.log) |
| `plugins/tasks/test/task-board.test.ts` | 14 项通过 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_task-board.test.ts.1796473478526094067.log) |
| `plugins/tasks/test/task-folder-views.test.tsx` | 9 项通过 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_task-folder-views.test.tsx.1796473492504500430.log) |

首次列表单测因同检出的在途契约改动缺少 `automation-plan-model.ts`，在收集前退出。该文件就位后使用原命令重跑通过。限定本票路径的 `git diff --check` 通过。[首次运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_task-lists.test.ts.1796473417861430340.log)

已按 Modern Web Guidance 检索并读取可访问列表与 HTML 指南，本票代码处理纯数据投影。

## 阻碍与接续

无阻碍。#27 03 在 `TasksModule` 用同一份分类快照和任务集合生成 `taskFolderScope`，将其 `folderIds` 交给 `folderTasksInScope` 和 `TaskGraphView` 中的 `sceneOf`，并以列表内的可组织任务为批选候选。归属徽标可使用 `unavailableFolderIds` 配合原始 `folderId`。#27 02 可接手引擎分类文件。[03 实施票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-27-task-tree-and-detail/tasks/03-tree-graph-and-selection.md)

未运行全量单测、E2E、构建、打包、类型检查、Lint、安装包检查、Knip 或桌面与 Web 截图。产品交互验收在分类页面接线之后，由 Lead 按计划运行 `tests/e2e/workflows/tasks-layout.spec.ts` 的「父分类聚合与批选」用例。

## Lead 验收

Lead 已核对 d9a01b768d39900a8d3eec41c52163010830e805、7 个变更文件与 44 个通过用例。单票已验收。[业务证据](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-27-task-tree-and-detail/evidences/01-subtree-scope.md)
