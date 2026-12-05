# 决策记录：Issue #24 Automations 通用定时插件重构

> Change：本目录。来源：[source/issue-24.md](source/issue-24.md)（Issue #24，Issue 声明基线 `5eee0e9e`，本记录按 `main@b391f0a6` 核对）。
> 输入：[brief.md](brief.md)、[research.md](research.md)、[reuse.md](reuse.md)，以及批次协作 topic 中 Lead 锁定的八项跨 Change 契约（共享根 `.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md`）。
> 下游：[design.md](design.md)（结构与权衡）、[spec.md](spec.md)（行为契约）、[plan.md](plan.md)（实施票据）。
> 状态词：**已定**＝本 Change 按此实施；**已确认**＝按推荐实施，实施前由 Lead 向用户核对，用户改选时只影响所注明的票据。

## 索引

| 编号 | 主题 | 状态 | 回应 brief 待决问题 |
| --- | --- | --- | --- |
| [D01](#d01-动作注册与生命周期归属) | 动作注册、内置定义与插件生命周期归属 | 已定 | 1、2 |
| [D02](#d02-单一调度核心与存储收敛) | 单一调度核心、存储收敛与旧代码删除 | 已定 | 5、6 |
| [D03](#d03-现役消费者分类定案) | 全部现役消费者分类 | 已确认，每个 SSH 面板一条内置计划，专注归用户 | 3、4 |
| [D04](#d04-字段级策略引擎与锁定一致性) | 字段级策略引擎与锁定一致性 | 已定 | — |
| [D05](#d05-时间dst错过窗口与崩溃恢复) | 时间、DST、错过窗口与三断点恢复 | 已定 | 7（部分） |
| [D06](#d06-稳定-web-主体归一化) | 跨 #21 稳定 Web 主体 | 已定 | 8 |
| [D07](#d07-lint-scheduling-门禁补强) | `lint-scheduling` 箭头函数自调度门禁 | 已定 | — |
| [D08](#d08-ui-原型前置门禁) | UI 原型前置门禁 | 已定 | — |
| [D09](#d09-上游固定提交的诚实边界) | 上游固定提交的诚实边界 | 已定 | 9 |
| [D10](#d10-计划存储位置与旧规则文件) | 计划存储位置与旧 `automation-rule` 文件 | 已确认 | 6 |
| [D11](#d11-触发模型收敛) | 触发模型收敛（once / interval / calendar / cron） | 已定 | — |
| [D12](#d12-mail-指定版本草稿的版本绑定) | Mail 指定版本草稿的版本绑定 | 已定 | 7 |
| [D13](#d13-已发布标签与不兼容切换) | 已发布标签与不兼容切换 | 已定（仅确认重建说明范围） | 6 |
| [D14](#d14-整合分支与中间不可运行点) | 整合分支与中间不可运行点 | 已定 | — |

---

## D01 动作注册与生命周期归属

**问题。** Issue 要求 `registry.registerAction(pluginContext, …)` 与 `plans.ensureBuiltin(pluginContext, …)`，并要求“运行时由 Kernel 注入插件身份”“不加载未知回调”。现状：`HuhuApi.provide()/service()`（`packages/kernel/src/context.ts`）是全局名字表，服务对象拿不到调用插件的身份；任何插件都能以任意 `source.plugin` 调 `PeriodicPlanControl.configure()`，来源可伪造。周期来源靠 `plugins/automations/src/engine/index.ts:375` 的硬编码名单反向查找 `automations.periodicSource:<plugin>`。

**候选。**
1. 动作与内置定义写进各插件静态清单（manifest），Kernel 解析后交给 Automations。
2. Automations 在运行时托管 `ActionRegistry` + `PlanService`，经 Kernel 新增的“按请求方绑定身份的作用域服务”交给各插件。

**决定（已定）：候选 2。** 比较见 [design.md 考虑过的替代方案](design.md#考虑过的替代方案)。
- `ActionRegistry` 与 `PlanService` 归 `plugins/automations`，以 Kernel 托管的作用域服务 `automations.host` 暴露。Kernel 在 `context.ts` 新增两项门面能力（拟新增，名称以实现为准）：
  - `api.provideScoped(name, factory)`：提供方给出工厂，Kernel 以请求方的**真实** `pluginId`、`origin`（`builtin` / `external`）与已授予权限调用工厂，返回绑定该身份的句柄。
  - `api.useService(name, setup)`：请求方声明“提供方可用时执行 setup”；setup 中的注册同时挂在请求方与提供方两个作用域上，任一方停用即自动注销；提供方再次可用时 setup 重跑。启用顺序因此与 #25 的激活顺序无关。
- 句柄上的 `registerAction(definition, handlers)`、`registerBuiltin(definition)`、`ensureBuiltin(definitionId, objectRef)`、`retireBuiltin(definitionId, objectRef)` 不再接收 `pluginContext` 参数：身份由句柄本身携带，Issue 中的 `pluginContext` 形参由 Kernel 绑定取代。`actionId` / `definitionId` 必须以句柄插件 ID 为前缀（如 `tasks.todo.remind`），`source.plugin` 恒等于句柄插件，伪造来源在注册时即被拒绝。
- 外部扩展由 [02](tasks/02-registry-builtin-plan-store.md) 在 `PluginManifestSchema.contributes` 增加 `automationActions`。安装检查将每个动作的 `executeCommandId`、可选 `preflightCommandId`、`inspectCommandId` 解析为本清单的 `commandDescriptors`。属主、命令、动作 ID 或阶段不匹配即拒绝。预检与核对只接受 `read / read-only` 描述。权限表登记可授予的 `automations.register`，其能力列表为空，只准为自己登记动作。[清单解析](../../../../packages/contracts/src/plugin-manifest.ts) · [命令描述](../../../../packages/kernel/src/plugins/command-descriptors.ts) · [权限表](../../../../packages/kernel/src/permissions.ts)
- `ExternalPlugins.entry(info).apply(ctx, api)` 在激活且持有该授权时，经 `useService("automations.host", …)` 为每个动作绑定 Kernel 持有的句柄。句柄固定 Vault、插件 ID、动作/阶段、当前包及命令修订和作用域代次。预览、到点执行、重启核对均从 PlanService 校验当前主体或计划 owner、目标授权及修订后，调用同一个拟增的 Kernel 内部 `Dispatcher.callAutomationAction`。它以宿主确定的 `plugin:<扩展 id>` 身份运行绑定的 `extensions.<id>.<commandId>`。动态命令的准入只对该句柄的精确父命令有效，公开 `call` 和普通插件调用无法取得该许可。子步骤仍按扩展的当前授权逐项检查。[Dispatcher](../../../../packages/kernel/src/dispatcher.ts)
- Dispatcher 在原有 `dispatch → run → execute` 中创建并登记真实 `CapabilityContext`，命令的绑定 handler 才调用私有 `runCommand`。在首次准入、子调用、返回结果时均复查句柄代次、插件/命令状态、信任和实时授权。写命令以原 `operationRef` 派生稳定意图键。预检/核对只读，按命令输入、输出及动作结果 schema 校验。停用、卸载、撤权或更换受信内容时，释放句柄并取消在途调用。已送但不能核实的操作按 D05 保持原引用待核实。

**插件停用与未启用语义（与 #25 词表一致，topic 契约 4）。**
- 停用顺序沿用 `packages/kernel/src/plugin-manager.ts` `doDisable()`：先置非活动（Dispatcher 拒新调用），再 `dispose` 作用域。作用域释放即注销该插件的动作处理器与内置定义；Automations **不保留、不加载**任何未登记回调。
- 已存在的计划（内置实例与用户计划）保留在存储中：计划调度判据统一为 `availability: blocked / plugin-disabled`；来源详情可透传 `#25 plugins.list` 投影中的 8 个共享诊断代码（`plugin-disabled`、`missing-dependency`、`dependency-disabled`、`untrusted`、`hash-mismatch`、`read-only`、`activation-failed`、`invalid-manifest`）。`#25` 仅限插件中心展示的另 2 项中，`cleanup-unconfirmed` 在调度层仍按来源不可用拒绝（详情显示通用不可用说明），`awaiting-activation` 在非插件中心省略未运行告警（按需插件由合法能力调用激活）。计划的显示名、动作说明与字段标签取自持久化的“定义快照”，来源不可用时仍可阅读。
- 停用期间不产生发生，也不积攒补发；已领取未送达的发生在恢复时按 [D05](#d05-时间dst错过窗口与崩溃恢复) 处理。
- 插件重新启用：`useService` 的 setup 重跑 → 重新注册动作与定义 → 插件对自身现存对象调用 `ensureBuiltin`。`ensureBuiltin` 按实例键幂等：已存在则只刷新定义版本与快照，保留用户覆盖与暂停意图；不存在才新建。
- 从未启用过的插件（#25 基线中默认关闭的 `mail`、`ssh`、`versioning` 等）不会产生任何内置实例；中心按插件筛选时显示“来源插件未启用”的空态说明。
- Automations 自身停用：作用域服务消失，所有消费者的 `useService` setup 被清理；计划存储不变，重新启用后整体恢复。Automations 在 #25 基线中 `defaultEnabled: true`。

**影响。** `packages/kernel/src/context.ts`（新增两项门面能力及其单测）、`packages/kernel/src/plugins/external.ts`（外部扩展的作用域注册与已绑定命令），`packages/kernel/src/dispatcher.ts`（内部动作准入与复查），`packages/contracts/src/plugin-manifest.ts`（清单解析）、`plugins/automations`（注册表与计划服务）、全部消费者插件。启动顺序服从 topic 契约 6：Vault/偏好 → 插件注册 → #25 内置插件期望状态激活 → #24 内置动作注册与 `ensureBuiltin` → 私有回环监听 → #25 外部扩展协调与 #24 获准外部动作注册 → #21 公开监听与 `McpRegistries`。
**实施票。** [02](tasks/02-registry-builtin-plan-store.md)。

## D02 单一调度核心与存储收敛

**问题。** 现有 6 套计划存储（规则 Vault 实体、`periodic-plans.json`、`task-reminder-plans.json`、观察、跟进、专注）与 2 套调度器（规则 `Scheduler(scheduler.ts)` 以 croner + `setTimeout` 安装作业；周期引擎 `periodic.tick()` 1 秒轮询），外加 5 秒轮询的 `followUps / taskReminders / reminders / scans`。brief 待决 5：规则 cron 是否并入统一调度。

**候选。**
1. 统一表驱动调度核心：一个版本化计划存储、一个时钟计算模块、一个 SQLite 发生/效果日志，全部计划同一领取与恢复路径。
2. 保留规则与周期两套内核，只加统一目录与写入门面。

**决定（已定）：候选 1。**
- 唯一调度器 `PlanScheduler` 持有执行权，由一个技术心跳驱动（保留 `index.ts` 现有带豁免注释的“Automations 计划端口”心跳并合并为一个），按 `next_at` 索引取到期计划。删除 `scheduler.ts` 的规则 `Scheduler`、`periodic-plans.ts` 的 `PeriodicPlans`、`task-reminder-plans.ts`、`follow-ups.ts`、`observations.ts`、`focus-deadline.ts` 中各自的存储与 tick，以及 `default-task-scan.ts`；仍有价值的领域逻辑随动作迁往所属插件或保留为动作实现（见 [D03](#d03-现役消费者分类定案)）。
- 删除 `index.ts:375` 的 `["mail", "versioning", "ssh", "ledger", "notes"]` 名单、`plans.ts` `catalogue()` 的按来源分支与写入分派；目录与写入只读注册表与计划存储。
- 删除 `PERIODIC_PLANS_SERVICE`、`PeriodicPlanSource`、`PeriodicPlanControl`、`periodicPlanSourceService` 与 `PeriodicPlanSpec` 系列契约，所有调用方同批改用 `automations.host` 句柄。
- **全部 11 处旧格式读取器与兼容分支同批删除**（不迁移、不读取；业务数据不删除）：

| # | 位置（`b391f0a6`） | 删除内容 | 删除票 |
| --- | --- | --- | --- |
| L1 | `packages/contracts/src/automation-plan.ts` `PeriodicPlanSource.defaults?()` | 默认计划导入入口 | [07](tasks/07-legacy-removal-and-lint-gate.md) |
| L2 | 同文件 `PeriodicPlanSource.legacy?()` | 旧计划导入入口 | 07 |
| L3 | `plugins/automations/src/engine/periodic-plans.ts` `Store.imported` | 已导入来源标记 | 07 |
| L4 | 同文件 `importSources()` / `importSource()` / `importReady()`，及调用点 `plans.ts:424`、`plugins/mail/src/engine/sync-schedule.ts:240,264`、`plugins/notes/src/engine/wiki/capabilities.ts:89` | 按来源一次性导入 | 07（mail 调用点在 [05](tasks/05-mail-chain.md)，wiki 调用点在 [06](tasks/06-remaining-consumers.md)） |
| L5 | 同文件 `readLegacyOccurrence()`（216、301、311 行） | 读取 `automations/periodic-occurrences/<id>.json` 旧逐文件发生 | 07 |
| L6 | `packages/contracts/src/kinds/automation.ts` `terminal.envRefs` | “旧格式只用于识别需要重新配置的规则” | 06 |
| L7 | `plugins/automations/src/engine/service.ts` `hasLegacyTerminalEnvironment()` 与 `legacyEnvironment` 标记（`index.ts:47`、`rule-schemas.ts:12`、`ui/RuleEditor.tsx`、`ui/RuleDraftDialog.tsx`、`ui/RuleDetails.tsx`、`ui/PlanDirectory.tsx:814`） | 旧终端环境识别与 UI 分支 | 06（UI 文件随 [08](tasks/08-workbench-ui-and-source-views.md) 整体替换） |
| L8 | `service.ts` `replacingLegacy`、`terminalActivation(run, legacy)`、“旧规则需要重新配置受保护环境”提示；`terminal-environment.ts:255` 旧环境分支 | 旧终端规则替换路径 | 06 |
| L9 | `plugins/mail/src/engine/sync-schedule.ts` `readLegacy()`（读 `.huhu/mail/sync-settings.json`） | 旧同步设置转周期计划 | 05 |
| L10 | `plugins/versioning/src/engine/sync-plans.ts` `legacy(config)` 及 `plugins/versioning/src/engine/index.ts:270` 调用 | 旧 `AutoSyncConfig` 转周期计划 | 06 |
| L11 | `plugins/automations/src/engine/default-task-scan.ts` pending / initialized / tombstone 标记 | 默认扫描删除后留标记、显式 restore 才重建 | [04](tasks/04-tasks-chain.md) |

- `plugins/notes/src/engine/wiki/capabilities.ts:85-98` 改为：Notes 注册内置定义 `notes.wiki-build`，激活时 `ensureBuiltin`；`wiki.compile` 经句柄 `runNow` 产生独立手动发生，删除 `importSource("notes")` 与 `PERIODIC_PLANS_SERVICE` 读取。
- **不在此列：** `plugins/ledger` 的 `legacyOffsetRecordIds`（`store.ts:39`、`records.ts`、`backup/snapshot.ts`、`index.ts:390-391`）是账本“冲销”领域数据字段，不是调度读取器，本 Change 不改，另由账本相关 Issue 依 AGENTS.md 处理（见 [spec.md 范围之外](spec.md#范围之外)）。

**理由。** 双内核保留两份排期语义、两份错过判断与两套恢复，Issue 的“预览与真实调度共用同一计算函数”“一个查询/分页接口”无法在门面层保证；AGENTS.md 也禁止保留被替换实现。
**实施票。** [03](tasks/03-clock-journal-recovery.md)（新核心）、[04](tasks/04-tasks-chain.md)–[06](tasks/06-remaining-consumers.md)（消费者迁入）、[07](tasks/07-legacy-removal-and-lint-gate.md)（旧核心删除）。

## D03 现役消费者分类定案

分类只看“谁定义和管理这条计划”，按每项真实创建路径核对，不按插件名批量推断。动作 ID 为拟议名，实施票可按命名规范微调，但须保持“前缀＝提供插件”。

| 消费者（现状入口） | 管理类型 | 动作 / 内置定义（拟） | 实例范围与对象 | 开放字段 | 固定字段 | 错过策略默认 | 票 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Tasks 默认可派任务扫描（`default-task-scan.ts`） | **内置** | 定义 `tasks.default-scan` → 动作 `tasks.dispatch.scan` | 每 Vault 一条，执行归属＝指定执行设备 | 频率（允许 15 / 30 / 60 分钟，默认 15）、暂停/恢复、立即运行 | 动作、扫描条件、归属、实例身份 | 宽限内合并补最近一次（30 分钟） | 04 |
| Tasks 用户自建扫描 / 模板派遣（`task-scan-occurrences.ts`、`RuleDraftDialog` 模板） | 用户 | 动作 `tasks.dispatch.scan`、`tasks.dispatch.template` | 用户选择的筛选/模板 | 排期、筛选条件、模板引用 | 创建后：动作、执行归属 | 宽限内合并补最近一次 | 04 |
| Tasks To Do 提醒（`task-reminder-plans.ts`、`TaskReminderPlans.tsx`） | 用户 | 动作 `tasks.todo.remind` | 一次性，对象＝Task（创建时冻结） | 时间、暂停、删除 | 动作、Task 引用 | 过期记“错过”，不补发 | 04 |
| Tasks 跟进（`follow-ups.ts`、`TaskFollowUp.tsx`） | 用户 | 动作 `tasks.followup.dispatch` | 对象＝Task | 时间、暂停、删除 | 动作、Task 引用 | 过期记“错过” | 04 |
| Mail 账户同步（`sync-schedule.ts`，现为 Vault 级单条） | **内置** | 定义 `mail.account-sync` → 动作 `mail.sync.refresh` | **每账户一条**（对象＝账户） | 间隔（1–1440 分钟，步长 1 分钟）、暂停/恢复、立即运行 | 账户、动作、归属 | 宽限内合并补最近一次 | 05 |
| Mail 指定版本草稿定时发送（新能力） | 用户（首版仅一次性） | 动作 `mail.draft.send` | 对象＝草稿＋确认版本 | 时间、有效发送窗口、暂停、删除 | 草稿、确认版本、账户、收件人摘要 | 仅在显式有效窗口内发送，否则记“错过·需处理” | 05 |
| Versioning Git 同步（`sync-plans.ts`） | **内置** | 定义 `versioning.sync-pull`、`versioning.sync-push` → 动作 `versioning.sync.run` | 每 Vault × 模式（pull / push） | 间隔（`MIN_INTERVAL_SEC`–`MAX_INTERVAL_SEC`）、暂停/恢复、立即运行 | 模式、动作、仓库 | 宽限内合并补最近一次 | 06 |
| Notes 知识处理阶段（`knowledge/jobs.ts`） | **内置** | 定义 `notes.knowledge-stage` → 动作 `notes.knowledge.run` | 每阶段一条（对象＝阶段） | 间隔、暂停/恢复、立即运行 | 阶段、动作 | 宽限内合并补最近一次 | 06 |
| Notes Wiki 构建（`wiki/capabilities.ts`） | **内置** | 定义 `notes.wiki-build` → 动作 `notes.wiki.compile` | 每 Vault 一条 | 暂停/恢复、立即运行 | 动作、范围 | 跳过 | 06 |
| Notes 用户显式新建的同类计划 | 用户 | 复用上面两个动作 | 用户所选阶段/范围 | 排期、参数 | 动作 | 同动作默认 | 06 |
| Ledger 固定收支（`recurring.ts`） | 用户 | 动作 `ledger.recurring.generate` | 对象＝固定收支条目 | 日历由账本条目编辑驱动（中心显示并跳回来源修改） | 账本、条目、动作 | 有限窗口逐次补跑（按业务日期幂等） | 06 |
| SSH 端口转发断线恢复（`forward-plans.ts`） | 用户 | 动作 `ssh.forward.recover` | 对象＝转发规则 | 间隔（30–3600 秒）、暂停/恢复、删除 | 规则、动作 | 跳过 | 06 |
| SSH 监控面板采样（`monitor-plans.ts` ＋ `monitors.ts` 租约 `setTimeout`） | **内置·每个面板一条** | 定义 `ssh.monitor-sample` → 动作 `ssh.monitor.sample` | 推荐：每**监控面板**一条（面板绑定目标与间隔）；备选：每**目标主机**一条 | 间隔（`PANEL_INTERVALS`，2–60 秒）、暂停/恢复 | 面板/目标、动作 | 跳过 | 06 |
| homecli 会话 / HC 机器状态观察（`observations.ts`） | 用户 | 动作 `homecli.observe.status` | 对象＝会话 / 机器 | 间隔、暂停、删除 | 对象、动作 | 跳过 | 06 |
| Tasks 活动观察（`observations.ts` 中 `kind: task`） | 用户 | 动作 `tasks.observe.activity` | 对象＝Task | 间隔、暂停、删除 | 对象、动作 | 跳过 | 06 |
| Automations 通用提醒 / Inbox 提醒模板（`RuleDraftDialog` `inboxReminderTemplate`） | 用户 | 动作 `automations.reminder.notify`（通知 / 建任务 / 两者） | 可选关联 Task | 排期、文本、模式 | 动作 | 过期记“错过” | 06 |
| Automations 固定提示词 Agent 规则 | 用户（仅工作台） | 动作 `automations.agent.prompt` | Space | 排期、提示词、模型参数 | 动作 | 宽限内补最近一次 | 06 |
| Automations 获准终端规则 | 用户（仅工作台，保留固定目标批准） | 动作 `automations.terminal.run` | Space | 排期、命令（改命令须重新批准） | 动作 | 跳过 | 06 |
| 工作台专注倒计时（`focus-deadline.ts`，来源 `kernel`） | **用户·已确认** | 动作 `automations.focus.settle`（实现仍调用 `FocusDeadlinePort`） | 每 Vault 至多一条活动实例 | 时间、暂停、删除 | 动作 | 过期即结算 | 06 |
| homecli 回执 ACK / 排空（`execution-receipts.ts:160`、`index.ts:640`、`waiting.ts`） | 技术定时，不进入计划 | — | — | — | — | — | 07 复核豁免注释 |
| Safe 自动锁定（`safe.ts:320-330`） | 技术定时（安全），不进入计划 | — | — | — | — | — | — |
| Tasks 派遣恢复检查（`dispatch.ts:1095-1104`） | 技术定时（协议恢复），补豁免注释 | — | — | — | — | — | 07 |
| Tasks 午夜刷新（`ui/useTaskToday.ts:15`）、Versioning 防抖（`pending-history.ts:165`） | 技术定时（UI / 防抖） | — | — | — | — | — | — |
| Tasks 结果邮件递送（`result-delivery.ts`） | 领域回执，不是计划 | — | — | — | — | — | — |

**SSH 监控（brief 待决 3，已定·每个面板一条）。** 现状两条采样路径：计划 `ssh.monitor.panels.run`（周期引擎）与 `monitors.ts:498-520` 由 UI 租约驱动的箭头函数自调度 `setTimeout`。决定：**全部采样由内置计划驱动**，UI 租约不再自行排期；面板打开时，租约只通过句柄 `wake(planId)` 请求立即执行当前时隙（不改变排期、不新增 timer），租约过期即停止唤醒。推荐粒度为每监控面板一条内置实例（与现有面板对象、`PANEL_INTERVALS` 一致；创建面板＝对象建立 → `ensureBuiltin`，删除面板 → `retireBuiltin`）。用户若选择“每目标一条”，只影响 [06](tasks/06-remaining-consumers.md) 的实例键与对象选择器。

**工作台专注倒计时（brief 待决 4，已确认）。** 推荐继续作为公开业务计划并归**用户创建**（由用户开始专注产生，来源显示 `kernel / focus-session`），沿用同一 planId 提供倒计时与历史。备选：退出业务计划列表，改由 Kernel 内部技术定时；用户改选备选时，06 删除该动作并由 Kernel 自持截止时刻，现有 E2E “AW4 AU16 专注来源与中心共享计划修订和下次时间”随之删除。

## D04 字段级策略引擎与锁定一致性

**决定（已定）。**
- 唯一策略函数 `computePolicy(plan, action, definition | null, principal, availability)` 位于 `plugins/automations/src/engine/policy.ts`（拟新增），输出 `editableFields`、`fixedFields`、`allowedOperations`。输入维度固定为 **管理类型 × ActionDefinition（及 BuiltinPlanDefinition）× 调用者权限 × 来源可用性**。列表、详情、预览、写入与运行前复核都调用它；前端只渲染其结果，不自行推导。
- 写接口只接收 `{ planId, expectedRevision, intentId, patch }`，`patch` 是以字段路径为键的变更集（如 `trigger.every`、`params.window`），值为新值或 `{ reset: true }`（恢复默认，仅内置覆盖字段）。**任一键不在 editableFields（未知字段、锁定字段、越权字段）即整体拒绝，不落盘任何部分**；错误逐字段返回原因：`fixed` / `unknown` / `invalid` / `out-of-range` / `not-owned` / `forbidden`。
- 嵌套字段逐项校验类型、范围、空值与对象归属（对象引用经动作声明的选择器核对，例如 Task 是否存在且属于本 Vault）。
- 生命周期操作 `pause` / `resume` / `runNow` / `delete` / `restoreDefaults` 是独立写入口，同样经 `allowedOperations` 守卫；内置计划永不出现 `delete`；“底层 configure”与“直接写 deleted”入口删除。
- 桌面、Web、CLI、MCP 与进程内句柄（`createUser` 代用户创建、`ensureBuiltin`）共用同一守卫；不存在绕过策略的内部写路径。进程内句柄不能修改其他插件的计划，也不能改用户计划中的用户字段。
- 固定的敏感字段（凭据引用、收件人地址全集等）在视图中只给安全引用或脱敏摘要，由动作字段的 `sensitive` 标记决定。
- 已有“不向外开放、仅桌面可操作”的限制保留：动作声明 `externalUse: "none" | "read" | "write"`；固定提示词 Agent 与终端动作为 `none`（与现状 `index.ts` `assertRuleAction()` 一致），外部调用者看到只读视图且无操作。

**实施票。** [01](tasks/01-contracts-policy-engine.md)（纯函数与契约）、[02](tasks/02-registry-builtin-plan-store.md)（接入写入口）。

## D05 时间、DST、错过窗口与崩溃恢复

**决定（已定）。**
- **时区唯一来源。** 工作台时区 `settings.time.zone`（经现有 `AutomationsOptions.zone` 注入）是墙上时间唯一来源。预览、执行与 `next_at` 计算共用同一纯函数模块 `plugins/automations/src/engine/clock.ts`（拟新增，复用并取代 `shared/cron.ts` 的 `nextRuns` / `missedRun` / `nextIntervalAt`，继续使用 croner）。时区变更后重算全部未来日历/cron 时刻，历史不改；一次性计划保存选定的 UTC 时刻。
- **间隔固定时隙。** 间隔按 Unix 纪元边界划分时隙（沿用 `nextIntervalAt`），执行耗时与重启不造成漂移。
- **DST。** 日历与 cron 规则跳过不存在的本地时刻；秋季重叠时段同一计划的同一墙上时隙最多触发一次。墙上时间触发的时隙键为“本地墙上时刻＋时区”，重叠的第二次自然命中同一唯一键。实施先以现有 croner 行为写对照测试，再固定实现；预览与执行用同一组用例。
- **错过策略**（动作声明允许集合与默认值，计划在允许集合内选择）：`skip`（只记错过）、`latest-within-grace`（宽限内合并补最近一次）、`bounded-window`（有限窗口内逐次补跑，带上限）。默认：扫描/同步类 `latest-within-grace`；提醒/跟进 `skip`（过期记“错过”）；邮件发送仅 `bounded-window`，窗口由用户创建时显式确认，超窗记“错过·需处理”；账本固定收支 `bounded-window`（按业务日期幂等）。手动暂停与全局暂停期间默认不积攒补发。
- **三断点恢复。** 发生行带调度相位 `phase`：
  1. `claimed`（已登记未送）：已持久领取，尚未调用动作。重启后重新核对计划修订、owner、暂停、可用性与取消信号，仍有效则调用，否则记取消或错过。
  2. `dispatched`（已送未确认）：调用前先写入，带由发生 ID 确定的 `operationRef`。重启后**不盲目重调**：先调动作 `inspect(operationRef)`，其返回严格区分三类结论：`accepted`（已受理，落回执并推进）、`confirmed-not-accepted`（领域可明确证明该 `operationRef` 从未被受理）与 `unknown`（查询失败、超时、无权或无法证明）。**仅当 `inspect` 返回 `confirmed-not-accepted` 且动作声明 `redeliver: "idempotent"` 时才有同键重送资格**。外部持久命令还需通过下文的父回执准入；返回 `unknown`、缺少 `inspect` 或不可重送时一律保持“待核实”，零次重送。
  3. `acknowledged`（有回执）：已收到领域回执；异步效果（如 Outbox 已受理、原生任务运行中）继续经 `inspect` 或领域事件推进到终态。
- 涉及外部系统一律按原 `operationRef` 对账，不承诺网络副作用恰好一次。
- **外部写命令。** 领域确认未受理且允许原键幂等后，还要检查父命令持久回执。只允许健康账本的首次 claim 或现有 `paused` 按原 ID/步骤键恢复。遗留 `accepted`、`unknown`、`invalid-output` 均保留原引用待核实，零次重送。已核实的领域受理只关联原发生，已结束的命令复用其结果。读阶段由 Engine 强制限制委托的命令与子步骤，受信扩展作者负责其进程自身的无副作用行为。[设计与回执判定](design.md#外部写命令的恢复)
- **并发与唯一键。** 定时发生键＝`(planId, revision, slotKey)`；改期或换 owner 使旧修订未受理时隙作废（记取消）。手动运行键＝`digest(principal, intentId)`：同一次点击重传命中同一发生，新点击产生新发生，且不移动下一次排期。默认同一计划同时只跑一份，后续到期时隙按动作 `overlap: "skip" | "coalesce"` 处理。
- **执行归属。** 计划 owner（Vault / 设备 / 连接）决定由哪个 Engine 领取；领取事务内核对 owner 与 revision，跨设备不争抢。

**实施票。** [03](tasks/03-clock-journal-recovery.md)。

## D06 稳定 Web 主体归一化

**决定（已定，遵守 topic 契约 5）。**
- 意图摘要与持久操作归属使用共享规范化函数产出的稳定主体：Web 为 `[vaultInstance, "web", webKeyId]`；临时资源（不跨会话保留的预览草稿等）仍用 `web:<sessionId>`。
- 适用位置：新 `PlanService` 的写入意图表（`intents`）、手动运行发生键、`Occurrence.createdBy`，以及由 Tasks 接手的扫描/模板派遣意图（取代 `task-scan-occurrences.ts:123-124` 以 `caller` + `subject` 原值做摘要的实现）。
- 外部任务扫描授权（现 `task-scan-tools.ts:105-107` `principalFor()` 只接受 cli/mcp/http）由新计划能力统一处理：工作台调用者（desktop、web）走工作台授权；外部调用者走网关授权 + `taskScanPrincipalCurrent`。#21 负责在 `apps/engine/src/boot.ts` 汇总私有与公开 MCP registry 供该检查查询。
- 共享规范化函数的归属：#21 定义 web 分支（`webKeyId` 来自其认证传输）。按批次顺序 #24 先于 #21 合入时，[04](tasks/04-tasks-chain.md) 在 `packages/contracts` 按 #21 规格的签名落地该函数的 desktop / cli / mcp / http / plugin 分支，web 分支由 #21 接入；两 Change 对同一函数的写入顺序由批次 `program.md` 裁定。

## D07 lint-scheduling 门禁补强

**问题。** `scripts/lint-scheduling.mjs` 的 `queuesItself()` 只识别标识符回调；`plugins/ssh/src/engine/monitors.ts:515` `setTimeout(() => void this.sample(source), wait)` 与 `plugins/tasks/src/engine/dispatch.ts:1101` 的箭头函数回调可以绕过。

**决定（已定）。**
- `no-private-periodic-timer` 增加：`setTimeout` 回调为箭头函数或函数表达式时，若回调体直接或经同一类、同一模块内的调用链再次到达包含该 `setTimeout` 的函数或方法，即判为自调度并报告。类内以 `this.<name>()` 建立方法调用图，模块内以标识符调用建立函数调用图；跨模块调用不追踪（静态门禁的已知边界，写入规则说明）。
- `scripts/check-lint-rules.mjs` 增加样例：直接自排队的箭头函数（违规）、经类内方法间接自排队（违规，对应 monitors 形态）、一次性箭头函数超时（合法）、带 `-- <用途>` 豁免注释的技术恢复（合法，对应 dispatch 形态）。
- 落地后 `monitors.ts` 采样改由计划驱动（D03），`dispatch.ts` 恢复检查补“技术定时：协议恢复”豁免注释；`execution-receipts.ts:160` 已有豁免注释，复核其用途说明即可。

**实施票。** [07](tasks/07-legacy-removal-and-lint-gate.md)。

## D08 UI 原型前置门禁

**决定（已定，遵守 topic 契约 7）。** 以下新可见交互**须先完成 `dev-prototype` 交互原型并获用户针对固定指纹版本确认后方可实施** [08](tasks/08-workbench-ui-and-source-views.md)：
- 自动化中心统一列表：“全部 / 内置 / 用户创建”与模块、动作、状态、搜索组合筛选，唯一“新建计划”主按钮，各类受阻原因的可见区分；
- 计划详情：“可以调整 / 由模块固定”分区、锁定原因、全部固定时的只读详情、动作区按服务端许可显示；
- 新建/编辑：选动作与目标 → 排期方式 → 预览未来三次 → 保存时启用或先暂停；动态参数表单；版本冲突时保留编辑值并提示差异；
- 历史与发生详情：计划时刻 / 实际时刻 / 自动或手动 / 结果 / 领域跳转，连续“无变化”合并；
- Tasks、Mail 来源视图投影：计划摘要、快捷改期、“在自动化中管理”。

非 UI 的契约、引擎与消费者后端票（01–07、09 的非 UI 部分）不受阻塞。实施前执行 `zh-modern-web-guidance` 的 search / retrieve，沿用 Issue #22 T3 设计系统（`SlideDrawer`、`<820px` 断点、`data-control-toolbar`、`appearance.density` 三档密度、`DataTable`、CSS `@layer` 顺序）。

## D09 上游固定提交的诚实边界

**决定（已定，遵守 topic 契约 8）。** Orca `272f5641`、T3Code `6a00740f`、Cronicle `58594f35`、Kestra `61fba498` 均**未在本地对应提交核验**（见 [reuse.md](reuse.md) 第 2 节：本地 orca 为 `7041ea02` / `33751fd0`，t3code-latest 为 `9c5dea3b0`，`t3code-pin-5c9b36d` 不是 git 仓库，Cronicle 与 Kestra 无克隆）。本 Change 所有文档仅以 Issue 给出的固定 URL 引用，并注明“依据 Issue 固定 URL 引用，复制源码前需拉取对应提交核对”。实施票若复制上游代码，先拉取对应提交，并在复用台账记录实际读取的文件与行号。

## D10 计划存储位置与旧规则文件

**问题。** 现状规则是 Vault 语义仓库中的 `automation-rule` 实体（Markdown 正文承载提示词，`service.ts:247-321`），周期计划与提醒在状态目录 JSON，周期发生在状态目录 SQLite（`periodic-occurrences.ts`）。

**决定（已确认）。**
- `plans`、`occurrences`、`effects`、`intents` 共用原 Vault 的 `<vault.root>/.huhu/automations/automations.sqlite`，修订检查和领取同事务。复用 `node:sqlite` 和现有普通文件检查。可写连接选用并核对 `PRAGMA journal_mode=DELETE`。单写者短事务完成提交，正常关闭后只需主库文件。读取方用 SQLite 的普通锁取得一致视图。[SQLite 日志模式](https://www.sqlite.org/pragma.html#pragma_journal_mode)
- 只读 Vault 从 `vault.root` 定位原库，用 `DatabaseSync(file, { readOnly: true })` 查询。该路径完全缺库时呈现空视图。目录不可写且没有任何伴随文件时，已干净关闭的 DELETE 库须能显示原计划和历史。遇到需要回滚的热日志、异常 WAL 格式、权限错误或损坏，显示存储不可用及原因，保全原件。只有取得可写 Vault 的正常所有权后才可由 SQLite 恢复热日志。Automations 在只读路径零创建、零日志模式切换、零领取与递送，原库和 Vault 提供的 scratch 中均不写运行文件。保留文件锁，不使用 `immutable=1`。[SQLite 热日志与只读查询](https://www.sqlite.org/lockingv3.html#dealing_with_hot_journals)
- `packages/vault/src/package/package.ts` 的 `localState` 在枚举、计算条目和解包恢复中统一排除同目录的 `automations.sqlite` 和其 `-journal`、`-wal`、`-shm`。导出不读取这些字节，即使事务正在写入。[#21 08](../2026-12-05-issue-21-web-h5-unified-host/tasks/08-browser-file-transfer-and-preview.md) 复用同一过滤。旧发生库及旧计划文件由用户保管，新版仅消费新库。
- 旧 Vault 内 `automation-rule` Markdown 文件是用户项目文件：**不读取、不删除**。删除 `automation-rule` 实体种类注册后，[07](tasks/07-legacy-removal-and-lint-gate.md) 核对 Vault 索引对未注册种类文件的处理（不报错、不阻塞启动即可），并在实现说明中列出“需按新版重建的旧规则”及查看方法。
- 代价：用户计划不再作为 Vault 正文随 Git 同步；跨设备复制计划不在本 Change 范围。**待用户确认**此取舍。若用户要求计划随 Vault 同步，改为“计划正文存 Vault 实体＋SQLite 作可重建索引”，影响 [02](tasks/02-registry-builtin-plan-store.md) 与 [03](tasks/03-clock-journal-recovery.md) 的存储层，不影响契约与策略。

## D11 触发模型收敛

**决定（已定）。** 计划触发收敛为四种：`once { at }`、`interval { every, unit: "seconds" | "minutes" | "hours" }`、`calendar { frequency: "daily" | "weekly" | "monthly", time, weekdays?, dayOfMonth?, startOn }`、`cron { expression }`（高级）。现 `PlanTriggerSchema` 的 `observe` 触发改为“间隔触发＋观察动作”（动作比较上次观察值，无变化记“无变化”）；`event` 触发在 `b391f0a6` 无生产使用者（检索 `kind: "event"` 无命中，仅 `observations.ts:141` 使用 `observe`），删除。动作声明允许的触发种类与边界（如 SSH 采样仅 interval 2–60 秒），中心表单只呈现允许项。

## D12 Mail 指定版本草稿的版本绑定

**决定（已定）。**
- `mail.draft.send` 参数为 `{ draftId, confirmedRevision, sendWindowMinutes }`。`confirmedRevision` 是草稿 `revision`（`plugins/mail/src/engine/drafts.ts` `draftMetadata.revision`），在创建或改期时由用户确认；确认界面展示账户、主题与收件人摘要（脱敏）。
- 到点 `preflight`：草稿已删除、当前 `revision ≠ confirmedRevision`、账户停用或不可用 → 发生记“已跳过·需处理”，计划显示需处理；**未确认的新版本不会被发出**。用户在草稿页重新确认新版本＝更新计划参数（新计划修订），旧修订未受理时隙作废。
- `execute` 调用 Mail 内部 Outbox `submit({ draftId, expectedRevision: confirmedRevision })`；`operationId` 由 Outbox 按 `(draftId, revision)` 确定（`outbox.ts` `operationIdFor`），作为效果 `operationRef`。成功 / 部分成功 / 未知由 Mail 证据决定；未知先查原操作，只经 Outbox `retry` 重试确定未投递且合格的收件人。
- 首版仅 `once` 触发。“按周寄新邮件”需每次产生新草稿，不允许循环投递同一草稿（动作不声明 interval / calendar / cron）。
- 预览只读：不调 Outbox、不连 SMTP。

## D13 已发布标签与不兼容切换

**事实。** 仓库已有 `v0.0.1`–`v0.0.3` 发布标签（提交 `5eee0e9e` 记录 v0.0.3 正式发布）。

**决定（已定；仅确认重建说明范围）。** Issue #24 原文与 `AGENTS.md`「未发布阶段：不做任何兼容」一致，本 Change 的现行可执行范围固定为**零兼容切换**：不迁移旧规则、周期计划、提醒、跟进与旧发生，不把旧草稿或未确认旧操作当新任务递交，不在当前计划内预留兼容开关。已安装旧版的用户升级后按新版重建计划；领域中已受理但未完成的结果（Tasks 派遣、Outbox 投递）仍可在各自模块查看。实施前只需向用户核对升级说明覆盖对象与措辞；若未来用户明确变更项目级兼容政策，再另立独立 Change 授权。

## D14 整合分支与中间不可运行点

**决定（已定）。** 01–03 可分别合入整合分支：新核心与旧路径并存，但新核心**不持执行权**（未注册任何生产动作）。自 [04](tasks/04-tasks-chain.md) 起切换执行权：04–08 在同一整合分支推进，允许中间提交出现“来源视图 UI 尚未接新接口”等不可运行状态，这些中间点不可部署。整合点为 [07](tasks/07-legacy-removal-and-lint-gate.md) 与 [08](tasks/08-workbench-ui-and-source-views.md) 均完成之后，由 [09](tasks/09-registration-scale-e2e.md) 与 Lead 的最终验收在同一候选版本上验证。任何时刻同一消费者只有一个调度实现持有执行权：消费者票迁入时同批停用旧循环中对应部分，07 删除旧核心。

## 2026-12-06 用户确认

用户确认 D10 使用 `<vault.root>/.huhu/automations/automations.sqlite` 单一本地 SQLite，备份和 Git 排除主库与伴随文件。D03 每个 SSH 监控面板一条内置计划，工作台专注倒计时归用户创建。D13 沿已列出的直接替换和重建说明实施。 [原型确认记录](prototype-review.md#用户确认)
