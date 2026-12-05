# 研究：Issue #24 现状审计

> 基线：`main` HEAD `b391f0a6993dc616db1ba985c9532411cac8a6f2`；Issue 引用基线 `5eee0e9e4352dd875d523624ae3fb6847a9bb021`。
> 方法：只读审阅源码与测试；未运行构建、类型检查或测试。未逐行通读的文件已在第 9 节列出。

## 1. 基线漂移

- `git rev-list --count 5eee0e9e..HEAD` = 1（仅文档提交）。
- 对 `plugins/automations`、`plugins/tasks`、`plugins/mail`、`plugins/homecli`、`plugins/ssh`、`plugins/versioning`、`plugins/ledger`、`plugins/notes`、`plugins/safe`、`plugins/inbox`、`packages/contracts`、`packages/kernel`、`scripts/lint-scheduling.mjs`、`scripts/check-lint-rules.mjs`、`tests/e2e/workflows/automation-center.spec.ts` 执行 `git diff --stat`，结果为空。
- 结论：Issue 正文中的行号锚点在 `b391f0a6` 上仍然有效。

## 2. 契约现状（`packages/contracts`）

- `src/automation-plan.ts` 导出：`PlanRef`、`PlanSource { plugin, object }`、`owner`（vault / device / connection 三级）、`PlanTriggerSchema`（once / interval / cron / event / observe / calendar）、`PlanSummarySchema`、`PlanWriteSchema`（reschedule / set-intent / delete / run-now）、`PeriodicPlanSpecSchema`、`PeriodicPlanSource`、`PeriodicPlanControl`、`PERIODIC_PLANS_SERVICE`、`periodicPlanSourceService(plugin)`。
- `PlanSummarySchema` 没有管理类型字段（无 `managementKind`、`builtin`、`user`），也没有 `editableFields` / `fixedFields`。Issue 的“缺少管理类型”成立。
- `PeriodicPlanSource` 含 `defaults?()`、`legacy?()`（automation-plan.ts 约 194–195 行），这两个接口是导入旧计划的入口，见第 4 节。
- `src/kinds/automation.ts`：动作种类仅 `agent`、`terminal`、`reminder`（约 31–50 行）。`terminal` 的 `envRefs` 注释写明“旧格式只用于识别需要重新配置的规则”。

## 3. 引擎现状（`plugins/automations/src/engine`）

### 3.1 多条独立存储，尚未统一

| 存储 | 文件 / 类 | 说明 |
| --- | --- | --- |
| 规则（agent / terminal / reminder） | `service.ts`（1067 行）、`plans.ts` | 规则文件；`plans.ts` 的 `catalogue()`（约 405–418 行）把各来源合并成 `PlanSummary` |
| 周期计划（mail、versioning、ssh、ledger、notes 等） | `periodic-plans.ts`（613 行）→ `automations/periodic-plans.json` | `PeriodicPlans` 实现 `PeriodicPlanControl` |
| 周期发生日志 | `periodic-occurrences.ts`（87 行）→ SQLite journal | `PeriodicOccurrences`，含 `claim`、`settle`、`latest` |
| 任务提醒 | `task-reminder-plans.ts`（221 行）→ `automations/task-reminder-plans.json` | 独立存储，`summary()` 在 76–109 行 |
| 状态观察 | `observations.ts`（386 行），`ObservationPlans` 在 70 行 | |
| 跟进 | `follow-ups.ts`（473 行），`FollowUps` 在 55 行 | |
| 专注截止 | `focus-deadline.ts`（98 行），`FocusDeadlinePlans` | 由 `apps/engine/src/boot.ts:655` 的 `home.focusDeadline()` 注入 |
| 默认任务扫描 | `default-task-scan.ts`（136 行） | 规则 ID `rule-defaulttaskscan` |
| 调度门禁 | `schedule-gate.ts`（79 行），`automations/schedule-gate.json` | 全局暂停，持久化 |

### 3.2 调度循环（`index.ts`）

