# U05 账本按 HomiBook 页面结构重排

账本 9 个页面统一页头、工具栏、汇总卡、图表卡和数据表，录入改为表单对话框，去掉裸 HTML 拼装。

- **规格范围**　规格 §5，审计 L1、L2。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　U01、U02。
- **实施范围**　`plugins/ledger/src/ui` 全部页面与 `ledger.css`；业务能力和数据不变。按台账惯例记录 HomiBook 复制范围。

当前实现与参考：[账本入口](../../../../../plugins/ledger/src/ui/index.tsx#L149) · [报表](../../../../../plugins/ledger/src/ui/Reports.tsx#L128) · [HomiBook MainLayout](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/layouts/MainLayout.tsx)。

## 验收

- [ ] 空账本、有数据、筛选无结果三种状态逐页与原型和 HomiBook 同状态截图对照，内容区不顶格，控件同高同基线。
- [ ] 图表无数据时卡片内显示空态；汇总金额等宽右对齐；所有日期输入为 U02 组件。
- [ ] 既有账本单测与 E2E 不因界面改动而改变业务断言。

## 验证入口

定向单测；账本 E2E 与视觉对照由 Lead 运行。不做兼容：被替换的旧实现、样式与测试在同一提交删除。

[本票验收报告](../evidences/U05-ledger.md)
