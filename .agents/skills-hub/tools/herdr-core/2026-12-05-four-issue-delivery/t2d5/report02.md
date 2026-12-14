# #24 03 统一时钟、发生账本与恢复

以 02 的 `31e56c9b` 为存储基线，在主检出完成独立装配。真实 Kernel Dispatcher、插件作用域、Vault、SQLite 与单个心跳已用隔离夹具联验。工作区交 Lead 集成。

## 已交付

- `plugins/automations/src/engine/plan-runtime.ts` 提供 `applyPlanRuntime(ctx, api, options)`，与 `plan-management.ts` 的静态描述符一起装配管理、立即运行及历史。只读 Vault 可查询原库，调度工厂拒绝启动心跳、领取、核对和递送。
- `plan-scheduler.ts` 在短事务内按 Vault、设备、连接、动作执行权和当前修订领取，将时隙落盘并推进 `next_at`。预览、重算和领取沿用 `clock.ts`。测试含亚毫秒 UTC 边界、DST 重复时刻、时区重算及三种离线策略。过期区间以首个省略的时隙留痕，宽限内合并或按声明的窗口与上限领取。全局暂停和明确的来源停用切断旧补发边界。
- `plan-journal.ts` 与 02 的 `plan-database.ts`、`plan-records.ts` 共同维护计划、意图、发生和效果。冻结目标、参数、owner 和外部命令修订，公开只返回其引用。重复心跳、并发入口按时隙键去重，同一计划单飞，重叠时按声明跳过或合并，其他计划独立继续。历史以时间和 ID 翻页，第一页封存序号上界，保留逐条“无变化”发生。
- `plan-service.ts`、`action-registry.ts` 与 `policy.ts` 为工作台和获准外部入口使用同一手动意图事务。来源的 `AutomationPlanHost.runNow({ planId, expectedRevision, intentId })` 只可运行本作用域的 builtin，记录真实来源主体。用户计划由用户主体调用 `automations.plans.runNow`。两者返回持久受理的发生并保留原自动排期。注册回调收到冻结配置的副本，避免预检改写后续入参。

## 严格重送判据

| 持久相位 | 恢复动作 |
| --- | --- |
| `claimed` | 复核修订、owner、动作和命令版本、暂停、窗口、当前授权及对象，提交 `dispatched` 后才进入执行回调。CAS 改期、退休和显式来源停用取消已领取未送的记录。 |
| `dispatched` | 先用原 `operationRef` 核对。已受理只记原效果。领域明确 `confirmed-not-accepted` 且动作声明 `redeliver: "idempotent"` 时，才可在重新校验后沿原键递送。未知、超时、缺少核对、无幂等声明、换命令版本均留待核实。 |
| `acknowledged` | 用 `inspect` 推进原效果状态，沿同一效果 ID 入账。退休后仍可核对原收据。效果引用不一致时保留旧效果并标为待核实。 |

外部动作登记时由受信宿主填写 `commandRevision`，发生保存到冻结输入。在外部重送前，`authorizeExternalRetry({ pluginId, actionId, commandRevision, occurrence, input, signal })` 只接受 `first-claim` 或 `resume-paused`。未绑定、命令换版、父回执不符或回调失败都保持原发生待核实。实际 Dispatcher 入口还需按原请求摘要、父 ID 和步骤键重复落实准入，确保检查后授权变化也无法重新进入 handler。本轮以已核验清单和 Kernel 作用域替身验证放行及拒绝分支，实际安装子进程及其父回执交外部绑定联验。

## 04 接线

1. 通过现有能力注册入口静态声明 `Object.values(planManagementDescriptors)`，再装配 `applyPlanRuntime`。其中 `list/read/readOccurrence/history` 和旧计划目录同名，生产切换时由集成入口统一装配。
2. 将宿主正在使用的 `ScheduleGate` 传入 `gate`，注入工作台 `timeZone`、插件状态 `sourceReason`、当前 `activeConnections`。通过 `actionIds: () => …` 列出已移交执行权的动作。生产若复用已有心跳，设置 `autostart: false` 并从同一个宿主脉冲调用 `runtime.tick()`。显式停用来源时调用 `runtime.suspendSource(pluginId)`。正常 Engine 关闭时先 `runtime.stop()`，再释放插件作用域和 Vault，保留未送记录供重开处理。
3. 领域插件沿用 `automations.host`，声明对象检查、只读 `preflight`、真实 `execute`、按原键的 `inspect`。执行回调从 `context.occurrence` 获得身份、相位、冻结引用和操作键。领域额外冻结的任务模板、草稿版本与回执由 04 以后各领域以该键保存。用户直接调用返回 `admitted`，按 `readOccurrence` 查看效果。工作台 Web Key／外部工具在挂起手动发送前由宿主 `principalCurrent` 复核当前授权；缺少这项接线时该类挂起请求不递送。
4. SSH UI 租约的 `wake` 交 06 连接其租约和当前时隙。生产时钟、旧执行路径及进程入口的替换留给 04–07，Engine boot、Dispatcher 与扩展接线沿 #25 的边界交接。

## 实际验证

在仓根逐文件执行 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>`。

| 测试文件 | 通过 | 原始日志 |
| --- | ---: | --- |
| `plugins/automations/test/plan-journal-recovery.test.ts` | 22 | [Vitest](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_plan-journal-recovery.test.ts.1796513754790633324.log) |
| `plugins/automations/test/registry-plan-store.test.ts` | 5 | [Vitest](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_registry-plan-store.test.ts.1796513759028704097.log) |
| `plugins/automations/test/action-registry.test.ts` | 2 | [Vitest](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_action-registry.test.ts.1796513763362990764.log) |
| `plugins/automations/test/plan-clock.test.ts` | 12 | [Vitest](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_plan-clock.test.ts.1796513766225520005.log) |
| `plugins/automations/test/plan-policy.test.ts` | 17 | [Vitest](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_plan-policy.test.ts.1796513767964941921.log) |

5 个定向文件共 58 项通过。新增的 22 项含正常心跳、三断点重开、外部父准入门控、命令修订变更、重叠、全局暂停、来源停用、连接断开、撤销旧领取、只读原库和历史分页。

E2E、构建、打包、类型检查、全量套件、09 的规模验收及旧路径的有限状态检查留给 Lead。原有限状态检查仍指向 07 才会替换的 `PeriodicOccurrences` 与 `ScheduleGate`，新的账本通过本票真实 SQLite 定向用例覆盖。没有另建 worktree 或提交，测试进程已结束。
