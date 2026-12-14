# P02 工作台单一全局时区

用户只在工作台设置时区，所有时间表单、未来调度和所有既有账本的自然日归集都即时使用该值。

- **规格范围**　§4 R3，图 3、9，D04、D09、Q01 最终答复。按绝对时刻、壁钟日程和纯日期分别处理，两个外部导入入口单列。[R3 与切换算例](../spec.md#r3) · [决定](../decisions.md)
- **直接依赖**　须取得 [P00](P00-prototype-confirmation.md) 的用户确认版本，包含切区、跨日、表单及导入例外画面。[时区原型](../prototype/index.html#timezone) · [版本记录](../prototype-review.md)
- **独占实施范围**　`settings.get/update` 有效值通知、Boot 注入、日期摘要与所有时间消费者的读写链、契约、定向测试与相关 E2E。与其他票共用 CSS/测试文件时遵守[写入归属](../plan.md#ownership)。

| 层 | 需一起切换的入口 |
| --- | --- |
| 设置与 UI | 在设置保存成功后驱动同 Vault 的其他页面和 Engine。删 `ScheduleSummary` / `ScheduledInstantField.onTimeZoneChange`、`.hu-schedule-zone` 与所有相关调用、样式。处理 TaskReminderPlans/TaskFollowUp、TaskReminderEditor、CronScheduleFields、RuleDraftDialog、RuleEditor、PlanScheduleControls。显式传 zone 给提醒列表格式化。[设置页](../../../../../../../../packages/workbench/src/settings/SettingsModule.tsx) · [设置持久化](../../../../../../../../packages/kernel/src/capabilities/system.ts#L619) · [摘要](../../../../../../../../packages/ui/src/components/ScheduleSummary.tsx) · [任务提醒](../../../../../../../../plugins/tasks/src/ui/TaskReminderPlans.tsx) · [计划表单](../../../../../../../../plugins/automations/src/ui/PlanScheduleControls.tsx) |
| Engine 与自动化 | Boot 的动态 getter 供 Ledger 与 Automations 实际运行、预览及任务扫描使用。清除规则/计划独立 zone 的可写语义，联动调度重建、漏跑与已受理发生项。全仓对应的 RPC、来源计划、夹具、样例与测试同批更新。[boot.ts](../../../../../../../../apps/engine/src/boot.ts#L355) · [规则契约](../../../../../../../../plugins/automations/src/engine/rule-schemas.ts) · [计划契约](../../../../../../../../packages/contracts/src/automation-plan.ts) · [规则服务](../../../../../../../../plugins/automations/src/engine/service.ts) · [调度装配](../../../../../../../../plugins/automations/src/engine/index.ts#L503) · [周期计划](../../../../../../../../plugins/automations/src/engine/periodic-plans.ts) |
| 账本 | 去掉新建/设置的「业务时区」、四个硬编码选择及账本级持久字段。覆盖 store、records、accounts、reports、budgets、loans、recurring、reconciliation-matches、csv-export、imports、backup 全部日界消费者与查询缓存。保留导入时独立的来源解释参数。[建账与设置](../../../../../../../../plugins/ledger/src/ui/index.tsx) · [账本契约](../../../../../../../../packages/contracts/src/ledger.ts) · [建账输入](../../../../../../../../plugins/ledger/src/shared/books.ts) · [Store](../../../../../../../../plugins/ledger/src/engine/store.ts) · [账单导入](../../../../../../../../plugins/ledger/src/ui/ImportWizard.tsx) · [HomiBook](../../../../../../../../plugins/ledger/src/ui/Backups.tsx) |

## 验收清单

- [ ] 从任务、跟进、收件箱提醒、自动化规则/计划新建与编辑，到建账和账本设置，只有设置页可改业务时区。引擎直调也无法以规则区或账本区覆盖全局。检查失效字段、旧 RPC 参数、样式、四时区数组及旧断言均已清除。
- [ ] 已打开的表单遇到设置请求失败时显示重试、保留草稿、不能按浏览器本地时区提交。恢复后，新区同步显示已确定的一次性 instant，存储值和纯日期不动。在纽约验证 2026-03-08 02:30 报错、11-01 01:30 的两个 UTC 选择及提醒列表显示。
- [ ] 以 R3 的 00:15 跨午夜样例切换已启用 Cron 与任务扫描，对照规则页预览、下次触发、扫描日期窗口和 Engine 实际回执。过时计时器失效。已受理/历史项保持原 ID 和时刻。验证禁用态、重复切换、重启、T 前不补、T 后宽限内只补最近一笔、宽限外不补及 interval 节拍。
- [ ] 在两本既有账本中放入 11 月 30 日 16:30Z 的流水，从 UTC 切到台北再切回。对照总览、流水、账户余额、对账、预算、报表、固定收支、贷款和导出。检查 11 月/12 月筛选与下钻、两本账重复打开及另一已打开客户端，身份、金额、UTC instant 保全，旧缓存不会覆盖新区结果。
- [ ] 第三方账单和 HomiBook 导入都默认预填全局区。无 offset 原文只由本次来源区解释，含 offset 的记录保留自身 instant。预览等于确认入库结果。验证只改来源区不改设置及账本配置。

## 验证入口

- **实施者定向单测**　仓库根执行 `pnpm exec vitest run <单个文件>`，按改动依次选择 [date-fields.test.tsx:214](../../../../../../../../packages/ui/test/date-fields.test.tsx#L214)、[scheduler.test.ts](../../../../../../../../plugins/automations/test/scheduler.test.ts)、[task-scan-occurrences.test.ts](../../../../../../../../plugins/automations/test/task-scan-occurrences.test.ts)、[reports-engine.test.ts](../../../../../../../../plugins/ledger/test/reports-engine.test.ts)、[import-engine.test.ts](../../../../../../../../plugins/ledger/test/import-engine.test.ts) 和 [HomiBook 导入](../../../../../../../../plugins/ledger/test/homibook-migration.test.ts)。替换已删除的 props/参数，用冻结时钟和动态 getter 验切换。
- **Lead E2E**　更新 [task-journey.spec.ts:659](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts#L659) 的「修改时区」及预览请求断言，运行 `pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g 'T4.1 与 T5.5' --workers=1`。更新 [ledger.spec.ts:26](../../../../../../../../tests/e2e/workflows/ledger.spec.ts#L26) 的建账 helper、[ux-matrix.spec.ts:322](../../../../../../../../tests/e2e/workflows/ux-matrix.spec.ts#L322) 及同类夹具。分别在现有 [ledger.spec.ts](../../../../../../../../tests/e2e/workflows/ledger.spec.ts) 和 [automation-forms.spec.ts](../../../../../../../../tests/e2e/workflows/automation-forms.spec.ts) 补「P02 两本账切区跨月与导入来源」「P02 设置变更重排未来计划且发生项唯一」，逐个 spec 以 `-g 'P02'` 运行。记录真实设置回执、发生项和账本查询结果。

[本票验收报告](../evidences/P02-unified-global-timezone.md)
