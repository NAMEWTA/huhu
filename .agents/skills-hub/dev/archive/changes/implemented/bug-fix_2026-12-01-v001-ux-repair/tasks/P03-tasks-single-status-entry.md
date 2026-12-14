# P03 任务行首只保留三态菜单

在任务列表用一个状态图标完成切换、完成或重新打开，键盘与读屏也能读到任务当前状态。

- **规格范围**　§5 R4，图 4、D05。状态菜单是列表唯一的状态入口。回归看板、月历、详情与首页快捷完成。[R4](../spec.md#r4) · [原始图 4 批注](../source/feedback-2026-12-01.md)
- **直接依赖**　须取得 [P00](P00-prototype-confirmation.md) 的用户确认版本，包含任务列表、菜单键盘、只读与 Agent 受限状态。[任务原型](../prototype/index.html#tasks) · [版本记录](../prototype-review.md)
- **独占实施范围**　`TaskViews.tsx` 的 TaskRow / TaskStatusMenu、`ui.tsx` 的 CompletionCircle / Props / 导出和失去调用的样式。`tasks.css` 默认及窄宽行首列、只读仿圆，`tw.css` 的 `.hu-tw-completion`。逐个检查共享类在知识库等其他组件的使用。沿用现有状态写入与撤销逻辑。本票拥有下列列表 checkbox 与布局测试修改。共享文件先按[计划](../plan.md#ownership)取得写权。[TaskRow](../../../../../../../../plugins/tasks/src/ui/TaskViews.tsx#L132) · [CompletionCircle](../../../../../../../../packages/ui/src/components/ui.tsx#L75) · [任务布局](../../../../../../../../plugins/tasks/src/ui/tasks.css) · [旧组件样式](../../../../../../../../packages/ui/src/styles/components/tw.css#L168) · [状态写入](../../../../../../../../plugins/tasks/src/ui/useTaskStatusChanges.ts)

## 验收清单

- [ ] 普通、已完成及只读任务的首个状态控件均为一个菜单触发器，能读出任务名/状态。核对行内无 checkbox 或仿圆、无空第一列，窄窗下标题与元数据可辨。全仓无无主的 CompletionCircle 导出/专用样式。
- [ ] 普通任务可用鼠标、Enter/Space、ArrowDown/Up 开菜单，三个菜单项标记当前状态。方向键、Home/End 定位可用项，Enter/Space 只选择一次，Esc 取消并回焦。打开任务详情仍通过标题。
- [ ] readOnly 和 pending 不能打开菜单或发出状态写入。未开始的 Agent 不能直选「进行中」，个人任务可选。选完成后按原撤销窗口恢复原状态，到期才写入，写入失败能回到原行。
- [ ] 看板拖动与菜单、月历点日/开详情、详情状态和首页独立快捷完成各自可操作。按组统计、排序、筛选和行标题点击有回归证据。

## 验证入口

- **实施者定向单测**　运行 `pnpm exec vitest run plugins/tasks/test/task-status-changes.test.tsx` 核对撤销/失败/单次写入。菜单键盘与只读行结构若需新增组件场景，写在拟增 `plugins/tasks/test/task-status-menu.test.tsx` 并单文件运行。[状态回归](../../../../../../../../plugins/tasks/test/task-status-changes.test.tsx)
- **Lead E2E**　将 [tasks-layout.spec.ts:24](../../../../../../../../tests/e2e/workflows/tasks-layout.spec.ts#L24)（含 48、50、65 行）从勾选/重开改为菜单操作。Lead 运行 `pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g 'U04 完成原位停留|U04 任务状态写入失败|P03' --workers=1`，本票补「P03 键盘三态与只读行」。随后分别运行 [a11y.spec.ts:92](../../../../../../../../tests/e2e/a11y.spec.ts#L92) 和 [shell.spec.ts:127](../../../../../../../../tests/e2e/shell.spec.ts#L127) 中被替换的任务键盘/落盘用例（分别用 `-g '键盘.*新建任务'` 与 `-g '任务.*新建.*已完成并写入 Vault'` 定位）。首页仍按独立按钮核对。[首页小组件用例](../../../../../../../../tests/e2e/workflows/web-terminal-widgets.spec.ts#L382)

[本票验收报告](../evidences/P03-tasks-single-status-entry.md)
