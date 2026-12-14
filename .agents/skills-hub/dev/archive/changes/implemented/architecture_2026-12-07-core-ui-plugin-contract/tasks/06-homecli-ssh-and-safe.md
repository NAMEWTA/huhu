# UI06 · 终端、连接与保险箱共用外围控件

操作者在 HomeCLI 与 SSH 切换主题时保持当前终端会话和输出，在 Safe 编辑条目后可继续使用原有授权与确认流程。

[规格 AC1、AC2、AC4、AC5](../spec.md#实际验收) · 已签版本 `aceeaddf9a42` [P3](../prototype-review.md#p3) · [七项统一编排](../../process_2026-12-05-program-issues-21-24-25/program.md)

## 接手与写入边界

UI01、UI02；#28 03 已交启动环境选择与工作台，#21 09 已交 H5 深链和移动终端控制。

与 UX11 共用一位域写者，范围限 HomeCLI、SSH、Safe。xterm 主题和事件订阅集中在共享 TerminalView，ANSI 语义保留。迁移密码输入、菜单、选择器与危险动作的外观，业务权限、受保护数据、实例生命周期和既有功能骨架由原模块负责。终端辅助窗口同样消费宿主外观。

关联票据（含合做或交接） [UI01](./01-public-controls-and-author-contract.md) · [UI02](./02-menus-feedback-and-focus.md) · [#28 03](../../refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/tasks/03-homecli-workbench-ui-convergence.md) · [#21 09](../../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/09-deep-links-and-h5.md) · [UX 11](../../feature_2026-12-06-whole-project-ux-and-apple-motion/tasks/11-safe-ssh-homecli-and-versioning-ux-motion.md)。

当前代码入口 [TerminalView.tsx](../../../../../../../../packages/ui/src/components/TerminalView.tsx) · [LaunchMenu.tsx](../../../../../../../../plugins/homecli/src/ui/LaunchMenu.tsx) · [ScopedTerminal.tsx](../../../../../../../../plugins/homecli/src/ui/ScopedTerminal.tsx) · [SshTerminalWindow.tsx](../../../../../../../../plugins/ssh/src/ui/SshTerminalWindow.tsx) · [FloatingMenu.tsx](../../../../../../../../plugins/ssh/src/ui/FloatingMenu.tsx) · [EntryEditor.tsx](../../../../../../../../plugins/safe/src/ui/EntryEditor.tsx)。

## 通过条件

- [ ] 在实际会话写入可辨识输出，切换四主题的代表组合后输出、会话身份及键盘交互保留；关闭窗口清理订阅。
- [ ] SSH 连接与独立窗口、HomeCLI 启动环境和 Safe 表单按既有流程可达；危险动作关闭后焦点可达，专用 ANSI 色不会影响邻近表单。

实施者完善受影响用例并只运行定向单测。浏览器、全仓检查及共享验收由 Lead 串行执行。已有验证入口 [terminal-view.test.tsx](../../../../../../../../packages/ui/test/terminal-view.test.tsx) · [homecli-terminal-canvas.spec.ts](../../../../../../../../tests/e2e/agents/homecli-terminal-canvas.spec.ts) · [workbench-baseline.spec.ts](../../../../../../../../tests/e2e/ssh/workbench-baseline.spec.ts) · [safe-tags.spec.ts](../../../../../../../../tests/e2e/workflows/safe-tags.spec.ts)。