- 第 287 行：`new ScheduleGate(...)`。
- 第 327 行：`TaskScanOccurrences`。
- 第 371–377 行：`new PeriodicPlans(...)`，来源名单写死为 `["mail", "versioning", "ssh", "ledger", "notes"]`（第 375 行）。
- 第 384 行：`ObservationPlans`；第 400 行：`FocusDeadlinePlans`。
- 第 443–459 行：`setInterval(check, 5_000)`，内部调用 `followUps.tick()`、`taskReminders.tick()`、`reminders.recover()`、`scans.recover()`、`svc.reconcileTerminals()`。两处定时器都带 `oxlint-disable-next-line huhu-scheduling/no-private-periodic-timer` 注释。
- 第 452–453 行：`setInterval(checkDeadlinesAndObservations, 1_000)`，内部调用 `focus?.tick()`、`observations.tick()`、`periodic.tick()`（第 450 行）。
- 第 477 行起仍实例化 `Scheduler`（`scheduler.ts`），为规则 cron 作业使用 croner 与 `setTimeout` 的 `install()`。也就是说，规则和周期计划目前走两套调度器。
- 第 462 行：`DefaultTaskScan`。

### 3.3 写入与运行语义

- `PeriodicPlans.availability()`（94–100 行）：只读返回 `read-only`，owner 不同返回 `foreign-owner`，来源 abort 或缺失返回 `plugin-disabled`，其余交给来源的 `availability?.()`。
- `PeriodicPlans.summary()`（102–137 行）：生成 `PlanSummary`，`actions` 按 intent 与 manual 推导。
- `configure()`（341 行）、`change()`（367 行）、`cancel()`（419 行）；`tick()`（458 行）→ `sweep()`（466 行）→ `run()`（519 行）。
- `runManual()`（243 行）使用独立的手动意图，符合 Issue 的“手动执行独立发生”要求。
- `importSources()`（426–456 行）：按 `source.legacy` 或显式 `defaults` 导入，写入 `store.imported`，见第 4 节。
- 周期 occurrence ID 为 `periodic-<sha256(planId, revision, scheduledFor)>`（51–54 行）。

### 3.4 默认任务扫描

- `default-task-scan.ts`：预设 `every15`，对应 `shared/cron.ts` 第 3 行 `PRESETS` 的 `*/15 * * * *`；`missedRunGraceMinutes: 30`；动作为 `agent` + `tasks` 输入，`includeOverdue`、`includeUnscheduled`、`maxConcurrent: 1`。
- 标记文件实现了 pending / initialized，删除后留下 tombstone，只有显式 `restore` 才会重建（96–130 行）。这与 Issue“删除留标记”的描述一致。

## 4. 与 AGENTS.md“未发布阶段不做兼容”冲突的现存代码

这些代码违反根 `AGENTS.md` 的不兼容原则。Issue #24 的重构应一并删除，并在决策记录中注明。

| 位置 | 内容 |
| --- | --- |
| `packages/contracts/src/automation-plan.ts` 约 194–195 行 | `PeriodicPlanSource.defaults?()` 与 `legacy?()` 两个导入入口 |
| `plugins/automations/src/engine/periodic-plans.ts` 34 行 | 存储 `imported: string[]`，记录已导入来源 |
| 同文件 426–456 行 | `importSources()` 按 `legacy` / `defaults` 导入 |
| 同文件 216、301 行，311–314 行 | `readLegacyOccurrence()`，读取旧版逐文件发生记录 `automations/periodic-occurrences/<id>.json` |
| `packages/contracts/src/kinds/automation.ts` 约 38 行 | `envRefs`，注释为“旧格式只用于识别需要重新配置的规则” |
| `plugins/automations/src/engine/service.ts` 125–134 行 | `hasLegacyTerminalEnvironment()`、`actionForWrite()` |
| 同文件 293、307、506–512、545 行 | `replacingLegacy`、`terminalActivation(run, legacy)`、“旧规则需要重新配置受保护环境”提示 |
| `index.ts` 47、507 行；`plans.ts` 275 行；`terminal-environment.ts` 255 行 | `legacyEnvironment` 标记与分支 |
| `plugins/mail/src/engine/sync-schedule.ts` 22–23、85–100、210 行 | `readLegacy()` 读取 `.huhu/mail/sync-settings.json`，转换为周期计划 |
| `plugins/versioning/src/engine/sync-plans.ts` 68–70 行；`versioning/src/engine/index.ts` 270 行 | `legacy(config)` 从旧 `AutoSyncConfig` 生成计划 |
| `plugins/ledger/src/engine/index.ts` 390–391 行 | `legacyOffsetRecordIds`（账本领域数据，是否属于本次范围需另行判断，本次未深入核对） |

