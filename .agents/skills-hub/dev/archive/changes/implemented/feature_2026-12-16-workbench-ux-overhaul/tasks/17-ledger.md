# 17 账本筛选、期次与报表数据可读

**已确认，待实施。** 账本在筛选、备份和图表中保留完整业务含义与键盘访问。

- 对照[规格 V](../spec.md#v)及[决定 D09、D13](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 直接依赖[01](01-surface.md) 交付的统一字阶、披露与日期约束。先按前票验收入口复核实际产物。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S16 字阶与变更](../prototype/index.html#S16)。S16 仅供字阶与密度对照，本模块未单独模拟，按审计逐项回到真实模块验收。
- 见[设计 `01、05`](../design.md)与[terminal.js](../prototype/js/terminal.js)、[shell.css](../prototype/css/shell.css) 的 rightPanel。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 plugins/ledger/src/ui/{Backups,Records,Recurring,ReportCharts,Reports}.tsx。 [审计](../audit.md)记录了当前差距和调用方。

筛选浮层显示已选数；来源时区用属性行，期次和每张图表的原始数据表用统一按钮。保留读屏名称、评分依据和金额对齐。

按审计表的分类负责 `Backups.tsx:265`、`Records.tsx:480`、`Recurring.tsx:210`、`ReportCharts.tsx:53`、`ReportCharts.tsx:105`、`ReportCharts.tsx:163`、`ReportCharts.tsx:220`、`ReportCharts.tsx:256`、`ReportCharts.tsx:294`、`Reports.tsx:225`。行号取自基线，合入前按符号复核。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/ledger.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 设筛选后退出重进，结果与条件一致。六个图表数据表和每日收支表可用键盘读取，明暗切换不丢状态。
- [ ] 切区不移动记账日，来源时区仍可辨。空账、负值和长金额不截断，折叠不隐藏失败期次或重算余额。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run plugins/ledger/test/report-charts.test.ts
pnpm exec vitest run plugins/ledger/test/reports-engine.test.ts
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/ledger-ux10.spec.ts -g '报表展开对应数据并保留记账日'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
