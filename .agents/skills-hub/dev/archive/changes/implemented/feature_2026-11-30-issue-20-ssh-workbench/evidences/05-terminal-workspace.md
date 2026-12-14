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

- `pnpm exec vitest run plugins/ssh/test/terminal-runtime.test.ts`，5 通过。[terminal-runtime.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/terminal-runtime.log)
- `pnpm exec vitest run plugins/ssh/test/manager.test.ts -t 'isolated panes|detach'`，2 通过。[manager.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/manager.log)
- `pnpm --filter @huhu/ui run typecheck`，0 错误。[ui-typecheck.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/ui-typecheck.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[final-typecheck.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/final-typecheck.log)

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

### task07 第二轮审查修复

实施完成，待 Lead 验收。修复提交 `ca1f86b61c22dd76a37ccb7c3fbc41c9f915b359`。

SSH 工作区传入全部分栏。折叠分栏继续参与批量关闭和后果确认，导航和标签语义只投影展开的标签及当前活动标签。确认后整组交由原工作区关闭能力处理，取消仍为对话框初始焦点。

复用 U01 的共享 TabStrip 和当前 WorkspaceCanvas。H5.2 Playwright 用例追加折叠时确认三项后果、确认后从 Engine 移除工作区。 [共享 TabStrip](../../../../../../../../packages/ui/src/components/TabStrip.tsx)

命令使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀，逐文件和逐包串行运行。

- `pnpm exec vitest run packages/ui/test/shared-layout.test.tsx`，4 项通过。[task07-green-ui.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-green-ui.log)
- `pnpm --filter @huhu/ui run typecheck`，0 错误。[task07-type-ui.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-type-ui.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[task07-type-ssh.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-type-ssh.log)
- 合并基线上的新增回归复现问题。[task07-red-tabs.log](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/U07-automations/task07-red-tabs.log)

Lead 复跑以下 Playwright 用例。

- `tests/e2e/ssh/remaining.spec.ts` · H5.2 终端工具栏移动与设备偏好不重连，纵向按同目标分组
- `tests/e2e/workflows/ssh-workspaces.spec.ts` · A06 workspace tab actions rename and close neighboring tabs without replacing retained shells
- `tests/e2e/knowledge/layout-tab-menu.spec.ts` · U01 工作台 12 个标签单行溢出、多行稳定与重开保留
- `tests/e2e/shell.spec.ts` · 文档标签条：打开多篇笔记各有一个标签，点标签切换，关闭标签后切到相邻的一篇
- `tests/e2e/shell.spec.ts` · Agent CLI 跨标签移动分栏与重排标签保留实际终端

未运行 Linux Playwright、截图、构建、打包和全量套件。Windows、macOS、真实 SSH 主机和密钥、真实远程 HC machine 及 release 打包未验证（用户自测）。

### task09 第六批 SSH 整合复核

**实施完成，待 Lead 验收。** `wave/remote` 已快进至 `main@ba5104c09e6ac223926165d1392ded233d246cf4`。修复提交 `fd10ff34bedd7d604ca39ec9bfadf66bf867904f`。

第六批 H5.2 已通过两条可见标签的断言并发出 `Shift+F10`，随后点击等待超时。共享 TabStrip 将「标签页操作」中的「全部关闭」暴露为 `menuitem`，确认对话框里的同名控件使用 `button`。本轮按命名菜单和菜单项定位打开确认，继续验证三项关闭后果、折叠标签列入、取消键默认焦点、确认后移除运行，以及前序的会话身份和工具栏偏好。 [第六批日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/lead/e2e-6-10.log:13) · [共享 TabStrip](../../../../../../../../packages/ui/src/components/TabStrip.tsx)

使用 Node 24.22.1，定向单测与包级类型检查串行持 `/home/wta/projects/huhu/temp/dev/verify.lock`。

- `pnpm exec vitest run packages/ui/test/shared-layout.test.tsx -t '折叠的纵向标签仍参加全部关闭和后果确认'`，1 项通过，3 项按名称筛选跳过。[单测日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/task09-shared-tabs.log)
- `pnpm exec vitest run plugins/ssh/test/workspace-device-layout.test.ts -t '纵向分组按实际目标和完整链归并别名'`，1 项通过，10 项按名称筛选跳过。[单测日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/task09-workspace-group.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[类型检查日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/task09-ssh-typecheck.log)
- `node --check tests/e2e/ssh/remaining.spec.ts` 与 `git diff --check` 均通过。

Lead 定向复跑 `tests/e2e/ssh/remaining.spec.ts` 的「H5.2 终端工具栏移动与设备偏好不重连，纵向按同目标分组」。Linux Playwright 待 Lead 验收。Windows、macOS、真实 SSH 主机和密钥、真实远程机器与 release 打包为未验证（用户自测）。

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：`workspace-pane-edits.test.ts`、`terminal-runtime.test.ts`、`workspace-device-layout.test.ts` 在全量 Vitest（`c12-vitest.log`）通过；`tests/e2e/workflows/ssh-workspaces.spec.ts`（`c2-e2e-workflows-2.log`）、`tests/e2e/ssh/remaining.spec.ts`（`c2-e2e-ssh-1.log`）与 `u09c-8.log`（18/18）通过。真实远端交互终端与 Windows/macOS IME 为未验证（用户自测）。
