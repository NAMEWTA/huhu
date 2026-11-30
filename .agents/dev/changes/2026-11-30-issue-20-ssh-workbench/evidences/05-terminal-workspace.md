# 05 在同一工作区切换终端、分栏与文件入口验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/05-terminal-workspace.md)

## 实施记录

**实施完成，待 Lead 验收。**

- 实施提交 `def1a3c139fb51feac2f4adddf951201be246947`。
- 工作区及主机终端接入 U01 的 TabStrip，删除私有标签菜单及样式。上下文菜单提供共享批量关闭及 SSH 的重命名、输入锁和相邻交换，布局变更沿用原 Shell ID。右侧文件面板可收起和键盘或拖动调宽，窄容器切为堆叠布局。
- SSH xterm 消费后回累计 ACK。只有当前控制者能在 512 KiB 高水位暂停该 Shell channel，在 128 KiB 低水位恢复。观察者独立限量 4 MiB，交接后拒绝旧代次 ACK，视图断开解除暂停。无视图时每个 Shell 保留 64 KiB，截断会在重挂时提示。
- 隔离 Pane 结束时独立文件会话继续持有原连接，最后一个持有者释放时回收。公共 TerminalView 增加一个默认关闭的 ACK 参数，SSH 主动启用，homecli 沿用原协议和输入路径。

### 复用与来源

[R03 Termix 分栏树](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/ui/shell/split/split-tree.ts) · [R05 Termix 终端](https://github.com/Termix-SSH/Plugin-SSH-Terminal/blob/da41a27a28f68d019a7c826ee72cfd24dbad4ccd/src/frontend/terminal/Terminal.tsx) · [R12 xterm 流控指南](https://xtermjs.org/docs/guides/flowcontrol/)

### Linux 定向验证

下列命令使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀，按文件或包串行执行。

- `pnpm exec vitest run plugins/ssh/test/terminal-runtime.test.ts`，5 通过。[terminal-runtime.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/terminal-runtime.log)
- `pnpm exec vitest run plugins/ssh/test/manager.test.ts -t 'isolated panes|detach'`，2 通过。[manager.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/manager.log)
- `pnpm --filter @huhu/ui run typecheck`，0 错误。[ui-typecheck.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/ui-typecheck.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[final-typecheck.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/final-typecheck.log)

### Lead 运行的 Playwright 用例

- `tests/e2e/workflows/ssh-workspaces.spec.ts`
  - A06 dragging and keyboard resizing a running workspace retain the original shells
  - A06 workspace tab actions rename and close neighboring tabs without replacing retained shells
  - H6.1 附属文件跟随活动分栏，独立双栏保持原连接和单独目录
- `tests/e2e/ssh/remaining.spec.ts`
  - H5.2 终端工具栏移动与设备偏好不重连，纵向按同目标分组
  - A06 独立 Web 通过键盘切换 SSH 标签，保留桌面原分栏会话
  - A06 中文输入法组合期间不向远端发送拼音，确认后只发送一次所选汉字

### 未验证项

- Lead 的桌面及获邀 Web E2E、同状态截图、慢消费的实际 xterm、vim/top 以及高缩放，待实际验收。
- 未验证（用户自测）Windows、macOS、真实 SSH 主机、真实密钥、真实远程机器和 release 打包。

### Modern Web Guidance

- 我沿用 `tabpanel` 与 `aria-labelledby` 的绑定，让活动工作区标签指认其面板。依据 tabs 指南的 “give the panel an accessible name”。
- 我让文件栏按模块容器宽度切换布局。依据 responsive-design 指南的 “adapt to their parent container's size rather than the viewport”。