## 5. 全仓现役定时与周期消费者普查

| 消费者 | 文件与入口 | 现有触发 | 拟议归类 | 固定 / 开放字段 | 恢复策略（现状） |
| --- | --- | --- | --- | --- | --- |
| mail 邮箱同步 | `plugins/mail/src/engine/sync-schedule.ts`：`spec()` 35–46 行，provider 208–231 行，planId `periodic-mail-sync` | 周期引擎；能力 `mail.sync.setInterval`、`mail.sync.settings` | 内置。现状是 vault 级单条计划，Issue 要求每账户一条，需改 | 固定：对象 `mail-accounts/selected-folders`、动作 `mail.sync.refresh`；开放：分钟数（0–1440，计划边界 60–86400 秒，步长 60） | `sweep()`，以 `plan.scheduledFor` 为准；未配置账户时 `credentials-unavailable` |
| versioning Git 同步 | `plugins/versioning/src/engine/sync-plans.ts` 45–90 行，`index.ts` 268–273 行 | 周期引擎 | 内置（每 vault、每 mode：pull / push） | 固定：对象 `git-sync/<mode>`、动作 `sync.run`；开放：间隔（MIN/MAX_INTERVAL_SEC，步长 1） | 无远端时 `target-unavailable`；`pending-history.ts` 165 行的 `setTimeout` 属于技术防抖 |
| ssh 端口转发恢复 | `plugins/ssh/src/engine/forward-plans.ts`，`index.ts` 195–200 行 | 周期引擎 + `control.wake()` | 用户创建（来自用户为转发规则开启断线恢复） | 固定：规则绑定；开放：间隔 30–3600 秒 | `availability()` 判定；未启用断线恢复时拒绝配置 |
| ssh 监控面板采样 | `plugins/ssh/src/engine/monitor-plans.ts`（计划）；`monitors.ts` 498–520 行（采样） | 计划 `ssh.monitor.panels.run`；同时 UI 租约驱动的 `setTimeout` 自调度采样 | 待核实。Issue 建议每目标一条内置，现状绑定面板 | 固定：对象 `ssh-monitor-panel/<id>`；开放：间隔（允许值 `PANEL_INTERVALS`，边界 2–60 秒） | 面板租约到期则停止采样；与计划双轨，需在设计中统一 |
| ledger 固定收支 | `plugins/ledger/src/engine/recurring.ts` 61–78、123–139、161–170 行；`index.ts` 189 行 | 周期引擎；`calendar` 触发，`catchUp: enabled-windows` | 用户创建（用户新增固定收支）；来源显示 Ledger | 固定：账本对象、`ledger.recurring.generate`、日历由规则频率与起始日决定 | `nextDue()` 与 `rescheduleCalendar()` 处理补跑 |
| notes 知识处理 | `plugins/notes/src/engine/knowledge/jobs.ts` 379–397 行 | 周期引擎，`defaults()`，每阶段 3600 秒，`intent: paused`，`manual: true` | 内置（阶段由代码声明） | 固定：阶段对象与 `knowledge.jobs.run`；开放：启停与运行 | `availability()`：未配置模型则 `credentials-unavailable`；执行串行 |
| notes wiki 能力 | `plugins/notes/src/engine/wiki/capabilities.ts` | 含周期相关引用（本次仅确认文件命中，未逐行核对） | 待核实 | 待核实 | 待核实 |
| tasks 提醒 | `plugins/automations/src/engine/task-reminder-plans.ts` 76–109 行；`plugins/tasks/src/ui/TaskReminderPlans.tsx` 24–40 行 | 独立存储，`once` 触发 | 用户创建 | 固定：任务对象；开放：时间（改期、暂停、删除） | 任务完成或不存在时 `target-unavailable` |
| tasks 默认扫描与模板扫描 | `default-task-scan.ts`；`task-scan-occurrences.ts` 454–521 行 | 规则 cron（`scheduler.ts`） | 默认扫描为内置；用户新建扫描为用户创建 | 默认扫描：固定动作与归属，开放频率 | 发生有 `maxConcurrent: 1`；模板只生成草稿 |
| tasks 派遣后结果递送 | `plugins/tasks/src/engine/result-delivery.ts` 261–305 行；`plugins/tasks/src/engine/index.ts` 1070 行 | 事件驱动，不是周期定时 | 不属于计划，属于领域回执 | — | `submit()` 记录邮件 operationId；唯一键按 taskId + receiptId |
| tasks 派遣恢复 | `plugins/tasks/src/engine/dispatch.ts` 1095–1104 行 | `setTimeout` 自调度的恢复检查 | 技术定时，不进入业务计划 | — | 由 `check()` 重新调度 |
| tasks UI 午夜刷新 | `plugins/tasks/src/ui/useTaskToday.ts` 15 行 | UI `setTimeout` | 技术定时（UI） | — | — |
| homecli 派遣 | `plugins/homecli/src/engine/dispatch-capabilities.ts` 54–90 行 | 不自定计划；只接受 `plugin:tasks` 调用（`trust` 55–57 行） | 不属于计划 | — | 派遣由 Tasks 受理 |
| homecli 工作与回执 | `plugins/homecli/src/engine/waiting.ts` 80、155、163 行；`execution-receipts.ts` 160 行；`index.ts` 640 行 | 技术定时（等待、回执排空、传输重试） | 技术定时，不进入业务计划 | — | `index.ts` 640 行的 `setInterval` 带了豁免注释；`execution-receipts.ts` 160 行未核对豁免 |
| inbox 收件箱提醒 | `plugins/automations/src/ui/RuleDraftDialog.tsx` 中的 `inboxReminderTemplate` | 规则模板（reminder） | 用户创建 | — | — |
| safe 自动锁定 | `plugins/safe/src/engine/safe.ts` 320–330 行 | 一次性 `setTimeout`，时长取 `autoLockMinutes` | 技术定时（安全锁定），不进入业务计划 | — | 解锁时重设 |
| workbench 专注倒计时 | `plugins/automations/src/engine/focus-deadline.ts`；`packages/workbench/src/home/FocusPauseOnClose.tsx`；`apps/engine/src/boot.ts` 655 行 | 由 1 秒循环的 `focus.tick()` 驱动 | 待决：若作为业务计划公开，归内置或用户（由产品决定） | — | `readOnly` 与 `plugin-disabled` 已区分 |

