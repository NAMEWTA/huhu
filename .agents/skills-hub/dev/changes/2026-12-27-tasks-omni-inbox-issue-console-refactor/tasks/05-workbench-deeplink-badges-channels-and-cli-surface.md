# 05 宿主深链角标、首批插件双向接入与 CLI/Agent Surface

[现有 65 项能力与渠道切换](../capabilities.md)明确本票的保留行为、调用方和定向验收范围。

直接依赖为 [C4.04](../../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/04-omni-console-ui-target-picker-and-board.md)、[C2.05](../../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/05-agent-first-cli-verbs-and-gateway-ui-refactor.md)、[C3.04](../../2026-12-27-standalone-long-term-memory-plugin/tasks/04-biological-sleep-consolidation-and-wiki-synthesis.md)、[C1.07](../../2026-12-27-homecli-unified-ai-herdr-substrate/tasks/07-mode-launch-and-skill-selection.md)。界面对应[走查记录](../prototype-review.md)中的 C4，确认后再实现可见变化。

workbench.tsx 的 openNotification 与 ModuleRail 对接原事件。mail、notes、memory 首批接入，消费 C3.03 采集接口，睡眠恢复动作另需 C3.04。真实 tasks 工具和指南仅本票写。

拟新增定向入口 `pnpm exec vitest run apps/cli/test/tasks-cli.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-5outcome-first-指挥台-ui看板与工作台全链路联动) · [spec.md](../spec.md#场景-2双向插件事务总线taskhubbridge全源推入卡片反向执行与事件订阅) · [spec.md](../spec.md#影响关系)
共享上下文：[plan.md](../plan.md) · 本票完成工作台壳层联动、首批插件双向接入 `TaskHubBridge` 以及 C2 右轨与 CLI 闭环。
交付：打通 `ModuleRail.badge` 红点、顶部灵动岛 `openNotification` 深链直达 `taskId + eventId`、升级 `HomeWidget`；将 `plugins/mail`、`plugins/notes` 与 `plugins/memory` 首批双向接入 `TaskHubBridge`（`tasks.hub`）；接入 C2 `packages/agent-surface/src/tools/tasks.ts`、`apps/cli/src/commands/agent/tasks.ts` 与 `skills/huhu-tasks/`，并同步更新项目文档。
边界：写入 `packages/contracts/src/events.ts`、`packages/workbench-app/src/workbench.tsx`、`plugins/tasks/src/ui/{contributions,HomeWidget}.tsx`、`plugins/mail` / `plugins/notes` / `plugins/memory` 的 `TaskHubBridge` 桥接文件、`packages/agent-surface/src/tools/tasks.ts`、`apps/cli/src/commands/agent/tasks.ts`、`skills/huhu-tasks/*` 与 `.agents/skills-hub/dev/notes/context/tasks-and-automations.md`。
当前代码指针：
- 已有：`packages/contracts/src/events.ts`、`packages/workbench-app/src/workbench.tsx`（L216–L241 `openNotification`）、`packages/workbench/src/shell/ModuleRail.tsx`、`plugins/tasks/src/ui/HomeWidget.tsx`（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`plugins/mail/src/engine/task-hub-bridge.ts`、`plugins/notes/src/engine/task-hub-bridge.ts`、`plugins/memory/src/engine/task-hub-bridge.ts`、`skills/huhu-tasks/{SKILL.md,references/*.md}`

## 实施要点
- **工作台壳层联动**：
  - 在 `packages/contracts/src/events.ts` 的 `notification.created` payload 新增可选 `task?: { taskId: string; eventId?: string }`；
  - 在 `packages/workbench-app/src/workbench.tsx` 的 `openNotification` 补齐 `module === "tasks"` 分支，直接触发 `requestOpenTask(task.taskId, { eventId: task.eventId })` 并让 `TimelineStream` 滚动高亮定位到对应事件；
  - 在 `plugins/tasks/src/ui/contributions.tsx` 注册 `badge` 实时绑定 `tasks.inbox.summary` 的 `needsMeCount`；
  - `HomeWidget.tsx` 升级为「待我处理（Needs me）」迷你收件与待办卡，显示执行中计数且点击直达对应任务。
- **首批插件双向接入 `TaskHubBridge`**：
  - **`plugins/mail`**：通过 `tasks.hub.ingest` 推入待回复邮件（带 `dedupeKey` 与 `reply_draft`/`open_source` 动作按钮），并经 `registerActionHandler("mail", ...)` 承接卡片上的直接回复/生成回邮草稿操作；
  - **`plugins/notes`**：通过 `tasks.hub.ingest` 推入笔记批注/行动项（带来源笔记双链与 `open_note` 快捷跳转）；
  - **`plugins/memory`**：通过 `tasks.hub.subscribe` 订阅 `task.completed` 异步沉淀已结案任务经验；同时将提取健康故障与睡眠归档冲突以带「重试提取 / 恢复记忆」动作按钮的卡片推入 Tasks 总入口并经 `registerActionHandler("memory", ...)` 响应用户一键处置。
- **C2 右轨与 CLI 闭环**：
  - `packages/agent-surface/src/tools/tasks.ts` 对接新版 `tasks_list`、`tasks_upsert`、`tasks_respond`、`tasks_dispatch`；
  - `apps/cli/src/commands/agent/tasks.ts` 补齐 `huhu tasks inbox|list|upsert|respond|dispatch|snooze|done`；
  - 完善 `skills/huhu-tasks/` 指南并更新 `docs/workbench.md` 与 `.agents/skills-hub/dev/notes/context/tasks-and-automations.md`。

## 验收
- [ ] 任务产生 `agent_question`、`agent_result` 或插件动作卡时，即使用户身处「知识库」或「SSH」模块，左栏 `tasks` 图标红点实时 +1；点击顶部通知灵动岛 1 步打开目标任务并高亮对应卡片。
- [ ] `plugins/mail` 推入任务后在 `tasks` 卡片直接填写回复并点击「生成回邮草稿」，成功回调 `mail` 插件生成草稿、落盘 `thread/*-action_receipt.md` 并结清收件项；重复推入同一封邮件不产生重复任务。
- [ ] `plugins/memory` 订阅 `task.completed` 在任务确认完成后触发异步提取入队，且在 Tasks 卡片点击「恢复归档记忆」可反向恢复目标记忆条目。
- [ ] CLI 执行 `huhu skills get huhu-tasks`、`huhu tasks inbox --json`、`huhu tasks upsert`、`huhu tasks respond` 与 MCP 同名工具行为一致且受幂等键保护。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run packages/workbench-app/test/tasks-notification-deeplink.test.tsx`、`plugins/tasks/test/task-hub-plugins-bridge.test.ts`、`apps/cli/test/tasks-cli.test.ts`；全链路 Playwright E2E 由 Lead 串行执行。

## 可选模式和结案订阅

消费 C1.07 声明的受控模式能力。补接 `TargetPicker` 的人工新会话选项与运行卡的主题定位，按[业务运行关联](../spec.md#一次业务运行关联一个协作主题)核对目标、修订、拒绝、撤权和原键回读。此处不增加第五级必填项。入口待确认。现有或恢复会话、外来请求和 Agent 预设不自动开模式。保持现有 `TaskEditorCreate / TaskExecutionFields / detail-draft` 的建单回读及未完成编辑保护。

- [ ] 在 `target-picker.test.tsx`、`task-hub-plugins-bridge.test.ts` 分开验证能力缺失、两轮返工零子工单、原问题唯一、交付后人工完成、8 秒内撤销不采集、跨窗重放后 C3 只消费一次。核对 CLI 未额外获得派遣权限。
