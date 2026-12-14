# UI08 · 使插件作者在提交前得到准确的边界诊断

普通操作、局部业务布局和登记的专业绘图通过开发检查；越界代码在 CI 报位置和替代写法。作者能沿现行指南写出第一个表单、分栏或画布。

[规格 AC1、AC4、AC6](../spec.md#实际验收) · 已签版本 `aceeaddf9a42` [P4](../prototype-review.md#p4) · [七项统一编排](../../process_2026-12-05-program-issues-21-24-25/program.md)

## 接手与写入边界

UI01 给出角色与清单后即可准备夹具。全仓开启须 UI02–07 完成实际消费切换，且 #24 07 → #28 06 已交根 lint 文件。

复用现有 Oxlint、PostCSS/Stylelint 与 pnpm lint 入口。按实际导入根检查 JSX/TS、CSS、SVG 属性、内联样式和运行时样式。具名适配精确到文件、表面与角色；检查核心按插件祖先着色的反向泄漏。收窄公共导出，删除被替换实现/豁免，同批更新设计系统、插件作者入口和规则用例。与 #28 05 交接作者指南，根 lint 唯一写者按顺序提交。

关联票据（含合做或交接） [UI01](./01-public-controls-and-author-contract.md) · [UI02](./02-menus-feedback-and-focus.md) · [UI03](./03-tasks-and-inbox.md) · [UI04](./04-mail-and-ledger.md) · [UI05](./05-notes-and-versioning.md) · [UI06](./06-homecli-ssh-and-safe.md) · [UI07](./07-shell-settings-and-automations.md) · [#24 07](../../feature_2026-12-05-issue-24-automations-refactor/tasks/07-legacy-removal-and-lint-gate.md) · [#28 06](../../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/tasks/06-homecli-terminal-architecture-guardrails.md) · [#28 05](../../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/tasks/05-docs-huhu-guide-and-mcp-alignment.md)。

当前代码入口 [check-css-ownership.mjs](../../../../../../../../scripts/check-css-ownership.mjs) · [check-lint-rules.mjs](../../../../../../../../scripts/check-lint-rules.mjs) · [lint-shared-layout.mjs](../../../../../../../../scripts/lint-shared-layout.mjs) · [oxlint.json](../../../../../../../../oxlint.json) · [package.json](../../../../../../../../package.json) · [ci.yml](../../../../../../../../.github/workflows/ci.yml) · [builtin-plugins.md](../../../../../../../../skills/huhu-dev/references/builtin-plugins.md)。

## 通过条件

- [ ] 真实夹具证明合法表单/网格/拖动尺寸、画布角色通过，手写按钮、可点击 div、裸底层导入、Token 重定义、共享控件覆盖、JS/SVG 私有视觉与核心按插件着色分别失败。诊断包含文件、位置、替代入口。
- [ ] 已有十插件、壳层、辅助入口生产路径无未归属项。旧类、别名、双实现和过宽豁免随替换清除。
- [ ] 用现行指南给现有插件添加普通动作的验证样例，只需写业务回调与组合。

实施者完善受影响用例并只运行定向单测。浏览器、全仓检查及共享验收由 Lead 串行执行。已有验证入口 [check-lint-rules.mjs](../../../../../../../../scripts/check-lint-rules.mjs) · [check-css-ownership.mjs](../../../../../../../../scripts/check-css-ownership.mjs) · [ci.yml](../../../../../../../../.github/workflows/ci.yml)。