## 6. 三条真实业务链

### 6.1 Tasks 提醒与任务页视图
- 存储：`task-reminder-plans.json`，`TaskReminderPlanInput` 含 `taskId`、`scheduledFor`、`intentId`（约 20 行）。
- `summary()`（76–109 行）：只读或 `tasks` 来源不可用时返回 `read-only` 或 `plugin-disabled`；任务缺失或已完成返回 `target-unavailable`；`actions` 中，已产生 completed / unknown 效果的发生不再允许暂停。
- 任务页 `TaskReminderPlans.tsx` 使用能力 `automations.plans.list`、`automations.plans.createTaskReminder`、`automations.plans.submit`。
- 递送：`reminder-deliveries.ts`（496 行）通过 `notifications` 与 Tasks 评论写入，本次只确认了类与入口，未逐行核对递送细节。

### 6.2 Tasks 扫描与模板派遣 → homecli
- `task-scan-occurrences.ts`：`freezeTemplate()`（454–476）冻结规则与任务模板；`createTemplateTask()`（478–493）经 `tasks.createFromRule` 每次发生只创建一份新任务；`accept()`（495–522）经 `tasks.acceptRule` 受理，结果为 `accepted`、`skipped` 或 `pending`。
- Tasks 侧把 homecli 派遣 `homecli.runs.dispatch` 限制为 `plugin:tasks` 调用（`dispatch-capabilities.ts` 55–57、86–90 行）。
- 目标忙、插件停用（`pluginDisabled("tasks")`，第 480、497 行）和确认丢失分别返回不同状态。这与 Issue 的“到点、受理、原生完成”三层事实一致。

