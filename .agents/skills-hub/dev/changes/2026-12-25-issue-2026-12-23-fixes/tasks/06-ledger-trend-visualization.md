# 06 账本总览 · 近六个月收支趋势 BI 可视化优化

无前置任务。界面对应[走查记录](../prototype-review.md)中的 S6，确认后再实现可见变化。

ReportCharts.tsx 复用类别与币别过滤。下钻后列表的总额要与选中月份和收支方向一致，空月不虚构数值。

扩展已有定向入口 `pnpm exec vitest run plugins/ledger/test/report-charts.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

- **优先级**：P1
- **所属规格**：[spec.md §S6](../spec.md#s6-账本总览--近六个月收支趋势-bi-可视化优化) · [design.md §2.5](../design.md#25-s6--账本总览--近六个月收支趋势-bi-可视化)
- **来源**：[image-19.png](../source/image-19.png)
- **交互原型依据**：[prototype/index.html](../prototype/index.html) (`#s6`)，须经 [prototype-review.md](../prototype-review.md) 用户确认后开工
- **写入边界**：
  - `plugins/ledger/src/ui/ReportCharts.tsx`
  - `plugins/ledger/src/ui/report-chart-options.ts`
  - `plugins/ledger/src/ui/OverviewActivity.tsx`
  - `plugins/ledger/src/ui/ledger.css`、`plugins/ledger/src/ui/overview.css`
  - 对应定向单测与 Playwright spec

## 实证根因

1. `ReportCharts.tsx:346` 写死 `active.length > 1` 才渲染 `<LedgerChart>`；用户仅有 `2026-12` 单月数据时图表被直接隐藏，退化为干瘪的单行汇总 + 折叠表。
2. `ledger.css:507-510` 仅对 `.ledger-chart-table td` 设 `text-align: end`，而 `thead th` 仍默认左对齐，且 `tbody th[scope="row"]` 继承了表头灰底，造成表头与数值严重错位且充满“AI 味”。

## 目标行为

1. **单月与多月均展示 BI 趋势可视化**：
   - `MonthlyTrend` 只要 `active.length >= 1` 即渲染：顶部 3 格紧凑 KPI 指标卡（近六个月总收入 / 总支出 / 期间净结余，`tabular-nums`）+ ECharts 分组圆角柱状图（含柔和水平虚线网格、清晰刻度、悬浮 Tooltip 展示精确三项金额、点击柱条下钻流水）。
   - 仅当 6 个月均无收支时展示紧凑空态提示。
   - 严守 `scripts/ui-author-policy.mjs` 绘图策略与降动效设置（`reduced` 时关闭动画）。
2. **精修 `月度趋势数据` 明细表**：
   - 补充「净结余」列；首列 `月份` 表头与单元格统一 `text-align: start`，所有金额列（收入 / 支出 / 净结余）**表头与单元格统一 `text-align: end` + `tabular-nums`**，彻底消除对齐错位。
   - 去掉 `tbody th[scope="row"]` 厚重灰底，采用细分隔线 + 柔和 hover 高亮，点击任意数值按钮下钻当月明细。

## 验收标准

- **AC6.1**：仅 `2026-12` 单月有数据（复现截图场景）与多月有数据两种场景下，均展示 KPI 摘要 + BI 趋势图，点击柱条可下钻流水。
- **AC6.2**：展开 `月度趋势数据` 表格后，所有列头与数据严格对齐、无灰底块、无 AI 味，与确认原型 `#s6` 一致；四套主题浅/深模式合规并通过 `node scripts/check-ui-authors.mjs` 与定向单测。
