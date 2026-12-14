# U10 远程 · 交回待验

[原票](../tasks/10-remote.md) · [Windows 实施回执](../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report03.md)

2026-12-14。已核对派遣、提交范围和 git show --check。87ed3cc2ee29d974e273f64a8e03b1d2355b677a 交回主机、会话、文件视图及断开确认等 13 个文件。需核对 prototype-workbench 旧断言及回执列出的影响。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## Windows 首轮

501122e80 将 Playwright 的 Home 下限同步到 290px。win-connection-drawer 12/12，win-workbench-motion 和 win-host-sidebar 因 SshModule.tsx 回调少右括号，收集失败。2e39e99fe 修复。-r1 分别为 12/12、16/17、4/6。三例均因窄屏媒体查询夹具仍使用小于 820px 而未进入实际组件的 max-width 分支。228e1dd50 同步两文件的媒体模拟，保留焦点、节点及工作区断言。原件在 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/10-remote/。

win-workbench-motion-r2 17/17，win-host-sidebar-r2 6/6。合计三文件 35 项通过。动效中的主机目录排序、快捷命令排序与主机导入仍出现 React act 警告。实际隔离端、视觉、运行轨迹及独立审查尚未验证。

2026-12-14。[复核修复交回](../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report12.md)，380e45f84，待定向和真实入口复测。
