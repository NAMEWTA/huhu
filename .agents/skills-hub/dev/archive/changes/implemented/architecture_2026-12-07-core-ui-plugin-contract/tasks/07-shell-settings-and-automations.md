# UI07 · 桌面与浏览器挂载同一套壳层、设置与自动化控件

在两种宿主打开设置、首页卡片与自动化计划，切换插件后所有贡献正确撤下或恢复，主题与唯一反馈随宿主工作。

[规格 AC1、AC2、AC4、AC5](../spec.md#实际验收) · 已签版本 `aceeaddf9a42` [P1](../prototype-review.md#p1) · [P2](../prototype-review.md#p2) · [七项统一编排](../../process_2026-12-05-program-issues-21-24-25/program.md)

## 接手与写入边界

UI01、UI02；#21 09 的装配与深链、#24 08 的自动化来源视图、#25 06 的插件中心界面。

与 UX04/05/09 共用对应文件写者。沿用 ContributionRegistry、宿主桥与外观控制器；桌面调用现有 preload，浏览器独立启动。接手 UI01 的 AppearancePage，将残留的业务祖先 CSS 在所属模块处收口。使用 UX03 交来的反馈组件在宿主根挂载，各模块移除各自的局部实例；UI04 的 Mail/Ledger 改动随同一候选在 UI09 合验通知数量。同一文件修改版本交给相关 UX 票引用。

关联票据（含合做或交接） [UI01](./01-public-controls-and-author-contract.md) · [UI02](./02-menus-feedback-and-focus.md) · [#21 09](../../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/09-deep-links-and-h5.md) · [#24 08](../../feature_2026-12-05-issue-24-automations-refactor/tasks/08-workbench-ui-and-source-views.md) · [#25 06](../../feature_2026-12-05-issue-25-plugin-default-enabled/tasks/06-plugin-center-ui.md) · [UX 04](../../feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/04-shell-chrome-home-and-web-h5-ergonomics.md) · [UX 05](../../feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/05-settings-plugins-health-and-gateway-ux.md) · [UX 09](../../feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/09-automations-ux-and-state-motion.md)。

当前代码入口 [workbench.tsx](../../../../../../../../packages/workbench-app/src/workbench.tsx) · [contributions.ts](../../../../../../../../packages/workbench/src/contributions.ts) · [SettingsModule.tsx](../../../../../../../../packages/workbench/src/settings/SettingsModule.tsx) · [AppearancePage.tsx](../../../../../../../../packages/workbench/src/settings/AppearancePage.tsx) · [AutomationsModule.tsx](../../../../../../../../plugins/automations/src/ui/AutomationsModule.tsx)。

## 通过条件

- [ ] 两端新开 Vault，启停插件并返回首页，菜单、卡片、设置页和页面符合实际注册表。
- [ ] 在真实自动化计划执行操作，成功/失败反馈各一次，宿主切换外观时已打开浮层随之更新；各业务入口与已签原型一致。

实施者完善受影响用例并只运行定向单测。浏览器、全仓检查及共享验收由 Lead 串行执行。已有验证入口 [appearance-density.test.tsx](../../../../../../../../packages/workbench/test/appearance-density.test.tsx) · [t3-ui-04-shell.spec.ts](../../../../../../../../tests/e2e/workflows/t3-ui-04-shell.spec.ts) · [automation-center.spec.ts](../../../../../../../../tests/e2e/workflows/automation-center.spec.ts) · [standalone-web.spec.ts](../../../../../../../../tests/e2e/workflows/standalone-web.spec.ts)。
