# Automations 的动作注册、计划与发生日志

## 问题与约束

用户从 Task 页改一个提醒，随后在中心看见的应当是同一个计划、同一个修订和同一次通知。现有目录拼接六条存储路径，周期来源靠五个插件名匹配，规则另有一个 Scheduler。单靠目录无法约束底层字段修改，也无法在丢失确认后判断领域是否已经受理。目标是在拥有 Vault 的 Engine 集中计算和领取时隙，让 Tasks、Mail 等模块继续负责自己的执行资格、正文和回执。观察基线为 `b391f0a6`。[原始需求](source/issue-24.md) · [现状审计](research.md) · [D01–D14](decisions.md)

## 用法（调用者视角）

以下是目标接口草图。示例中的声明和对象来自各自插件，调用上下文来自宿主认证。

**Tasks 注册一次，在一个 Vault 确保一条默认扫描。** 模块声明允许 15、30、60 分钟，默认 15 分钟。默认扫描与用户自建扫描复用动作。开启插件、重启 Engine 和随后再次确保，都取得同一内置 `planId`。重复注册不同归属或伪造前缀时，整次注册失败。

```ts
api.useService("automations.host", async (host) => {
  host.registerAction(scanAction, tasksScanHandlers)
  host.registerBuiltin(defaultScan) // tasks.default-scan → tasks.dispatch.scan
  await host.ensureBuiltin(defaultScan.definitionId, vaultRef)
})
```

**工作台、来源详情及获授权的 CLI/MCP 使用同一服务。** 例中用户选定一个已有 Task，预览成功后才保存。`caller` 来自 Dispatcher，`intent` 由一次用户动作产生。再次发送同一请求复用原意图。详情操作带最新 `revision`。`runNow` 返回独立发生，`history` 的一行可继续读取效果及通知 ID。若另一端已改期，写入返回当前修订，调用者保留输入供比较。

```ts
const draft = {
  actionId: "tasks.todo.remind", target: taskRef,
  trigger: { kind: "once", at: chosenInstant }, intent: "enabled"
} as const
const preview = await plans.preview(caller, draft)
const plan = await plans.createUser(caller, draft, saveIntent)
const changed = await plans.update(caller, {
  planId: plan.planId, expectedRevision: plan.revision,
  patch: { "trigger.at": laterInstant }, intentId: editIntent
})
const run = await plans.runNow(caller, {
  planId: changed.planId, expectedRevision: changed.revision, intentId: clickIntent
})
const page = await plans.history(caller, { planId: changed.planId, limit: 25 })
```

**未来的 Personal Bot 按对象确保。** 假设 #23 的插件 ID 为 `bots`，其激活回调在身份绑定的句柄注册巡检动作与定义。对已存在的 Bot 和新建事件调用下面同一函数，删除对象时退休对应实例。停用期间删除的对象，在来源恢复后按真实对象清单对账。中心无需知道 Bot 类型。此例是对接契约，本批验收使用测试插件。[Personal Bot #23](https://github.com/NAMEWTA/huhu/issues/23)

```ts
const ensureBot = (botId: string) =>
  host.ensureBuiltin("bots.patrol", { kind: "bot", id: botId })
const retireBot = (botId: string) =>
  host.retireBuiltin("bots.patrol", { kind: "bot", id: botId })
```

## 形态

### 所有权和类型

Kernel 的 `provideScoped(name, factory)` 注入真实插件身份、来源和当前授权。`useService(name, setup)` 在提供方可用时绑定，任一方停止均释放本次注册。Automations 持有 ActionRegistry、PlanService 和 PlanScheduler。注册表保存当前回调，计划只保存可显示的声明与安全摘要，凭据和执行函数留在领域。

