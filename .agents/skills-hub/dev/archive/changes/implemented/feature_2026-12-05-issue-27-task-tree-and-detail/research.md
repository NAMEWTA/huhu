# 源码核验

Issue 描述的是 v0.0.3 的用户观察。在本机执行 `git rev-parse 01a96b2:plugins/tasks HEAD:plugins/tasks`，两项均为 `01bb3a0f0c4af5673c32af9a0f4abb42317683e8`，当前 HEAD 为 `b391f0a6993dc616db1ba985c9532411cac8a6f2`。以下结论来自静态源码核对。桌面产品重新操作取证列入 06。[原始反馈](source/issue-27.md)

| 路径 | 现状与落点 |
| --- | --- |
| 分类树与计数 | `TaskFolderSnapshot.list` 已从叶向父累加未完成数，输出父优先的 `folders`、路径、直属数和子树数。`folderScope` 已能以包含 `null` 的根计算任意层后代。分类页 `folderTasks` 按 `folderId === selected` 取数据，`sceneOf` 仅传单元素集合。这里解释了计数、列表及图的差异。[引擎](../../../../../../../plugins/tasks/src/engine/folders.ts) · [共享范围](../../../../../../../plugins/tasks/src/shared/folders.ts) · [列表](../../../../../../../plugins/tasks/src/ui/task-lists.ts) · [图](../../../../../../../plugins/tasks/src/ui/graph-scene.ts) |
| 选择及顺序 | `TasksModule` 从实际可见且可组织的任务与已勾选 ID 求交，现有分类页可进入手工排序并调用 `reorderTasks`。该写入要求单个直属分类的完整顺序。导航与编辑器还可指定同级位置。现有菜单未见独立置顶命令。[模块](../../../../../../../plugins/tasks/src/ui/TasksModule.tsx) · [分类菜单](../../../../../../../plugins/tasks/src/ui/TaskFolderMenu.tsx) · [写入检查](../../../../../../../plugins/tasks/src/engine/task-batch.ts) |
| 归属与颜色 | 任务记录已有 `folderId`、`tags[]`。行组件在多个视图共享，分类视图隐藏路径。分类契约接受空颜色和自选色，`TaskFolders.create` 在已串行化的写入内构建记录。复制子树在 `TaskBatch.copy` 另行组装分类并事务性写回，也必须覆盖。删除事务的最终移除同样经 `prepareWrite`，且 `TaskService.list/project/folderTree` 均依赖树快照；切换格式必须保证这些入口仍可服务。[删除路径](../../../../../../../plugins/tasks/src/engine/task-deletion.ts) · [服务读取](../../../../../../../plugins/tasks/src/engine/service.ts) · [任务行](../../../../../../../plugins/tasks/src/ui/TaskRows.tsx) · [分类视图](../../../../../../../plugins/tasks/src/ui/TaskFolderViews.tsx) · [契约](../../../../../../../packages/contracts/src/task-folder.ts) · [树复制](../../../../../../../plugins/tasks/src/engine/task-batch.ts) |
| 草稿与权限 | 快速栏已有两个入口。详情标题可独立改名，日期与正文进入旧编辑器；编辑器已固定打开时的版本与 editHash、处理输入法组合、刷新富文本、校验及调用 `tasks.update`。任务详情还拥有依赖、提醒和 Agent 记录。整合时保留各自权限与数据源。[快速录入](../../../../../../../plugins/tasks/src/ui/TaskQuickAdd.tsx) · [详情](../../../../../../../plugins/tasks/src/ui/TaskDetail.tsx) · [编辑器](../../../../../../../plugins/tasks/src/ui/TaskEditor.tsx) · [提醒](../../../../../../../plugins/tasks/src/ui/TaskReminderPlans.tsx) |

产品验收覆盖实际持久化、写入并发、真实富文本、时区和设备返回。原型操作的验证另见[原型确认记录](prototype-review.md)。
