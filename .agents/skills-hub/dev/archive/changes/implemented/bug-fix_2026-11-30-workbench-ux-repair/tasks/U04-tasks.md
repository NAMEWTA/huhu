# U04 任务列表与新建任务对话框

把任务列表改成勾选完成、紧凑分组的待办列表，并让新建/编辑任务在一屏内完成。

- **规格范围**　规格 §4，审计 T1、T2、F1。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　[U01](U01-shared-layout.md) 的共享表单/列表及 [U02](U02-date-time.md) 的日期组件。本页原型已确认。
- **实施范围**　`plugins/tasks/src/ui` 的列表、看板中的状态控件、编辑对话框与样式；删除 `StatusSelect` 原生下拉。

当前实现与参考：[TaskViews](../../../../../../../../plugins/tasks/src/ui/TaskViews.tsx#L21) · [tasks.css](../../../../../../../../plugins/tasks/src/ui/tasks.css#L25) · [TaskEditor](../../../../../../../../plugins/tasks/src/ui/TaskEditor.tsx) · [Super Productivity task](https://github.com/johannesjo/super-productivity/blob/718aed4ce834705deb990a51e70785a87f2f3d76/src/app/features/tasks/task/task.component.html)。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#工作台界面)

## 验收

- [x] 一次点击完成任务，5 秒内可撤销，状态与服务端一致；失败时恢复原状并提示。agent 任务不能手动设为进行中的既有规则保持。
- [x] 1280×800 下一屏可见行数与原型一致，分组行跨整行，没有无信息的空白列。
- [x] 新建个人待办与 agent 任务均无需滚动即可保存；键盘可走完。

## 验证入口

实施者逐文件运行受影响的定向单测，现有入口为[任务筛选与分组](../../../../../../../../plugins/tasks/test/ui-shared.test.ts)。Lead 串行运行[UX05 任务编辑](../../../../../../../../tests/e2e/workflows/workbench-pages.spec.ts)。补勾选完成、撤销以及宽度和缩放下的创建流程。

[本票验收报告](../evidences/U04-tasks.md)