### 6.3 Mail 同步与 Outbox 定时发草稿
- 同步：见第 5 节 mail 行。
- Outbox：`drafts.ts` 541–556 行注册 `MAIL_OUTBOX_SERVICE`（submit / retry / status / list / deleteLocal）；`outbox.ts` 114–125 行 `submit()` 按 `operationId` 幂等；285–328 行 `claim()` 冻结草稿、写 intent、异步 `deliver()`。
- **现状没有定时发送。** `drafts.ts` 与 `outbox.ts` 中搜索 `schedule`、`periodic`、`定时` 均无结果。“定时发送草稿”是 Issue 新增能力，不是迁移。
- 草稿详情中 `OccurrenceDetail.tsx` 213–241 行读取 `tasks.mail.deliveries.read` 与 `mail.outbox.status`，用于展示发生效果。

## 7. 跨 Change 耦合

### 7.1 与 #25（插件默认启停）
- 停用路径：`packages/kernel/src/plugin-manager.ts` 150–170 行。`disable()` 把状态设为 `disabled`，调用 `rt.dispose`，并发布 `plugin.stateChanged`（163 行）；依赖它的插件会被级联停用。
- 自动化侧语义：`periodic-plans.ts` 98 行、`task-reminder-plans.ts` 81–82 行、`focus-deadline.ts` 23 行、`follow-ups.ts` 312 行、`observations.ts` 121 行，共五处各自返回 `plugin-disabled`。统一计划存储需要统一这一语义。
- #25 需要定义：未启用插件的内置定义是“登记但不运行”还是“不登记”。现状的导入（`importSources`）只在来源可用时发生，尚无这一规定。

### 7.2 与 #21（Web/H5 统一宿主）
- 外部任务扫描工具：`task-scan-tools.ts` 105–107 行 `principalFor()` 只接受 `cli`、`mcp`、`http`；`desktop` 与 `web:*` 调用会被拒绝（`isWorkbenchCaller` 定义于 `packages/contracts/src/capability.ts` 34–36 行）。
- 工作台路径：`task-scan-occurrences.ts` 115 行 `invokeWorkbench()` 使用 `{caller, subject}`；`intentId` 摘要（123–124 行）包含 `caller` 与 `subject`，因此 web key 变化会产生新的意图身份。
- 主体校验：`apps/engine/src/boot.ts` 640 行注入 `taskScanPrincipalCurrent = hasMcpPrincipal(caller, subject) || (caller !== "mcp" && tokens.hasPrincipal(caller, subject))`；`index.ts` 328、589 行仅在注入时注册外部工具与认证能力。
- 常驻语义：周期循环（`index.ts` 444、453 行）与 `Scheduler` 都在 Engine 内运行，不依赖浏览器在线。这与 Issue 的常驻要求一致。#21 需要把 `[vaultInstance, "web", webKeyId]` 写入 `isWorkbenchCaller` 之外的外部主体判断，或保持工作台主体路径独立，需在 #21 规格中定。

## 8. Issue 陈述核对

| Issue 陈述 | 核对结果 |
| --- | --- |
| 周期来源硬编码 `mail/versioning/ssh/ledger/notes` | 成立（`index.ts` 375 行） |
| 前端约 10 个动作、9 个来源、5 个模板，三个并列入口 | 成立（`PlanDirectory.tsx` 的 `actionOptions`、`sourceOptions`、`templates`；入口 301、304、307 行） |
| `PlanSummary` 缺管理类型与字段级策略 | 成立 |
| 默认扫描每 15 分钟、允许删除并留标记 | 成立 |
| Mail Outbox 没有定时发送 | 成立，新建能力 |
| 周期计划每次导入只执行一次，无法覆盖后创建的对象 | 基本成立：`importSources` 按来源 ID 导入一次（`store.imported`） |
| Issue 行号锚点 | 基线至 HEAD 无漂移，有效 |

