# UI04 · 邮件分栏与账本的图表、表格共用外观

邮件可调整联系人栏并切换详情，账本切主题保留报表选中项、序列与钻取。页面周边操作呈现同一套控件。

[规格 AC1、AC2、AC3、AC4、AC5](../spec.md#实际验收) · 已签版本 `aceeaddf9a42` [P2](../prototype-review.md#p2) · [P3](../prototype-review.md#p3) · [七项统一编排](../../process_2026-12-05-program-issues-21-24-25/program.md)

## 接手与写入边界

UI01、UI02；#24 08 已交付真实邮件计划设置与发信流程。

与 UX10 共用两模块唯一写者。邮件保存栏宽并控制列表状态，共享分隔条持有命中区、焦点、按键和指针操作。账本的具名 ECharts 适配注明文件、节点、语义输入、订阅清理与减少动效；相邻图例控件、菜单和通知使用公共部件。Mail/Ledger 唯一写者移除两处局部 Toaster；宿主根由 UX04/UI07 写者挂载 UX03 的共享反馈组件。合入同一批次后验证一次业务事件只显示一条通知。

关联票据（含合做或交接） [UI01](./01-public-controls-and-author-contract.md) · [UI02](./02-menus-feedback-and-focus.md) · [#24 08](../../feature_2026-12-05-issue-24-automations-refactor/tasks/08-workbench-ui-and-source-views.md) · [UX 10](../../feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/10-mail-and-ledger-ux-motion.md)。

当前代码入口 [MailModule.tsx](../../../../../../../../plugins/mail/src/ui/MailModule.tsx) · [MailPaneSeparator.tsx](../../../../../../../../plugins/mail/src/ui/MailPaneSeparator.tsx) · [useMailPaneWidths.ts](../../../../../../../../plugins/mail/src/ui/useMailPaneWidths.ts) · [MailSyncSettings.tsx](../../../../../../../../plugins/mail/src/ui/MailSyncSettings.tsx) · [LedgerChart.tsx](../../../../../../../../plugins/ledger/src/ui/LedgerChart.tsx) · [ReportCharts.tsx](../../../../../../../../plugins/ledger/src/ui/ReportCharts.tsx)。

## 通过条件

- [ ] 拖动/键盘调整到边界、切联系人、再打开时尊重实际保存规则；窄屏返回原联系人。同步和定时草稿从现行计划入口工作。
- [ ] 明暗切换后图、图例和可读表格取同数据，当前筛选/选择保留；切换模块可卸载订阅。普通工具栏自行着色的反例被 UI08 捕获。

实施者完善受影响用例并只运行定向单测。浏览器、全仓检查及共享验收由 Lead 串行执行。已有验证入口 [report-charts.test.ts](../../../../../../../../plugins/ledger/test/report-charts.test.ts) · [mail.spec.ts](../../../../../../../../tests/e2e/workflows/mail.spec.ts) · [ledger.spec.ts](../../../../../../../../tests/e2e/workflows/ledger.spec.ts)。
