# #24 / 01 派发回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cy`
- task — `task01.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/task01.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report01.md`
- 业务验收报告 — [01-contracts-policy-engine.md](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/evidences/01-contracts-policy-engine.md)，由 Lead 维护
- 执行结果 — `done`，待 Lead 验收

## 成果与运行指针

代码在 `/home/wta/projects/huhu` 主检出。派发起点 `1a02b18e`，最终运行时 HEAD 为 `8edc33d4`，含 #25 共享插件诊断。改动交由 Lead 提交。

| 改动路径 | 交付 |
| --- | --- |
| `packages/contracts/src/automation-plan.ts`、`packages/contracts/src/automation-plan-identity.ts` | 通过现有包入口导出，复用计划 ID、来源引用与执行归属。旧生产入口按 D14 由 07 清除。 |
| `packages/contracts/src/automation-plan-fields.ts`、`packages/contracts/src/automation-plan-definition.ts` | 四种新排期、字段和选择器、动作与内置定义、动作目录、执行与补跑策略。 |
| `packages/contracts/src/automation-plan-model.ts` | 计划、发生、效果、生命周期和字段更新输入、分页及安全投影。来源诊断直接复用 #25 的 `PluginDiagnosticReasonCodeSchema`。 |
| `plugins/automations/src/engine/policy.ts`、`plugins/automations/src/engine/policy-fields.ts` | 共用字段策略、写入验证和登记校验。按需激活省略未运行告警。未确认清理仅返回通用来源受阻。 |
| `packages/contracts/test/automation-plan.test.ts`、`plugins/automations/test/plan-policy.test.ts` | 定向验收及虚拟动作样本。 |

定向验证均从仓根经指定的串行入口运行，满足资源门槛。

| 命令 | 结果与原件 |
| --- | --- |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/contracts/test/automation-plan.test.ts` | 6 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_contracts_test_automation-plan.test.ts.1796474057550592145.log) |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one plugins/automations/test/plan-policy.test.ts` | 15 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_plan-policy.test.ts.1796474070781532923.log) |

同一 Tasks 来源的内置扫描可选择 15/30/60 分钟且无删除许可，用户提醒可改时刻及删除。频率与非法 owner、未知嵌套键或外 Vault 对象混写时无写集。覆盖六类字段错误、重叠路径、只读 Vault、外部及 Web 入口限制。重置采用当前默认值并保留暂停意图。第三种虚拟动作以文本、枚举和对象引用声明通过目录、预览与创建校验。

## 阻碍与接续

无阻碍。02 从 `@huhu/contracts` 消费 `ActionDefinitionSchema`、`BuiltinPlanDefinitionSchema`、`PlanSchema` 和各输入及投影 schema，从 `plugins/automations/src/engine/policy.ts` 接 `computePolicy`、`validatePlanDraft`、`validatePlanUpdate`、`validatePlanOperation`、`validatePlanRestoreDefaults`、登记校验与 `planSourceAvailability`。创建先用 `PlanCreateInputSchema` 获取并拆出 `intentId`，再用 `validatePlanDraft` 检查草稿。对象选择器需由 02 提供查验真实 Vault 与授权的回调。更新校验成功返回候选写集、有效配置和内置覆盖。02 负责在同一事务查重成功意图、复核主体及修订、保存和回读。来源页与工作台读 `ActionDescriptorSchema` 和 `PlanDetailSchema`，持久计划 DTO 供引擎内部使用。03 消费 `PlanScheduleSchema`、`OccurrenceSchema`、`EffectSchema` 和回执核对三态。04 接真实认证与规范化主体。

未运行类型检查、Lint、全量单测、构建、打包、E2E 或视觉验收。本票没有需要单独运行的 E2E。跨入口事务由 02 验，真实时钟与核对由 03 验，整合 E2E 由 09 与 Lead 验。

## Lead 验收

Lead 在 #21 已合入样本与 04 的消费契约中发现插件主体不能直接传给本票 schema，重新派发到 task02.md 修正。