## 9. 审计范围与未覆盖项

- 已读取关键入口与抽样：`index.ts` 的调度段、`periodic-plans.ts` 主要方法、`default-task-scan.ts`、`task-reminder-plans.ts` 摘要段、`task-scan-occurrences.ts` 冻结与受理段、`plans.ts` 目录段、`scheduler.ts`、`schedule-gate.ts`、`periodic-occurrences.ts` 的符号结构、`service.ts` 的旧环境段、`outbox.ts` 提交与认领段、`sync-schedule.ts`、`dispatch-capabilities.ts`、`result-delivery.ts`。
- **未逐行通读**（仅确认符号或入口）：`service.ts` 全文、`follow-ups.ts`、`observations.ts`、`reminder-deliveries.ts`、`terminal-environment.ts`、`scan.ts`、`focus-deadline.ts`、`UI/*` 大部分（含 `RuleEditor.tsx`、`PlanScheduleControls.tsx`、`CronScheduleFields.tsx`、`OccurrenceHistory.tsx`、`RunsPanel.tsx`）；`plugins/automations/src/shared/*` 仅确认 `cron.ts` 的 `PRESETS`。实施阶段必须补读。
- 未核对：`scripts/lint-scheduling.mjs` 之外的 oxlint 覆盖范围是否包含 UI 文件；`execution-receipts.ts` 160 行的 `setInterval` 是否有豁免。

## 10. 调度与 lint 门禁

- `oxlint.json` 的 `jsPlugins` 包含 `./scripts/lint-scheduling.mjs`。规则 `huhu-scheduling/no-private-periodic-timer` 报告所有 `setInterval`，以及回调为标识符且在函数体内重新排队的 `setTimeout`（`queuesItself`）；`no-direct-notification-fallback` 禁止直接调用通知。
- `scripts/check-lint-rules.mjs` 用样例文件验证规则（43–60 行，包括 `technical-timeouts.ts` 合法用例与 `receipt-ack.ts` 豁免用例）。
- `package.json` 的 `lint` 先运行 `oxlint -c oxlint.json`，再运行 `check-lint-rules.mjs`。
- **门禁缺口（推断，需实施时确认）**：`queuesItself` 只识别标识符回调。`monitors.ts` 515 行的 `setTimeout(() => void this.sample(source), wait)` 与 `dispatch.ts` 1101 行的恢复定时器都使用箭头函数，可能绕过规则。Issue #24 的架构门禁验收需要覆盖这一形式。

## 11. 测试盘点

- `plugins/automations/test/`：`cron-presets`、`default-task-scan`、`hc-observation-plans`、`motion-adoption.test.tsx`、`periodic-plans`、`plan-directory`、`plan-presentation`、`runs-panel.test.tsx`、`scan`、`scheduler`、`service`、`task-scan-occurrences`、`use-draft-dismissal.test.tsx`，共 13 个文件。
- `tests/e2e/workflows/automation-center.spec.ts`：17 个用例（约 174–962 行），包括 AU13/AU15/AU16/AU18、AW2–AW6、同一 Vault 双端目录、停用与换库、旧提醒取消、任务解锁后派发一次等。Issue 引用的 422–589 行覆盖 AW3/AW4/AW5/AW6 与双端目录。
- 开发策略（根 `AGENTS.md`）：实施者只跑单个定向单测；E2E 只写 spec，由 Lead 执行。

## 12. 结论摘要

1. 统一计划在契约上只有来源与 owner，没有管理类型或字段策略；周期、提醒、观察、跟进、专注各自存储，并非单一计划服务。
2. 调度上存在两套执行器（周期引擎与规则 `Scheduler`），以及若干独立于计划的技术定时器。
3. 代码中存在多处旧格式读取器（第 4 节），与未发布阶段规则冲突，应在重构中删除。
4. Mail 定时发草稿是新能力；Tasks 与 mail 同步可复用现有受理和回执。
5. #25 与 #21 各有明确耦合点（第 7 节）。
