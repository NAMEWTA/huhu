# 账本模块

适用：改 `plugins/ledger`、账本合同、导入/对账、固定收支或贷款。2026-12-02 按 main `ff0d8ec3` 核对（含 v0.0.1 P02 全局时区收口，归档见 [P02](../../archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P02-unified-global-timezone.md)）。

## 约束

- **金额是十进制整数字符串的最小单位**：`LedgerMinorUnits`（`packages/contracts/src/ledger.ts`）只接受 `0` 或无前导零的有符号整数串；精度由 `currencyScales` 登记，未登记币种直接拒绝。不要用浮点数或 `number` 存金额，界面只在显示时换算。
- **业务日统一使用工作台单一全局时区（P02）**：`LedgerBusinessDate` 是 ISO 日期；所有账本的业务日界与固定收支 `ledgerBusinessDate(scheduledAt, zone)` 统一从 Vault 全局设置 `settings.dateTime.zone` 动态读取（Engine 启动与设置刷新时同步，已彻底删除旧账本级 `timezone` 字段与新建/编辑时区输入）。唯一例外是第三方 CSV 与 HomiBook 导入保留显式「来源时区」参数，用于解析外部文件时间戳后再归入全局业务日。 [设置契约](../../../../../packages/contracts/src/settings.ts) · [导入解析](../../../../../plugins/ledger/src/engine/imports.ts)
- **固定收支每期唯一**：期次 ID 为 `<ruleId>:<业务日>`（`plugins/ledger/src/engine/recurring.ts`），已完成期次不重记；补齐时覆盖启用区间内每个漏期。
- **贷款历史先预览再确认**：`previewLoan` 产生带 `previewId` 的预览，确认时只写选中的期次（`plugins/ledger/src/engine/loans.ts`），不自动补记。
- **调度走统一计划**：账本只保存期次与金额事实，触发由自动化的统一计划承担（见[任务与自动化](tasks-and-automations.md)），插件内不能自建周期定时器（lint 门禁 `huhu-scheduling/no-private-periodic-timer`）。

## 日常记账

[总览](../../../../../plugins/ledger/src/ui/Overview.tsx) 按账本偏好排列金额、账户和最近流水。当前余额含已归档账户，各币种单独合计。所选期间只影响收支、流水和分析。总览与账户管理共用[账户表单](../../../../../plugins/ledger/src/ui/AccountEditor.tsx)，建账也复用类型选择。单个活动账户的流水页新建时选中该账户。全局快捷记账按账本可用账户处理。分类与稀疏趋势沿用相同的明细查询，多月趋势才在总览挂载图表。

## 流水、期次与报表

账本界面的 10 处原生 `<details>` 已移除。[流水](../../../../../plugins/ledger/src/ui/Records.tsx) 的「更多筛选」使用 `AnchoredPopover`，入口显示筛选数量。普通流水筛选只在当前账本页面会话内保留，与总览和账户下钻条件分开。

[固定收支](../../../../../plugins/ledger/src/ui/Recurring.tsx) 的「期次与回执」、[每日收支](../../../../../plugins/ledger/src/ui/Reports.tsx)及[报表图表](../../../../../plugins/ledger/src/ui/ReportCharts.tsx)的数据表和评分依据共 8 处使用 `Disclosure`。标题显示条数，失败期次与重试入口保持可见，展开后可用键盘访问数据表。

[账本包导入](../../../../../plugins/ledger/src/ui/Backups.tsx)把「导入数据来源时区」作为独立表单行，旁边说明用途，可选择「跟随全局」。该字段用于解释 HomiBook 未标时区的时间。[CSV 导入](../../../../../plugins/ledger/src/ui/ImportWizard.tsx)对带偏移的时间保留原时刻，对无偏移的时间按来源时区解析，仅给日期时取来源日零时。两者都按资料库时区计算最终业务日。已确定的 `LedgerBusinessDate` 保持纯日期。

## 来源

页面结构、行为与边界样例复用 HomiBook v1.2.4 `5d3d7171`（MIT），Huhu 合同独立实现；图表配置与评分分段同样取自该提交。台账与许可见 `docs/upstream/ledger.md`。导入与迁移回归在 `plugins/ledger/test/homibook-migration.test.ts`。

## 历史验证覆盖

Linux 桌面上手工记账、全局时区联动与来源时区导入、对账、预算、贷款、备份恢复与报表有单测、E2E 及 18 格布局矩阵与 `pi` 视觉终审。真实银行账单格式与 HomiBook 实机迁移未验证。
