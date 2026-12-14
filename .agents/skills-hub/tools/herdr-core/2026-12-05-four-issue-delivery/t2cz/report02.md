# #27 02 执行回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cz`，Lead `t2cw`
- task — `task02.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/task02.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report02.md`
- 原票 — [02-folder-color-allocation](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-27-task-tree-and-detail/tasks/02-folder-color-allocation.md)
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-27-task-tree-and-detail/evidences/02-folder-color-allocation.md`，由 Lead 写入
- 执行结果 — `done`，待 Lead 验收
- 工作版本 — `/home/wta/projects/huhu` 从 `d9a01b768d39900a8d3eec41c52163010830e805` 接手，交回时共享 `main` 为 `8edc33d4631e62c8af10a0fdc22a87e04ee283a6`，本票补丁由 Lead 提交后登记 SHA

## 成果与运行指针

- `.huhu/tasks/folder-tree.json` 是 Tasks 唯一分类树文件。首次创建的请求可用 `{ name: "工作", parentId: null, expectedTreeVersion: null }`，响应 `folder.colorSlot` 为 0。该次写入的文档形状为 `{ schema: 1, nextColorSlot: 1, folders: [folder] }`。根是虚拟分类。分类读取项继承 `colorSlot`，创建及编辑拒绝客户端提供的 `color` 和 `colorSlot`，图标继续可选。
- 服务确认树版本后在串行写入中分配。分类创建、重命名、移动、复制及删除共用文档构造和条件写入。复制为每个新分类分配连续色号，和复制任务同事务发布。写入失败、同名冲突、旧版本及复制回滚保留树文件与游标。删除恢复用原游标，删除最高号后继续分配新号。
- 已有旧索引时，新树仍从空树起步。根聚合视图与 `tasks.list({ folderId: null, includeDescendants: true })` 包含悬空任务并保留原始 `folderId`。显式归类前任务文件原字节保留，旧索引仍在原位。新树损坏时读取与写入报错并保全文件。存储读取按文件版本刷新快照，功能写入继续通过 `task-folder` 事件失效任务查询。Git 同步清单切换到新树路径。
- 创建和编辑表单移除手填颜色。现有分类图标消费者读取色号，0–7 使用共享主题八组文字色，8 起使用共享身份色浅深配对。Modern Web Guidance 的表单、设计令牌和暗色模式指南用于本次接线，沿用项目的原生表单控件和主题选择器。

### 改动路径

- 分类契约、持久化、复制及能力接线。[packages/contracts/src/task-folder.ts](../../../../../../packages/contracts/src/task-folder.ts) · [plugins/tasks/src/engine/folders.ts](../../../../../../plugins/tasks/src/engine/folders.ts) · [plugins/tasks/src/engine/index.ts](../../../../../../plugins/tasks/src/engine/index.ts) · [plugins/tasks/src/engine/service.ts](../../../../../../plugins/tasks/src/engine/service.ts) · [plugins/tasks/src/engine/task-batch.ts](../../../../../../plugins/tasks/src/engine/task-batch.ts)
- 表单与图标色号消费者。[plugins/tasks/src/shared/folder-look.ts](../../../../../../plugins/tasks/src/shared/folder-look.ts) · [plugins/tasks/src/ui/FolderGlyph.tsx](../../../../../../plugins/tasks/src/ui/FolderGlyph.tsx) · [plugins/tasks/src/ui/TaskFilterDialog.tsx](../../../../../../plugins/tasks/src/ui/TaskFilterDialog.tsx) · [plugins/tasks/src/ui/TaskFolderEditor.tsx](../../../../../../plugins/tasks/src/ui/TaskFolderEditor.tsx) · [plugins/tasks/src/ui/TaskPages.tsx](../../../../../../plugins/tasks/src/ui/TaskPages.tsx) · [plugins/tasks/src/ui/TasksNav.tsx](../../../../../../plugins/tasks/src/ui/TasksNav.tsx) · [plugins/tasks/src/ui/tasks.css](../../../../../../plugins/tasks/src/ui/tasks.css)
- Git 同步路径及测试。[plugins/versioning/src/engine/sync.ts](../../../../../../plugins/versioning/src/engine/sync.ts) · [plugins/versioning/test/sync.test.ts](../../../../../../plugins/versioning/test/sync.test.ts)
- Tasks 定向测试与模型夹具。[plugins/tasks/test/persistence-http.test.ts](../../../../../../plugins/tasks/test/persistence-http.test.ts) · [plugins/tasks/test/service.test.ts](../../../../../../plugins/tasks/test/service.test.ts) · [plugins/tasks/test/shared.test.ts](../../../../../../plugins/tasks/test/shared.test.ts) · [plugins/tasks/test/task-folder-copy.test.ts](../../../../../../plugins/tasks/test/task-folder-copy.test.ts) · [plugins/tasks/test/task-folder-views.test.tsx](../../../../../../plugins/tasks/test/task-folder-views.test.tsx) · [plugins/tasks/test/task-graph-scene.test.ts](../../../../../../plugins/tasks/test/task-graph-scene.test.ts) · [plugins/tasks/test/task-lists.test.ts](../../../../../../plugins/tasks/test/task-lists.test.ts) · [plugins/tasks/test/task-quick-add.test.tsx](../../../../../../plugins/tasks/test/task-quick-add.test.tsx) · [plugins/tasks/test/tasks-module.test.tsx](../../../../../../plugins/tasks/test/tasks-module.test.tsx) · [plugins/tasks/test/ui-shared.test.ts](../../../../../../plugins/tasks/test/ui-shared.test.ts)
- E2E 与视觉种子。[tests/e2e/visual-stage1.spec.ts](../../../../../../tests/e2e/visual-stage1.spec.ts) · [tests/e2e/workflows/tasks-layout.spec.ts](../../../../../../tests/e2e/workflows/tasks-layout.spec.ts) · [tests/visual/fixture.ts](../../../../../../tests/visual/fixture.ts)

### 验证

逐文件执行 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>`。11 份定向 Vitest 文件共 270 项通过，限定本票路径的 `git diff --check` 通过。

