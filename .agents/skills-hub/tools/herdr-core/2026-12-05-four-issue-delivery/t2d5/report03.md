# #24 04 Tasks 接管发生与主启动

- 终端为 t2d5，派发为 [task03.md](task03.md)。
- 工作区交 Lead 验收和固化。接手时核对 `24125ae96c81a45d99eaf040e0cd3afa81136f6f` 的三个共享文件对象，与 #25 回执一致。随后 Lead 将安装摘要四处差量固化到 `3cf8a859da33a79b6427744e7d7f523d4e1e191c`，当前待固化的 ExternalPlugins 差量属于 #24。

## 正常入口与持久结果

- Engine 保留内置优先、私有监听就绪后协调外部扩展的两阶段启动。等已登记能力、插件和开放策略就绪再启动发生时钟及 Tasks 派遣恢复。正常关闭先停时钟。明确停用来源记取消边界并跳过停用区间。发生调度与尚待移交的周期领域共享 Automations 心跳。[Engine 装配](../../../../../../apps/engine/src/boot.ts) · [调度入口](../../../../../../plugins/automations/src/engine/index.ts)
- Tasks 用作用域登记四个动作。默认扫描每 Vault 一条，执行设备固定，默认 15 分钟，可编辑频率只允许 15、30 或 60，宽限 30 分钟合并最近槽。用户扫描走标签、派遣窗口、依赖、占用与执行目标检查。提醒和跟进锁定 Task，对完成和删除给出不同原因。启用的一次性计划须选未来时刻，已受理原意图在到期后仍可重放。[动作登记](../../../../../../plugins/tasks/src/engine/automation-plans.ts)
- 模板采用用户选定的现有 Agent Task，每次发生冻结它的版本、输入修订、摘要与执行配置。Tasks 根据原发生只创建一份 Task、受理一个稳定派遣，已运行任务的跟进在原轮结束后沿原生会话继续。以 `automations.plans.readOccurrence` 查原效果，用 `tasks.automation.receipt` 读 Task、dispatch、run、原生会话和结果。正常派遣进入已有 Tasks 执行器，Homecli 的调用者保持 `plugin:tasks`。[领域回执](../../../../../../plugins/tasks/src/engine/automation-runs.ts)
- 提醒沿发前检查点、通知原 ID 与回执核对；已发但确认丢失时复用原通知。生产装配移除了旧默认扫描标记读写、旧任务提醒/跟进/扫描的执行器与专用写入口。普通终端规则、通用通知和观察、专注及其他周期来源沿现行入口运行到后续票。[通知递送](../../../../../../plugins/automations/src/engine/reminder-deliveries.ts)
- 稳定归属沿 `[vaultInstance, ...stablePrincipal(caller, subject)]`。受控 Web 会话身份用同一 Key 重放，异 Key 隔离。真实私有 Tool Key 分别撤销能力开放与 Key，已受理但未发的派遣均在最终准入拦截。Web 主启动以已登记的 Web Key ID 复核持久归属，公开监听活性聚合随 #21 接入。

## 三个共享文件的当前对象

| 文件 | Git 对象 SHA |
| --- | --- |
| `apps/engine/src/boot.ts` | `cd0c877175922c910be6ddc56df834f39bb78d31` |
| `packages/kernel/src/dispatcher.ts` | `4c5c94890e448f98160adedc89983f2239ecb834` |
| `packages/kernel/src/plugins/external.ts` | `39fdbbbc179b5bb8b9b64f8ff49cb5442565ffa0` |

- `boot.ts` 接入真实调度、Tasks 恢复、插件状态、Key 复核和关闭顺序，并将外包安装动作送入同一时钟。
- `dispatcher.ts` 将已登记命令绑定到插件、动作、作用域、Vault、阶段和实际处理器修订。普通调用继续使用既有路径。读阶段的子写入被拒，写阶段复用原父意图和步骤键。已遗留 `accepted` 的父回执保持待核实，匹配的 `paused` 由原父 ID 恢复。初次调用、子步骤和返回前复核现行授权。
- `external.ts` 的 #24 差量是作用域登记、实际命令绑定、父回执准入及撤权后释放绑定。#25 已固化的同文件差量为 `ExternalInfo.contentDigest`、`inspect` 的实际内容摘要、`install` 的预期摘要比较及复制件摘要复核。对应工作台投影与扩展回归由 t2d6 接入。

## 定向证据

逐个通过 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>`，共 259 项。外部安装与摘要的 29 项日志来自 t2d6 的同一共享检出。生产启动用例使用真实心跳，Tasks 新用例使用真实 Engine 和 SQLite、可控时间与原生传输夹具；外部动作经真实安装目录、Node Host、Dispatcher 和 Notes 领域入口验证。

| 文件 | 通过 | 原始日志 |
| --- | ---: | --- |
| `plugins/tasks/test/automation-task-chain.test.ts` | 9 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_automation-task-chain.test.ts.1796516280665249799.log) |
| `apps/engine/test/automation-action-runtime.test.ts` | 4 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_automation-action-runtime.test.ts.1796516246478709234.log) |
| `apps/engine/test/plugin-startup.test.ts` | 5 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_plugin-startup.test.ts.1796516311701502638.log) |
| `plugins/tasks/test/persistence-http.test.ts` | 69 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_persistence-http.test.ts.1796516173371164453.log) |
| `apps/engine/test/external-plugins.test.ts` | 29 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_external-plugins.test.ts.1796516062989882211.log) |
| `packages/kernel/test/automation-action-manifest.test.ts` | 10 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_automation-action-manifest.test.ts.1796516210208210622.log) |
| `packages/kernel/test/dispatcher.test.ts` | 29 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_dispatcher.test.ts.1796515964200587848.log) |
| `plugins/automations/test/plan-journal-recovery.test.ts` | 22 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_plan-journal-recovery.test.ts.1796516296271805421.log) |
| `plugins/automations/test/registry-plan-store.test.ts` | 5 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_registry-plan-store.test.ts.1796516303694553804.log) |
| `plugins/automations/test/plan-policy.test.ts` | 17 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_plan-policy.test.ts.1796515974422504048.log) |
| `plugins/automations/test/service.test.ts` | 48 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_service.test.ts.1796515957823281055.log) |
| `plugins/automations/test/rule-operations.test.ts` | 12 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_rule-operations.test.ts.1796515945584764268.log) |

`git diff --check` 和有限状态检查脚本语法检查通过。T3 的扫描断点夹具已改接 `TaskAutomationRuns`，正式 TLC／有限状态运行交 Lead。

## 后续边界与未运行验证

- 05 接 Mail 与 Notes，06 接 SSH、Tasks/Homecli 观察、版本与其他周期领域。本票装配只授予四类 Tasks 动作以及已授权外部动作执行权。07 继续移除其余旧调度核心。08 更新目录、发生和 Tasks 来源投影，当前 Tasks 详情页保留给该票。现用的新 list/history 输入包含分页 limit，结果分别返回 plans/occurrences。
- 补写了 [automation-tasks-chain.spec.ts](../../../../../../tests/e2e/workflows/automation-tasks-chain.spec.ts)，包含「完成的 To Do 不提醒」「模板两次发生各建一单，重传沿原任务」「跟进从原受理回读」。后两项使用受控 Codex。Lead 负责真实应用 E2E、公开监听注销与 Web Key 重登联验，并更新依赖旧计划投影的工作台验收场景。
- 本轮未运行 E2E、打包、构建、类型检查、全量套件或正式领域形式化检查。工作区没有本轮新增的 worktree、worker 或自建提交。