```ts
type ManagementKind = "builtin" | "user"
type Trigger =
  | { kind: "once", at: Instant }
  | { kind: "interval", every: number, unit: "seconds" | "minutes" | "hours" }
  | { kind: "calendar", frequency: "daily" | "weekly" | "monthly",
      time: string, startOn: BusinessDate, weekdays?: number[], dayOfMonth?: number }
  | { kind: "cron", expression: string }

type Field = {
  path: string, label: string, required: boolean, nullable: boolean,
  sensitive?: boolean, description?: string, defaultValue?: JsonValue
} & (
  | { kind: "text" | "boolean" }
  | { kind: "number", min?: number, max?: number, step?: number }
  | { kind: "enum", choices: ReadonlyArray<{ value: JsonValue, label: string }> }
  | { kind: "object", selectorId: string }
)

interface ActionDefinition {
  actionId: string
  version: string
  title: string
  description: string
  triggers: readonly Trigger["kind"][]
  fields: readonly Field[]
  missed: { allowed: readonly MissedPolicy[], default: MissedPolicy }
  overlap: "skip" | "coalesce"
  redeliver: "idempotent" | "never"
  externalUse: "none" | "read" | "write"
}

interface BuiltinPlanDefinition {
  definitionId: string
  version: string
  actionId: string
  instanceScope: "vault" | "device" | "object"
  defaults: PlanDefaults
  fixed: Readonly<Record<string, { value: JsonValue, reason: string }>>
  overridable: readonly string[]
  operations: readonly PlanOperation[]
}

type InspectResult =
  | { kind: "accepted"; effect: EffectStatus }
  | { kind: "confirmed-not-accepted"; reason: string }
  | { kind: "unknown"; reason: string }

interface Handlers {
  preflight(input: FrozenInput, ctx: ReadContext): Promise<PreflightResult>
  execute(input: FrozenInput, ctx: OccurrenceContext): Promise<Receipt>
  inspect?(operationRef: string): Promise<InspectResult>
}
```

计划和回执草图中的引用只包含跨模块需要的身份。`PlanSource`、`ExecutionOwner`、`PlanRef` 沿用项目在 Vault、设备、连接和对象上的边界。

```ts
type Plan = {
  planId: string, revision: string, source: PlanSource, owner: ExecutionOwner,
  actionId: string, target: ObjectRef, createdBy: PrincipalWithVault,
  createdVia: CreationEntry, intent: "enabled" | "paused"
} & (
  | { managementKind: "builtin", definitionId: string, definitionVersion: string,
      scopeKey: string, definitionSnapshot: DefinitionSnapshot, overrides: FieldValues }
  | { managementKind: "user", trigger: Trigger, params: FieldValues }
)

type Update = { planId: string, expectedRevision: string, intentId: string,
  patch: Record<FieldPath, JsonValue | { reset: true }> }
type FieldPolicy = { editableFields: readonly Field[],
  fixedFields: readonly { path: FieldPath, safeValue: JsonValue, reason: string }[],
  allowedOperations: readonly PlanOperation[] }

type Occurrence = { occurrenceId: string, plan: PlanRef, createdBy: PrincipalWithVault,
  timing: ScheduledSlot | ManualIntent, effectiveZone: string, actualAt: Instant | null,
  frozenInputRef: string, phase: "claimed" | "dispatched" | "acknowledged",
  state: OccurrenceState, reason: string | null, operationRef: string }
type Effect = { effectId: string, occurrenceId: string, state: EffectState,
  operationRef: string, domainRef: ObjectRef | null, safeSummary: string }
```

例如默认扫描在间隔触发字段 `trigger.every` 上声明标签“运行频率”，类型 `enum`，可选数值 15、30、60，显示单位“分钟”，默认值 15。内置定义仅将该路径列入可覆盖集合，`trigger.unit` 和目标设备均给出固定原因。同一声明既生成表单选项，也让 Engine 拒绝 20 分钟或试图同时更改单位的请求。

Schema 由 `packages/contracts` 以已有的 Zod 风格表达，传输经过严格解析。动作、内置定义标识以前缀绑定提供者，注册时检查重复 ID、版本、触发与字段默认值一致性，外部扩展需要 `automations.register` 授权。声明可序列化，回调只存在于已激活作用域。异步受理或需要对账的动作提供 `inspect`。预览调用只读预检，执行前再查一次对象归属、版本和领域资格。