| 测试文件 | 通过数 | 日志 |
| --- | ---: | --- |
| `plugins/tasks/test/service.test.ts` | 65 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_service.test.ts.1796474018013509111.log) |
| `plugins/tasks/test/task-folder-copy.test.ts` | 1 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_task-folder-copy.test.ts.1796474037374370163.log) |
| `plugins/tasks/test/persistence-http.test.ts` | 72 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_persistence-http.test.ts.1796474083804456241.log) |
| `plugins/tasks/test/task-graph-scene.test.ts` | 14 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_task-graph-scene.test.ts.1796474121579485909.log) |
| `plugins/tasks/test/task-lists.test.ts` | 7 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_task-lists.test.ts.1796474123651436959.log) |
| `plugins/tasks/test/tasks-module.test.tsx` | 51 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_tasks-module.test.tsx.1796474125664330325.log) |
| `plugins/tasks/test/task-folder-views.test.tsx` | 9 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_task-folder-views.test.tsx.1796474132127985122.log) |
| `plugins/tasks/test/task-quick-add.test.tsx` | 10 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_task-quick-add.test.tsx.1796474135803363879.log) |
| `plugins/tasks/test/shared.test.ts` | 10 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_shared.test.ts.1796474138545541693.log) |
| `plugins/tasks/test/ui-shared.test.ts` | 9 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_ui-shared.test.ts.1796474142950957729.log) |
| `plugins/versioning/test/sync.test.ts` | 22 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_versioning_test_sync.test.ts.1796474144925670451.log) |

关键场景包含九次建类与重开、改名和移动后色号固定、同版本并发创建与重试、复制与创建并发、发布树后回滚、最高色号删除恢复后新建、只读写入拒绝、旧索引和任务原字节保全、缺失归属显式重分配、损坏新树保护及外部改写后显式重读。正常能力入口还覆盖持久意图重放、拒绝手填颜色及按分类列出任务。

## 阻碍与接续

无执行阻碍。#27 03 接手 `TaskFolderEditor.tsx` 和 `TasksNav.tsx` 的树和排序界面，依据 `TaskFolderTree.folders[].colorSlot` 继续接线。#27 04 接续徽标、普通标签及完整主题色板体验。#24 04 由 Lead 登记本票提交 SHA 后接手 `plugins/tasks/src/engine/index.ts` 的动作注册。实际任务代码仍在共享主检出。

未运行全量单测、桌面/Web E2E、类型检查、Lint、构建、打包、安装包检查、Knip 或截图。需由 Lead 执行 `tests/e2e/workflows/tasks-layout.spec.ts` 的「分类色号自动分配，前八项取主题色且第九项使用扩展色」和「多级分类与任务移动」。外部替换隐藏树文件后的验证已覆盖服务显式重读，桌面及 Web 的跨端同步后界面刷新留待实机验证。

## Lead 验收

已核对 27 条变更路径、11 份原始 Vitest 日志及分类存储、版本控制、删除/恢复和 Git 同步路径。Lead 在 Linux 使用 Node 24.22.1 运行 `pnpm --filter @huhu/plugin-tasks run typecheck`，退出码 0。[类型检查日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/types-tasks-02.log)。代码提交 `f456ee71bc21b8bcca021e38ef51bfe02f85c272`。#27 03 可在原型确认后接手表单与树；#24 04 可在其余依赖满足后接手 Tasks 引擎注册。[单票证据](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-27-task-tree-and-detail/evidences/02-folder-color-allocation.md)
