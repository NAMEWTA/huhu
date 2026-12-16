# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- terminal_address — `t1g2`
- task — `task03.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g2\task03.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g2\report03.md`
- 业务验收报告 — [04-task-edit.md](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/evidences/04-task-edit.md) 和 [05-reminders.md](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/evidences/05-reminders.md)（待 Lead 登记）
- 执行结果 — done（派发范围内实施和用例已交回，运行验收与范围外接续项见下文）

## 成果与运行指针

- Windows 工作目录 `D:\Document\code\huhu`，main 基线 `93ad02760`。核对了 Windows 全局 hc 0.1.23、`hc get t1g2`、`HC_TERMINAL_ID=t1g2`、topic 与 manifest 的任务指针。修改在共享工作区，未提交。工作区还包含前票改动，不把全部差异计为本票。
- [票 04](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/04-task-edit.md) — `plugins/tasks/src/ui/TaskEditor.tsx`、`TaskDetail.tsx`、`detail-draft.ts`、`TasksModule.tsx` 将执行方式、保存态与操作菜单置顶，分类、标签、截止只编辑一处。删除详情整页保存、取消和源文件读取入口。新建仍显式创建，运行中锁定执行方式。已完成列表沿用只给标题加删除线的规则。
- 逻辑字段失焦和选项变更串行保存，组合输入延后处理。写入冻结版本、编辑哈希与意图，结果未知先查原操作。保留在途新输入，合并无冲突字段，同字段可选采用新版或保留修改。外部删除或转只读时保留草稿供复制。切换、完成、派遣先等保存，评论后完成使用评论写入后重读的版本。`TaskDispatchPanel.tsx` 只接入派遣前保存，未做票 07 资源迁移。
- `TaskDependencyPanel.tsx` 将依赖卡放在描述下方，前置与后续按行显示数量、名称、就绪状态、解除和添加入口。候选排除自身、重复和成环，写入携带 graphVersion。图视图改用 Disclosure。
- [票 05](../../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/05-reminders.md) — `TaskReminderPlans.tsx` 用顶部属性锚定浮层替代底部编辑器，按任务读完游标并按计划 ID 去重，暂停项计入总数。新增、编辑、启停与删除确认在浮层内进行，提供中心入口。沿用原意图核对与计划修订控制。列表缺少结构化详情时按中文排期摘要识别规则，未知规则禁止直接改写，待联验。
- `plugins/tasks/src/engine/automation-plans.ts` 为提醒开放一次性、每日和每周，按资料库墙钟排期，限制每周为起始日期对应的星期，跟进仍一次。复用调度器、任务状态检查与通知去重。`packages/workbench/src/AutomationPlanFields.tsx` 同步中心编辑范围，锁定来源，只展示影响操作的固定原因。`plugins/automations/src/shared/schedule-summary.ts` 复用 formatVaultInstant，移除显式时区后缀。
- 已做静态检查。授权范围内工作区差异的 TS/TSX 用 TypeScript createSourceFile 解析，无语法诊断。oxfmt --check 检查这些文件与 tasks.css、task-graph.css 通过。git diff --check 通过。已核对详情旧控件和源文件读取入口。上述检查不验证类型或运行行为。

### 未运行的验证

按 task03 的分工，以下由 Lead 按资源要求串行执行。未运行 Vitest、E2E、lint、类型检查、构建、打包或视觉取证。没有运行通过结论。

```powershell
pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx
pnpm exec vitest run plugins/tasks/test/task-graph-view.test.tsx
pnpm exec vitest run plugins/tasks/test/dispatch-panel.test.tsx
pnpm exec vitest run plugins/tasks/test/task-reminder-plans.test.tsx
pnpm exec vitest run plugins/tasks/test/automation-task-chain.test.ts
pnpm exec vitest run plugins/automations/test/plan-presentation.test.ts
pnpm e2e tests/e2e/workflows/tasks-ux06.spec.ts -g '中文输入与依赖变更保留草稿'
pnpm e2e tests/e2e/workflows/automation-tasks-chain.spec.ts -g '任务提醒改期与中心同步'
```

- 两个 E2E 命名用例已写入，需隔离执行。组合事件用例使用模拟事件，仍需真实中文输入法复核。还需验证快速切换和派遣、冲突与丢失响应、依赖投影、0/1/21 项计数、跨时区每周触发、完成重开、通知去重、中心与首页同步、Esc 回焦与窄屏末项。
- 由 Lead 比对 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，并核对共享排期摘要在引擎侧导入 @huhu/ui 的构建与运行结果。

## 阻碍与接续

- 严格写范围未覆盖 `tests/e2e/workflows/task-journey.spec.ts`、`tasks-layout.spec.ts`、`web-h5-loopback.spec.ts`，三处仍点击已删除的 detail-save。需切换为失焦或选项变更后等待保存结果，不应恢复旧按钮。
- 自动化中心独立新建入口 `plugins/automations/src/ui/TaskReminderEditor.tsx` 与 `NewPlanDialog.tsx` 仍仅提供一次性任务提醒，均在写范围外。任务详情已可新建周期提醒，中心共享编辑字段已同步。请 Lead 统筹独立入口。
- 领域说明 `.agents/skills-hub/dev/notes/context/tasks-and-automations.md`、导航、票据与验收记录超出写范围，由 Lead 接续。

## Lead 验收

- 验收结论：accepted（2026-12-16）
- Lead 补充修复：在 `packages/ui/package.json` 暴露纯 TS 子路径 `./vault-time`，并将 `plugins/automations/src/shared/schedule-summary.ts` 改为导入 `@huhu/ui/vault-time`，避免引擎侧打包拉入 React/CSS。
- 定向单测验证：`plugins/automations/test/plan-presentation.test.ts`（2/2）、`plugins/tasks/test/task-reminder-plans.test.tsx`（17/17）、`plugins/tasks/test/tasks-module.test.tsx`（89/89）全部通过。
- 接续登记：自动化中心独立新建入口周期提醒交由票 15 同步；范围外 E2E 规格与 `notes/context/tasks-and-automations.md` 纳入收口批次处理。