计划保存 `planId/revision`、`managementKind`、来源 `plugin/object`、动作与目标、创建入口和真实主体、执行 owner、用户启停意图。创建者与执行 owner 各自有单独字段。普通中心创建从已登记动作与已验证的目标导出来源，业务来源页由宿主身份绑定。专注的可信来源为 Kernel 的 `focus-session`，执行动作由 Automations 注册，两者分别投影。定时领取时检查 Vault、设备或连接 owner。受保护终端和固定提示词仍走原有工作台授权边界。[分类与锁定](decisions.md#d03-现役消费者分类定案)

### 外部扩展命令如何进入调度

1. 安装入口 `ExternalPlugins.inspect` 通过 `PluginManifestSchema` 保留并校验新增的 `contributes.automationActions`。动作归属须等于已安装插件，三个阶段的命令 ID 必须解析到本包已声明的命令描述。可选的预检与核对只能引用读命令。缺预检时由宿主做静态检查并标明领域资格未核实，缺核对时已送的发生保持待核实。只有真实授予 `automations.register` 才能用 `automations.host` 登记。该授权本身不授予任何业务能力。[清单](../../../../packages/contracts/src/plugin-manifest.ts) · [外部宿主](../../../../packages/kernel/src/plugins/external.ts)
2. 激活时，Kernel 为每个阶段绑定 Vault、真实插件 ID、受信包修订、作用域代次与确切的命令描述。PlanService 先检查预览者的可见性和目标权限，或在到点/恢复时检查持久计划的执行归属、授权与目标。仅这些宿主路径能把句柄交给拟增的 `Dispatcher.callAutomationAction`。Dispatcher 自行构造 `caller = plugin:<id>` 和绑定该 Vault/插件的稳定 subject。重启按当前安装重建句柄，核对发生所记录的动作及命令修订。不同修订不能承接原操作的执行或证明其未受理。
3. 现有权限表使用精确能力名，不能直接授予动态的 `extensions.<id>.<commandId>`。内部入口在 `Invocation` 携带仅 Kernel 可创建的绑定。对该父命令逐项核验绑定、已启用状态、信任、`automations.register` 与当前描述符，随后复用 `dispatch/run/execute` 校验输入、登记上下文并调用命令的 handler。普通 `Dispatcher.call` 维持原入口准入。每个子步骤仍须属于命令声明的依赖、满足扩展当前权限、目标可见性与读写范围。初次准入、`assertCapabilityCurrent`、`invokeCommandStep` 与 `assertCommandCurrent` 共用父命令复查，结果投影仍校验输出。只读 Vault 仅显示外部动作快照；按 #25 规则外部 Host 不启动。[命令描述](../../../../packages/kernel/src/plugins/command-descriptors.ts) · [Dispatcher](../../../../packages/kernel/src/dispatcher.ts) · [授权表](../../../../packages/kernel/src/permissions.ts)
4. 写命令沿用 `write / durable-steps` 和绑定同一发生 `operationRef` 的 `intentKey`，子写入沿用父操作和步骤幂等。预检与 `inspect(operationRef)` 都走只读命令及只读子步骤，无写意图。扩展输出先过命令 schema，再按阶段解析为预检、受理回执或 D05 三态。停用、卸载、更换包或 `setGrants` 撤权立即使现有句柄失效并取消在途调用；子进程超时、并发限制、输入输出校验仍沿用 `ExternalPlugins`。已送未证实的发生保留原引用。[D01](decisions.md#d01-动作注册与生命周期归属) · [D05](decisions.md#d05-时间dst错过窗口与崩溃恢复)

读阶段的约束分两层。Dispatcher 在预检和核对时只准许 `scope: "read"` 的父命令和已授权的读子步骤。扩展仍是以本机用户身份运行的受信 Node 进程，其作者须保证预检与核对不会通过文件、网络或领域端口产生副作用。验收以受控扩展证明写子步骤被 Engine 拒绝，并分别核对领域记录、文件哨兵和投递计数。[子进程宿主](../../../../packages/kernel/src/plugins/host-script.ts) · [扩展命令作者约定](../../../../skills/huhu-dev/references/external-commands.md)

### 外部写命令的恢复

用冻结的 Vault/插件主体、命令名和由原 `operationRef` 派生的 `intentKey` 查 Dispatcher 的 `OperationReceipts`。先核对命令修订、输入摘要、目标和当前授权。领域三态回答动作是否受理，Dispatcher 回执决定同一命令能否再次进入 handler。下表适用于外部动作的持久写命令。先处理可验明的领域受理，再判断原命令是否允许重进。两侧矛盾时保留原状态待核实。[Dispatcher.durable](../../../../packages/kernel/src/dispatcher.ts) · [OperationReceipts](../../../../packages/kernel/src/operation-receipts.ts)

| 同一发生的观察 | 处理及可验证结果 |
| --- | --- |
| 领域给出可关联的 `accepted` 回执 | 将领域回执关联到原发生，后续只读追踪，执行计数不增加。回执的操作、输入或修订相互矛盾时保持待核实。 |
| 领域给出 `confirmed-not-accepted`，动作声明按原键幂等，账本健康，且原键从未 claim 或其父回执为可恢复的 `paused` | 原键无记录时走正常首次 claim，此时才分配父操作 ID。匹配的 `paused` 只走已有 `resume`，保留原父操作 ID、冻结的输入/修订和所有子步骤键。子操作沿用各自的持久回执。存在活跃调用时等待该调用，最终准入及并发合并仍由 Dispatcher 执行。 |
| 父回执为重启遗留的 `accepted`（无活跃调用）、`unknown` 或 `invalid-output` | 即使领域能证明未受理，也保持原发生待核实，新增 handler 调用为零。保全父回执，不改写为 `paused`，不换主体、意图键或步骤键。 |
| 父回执已有 `completed` 或 `failed` | 复用已存的命令结果。若领域结论仍未知，只记录该命令结果，发生继续待核实。与领域核对冲突时保留两端记录。这两种终态均不重新进入 handler。 |
| 领域无法证明未受理、缺少 inspect、账本不可用、命令修订/摘要不符或已撤权 | 保全原引用与回执，零次重送。 |

02 负责命令绑定和上述账本准入，03 负责发生状态与领域核对，09 验证两处崩溃边界。该规则复用普通命令现有的 `claim/resume/complete` 状态转换。

### 默认值、覆盖与策略

内置实例唯一键为 `(definitionId, scopeKey, objectRef)`，scopeKey 包含 Vault 与定义要求的设备等身份。并发 `ensureBuiltin` 在事务中命中同一键。持久行分存最近有效定义版本及默认值快照、用户逐字段覆盖、用户启停意图。固定字段由当前受信定义产生。显示值按“当前默认值 + 仍合法的覆盖 + 固定值”得出，并带默认、自定义或锁定原因。相同定义的重复确保不改变修订。升级影响有效定义时产生新修订，保留覆盖和暂停，过期或转锁的覆盖标为“需调整”，保留原值供检视并阻止执行。清除覆盖后采用当前默认值。定义快照供停用时显示，历史冻结发生当时的版本和安全摘要。

PlanService 以 `computePolicy(plan, action, definition, principal, availability)` 生成 `editableFields / fixedFields / allowedOperations`。列表、详情、预览、写入和运行前复核都用该函数。仅收变更字段，任何未知路径、固定路径、冲突的父子路径、越权对象或类型/范围错误均拒绝整包，返回字段路径和原因。合法修改在同一事务核对修订、保存新修订、更新排期及写回意图结果。相同主体的同一意图和请求摘要返回同一结果，换载荷拒绝。恢复默认删除覆盖，用户删除或来源退休关闭未来排期，发生仍可按原身份读取。[D04](decisions.md#d04-字段级策略引擎与锁定一致性)

### 数据库与分页

表位于 `<vault.root>/.huhu/automations/automations.sqlite`。可写连接采用 `journal_mode=DELETE`，核对实际模式后执行短事务。只读连接从原 Vault 打开普通文件，使用 `DatabaseSync(file, { readOnly: true })` 和正常锁。干净关闭后主库可独立查询。仅确认原库缺失才返回空视图。热日志待恢复、格式异常、权限错误或损坏均给出存储错误。只读入口保全原库和伴随文件，跳过建库、建表、调度与恢复写入。WAL 主库应在可能创建伴随文件的打开操作前识别并报错，禁止以 `immutable=1` 或 scratch 绕过锁和错误。[D10](decisions.md#d10-计划存储位置与旧规则文件)

数据包的 `localState` 过滤原库和 SQLite 的三种伴随文件，供 #21 的 Web 数据包入口复用。计划和发生共用权威事务。稀疏定义版本、参数与摘要可用 JSON，参与筛选、排序、幂等和恢复的列独立存储。

| 表 | 权威数据与唯一约束 | 访问路径 |
| --- | --- | --- |
| `plans` | `plan_id` 主键、revision、management_kind、source_plugin/object、action_id、owner、定义版本与默认快照、覆盖或用户配置、intent、有效状态、next_at、最新发生引用。活动内置实例的定义／范围／对象唯一。 | 按 `(next_at, plan_id)` 取到期页。按 owner 与 next_at 领本机到期项。为来源＋对象、管理类型、动作及状态提供与排序匹配的索引。列表直接投影安全摘要。 |
| `occurrences` | occurrence_id、单调插入序号、plan_id、revision、scheduled/manual、slot_key 或手动意图键、理论 UTC／墙上时隙、实际 UTC 与当时时区、createdBy、冻结输入引用、phase、state、原因、operation_ref。定时 `(plan_id, revision, slot_key)` 与手动主体意图各有唯一约束。 | `(plan_id, at DESC, occurrence_id DESC)` 和 `(at DESC, occurrence_id DESC)` 用于单计划和全局历史。恢复仅查未结行的 phase/state 索引。 |
| `effects` | effect_id、occurrence_id、领域类型、operation_ref、受理状态、任务/通知/运行或邮件回执引用、最近核对时间、安全摘要。每次发生的同一逻辑效果唯一。 | occurrence_id 指向逐项效果。领域 operation_ref 回查异步回执并幂等推进。同一 Mail 操作可被两个不同发生引用。 |
| `intents` | `(stable_principal, intent_id)` 唯一，记录操作、请求摘要、plan_id、occurrence_id 或结果修订。与被确认的写入同事务。 | 断线可查同一意图。不同 Vault、不同 Key 各有独立作用域。 |

按请求过滤后，以完整排序元组做游标，时间相同时以 ID 决定顺序。每页最多取 `limit + 1` 条匹配的输出候选，仅同一组筛选和排序可复用游标。历史的排序时间在登记时冻结，第一页同时固化插入序号上界，避免离线补记、异步回执或并列时间戳改变后续页范围。最新结果随领取/效果入账更新，打开列表不遍历历史。搜索在计划的展示字段上进行，实际访问行数另用查询计划和访问计数核实。连续“无变化”是视图分组，跨页携带边界，用户能展开原发生。新 Vault 固定 1,000 条计划和 **共 100,000 条发生**，记录首屏、组合过滤、单计划/全局翻页、重启恢复的实读行、查询计划和 p95。[规模验收](spec.md#规模与回归)

### 唯一时钟与三断点恢复

`clock.ts` 统一生成预览、`next_at` 与到期时隙。一次性用确认的 UTC 时刻。间隔以 Unix 纪元分段。日历/cron 以 `settings.time.zone` 的本地日期和时刻为基准。春季不存在的本地时刻跳过，秋季重叠时以“时区＋本地时隙”去重。时区更改只重算未来墙上时间。单一技术心跳在计划索引上取到期批次，选取可执行 owner 的有效修订。领取和推进该计划下次时间同事务，域调用发生在事务之外。领取事务同时检查该计划已占用的发生，手动和自动入口共用这一守卫。运行未结时按声明跳过或合并下一个到期槽，重启从持久占用及原回执恢复。暂停或插件停用的时间从补跑窗口扣除。[D05](decisions.md#d05-时间dst错过窗口与崩溃恢复)

| 持久断点 | 重启后的读写顺序 | 用户可见的依据 |
| --- | --- | --- |
| `claimed` 已登记未送 | 复核 owner、修订、用户/全局启停、动作作用域、对象、错过窗口与取消信号。失效记取消、错过或原因。合格才在调用前提交 `dispatched` 和稳定 operationRef。 | 同一时隙只有一条发生。改期、换设备或停用后不会以旧输入开始执行。 |
| `dispatched` 已送未确认 | 状态覆盖“刚写完尚未调用”和“调用已到达但响应丢失”。先按原引用 `inspect` 并严格区分三态：`accepted` 记回执推进；只有 `confirmed-not-accepted` 且声明 `redeliver: "idempotent"` 才可能沿原引用重送。外部命令还需通过[父回执准入](#外部写命令的恢复)；`unknown`（查询失败、超时、无结果或无法证明）、缺少 `inspect` 或不可重送时一律保持“待核实”，零次重送。 | 原操作可追查。临时不可查或 SMTP 回应丢失绝不会触发新的整体投递。 |
| `acknowledged` 有回执 | 保存回执和效果引用，可同步完结，或等领域事件/查询推进。重复回执只更新同一条效果，已受理事实在计划改期、暂停或删除后仍保留。 | 可区分已触发、已受理、原生运行中、成功、部分成功、失败或待核实。 |

调度的 operationRef 可从 occurrenceId 确定。若领域另有稳定键，处理器依据冻结输入在送出前建立可恢复映射，如 Mail 的 `operationIdFor(draftId, confirmedRevision)`。效果保留领域 operationId，丢失确认后仍可找到原操作。按钮重传使用 `digest(stablePrincipalWithVault, intentId)`，第二次明确点击分配新键，均不推进自动排期。一个动作失败只结算自己的发生。

### 跨 Change 接口与装配

- **#25** 先建立 Vault/偏好、注册插件、按期望状态激活内置插件，随后 #24 登记内置动作与确保实例，再开启私有回环、完成 #25 外部扩展协调与 #24 获准外部动作注册，最后启动 #21 公开 Host 与 `McpRegistries`。停用时 Dispatcher 先拒新调用再 dispose。已建计划调度判据为 `blocked / plugin-disabled`，保留快照、覆盖与暂停，详情透传 8 个共享 `reasonCode`（`cleanup-unconfirmed` 在调度层仍拒并给通用不可用说明，`awaiting-activation` 在非插件中心省略未运行告警）。共享字段 `desiredEnabled / selectionSource / runtimeState` 由 #25 提供。恢复只在有效作用域执行确保。从未启用的来源不生成计划。偏好、ExposureStore 的原子写及只读保护由 #25 实现。[#25 决策](../2026-12-05-issue-25-plugin-default-enabled/decisions.md)
- **#21** 在 contracts 共享 `stablePrincipal(caller, subject): readonly [kind: string, subject: string]`。意图、`Occurrence.createdBy`、Tasks 扫描与领域持久归属使用 `[vaultInstance, ...stablePrincipal(caller, subject)]`。已认证 Web Key 得 `[vaultInstance, "web", webKeyId]`，短期资源仍认 `web:<sessionId>`。工作台与外部调用分别用原授权边界。外部扫描的 `taskScanPrincipalCurrent` 查询 #21 汇总的私有与公开 MCP registry，关闭公开监听时准确注销。先交付 #21 的独立契约即可直接复用。若按整批先后落地，04 依原签名补非 Web 分支，#21 完成 Web 分支与网关装配，共用一份函数。[#21 主体契约](../2026-12-05-issue-21-web-h5-unified-host/decisions.md#d03) · [批次约定](../../../system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md)

## 考虑过的替代方案

| 设计选择 | 调用者和状态所有权 | 修改成本及验证 |
| --- | --- | --- |
| 静态 manifest 声明动作，Kernel 解析并装配 | 插件需在清单和运行时分别维护处理器、对象和版本。Kernel 需要知道对象建立、授权与回调消失的时机。 | 加模块横跨两端。卸载中的回调与对象注册需要在两个层次验证。保留清单提供可信身份的做法。 |
| **作用域内注册 + PlanService** | 插件只声明动作/定义、响应对象事件，Kernel 提供真实身份和生命周期。服务隐藏去重、策略、快照和覆盖合并。 | 一份最小测试插件可以通过真实注册/释放/再注册验证整条链。Kernel 须新增受信作用域服务。 |
| 各来源保存计划、保留两个执行器，中心做聚合 | 中心看似只有列表/写入 API，每个来源仍需解释时区、暂停、分页、时隙和重复受理。 | 全局翻页、混合补丁、停机恢复需要跨源协调。保留其成熟的领域执行和回执查询。 |
| **一个 SQLite 计划服务、时钟和日志** | 调用者提供规则和意图，调度集中持有修订、领取、恢复与分页，领域持有效果。 | 核心事务与时钟可用单个假时钟、数据库和故障断点验证。需同批切换全部现役消费者。 |
| Vault 语义实体保存计划，SQLite 维护可重建索引 | 可随项目同步编辑内容，执行设备仍须独立持有领取、效果与意图。 | 跨文件修订和执行日志需要协调。如果用户要求计划随 Git 同步，再复核 D10 对 02、03 的影响。 |

## 接受的权衡

选择受信运行时注册，插件承担识别领域对象和维护受理/对账的成本。通用表单、Engine 和时钟均无插件名清单。选择单库事务，计划进入本机状态目录，Vault 中已有规则正文由用户保有。只在整合分支允许中间不可运行点，04 起每个迁入消费者与旧执行权交接同批完成。最终切换没有双写、兼容别名或旧发生重放。[D10](decisions.md#d10-计划存储位置与旧规则文件) · [D14](decisions.md#d14-整合分支与中间不可运行点)

## 开放问题与风险

实施前由 Lead 核对 SSH 每面板或每主机、专注倒计时公开归类、计划存本机而失去 Git 同步、已有 `v0.0.1`–`v0.0.3` 标签下的重建说明。前两项影响 06 和相应回归，存储影响 02/03，兼容取舍见 D13。UI 需要用户确认固定指纹的原型。上游 Orca、T3Code、Cronicle、Kestra 均依据 Issue 固定 URL 引用，复制源码前需拉取对应提交核对。[复用台账](reuse.md) · [实施前确认](spec.md#实施前确认)

## 下一步实现

先让同源的 Tasks 默认扫描与用户提醒通过同一份契约和策略矩阵，能解析两种计划并解释每项准入结果。[01 契约与字段策略](tasks/01-contracts-policy-engine.md)
