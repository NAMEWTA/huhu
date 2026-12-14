# U05 账本按 HomiBook 页面结构重排

账本 9 个页面统一页头、工具栏、汇总卡、图表卡和数据表，录入改为表单对话框，去掉裸 HTML 拼装。

- **规格范围**　规格 §5，审计 L1、L2。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　[U01](U01-shared-layout.md) 的共享表单/列表及 [U02](U02-date-time.md) 的日期组件。本页原型已确认。
- **实施范围**　`plugins/ledger/src/ui` 全部页面与 `ledger.css`；业务能力和数据不变。按台账惯例记录 HomiBook 复制范围。

当前实现与参考：[账本入口](../../../../../../../../plugins/ledger/src/ui/index.tsx#L149) · [报表](../../../../../../../../plugins/ledger/src/ui/Reports.tsx#L128) · [HomiBook MainLayout](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/layouts/MainLayout.tsx)。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#工作台界面)

## 验收

- [ ] 空账本、有数据、筛选无结果三种状态逐页与原型和 HomiBook 同状态截图对照，内容区不顶格，控件同高同基线。
- [x] 图表无数据时卡片内显示空态；汇总金额等宽右对齐；所有日期输入为 U02 组件。
- [x] 既有账本单测与 E2E 不因界面改动而改变业务断言。

## 验证入口

实施者逐文件运行受影响的定向单测，现有入口为[报表图表](../../../../../../../../plugins/ledger/test/report-charts.test.ts)。Lead 串行运行[L5 日历和报表](../../../../../../../../tests/e2e/workflows/ledger.spec.ts)。补九页空态、有数据和筛选无结果的界面断言。

[本票验收报告](../evidences/U05-ledger.md)
