# 03 双向插件事务总线（`TaskHubBridge`）与融合 Inbox 引擎

[现有 65 项能力与渠道切换](../capabilities.md)明确本票的保留行为、调用方和定向验收范围。

直接依赖为 [C4.02](../../2026-12-27-tasks-omni-inbox-issue-console-refactor/tasks/02-four-dim-homecli-dispatch-and-unified-respond.md)。

插件注册处理器决定可用动作和授权，外来卡片不能指定任意 RPC。以来源和 dedupeKey 去重，动作记录与执行同键，未知只查，完成后撤销发更正事件。

拟新增定向入口 `pnpm exec vitest run plugins/tasks/test/inbox-engine.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-2双向插件事务总线taskhubbridge全源推入卡片反向执行与事件订阅) · [spec.md](../spec.md#场景-4融合-inbox-抗噪音引擎turn-settlement--零-cron-snooze--结清) · [design.md](../design.md#用法-1任意插件通过双向总线-taskhubbridge-推入带交互动作的卡片并承接用户反向执行回调)
共享上下文：[plan.md](../plan.md) · 参考源码 `D:\Document\code\multica` (`62f5ebd49`) `server/internal/inbox/*`、`notification_turn_settlement.go`
交付：实现全工作台双向插件事务总线 **`TaskHubBridge`**（`tasks.hub`：`ingest` 带交互动作按钮推入、`registerActionHandler` 卡片反向执行动作并落盘不可变 `thread/*-action_receipt.md`、`subscribe` 任务生命周期事件广播）、Multica 级融合 Inbox 引擎（Turn Settlement、零 Cron 查询期 Snooze、读写轻量 `inbox.json` 并投影至 `index.sqlite`、`actedAt` 结清/归档、8 秒撤销 `suppress_run=true`、`Needs me` 红点统计）以及 `plugins/automations` 提醒桥接。
边界：独占写入 `packages/contracts/src/task-hub.ts`、`plugins/tasks/src/engine/{hub-bridge,inbox-engine,automations-bridge,index}.ts`、`plugins/tasks/huhu-plugin.json`（收敛为 ~22 项左轨能力）及对应单测。
当前代码指针：
- 已有：`plugins/tasks/src/engine/automation-plans.ts`（迁移改造）、`plugins/tasks/src/engine/index.ts`（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`packages/contracts/src/task-hub.ts`、`plugins/tasks/src/engine/{hub-bridge,inbox-engine,automations-bridge}.ts`

## 实施要点
- `hub-bridge.ts`（导出 Cordis 双向服务 `tasks.hub: TaskHubBridge`）：
  - **正向推入（`ingest`）**：
    - `capture`：经 `index.sqlite` 活跃局部唯一索引 `dedupe_key` 幂等折叠；非信任外部来源（Webhook/MCP/邮件自动转发）强制落入 `status='triage'`、`autoStart=false` 并落盘 `thread/<uuidv7>-triage_incoming.md`；
    - `append_event` / `nudge`：统一落盘 `thread/<uuidv7>-<kind>.md`（可携带声明式交互 `actions: TaskActionDescriptor[]`）并经 Turn Settlement 决定是否冒泡进收件台；
  - **反向动作执行（`registerActionHandler` + `executeAction`）**：
    - 任意插件通过 `hub.registerActionHandler(pluginId, handler)` 注册反向动作处理器；
    - 用户在 Tasks 卡片点击按钮或输入内容提交时，`tasks.hub.executeAction({ taskId, eventId, pluginId, actionId, inputText?, intentKey })` 校验 `intentKey` 防重复执行并安全回调目标插件；
    - 执行结果强制落盘为不可变 `thread/<uuidv7>-action_receipt.md`（记录成功/失败、摘要与可选跳转 `openLink`），当返回 `settleInbox: true` 时自动结清该条收件项；若目标插件当前已停用或未注册，返回清晰错误提示且不破坏任务本身；
  - **反向事件订阅（`subscribe`）**：
    - 广播 `task.created`、`task.status_changed`、`task.completed`、`task.event_appended`、`task.action_executed`，供 `plugins/memory`（结案沉淀长期记忆）、`plugins/automations` 等插件解耦响应。
- `inbox-engine.ts`：
  - **Turn Settlement**：运行中 `progress` 与瞬态自动重试仅停留在 `runtime.sqlite` 绝不进入收件台；仅 `triage_incoming`、`agent_question`、`agent_result`、`run_failed`、`blockers_done`、`reminder_due`、`snooze_reminder`、`external_update` 写入收件台，按 `task_id` 合并 1 行并按严重度排序（`agent_question > run_failed > agent_result > triage_incoming`）；
  - **轻量真相 + 零 Cron 查询期 Snooze**：阅读态/结清态/归档态/延后态统一写入任务目录的 `inbox.json`（绝不改写 `task.md`）并同步投影至 `index.sqlite` 的 `task_inbox_index`；`snooze(taskId, untilMs)` 写 `snoozedUntil`/`snoozedAt`/`returnedAt`，查询严格过滤 `(snoozed_until_ms IS NULL OR snoozed_until_ms <= :now)`；休眠期间新普通事件继承休眠态并累增计数，`agent_question`/`run_failed`/`blockers_done` 强事件自动提前 `unsnooze` 唤醒；
  - **`actedAt` 结清与归档**：响应/续跑/动作执行后按派发前 `actedAt` 结清或归档旧项（绝不归档未答提问）；完成任务（`D`）归档全部收件项；8 秒内撤销（`Z`）恢复原状态且强制 `suppress_run = true`；
  - `summary()` 返回 `needsMeCount`（活跃收件任务数 + 今日/逾期个人待办数去重）、`workingCount`、`snoozedCount`；高优事件同步调用工作台 `notifications.create` 并附带 `task: { taskId, eventId }`。
- `automations-bridge.ts`：复用 `plugins/automations` 统一提醒计划与周期任务，彻底零私有周期定时器。

## 验收
- [ ] `dedupeKey` 重复投递 3 次仅存在 1 条活跃任务并落盘 2 条 `thread/*.md`；外部 Webhook 投递默认 `triage` 且 `autoStart=false`。
- [ ] **双向动作回调与幂等验证**：注册 mock 插件动作处理器后调用 `executeAction`，成功落盘 1 条 `thread/*-action_receipt.md` 并按返回结果结清收件项；携带相同 `intentKey` 重放绝不重复调用目标插件；目标插件卸载/停用时返回明确错误且任务无损。
- [ ] **事件订阅验证**：将任务标为 `done` 后，`hub.subscribe` 订阅者准确收到 `task.completed` 事件。
- [ ] 运行中连续产生 20 条 `progress` 与 1 次瞬态重试时收件台为 0 行；最终交付 `result` 产生精确 1 行 `agent_result` 并将任务推进至 `in_review`。
- [ ] 推进时钟越过 `snoozedUntil` 后，零后台定时写库下该任务立即浮顶进 `Needs me` 并准确展示休眠期间新增动态数；休眠中到达 `agent_question` 立即提前唤醒；删掉 `index.sqlite` 重建后 Snooze/已读/结清状态从 `inbox.json` 100% 恢复。
- [ ] 回答提问/续跑后仅早于 `actedAt` 的旧收件项被结清，并发新提问不被误归档；`D` 完成后 8 秒内 `Z` 撤销恢复 `in_review` 且 `willStartRun` 因 `suppress_run=true` 不触发重跑。
- [ ] `oxlint` `huhu-scheduling/no-private-periodic-timer` 0 违规；`plugins/tasks/huhu-plugin.json` 按行为与调用方验收，约 22 项仅为估算。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run plugins/tasks/test/hub-bridge.test.ts`、`plugins/tasks/test/inbox-engine.test.ts`、`plugins/tasks/test/snooze.test.ts`。

## 收件去重

按[事件表](../spec.md#一次业务运行关联一个协作主题)验证 worker 多次返工、退出、报告和 Lead 决定均不产生业务交付。仅正式问题、正式结果与根运行失败进入原收件策略。同一问题重连仍一条，旧回执不结清下一问。无明确交付或回复仍在核对中时不能靠 `actedAt` 或读过提醒结清。
