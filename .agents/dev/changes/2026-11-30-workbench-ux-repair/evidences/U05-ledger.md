# U05 账本按 HomiBook 页面结构重排验收

**未验证。** 本轮只交付文档。实施后按票中的验收项记录候选版本、环境、操作、实测结果与未覆盖范围。[实施票](../tasks/U05-ledger.md)

## 实施记录

- 账本九页、布局回归和来源台账已提交，待 Lead 验收。task04 的类型与账户多选补完见本节末尾。
- `00e7cb2504b37ec90a51a30ca37c9dff5c6f1bdc` 统一九页页头、账本切换和页面主操作。总览及报表呈现三张等宽数字金额卡、图表卡与卡内空态。空库仍可走快照恢复。流水及报表用共享区间日期和弹层快捷项，工具栏提供平账开关。
- 流水、账户、预算、固定收支及贷款使用共享数据表。流水和预算使用表头全选及批量工具栏。记一笔可从总览原地打开共享双栏表单，沿用编辑、转账和凭证的能力。计划操作、来源跳转、贷款历史补记、财务笔记、导入导出及快照使用原能力。
- `c812a1a18821287ed5be940fa6217f31aaad098e` 登记 HomiBook 固定来源。按 Huhu 的组件、业务模型与确认原型适配页面结构。[来源台账](../../../../../docs/upstream/ledger.md#账本工作台九页u05)
- `6811b9292b15e62d38160fbc5f9c22a1b3b18f23` 按 Lead 授权合入 `main@ae25366e`，台账保留 U07 与 #18 M4 条目。

### 本机已运行

- 持验证锁运行 `volta run --node 24.22.1 pnpm exec vitest run plugins/ledger/test/report-charts.test.ts`，3 项通过。
- 持验证锁运行 `volta run --node 24.22.1 pnpm --filter @huhu/plugin-ledger run typecheck`，最终 0 错误。初次检查发现预算维度数组误用了 Set API，已恢复数组查找并重跑。原始日志见主检出 `temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/` 的 `report-charts.log`、`typecheck.log`、`typecheck-final.log`。
- `git diff --check` 和 `ledger.spec.ts` 的 TypeScript 语法解析通过。

### 待 Lead 验收

使用 [ledger.spec.ts](../../../../../tests/e2e/workflows/ledger.spec.ts) 串行实测。优先运行以下用例。

- 「U05 账本九页共用页头，建立空账后按页面显示空态」。
- 「U05 记账后总览、流水、日历和报表对应业务日，筛选无结果保留卡片与表头」。
- 「L5 同一业务午夜在日历和报表可下钻，离线节假日与卡片可以调整」及「L5 桌面图表随主题重绘，画布与键盘下钻得到同一组流水」「L5 独立 Web图表随主题重绘，画布与键盘下钻得到同一组流水」。
- 「L4 跨账户平账保持资金余额，撤销后恢复统计并可预览合并重复流水」增加开关的范围断言，保留余额、撤销和汇总断言。
- 「L6 预算页依同一筛选分页、批量编辑并显示逐月复制冲突」改用对应数据行内的共享选择列，保留两条预算选择与保存金额断言。「L7 账本启用和中心暂停操作同一个固定收支计划，预览未来期次无记账副作用」「AW4 AU16 账本与中心双向改期同一计划且删除后插件重开不复活」保留 planId、焦点、日期、期次和副作用断言，进入数据行后操作。
- 「L8 独立 Web 预览和确认所选贷款期次并打开原流水」进入贷款分段后按贷款名定位数据行。「L11 总览三张卡片定位本月预算、固定收支和贷款补记并反映新流水」沿用总览入口和焦点断言，贷款列表定位到数据行。「L10 财务笔记可关联、打开和修复，Notes 停用时仍可记账和预览复盘」先进入预算行再打开财务笔记。
- 同一 spec 的其余 L1–L11 回归，含转账后余额 95/125、凭证、CSV、备份恢复与 Vault 隔离。

### task03 未验证项与交接

- Linux E2E、逐页状态截图对照及 125% 窗口几何待 Lead 实测。Windows/macOS、真实 SSH 主机与密钥、真实远程 HC machine、release 打包未验证（用户自测）。
- task03 交回时，流水的类型和账户筛选受 UI 写入范围限制。Lead 在 task04 授权扩展账本筛选契约和 Engine。预算的年份与月份属于 `YYYY-MM` 期间维度，业务日字段统一走 DateFields。


### 类型和账户多选补完（task04）

- 实施完成，待 Lead 验收。提交 `45fb245563ea123bfbd55d2ccc0d2f5377665576`。
- 类型与账户选项使用带标签的复选框，勾选后立即刷新。已选标签可独立移除，弹层关闭或移除标签后焦点回到筛选按钮。继续应用日期、搜索和其他筛选时沿用两组已选项。
- `RecordFilters` 直接切为可选非空数组 `types`、`accountIds`，省略该字段即查询全部。组内匹配任一选项，两组取交集。转账可匹配任一端账户，命中两端仍只返回一笔。币种和金额匹配所选账户端，明确指定转入账户时沿用该端金额判断。分页、全结果汇总、去重与平账候选、CSV 导出共享同一查询。报表下钻和 CLI/MCP 输入模式使用新字段。[HomiBook 固定源与 Huhu 落点](../../../../../docs/upstream/ledger.md#账本工作台九页u05)
- 红测 `volta run --node 24.22.1 pnpm exec vitest run plugins/ledger/test/entries-engine.test.ts -t "multi-value filters"`，旧 Engine 对两个新字段返回 `INVALID_INPUT`。变更后持锁逐文件运行 `volta run --node 24.22.1 pnpm exec vitest run <文件>`。`plugins/ledger/test/entries-engine.test.ts` 6 项通过，`reports-engine.test.ts` 3 项通过，`import-engine.test.ts` 3 项通过，`reconciliation-engine.test.ts` 4 项通过。新夹具核对两页结果、转账去重、跨币种匹配、超过安全整数的精确汇总和 CSV，以及旧单值字段被拒绝。
- 持锁运行 `volta run --node 24.22.1 pnpm --filter @huhu/plugin-ledger run typecheck`，0 错误。E2E 两份 spec 语法解析及 `git diff --check` 通过。原始日志在主检出 `temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/` 的 `multiselect-*.log`。
- Lead 串行运行「U05 桌面与 Web 组合类型和账户多选，CSV 沿用当前筛选」及 L5 下钻、L3 导入导出回归。[ledger.spec.ts](../../../../../tests/e2e/workflows/ledger.spec.ts)
- Lead 串行运行「L11 同一 MCP 目录保留外部工具，账本按授权开放、撤权与停用」，检查工具发现返回数组 schema 并对照 Desktop、CLI 与 MCP 查询结果。[mcp-aggregation.spec.ts](../../../../../tests/e2e/workflows/mcp-aggregation.spec.ts)
- Linux E2E 与原型同状态截图待 Lead 验证。Windows/macOS、真实 SSH、密钥、真实远程 HC machine、release 打包未验证（用户自测）。

### task08 第四批集成复验修复

实施完成，待 Lead 验收。变更提交 `208584ef19474b72dc8531c6e11f292465c3c185`。原失败使用 `main@283f71b9`，修复基线为 `7eff73d3`。

继续使用 PageLayout、现行日期区间组件和 HomiBook 账本结构复用记录。 [上游台账](../../../../../docs/upstream/ledger.md)

以下为诊断结果和 Lead 复跑的用例。

- `tests/e2e/workflows/ledger.spec.ts` 原 L411 · **L5 独立 Web图表随主题重绘，画布与键盘下钻得到同一组流水**。产品。报表筛选的嵌套工具栏增加内边距，窄宽下日期范围与币种仍受内在宽度约束。按共享工具栏的可换行、可收缩布局调整，保留页面与账本区域两级无溢出检查。 [原失败 e2e-4-6](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-6.log)
- `tests/e2e/workflows/ledger.spec.ts` 原 L705 · **AW4 AU16 账本与中心双向改期同一计划且删除后插件重开不复活**。产品。Trace 中账本行内改期的保存按钮已经渲染，但点击命中根页面。共享表格在行操作含打开的模态对话框期间保持指针可达。用例将鼠标移出原行后保存，再验证计划身份、周期、删除及重开。 [原失败 e2e-4-6](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-6.log)
- `tests/e2e/workflows/ledger.spec.ts` 原 L1105 · **L10 财务笔记可关联、打开和修复，Notes 停用时仍可记账和预览复盘**。产品。已打开的预算财务笔记弹窗位于共用表格行操作中，点击关联按钮超时。使用同一共享修复，在原行以外点击关联，保留修复、删除关联、停用 Notes 后记账和期间复盘断言。 [原失败 e2e-4-6](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-6.log)
- `tests/e2e/workflows/ledger.spec.ts` 原 L1344 · **U05 账本九页共用页头，建立空账后按页面显示空态**。产品。建账后的页头几何断言失败。账本切换和新建按钮使用同一个控件高度，网格第一列可缩，右侧主操作留在页头末端。沿用同高、同线及九页空态断言。 [原失败 e2e-4-6](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-6.log)
- `tests/e2e/workflows/ledger.spec.ts` 原 L1422 · **U05 记账后总览、流水、日历和报表对应业务日，筛选无结果保留卡片与表头**。用例。账户表的操作单元格也含账户名，改用精确名称定位数据单元格，保留同一屏记账和业务日各视图核对。 [原失败 e2e-4-6](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-6.log)
- `tests/e2e/workflows/ledger.spec.ts` 原 L1506 · **U05 桌面与 Web 组合类型和账户多选，CSV 沿用当前筛选**。用例。Web 步骤使用未定义的变量，改用当前 Web 账本检查筛选汇总，CSV 和桌面/Web 对照断言保留。 [原失败 e2e-4-6](/home/wta/projects/huhu/temp/dev/2026-11-30-program-workbench-wave/lead/e2e-4-6.log)

逐项使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀执行下列命令。

- `pnpm exec vitest run packages/ui/test/shared-layout.test.tsx` · 4 项通过 · [task08-ui.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-ui.log)
- `pnpm exec vitest run plugins/ledger/test/report-charts.test.ts` · 3 项通过 · [task08-ledger-charts.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-ledger-charts.log)
- `pnpm exec vitest run plugins/ledger/test/recurring-engine.test.ts` · 2 项通过 · [task08-ledger-recurring.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-ledger-recurring.log)
- `pnpm exec vitest run plugins/ledger/test/references-engine.test.ts` · 2 项通过 · [task08-ledger-notes.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-ledger-notes.log)
- `pnpm --filter @huhu/ui run typecheck` · 0 错误 · [task08-type-ui.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-type-ui.log)
- `pnpm --filter @huhu/plugin-ledger run typecheck` · 0 错误 · [task08-type-ledger.log](/home/wta/projects/huhu/temp/dev/2026-11-30-workbench-ux-repair/U05-ledger/task08-type-ledger.log)

Linux Playwright 与实际界面截图待 Lead 验收。Windows/macOS、真实 SSH 主机和密钥、真实远程机器及 release 打包未验证（用户自测）。
