# #27 / 03 分类范围内可提交的批选

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cx`
- task — `task06.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/task06.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report06.md`
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-27-task-tree-and-detail/evidences/03-tree-graph-and-selection.md`，由 Lead 写入
- 执行结果 — `done`，本次允许交付的 T03 纯批选行为及定向回归完成

## 成果与运行指针

工作目录为 `/home/wta/projects/huhu`，起点 `c7da7bc875d78849ae56a0df2156d2850cbc097c`，包含 01 和 02 的验收提交。Lead 统一保存改动。实现前执行 Modern Web Guidance 的批选查询和 `js,accessibility` 指南检索。已按实际文件恢复原票的规格来源及验证入口，并核对链接文件均存在。 [原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-27-task-tree-and-detail/tasks/03-tree-graph-and-selection.md)

- `batchTaskSelection` 复用与 `folderTasksInScope` 和关系图共用的 `taskFolderScope` 判定。它按任务 ID 去重，保留页面行顺序，并从范围内当前渲染且可组织的任务中取显式勾选。图中范围外直接邻居被排除。模块复用既有的只读、恢复保护、写入在途和状态预览判据，排除留在动画中的已删除行，折叠或刷新使勾选失效时及时清除。主动导航沿用现有退出批选行为。 [共享范围](../../../../../../plugins/tasks/src/shared/folders.ts#L24) · [读模型](../../../../../../plugins/tasks/src/ui/task-lists.ts#L108) · [模块消费](../../../../../../plugins/tasks/src/ui/TasksModule.tsx#L333)
- 当前工具栏只接收该交集，无需变更命令协议。模块用例确认只勾 T2 时只有它的 ID 和版本进入 `tasks.batch.setStatus`，完成组折叠后再展开也不会恢复失效勾选。服务用例确认单项批更新只改 T2，其他文件逐字节相同。 [命令组装](../../../../../../plugins/tasks/src/ui/TaskOrganization.tsx#L217) · [模块用例](../../../../../../plugins/tasks/test/tasks-module.test.tsx#L820) · [服务用例](../../../../../../plugins/tasks/test/service.test.ts#L719)
- 复用现有服务校验。向父类提交数量相同但包含子类任务的顺序请求时，服务返回 `VERSION_CONFLICT`，三份任务文件原始字节完全一致，且未创建批写操作记录。 [排序校验](../../../../../../plugins/tasks/src/engine/task-batch.ts#L192) · [服务用例](../../../../../../plugins/tasks/test/service.test.ts#L719)

四个定向文件分别使用 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 串行运行，均退出 0，共 140 项通过。

| 测试文件 | 通过 | 日志 |
| --- | ---: | --- |
| `plugins/tasks/test/task-graph-scene.test.ts` | 15 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_task-graph-scene.test.ts.1796476672433941649.log) |
| `plugins/tasks/test/tasks-module.test.tsx` | 52 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_tasks-module.test.tsx.1796476685821737092.log) |
| `plugins/tasks/test/service.test.ts` | 66 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_service.test.ts.1796476703962311683.log) |
| `plugins/tasks/test/task-lists.test.ts` | 7 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_task-lists.test.ts.1796476717286667764.log) |

## 阻碍与接续

本分项无阻碍。原型确认后，从 `TasksModule` 当前的 `folderRows` 和 `GraphBody` 两处传入同一 `folderIds`。列表以 `folderTasksInScope` 提供子树行，关系图继续使用现有 `sceneOf`，批选继续与实际渲染行取交集。分类树、排序入口和卡片按确认后的票据接续。 [列表入口](../../../../../../plugins/tasks/src/ui/TasksModule.tsx#L330) · [关系图入口](../../../../../../plugins/tasks/src/ui/TaskFolderViews.tsx#L118) · [图读模型](../../../../../../plugins/tasks/src/ui/graph-scene.ts#L15) · [原型范围](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-27-task-tree-and-detail/prototype-review.md)

### 未运行的验证

类型检查、Lint、构建、全量单测和 E2E 未运行。本分项没有新增 E2E spec。原型确认并接线后，在现有 `tasks-layout.spec.ts` 增补「父分类聚合与批选」，由 Lead 串行验收。 [E2E 路径](../../../../../../tests/e2e/workflows/tasks-layout.spec.ts)

## Lead 验收

实际读模型、模块消费与三份回归已在 `c023b6172d5acb175a2d90dfd2cc36afa2624786` 提交。核对了 T2 唯一 ID/版本、排除图外邻居、失败无写入及 140 项通过日志。树和列表/图完整接线等待原型确认。
