# #27 04 归属徽标、标签和创建入口

基于已验收的 03 提交 `97b80355` 与用户确认的原型 `811a1dc4561e`，生产改动、定向测试和 E2E 源已交付到共享主检出，交由 Lead 验收。

## 行为

- 分类列表、接下来、搜索、已完成和日历复用同一任务行。普通标签按既有规范去重、区分大小写并稳定取色。根任务显示中性「未分类」，未知分类显示「分类不可用」。同屏同名分类逐段增加祖先路径，取能区分各 ID 的最短后缀。
- 列表和关系图使用同一个分类徽标。激活徽标展开目标祖先并按 ID 选中分类，宽屏焦点落到对应树项，窄屏焦点移至页标题。标题打开详情，选择和完成各由自己的控件触发。
- 树和徽标共享色号样式。首八号映射主题标签令牌，扩展号复用共享身份色。标签可折行，依赖轨道按实际行高对齐完成圆圈。对四套主题的浅深模式分别按 360 个色相计算扩展徽标文本与底色对比度，最低约 7.07∶1。
- 新建分类继承当前父级，只输入名称。快速栏的 Plus「新建任务」携带原始标题、直属分类和日历日期打开详细表单。Enter 和右端按钮各通过原生快速提交。输入法候选确认和在途重复激活受保护。快速、详细及分类创建失败保留输入，复用相同请求的意图键重试。
- Modern Web Guidance 用于原生表单和按钮、输入法候选处理、徽标焦点及窄容器折行。

## 文件

| 范围 | 路径 |
| --- | --- |
| 共享归属、标签及主题色 | `plugins/tasks/src/ui/TaskBadges.tsx`（新增）、`FolderGlyph.tsx`、`TaskRows.tsx`、`tasks.css` |
| 列表、日历、关系图与导航 | `plugins/tasks/src/ui/TaskPages.tsx`、`TaskCalendar.tsx`、`TaskFolderViews.tsx`、`TaskGraphView.tsx`、`task-graph.css`、`TasksModule.tsx`、`TasksNav.tsx` |
| 创建表单和文案 | `plugins/tasks/src/ui/TaskQuickAdd.tsx`、`TaskEditor.tsx`、`TaskFolderEditor.tsx`、`i18n.ts` |
| 定向回归 | `plugins/tasks/test/task-folder-views.test.tsx`、`task-rows.test.tsx`、`task-quick-add.test.tsx`、`task-graph-view.test.tsx`、`tasks-module.test.tsx` |
| E2E 源 | `tests/e2e/workflows/tasks-layout.spec.ts` |

## 实际验证

通过 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one` 逐文件复跑，五文件 114 项通过。日志位于同一 `runs/` 目录。改动文件已格式化，`git diff --check` 通过。

| 文件 | 通过 | 日志 |
| --- | ---: | --- |
| `task-folder-views.test.tsx` | 10 | `plugins_tasks_test_task-folder-views.test.tsx.1796512865852983518.log` |
| `task-rows.test.tsx` | 11 | `plugins_tasks_test_task-rows.test.tsx.1796512870539107783.log` |
| `task-quick-add.test.tsx` | 11 | `plugins_tasks_test_task-quick-add.test.tsx.1796512874979588257.log` |
| `task-graph-view.test.tsx` | 28 | `plugins_tasks_test_task-graph-view.test.tsx.1796512878430239133.log` |
| `tasks-module.test.tsx` | 54 | `plugins_tasks_test_tasks-module.test.tsx.1796512882922480357.log` |

初次测试发现轨道 SVG 仍使用默认几何，以及树焦点断言早于模拟动画帧。修正 SVG 使用实测路径并推进测试帧后复跑通过。共享锁文件在另一票修改后触发 pnpm 的自动安装检查，已中止。定向复跑使用现有依赖和仅对命令生效的 `PNPM_CONFIG_VERIFY_DEPS_BEFORE_RUN=warn`，日志保留锁文件与依赖不同步的警告。 [pnpm 配置说明](https://pnpm.io/settings/build#verifydepsbeforerun)

## Lead 验收与下游

- 在 `tests/e2e/workflows/tasks-layout.spec.ts` 运行「共享归属徽标、窄屏标签和三种任务创建入口」与「分类色号自动分配，前八项取主题色且第九项使用扩展色」。前者覆盖真实导航、同名与未分类、390px 折行、Plus 草稿、候选确认、Enter 和右端点击。后者从真实表单创建九个分类，核对树与徽标、换主题和重载。现有 03 图和分类移动用例已同步徽标位置和可访问名称。
- 05 可复用 `TaskFolderBadge`、`TaskTagBadges` 和 `TaskFolderBadges`，复用当前分类路径和色号。详情草稿的离开保护可接到 `TasksWorkbench` 的 `locateFolder`、`openFolder` 和任务打开入口。详细新建沿用 `TaskEditor.onCreate` 的请求意图与失败重试，由 `useTaskQuickDrafts` 提供来源胶囊及清理判据。详情和提醒的组合在 #24 08 验收 SHA 到齐后接续。
- E2E、Linux 桌面及窄屏视觉、类型检查、构建和提交由 Lead 接续，当前均未执行。该票使用主检出，定向测试命令已退出。
