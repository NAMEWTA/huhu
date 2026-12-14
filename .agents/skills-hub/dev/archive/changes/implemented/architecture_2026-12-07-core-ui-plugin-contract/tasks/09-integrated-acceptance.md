# UI09 · 在统一发行候选上验收全部 UI 贡献

用户在真实 Linux Electron 与独立 Web/H5 完成六项 AC；维护者能由成员证据追溯到同一产品候选、输入、结果和原件。

[规格 AC1–AC6](../spec.md#实际验收) · 已签版本 `aceeaddf9a42` [P1](../prototype-review.md#p1) · [P2](../prototype-review.md#p2) · [P3](../prototype-review.md#p3) · [P4](../prototype-review.md#p4) · [七项统一编排](../../process_2026-12-05-program-issues-21-24-25/program.md)

## 接手与写入边界

UI08 交出的门禁及 UI03–07 的真实消费清单，以及批次 Wave 6 的业务、文档与测试规格。与六个成员终验票共用同一候选，分别引用同一结果。

由 Lead 在批次 Wave 7 串行验证，复用整批已有套件/性能/实包走查。证据表按十插件逐行登记页面、设置、卡片、辅助窗口及实有适配，未注册贡献标明原因。记录 SHA、平台与实际视口、主题密度、状态、计算样式、截图、正常/减少动效帧、规则正反诊断、失败修复及复测。

关联票据（含合做或交接） [UI08](./08-author-checks-and-cutover.md) · [UX 12](../../feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/12-integrated-verification-gpt-review-and-release.md) · [#28 08](../../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/tasks/08-integrated-verification-packaged-evidence-and-closeout.md) · [#25 07](../../feature_2026-12-05-issue-25-plugin-default-enabled/tasks/07-fixtures-and-e2e-regression.md) · [#27 06](../../feature_2026-12-05-issue-27-task-tree-and-detail/tasks/06-integrated-acceptance.md) · [#24 09](../../feature_2026-12-05-issue-24-automations-refactor/tasks/09-registration-scale-e2e.md) · [#21 10](../../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/10-integration-cleanup-and-acceptance.md)。

当前代码入口 [t3-ui-01-controls.spec.ts](../../../../../../../../tests/e2e/workflows/t3-ui-01-controls.spec.ts) · [t3-ui-02-appearance.spec.ts](../../../../../../../../tests/e2e/workflows/t3-ui-02-appearance.spec.ts) · [t3-ui-06-modules.spec.ts](../../../../../../../../tests/e2e/workflows/t3-ui-06-modules.spec.ts) · [standalone-web.spec.ts](../../../../../../../../tests/e2e/workflows/standalone-web.spec.ts) · [snapshot.ts](../../../../../../../../tests/visual/snapshot.ts)。

## 通过条件

- [ ] 从 #25 默认矩阵开始，记录并显式启用其余七个可选 UI 插件；同一 Vault 样例在真实 Electron 和 Web 以及 390/320px 触屏仿真覆盖十模块；带中文输入法实际操作与候选确认，用独立失败输入验证重试及一次提交。
- [ ] 按 AC1 做单一核心值的验证专用扰动，三处同角色控件的计算值与焦点随之变化。另按 #27 检查圆形快捷提交／完成的宽高、轮廓、名称、回调与粗指针命中范围，手机标签仍可读。扰动结束恢复冻结候选。按 AC4/6 实测专业画布/编辑器/终端状态及合法反例，保存产物。
- [ ] 向批次交 AC1–AC6 结果及复现路径，真机/平台项按 G05 如实登记。公开发布后成员及批次根 evidence.md 链接同一候选与发布，七项统一归档。

由 Lead 在冻结候选运行，写明实际操作与未运行项。已有验证入口 [task-journey.spec.ts](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts) · [mail.spec.ts](../../../../../../../../tests/e2e/workflows/mail.spec.ts) · [ledger.spec.ts](../../../../../../../../tests/e2e/workflows/ledger.spec.ts) · [t3-ui-05-workspaces.spec.ts](../../../../../../../../tests/e2e/workflows/t3-ui-05-workspaces.spec.ts)。
