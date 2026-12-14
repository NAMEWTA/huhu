# 06 将其余生产消费者逐项接入统一调度

父项为 [Huhu #24 · 重构 Automations 通用定时插件](../source/issue-24.md)。[全部消费者](../spec.md#全部消费者) · [D03 分类与例外](../decisions.md#d03-现役消费者分类定案) · [D02 旧读取器](../decisions.md#d02-单一调度核心与存储收敛)

**直接依赖**　[04](04-tasks-chain.md) 的生产交接点、Tasks/通知受理端口和规范化主体。终端接线另需 [#28 01](../../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/tasks/01-contracts-kernel-and-homecli-unified-hc-engine.md) 交付 `homecliTerminal`。按父批次 C01，本票吸收 #28 02 的后端与配套单测，同一写者把 `automations.terminal.run` 迁入 PlanService 并接 `homecliTerminal.launch`，同步清理 `approved-linux-shell.ts`、旧释放逻辑及 L6–L8。#28 02 复用相同提交和用例核验其终端条款。其他来源按各自依赖推进。

**交付**　下列业务各自产生可按真实对象查询的计划与发生。每种动作同批通过宿主登记、停旧写与旧领取、保留领域回执。模拟计划可用作单文件定向检查。最终用真实模块联验。D03 已确认 SSH 每面板一条内置计划、专注为用户计划。

| 业务路径与管理类型 | 迁入和验收动作 |
| --- | --- |
| Versioning 内置 pull/push | 每 Vault × 模式各确保一条，`versioning.sync.run` 固定仓库和模式，30–3600 秒、按秒调整，宽限内只补最近一次。检查改频率、无远端原因及 Git 结果。显式创建的同类计划归 user。删除 L10 的 `legacy(config)` 和 index 调用。 |
| Notes 内置阶段、内置 Wiki、用户新建 | `notes.knowledge.run` 每阶段确保，沿用基线每 3600 秒、初始暂停，升级保留用户覆盖与暂停，执行沿用原模型资格和串行队列。`notes.wiki.compile` 每 Vault 一条内置，动作/范围固定，允许暂停或手动。用户主动新建同类动作保留独立身份。手动 `wiki.compile` 复用原模型/collection 核验和新 `runNow` 回执。 |
| Ledger 用户固定收支 | `ledger.recurring.generate` 保留账本条目的日历归属、业务日期与月末锚定。中心通过条目跳转改日历。有限窗口按业务日幂等生成，对照 periodId/recordId，暂停区间不入账。保留 `legacyOffsetRecordIds` 冲销业务。 |
| SSH 转发恢复、监控采样 | 前者是用户计划，规则固定、间隔 30–3600 秒。后者每面板一条内置计划，仅 `PANEL_INTERVALS`。检查对象建立/删除、暂停与来源不可连接。移除 `monitors.ts` 内 UI 租约驱动的采样自排队，租约仅按当前槽 `wake`，与计划 tick 同槽只采一次，租约到期停止唤醒。两者均跳过错过槽。 |
| homecli 会话/机器与 Tasks 活动观察 | 分别登记 `homecli.observe.status` 与 `tasks.observe.activity` 用户动作。间隔比较上次状态，保留变化/无变化、领域关联与通知。移除旧 `observe` 触发、存储和执行权。homecli 执行回执仍归原域。 |
| Automations 通用提醒/Inbox 模板、固定提示词、获准终端 | 三类用户动作。提醒支持通知、建任务、两者并分别追踪效果。固定提示词保留原工作台边界与宽限合并，终端保留固定目标批准，改命令须重新批准，错过跳过。执行时解析已批准环境，通过 `homecliTerminal` 直接启动相应 HC 会话。结果未知时查原 requestId 与启动回执。删除 L6–L8 中的 Engine/schema 旧环境识别/替换分支，08 同批移除旧 UI。 |
| 工作台专注倒计时 | 以 `kernel/focus-session` 为可信来源、`automations.focus.settle` 执行。用户启动产生用户计划，每 Vault 至多一条活动实例，中心和首页同 planId/revision，过期由 `FocusDeadlinePort` 结算。 |

**写入边界**　负责上述插件的 Engine/领域适配、旧 Automations 观察/通用动作移接和后端定向测试。与 05 并行时只撤销自己的 provider 和执行入口。涉及同一份引擎装配文件的合入由 Lead 串行纳入所属消费者提交。07 负责删无人使用的公共旧核心，08 负责 UI。领域深链接保持真实结果 ID。特别核对 `plugins/notes/src/engine/wiki/capabilities.ts:89–95` 的 `importSource("notes")` 和 `PERIODIC_PLANS_SERVICE` 读取一起退出，激活时 `ensureBuiltin`，用户手动调用生成独立发生。[Wiki 入口](../../../../../../../../plugins/notes/src/engine/wiki/capabilities.ts) · [阶段注册](../../../../../../../../plugins/notes/src/engine/knowledge/jobs.ts) · [SSH 采样](../../../../../../../../plugins/ssh/src/engine/monitors.ts) · [固定收支](../../../../../../../../plugins/ledger/src/engine/recurring.ts) · [专注端口](https://github.com/NAMEWTA/huhu/blob/c38e8c9443a3d79f3da9ec7da5ef9b243beccef8/plugins/automations/src/engine/focus-deadline.ts)

## 验收

- [ ] 对表中每一项按实际创建路径读管理类型、固定/开放字段、owner、策略、来源对象。对照一个真实效果或“无变化/已跳过”的理由。对象退休/插件停用后无新领取，既有历史可读。
- [ ] 两个面板/两次唤醒与同槽 tick、短月账本、Notes 模型不可用和 Wiki 手动确认丢失各有定向用例。Wiki 历史指向原运行。SSH 没有第二个采样循环。
- [ ] 固定提示词或终端通过未获准入口不能执行。重试提醒的一个失败效果不重复已完成的另一个。专注开始/截止/暂停保留同一计划身份。
- [ ] L4 Notes 调用点、L6/L7/L8 后端、L10 已清，生产剩余 UI 旧分支交 08 清除。已替换来源无双执行。逐项列出实际检查和待 Lead 验证的模块。

**验证入口**　基线单文件示例 `pnpm exec vitest run plugins/versioning/test/periodic-sync.engine.test.ts`、`pnpm exec vitest run plugins/notes/test/knowledge-wiki.engine.test.ts`、`pnpm exec vitest run plugins/ledger/test/recurring-engine.test.ts`、`pnpm exec vitest run plugins/ssh/test/monitor.engine.test.ts`。按所改项增补定向文件，每次只运行一个。编写拟新增 `tests/e2e/workflows/automation-consumers.spec.ts`，分组“同步与知识运行”“固定收支与 SSH 唤醒”“观察、提醒、获准运行与专注”。交给 Lead 在整合候选运行。
