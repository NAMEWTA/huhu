# 04 Outcome-First 指挥台 UI、可交互动作卡、四级 `TargetPicker` 与看板

[现有 65 项能力与渠道切换](../capabilities.md)明确本票的保留行为、调用方和定向验收范围。

直接依赖为 [C4.03](../../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/03-omni-ingress-and-multica-inbox-engine.md)、[C0.11](../../2026-12-25-issue-2026-12-23-fixes/tasks/11-unified-secondary-nav-collapse.md)。界面对应[走查记录](../prototype-review.md)中的 C4，确认后再实现可见变化。

使用 C0.11 开关插槽。五列展示 triage 到 done，cancelled 在归档过滤器可找回。焦点在输入、IME 或对话框时不触发快捷键。

拟新增定向入口 `pnpm exec vitest run plugins/tasks/test/inbox-workbench.test.tsx`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-5outcome-first-指挥台-ui看板与工作台全链路联动) · [spec.md](../spec.md#ui适用时)
共享上下文见[计划](../plan.md)和[走查记录](../prototype-review.md)。
交付：按确认原型与 `design-system.md` 重写 `plugins/tasks/src/ui/`，交付 `OmniCaptureBar`、4 入口 `TasksNav`、`InboxWorkbench`、`TaskDetailConsole`、`TimelineStream`（含渲染插件声明式交互动作卡与执行回执）、`SmartComposer`、四级 `TargetPicker`（含常用预设胶囊）、`SnoozePopover`、5 状态列 `TaskBoardView`、键盘分诊 `J/K/D/H/E/U/Z` 与保留的 `TaskGraphView`/`TaskCalendar`，删除全部旧巨石 UI 文件。
边界：独占写入 `plugins/tasks/src/ui/*`；删除旧 `TaskEditor.tsx`（912 行）、`NextTaskPage.tsx`、`TaskDispatchPanel.tsx`、`TaskFollowUp.tsx`、`NewTaskRoundDialog.tsx`、`CommentComposer.tsx` 及历史死 CSS/文案。
当前代码指针：
- 已有待替换：`plugins/tasks/src/ui/{TasksModule,TasksNav,TaskDetail,TaskEditor,TaskRows,TaskDispatchPanel,NextTaskPage,TaskFollowUp,NewTaskRoundDialog}.tsx`；保留演进：`TaskGraphView`（React Flow + ELK）与 `TaskCalendar`（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`plugins/tasks/src/ui/{OmniCaptureBar,InboxWorkbench,TaskDetailConsole,TimelineStream,SmartComposer,TargetPicker,SnoozePopover,TaskBoardView,TaskPropertiesDrawer}.tsx`

## 实施要点
- 严格遵守 `design-system.md`：`@layer modules`、`tasks-` 类前缀、零颜色字面量、全部控件复用 `@huhu/ui/controls`（`Button`/`ContentButton`/`CompletionButton`/`RoundSubmitButton`）与 `@huhu/ui`（`Segmented`/`Disclosure`/`AnchoredPopover`/`RowActions`/`ActionMenu`/`SlideDrawer`/`VirtualRowGroups`）、时间经 `formatVaultInstant`。
- `OmniCaptureBar`：顶部常驻单行捕捉条，支持 1 秒回车记 Todo 或点常用多机胶囊（`Alt+1..3`）直发开工。
- `TasksNav`（4 入口）：`收件台（Needs me 角标）` / `任务板（List·Board·Graph）` / `日历` / `分类空间`。
- `InboxWorkbench`：`待处理（需你拍板 + 今日/逾期待办）` | `执行中 (N)` | `稍后 (N)` | `已归档`；单行清晰呈现真实行动徽标（彻底消灭灰色 `已派发`）；全局键盘 `J/K/D/H/E/U/Z`（中文 IME 组合输入期间绝不误触发）。
- `TaskDetailConsole` & `TimelineStream`：
  - 按 `key={taskId}` 稳定挂载防草稿丢失；吸顶分诊条 + 可折叠阅读态规格 + 默认展开活跃运行/提问卡（数字键 `1–9` 速答）/交付卡 + 底部唯一 `SmartComposer` + 右侧可折叠 `TaskPropertiesDrawer`；
  - **可交互插件动作卡渲染**：对携带 `actions: TaskActionDescriptor[]` 的时间线卡片（来自 Mail / Memory / Automations / Versioning 等），直接渲染主次按钮（支持 `requiresInput` 内联输入与破坏性动作二次确认），点击调用 `tasks.hub.executeAction` 并带 `intentKey` 防连点双发，执行后就地展示 `action_receipt.md` 回执与直达链接（如 `打开原邮件 ↗`）。
- `TargetPicker`：严格按「① 主机 → ② Space/Worktree → ③ AI CLI/模型/权限 → ④ 会话策略（新/在线/历史）」四级联动。
- `TaskBoardView`：5 状态列看板，支持拖拽跨列与列内相对邻居排序。

## 验收
- [ ] 对照确认原型在受影响的主题、密度和宽窄布局下视觉与交互一致，通过 `check-ui-authors`、`check-css-classes` 及受影响控件的样式复核。
- [ ] 组件与 E2E 测试验证：新建 Todo 与胶囊直发开工、提问卡展开与 `1–9` 回答、插件交互动作卡点击执行并呈现 `action_receipt`（含加载防重与目标插件停用错误态）、`SmartComposer` 原地补丁不丢草稿、键盘 `J/K/D/H/E/U/Z` 与中文 IME 零误提交、5 列看板拖拽落盘回读一致。
- [ ] 全仓检索旧 `TaskEditor.tsx`、`NewTaskRoundDialog`、`TaskFollowUp` 与万金油 `已派发` 标签结果为 0。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run plugins/tasks/test/inbox-workbench.test.tsx`、`plugins/tasks/test/task-detail-console.test.tsx`、`plugins/tasks/test/target-picker.test.tsx`、`plugins/tasks/test/task-board.test.tsx`；UI 视觉对比与 E2E 由 Lead 串行执行。
