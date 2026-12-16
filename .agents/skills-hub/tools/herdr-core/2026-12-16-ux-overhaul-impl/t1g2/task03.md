# task03.md 实施票 04 与 05：任务执行方式置顶、失焦自动保存、依赖卡、顶部提醒弹出列表与共享排期收敛

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g2`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g2`（`codex-impl-b`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task03.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g2\task03.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g2\report03.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/04-task-edit.md` 与 `tasks/05-reminders.md`
- Lead 回告方式 — 外部 Lead，发布 `report03.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 票 01（`Disclosure`、`formatVaultInstant`、Orca 字阶）与票 03（已清除 `startAt` 与 `order` UI）均已完成

## 目标与输入

完整实施票据 `tasks/04-task-edit.md`（S03、S04、S05）与 `tasks/05-reminders.md`（S00、S01、Q4 已确认）：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/04-task-edit.md` & `tasks/05-reminders.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§E、§R）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/design.md`（§03、§05）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/decisions.md`（D02、D03、Q4）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/prototype/js/{tasks,plans}.js` & `prototype/css/{pages,layers}.css`
   - `AGENTS.md`（零兼容、样式层/类名/无裸色/`@huhu/ui/controls` 作者策略）
2. 核心交付内容：
   - **任务详情执行方式置顶 + 失焦自动保存 + 依赖卡 + 清理活动区（票 04，S03/S04/S05）**：
     - 详情吸顶首行放置「个人待办 / Agent 执行」分段切换器（复用 `@huhu/ui` `Segmented` 或清晰分段按钮），右侧显示轻量 `role="status"` 保存态（「已保存 / 编辑中 / 保存中… / 待处理」）与 `⋯` 更多操作菜单（复制任务 / 删除任务）。运行中锁定切换。
     - **移除整页「取消 / 保存任务」双按钮**，改为逻辑字段失焦/选择变更自动保存（沿用 `expectedVersion`、`baseEditHash`、`intentKey` 与操作查重）：
       - 处理 IME 组合输入（`compositionstart`/`compositionend` 与 `isComposing` 期间不提交，结束后统一提交最新值）；内部工具栏/日期弹层/提及移焦不提交半成品。
       - 暴露显式 `flush` 钩子/协调机制供切换任务、完成与派发前等待最后一写落盘；网络失败/冲突保留草稿并就地提供「重试 / 采用新版 / 保留我的修改」。
       - 新建任务弹窗仍保留显式创建按钮。
     - **依赖关系卡（S03）**：淘汰底部漂浮的孤立 `+ 添加前置` / `+ 添加后续`，在描述下方建立与顶部属性卡视觉统一的「依赖关系」卡片（分前置/后续两行，展示数量、关联任务名、就绪状态、解除入口与行末 `+ 添加` 浮层），过滤自身/重复/成环并复用服务端 `graphVersion` 校验。
     - **删除活动区「▶ 更多信息（源文件）」（S04，`TaskDetail.tsx:384`）**，仅保留评论输入、讨论与业务活动时间线；并将 `TaskGraphView.tsx:392` 的 `<details>` 替换为 `@huhu/ui` `Disclosure`。
     - 详情中不再把分类/标签/截止重复渲染两遍（顶部属性卡直接可编辑，如原型 S00/S03）。
     - 已完成任务的列表行删除线仅作用于标题文字，不穿过副标题元信息。
   - **顶部提醒属性子项 + 弹出计划列表 + 每日/每周周期支持 + 共享排期收敛（票 05，S00/S01/Q4）**：
     - **彻底删除详情底部的丑陋「提醒」整块编辑器**！顶部属性卡的「提醒 · N 个计划」行变为可交互触发器，点击后打开锚定 Popover（`AnchoredPopover` / Popover 浮层，支持 Esc 回焦与视口边界翻转）：
       - 列出全部关联提醒（避免被默认 20 分页截断总数），每条最多两行：简洁中文 24 小时制时间（`formatVaultInstant`）+ 规则与状态（`一次性 / 每日 / 每周 · 已启用/已暂停`）+ 启停开关、编辑、删除图标，底部提供 `+ 添加提醒`；头部提供克制的「在自动化中查看 ↗」图标与关闭按钮。
       - 编辑/新增在同浮层内就地切换表单，取消/返回保留列表，删除走安全确认（默认焦点「取消」）。
     - **按已确认的 Q4**：在 `plugins/tasks/src/engine/automation-plans.ts` 及提醒动作白名单中，为 `reminder` 开放 `daily` / `weekly` 周期触发（按当前 Vault 墙钟时间推算下一次；任务完成停止后续触发、重开不自动补发；跟进仍保持 `once`）。
     - **收敛共享 `packages/workbench/src/AutomationPlanFields.tsx` 与 `plugins/automations/src/shared/schedule-summary.ts`**：
       - 替换 `AutomationPlanFields.tsx:434`（R：只直接呈现影响操作的清晰固定原因，去掉 `<details>`）与 `AutomationPlanFields.tsx:439`（X：移除「查看技术详情」`<details>`）。
       - `schedule-summary.ts` 彻底停止拼接 `GMT+8`、`Asia/Taipei` 与 `UTC`，统一消费 `@huhu/ui` 的 `formatVaultInstant` 输出简洁中文时间与规则！
     - 同步更新 `plugins/tasks/test/`（`tasks-module.test.tsx`、`task-reminder-plans.test.tsx`、`task-graph-view.test.tsx`、`automation-task-chain.test.ts`）与 `plugins/automations/test/plan-presentation.test.ts` 中受影响的测试断言。

## 读写范围与产物

- 可写业务范围（严格限定，与正在并行运行的 `t1g1`/`t1g3`/`t1g4` 100% 互斥）：
  - `plugins/tasks/**`（注意不要改动 `TaskDispatchPanel.tsx` / `TaskFollowUp.tsx` 中留给票 07 的资源迁移，以及不要破坏票 03 刚完成的 `startAt` 清理！）
  - `packages/workbench/src/AutomationPlanFields.tsx`
  - `plugins/automations/src/shared/schedule-summary.ts`
  - `plugins/automations/test/plan-presentation.test.ts`
  - `tests/e2e/workflows/tasks-ux06.spec.ts`、`tests/e2e/workflows/automation-tasks-chain.spec.ts`（只更新，不运行）
- 禁止改动：
  - **严禁触碰** `plugins/homecli/**`（`t1g1`）、`plugins/ssh/**`（`t1g3`）、`plugins/mail/**` & `plugins/ledger/**`（`t1g4`）、`packages/ui/**`、`plugins/inbox/**`。
  - **不要执行 `git commit`**，**不要运行 `vitest`/`typecheck`/`lint`/`build`**（由 Lead 串行统一执行）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g2`，完成后发布 `report03.md` 并在终端回告绝对路径与摘要后等待。
