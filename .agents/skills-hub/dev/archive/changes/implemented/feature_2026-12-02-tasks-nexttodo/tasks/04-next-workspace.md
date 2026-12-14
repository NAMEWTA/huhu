# 04　从「接下来」快速录入、勾选与回看

在五组中挑一项，一行添加，按分类/类型/标签筛选，即时看到后续并从同一页回看完成历史。

| 实施约定 | 内容 |
| --- | --- |
| 规格 | S1、S3 的呈现、S4。[行为契约](../spec.md) · [产品决定](../decisions.md) |
| 直接前置 | [03](03-task-dependencies.md)。跨 Change：动效 [mo01](../../feature_2026-12-02-workbench-interaction-motion/tasks/01-shell.md) 导出的同级渐变与推入/返回原语（[B1](../../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b1)）。筛选与详细新建居中弹出（[Q3](../../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#q3)），触屏行滑动按 S4「触屏行手势」：左滑揭示删除再确认，右滑完成可撤销（[Q4](../../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#q4)）。动效落点见[界面映射](../design.md#动效)。 |
| 复刻依据 | [固定提交与复用台账](../reuse.md) · [界面映射](../design.md) |
| 原型位置 | 默认首页、选中、空筛选、快速添加和完成历史。[已确认的 v2 入口](../prototype/index.html) · [走查与确认范围](../prototype-review.md) |

拥有主导航、任务行、详情壳、快速添加、搜索和完成反馈。替换三态菜单、三态分组及旧状态看板。继承 Markdown 编辑、双链、评论、深链与宿主接口。

### 可观察验收

1. 同内容对照原件，行首、标题、后续箭头独立命中。已筛空态可恢复，折叠有计数，跨分类路径可跳转。桌面收起导航、拖动和键盘调宽可用，双击还原，收窄后中栏保留可读宽度。
2. 5 秒内撤销不写入或解锁。超时/正常离开提交一次，冲突还原。完成历史按完成日倒排。
3. 触屏左滑只揭示删除，取消确认后任务仍在；右滑超过 90px 完成并可在 5 秒内撤销；桌面鼠标拖动不触发。
4. 只读、加载失败、未知时区均有反馈。中文输入法合成回车不建重项。键盘和窄屏退回原任务焦点、筛选和滚动。

### 接手位置与验证

[TasksModule.tsx](../../../../../../../../plugins/tasks/src/ui/TasksModule.tsx) · [TaskViews.tsx](../../../../../../../../plugins/tasks/src/ui/TaskViews.tsx) · [TaskDetail.tsx](../../../../../../../../plugins/tasks/src/ui/TaskDetail.tsx) · [useTaskStatusChanges.ts](../../../../../../../../plugins/tasks/src/ui/useTaskStatusChanges.ts)

实施者可从 `pnpm exec vitest run plugins/tasks/test/task-status-changes.test.tsx` 开始，按行为缺口补定向用例，一次只运行一个文件。Lead 的实际 E2E 入口为 [tasks-layout.spec.ts](../../../../../../../../tests/e2e/workflows/tasks-layout.spec.ts)，场景「接下来、快速收集与完成历史」为拟增或修订的用例名。相关布局落地前核对具体原型确认范围。真实结果回填 [同名报告](../evidences/04-next-workspace.md)。
