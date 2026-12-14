# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave
- terminal_address — t243
- task — task04.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/task04.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-11-30-workbench-wave/t243/report04.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/05-terminal-workspace.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/06-file-transfers.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/worktree/wave-remote/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/evidences/07-tunnel-rules.md
- 执行结果 — done

## 成果与运行指针

### 05 终端分栏与流控

- 实施提交 `def1a3c139fb51feac2f4adddf951201be246947`，实施记录 `4bbf08f23c714beb33c9936f0c595738b41c4bc0`。
- 工作区及主机终端接入 U01 的 TabStrip，删除私有标签菜单及样式。上下文菜单提供共享批量关闭及 SSH 的重命名、输入锁和相邻交换，布局变更沿用原 Shell ID。右侧文件面板可收起和键盘或拖动调宽，窄容器切为堆叠布局。
- SSH xterm 消费后回累计 ACK。只有当前控制者能在 512 KiB 高水位暂停该 Shell channel，在 128 KiB 低水位恢复。观察者独立限量 4 MiB，交接后拒绝旧代次 ACK，视图断开解除暂停。无视图时每个 Shell 保留 64 KiB，截断会在重挂时提示。
- 隔离 Pane 结束时独立文件会话继续持有原连接，最后一个持有者释放时回收。公共 TerminalView 增加一个默认关闭的 ACK 参数，SSH 主动启用，homecli 沿用原协议和输入路径。

### 06 SFTP 与客户端文件传输

- 实施提交 `37c08fc40e972c0bcb9279695647dffdf83f16d3`，实施记录 `d479ff966f41570b51f0578589402099df2724d1`。
- 浏览器批次冲突选项及对应实施记录 `fa89dc791af70ccb86eb564e58807a918199063b`。
- 新增客户端上传 start、chunk、complete、cancel，绑定主体、FileSession、原连接和目标版本。单文件上限 4 GiB、块上限 256 KiB，检查块偏移、块摘要和整文件摘要。相同块可重放，乱序与内容变化被拒绝。核对远端暂存摘要后提交，发布回执丢失时保留结果待核实。
- 获邀 Web 从浏览器选文件，下载核对块 SHA-256 和远端修订。支持保存选择器时流式写入客户端文件，其他浏览器用最多 32 MiB 的下载回退。Engine 本机路径只由桌面入口使用，外部客户端走有界块。
- 浏览器同名操作可只应用当前文件，或应用本批次的后续同名项。每个覆盖目标仍单独检查版本。
- 文件传输和浏览器上传可以保留两者，原目标和同名兄弟保持原内容。远端文本冲突继续保留草稿，并说明 SFTP 预检到改名之间的竞争窗口。普通文件、递归批次和符号链接限制沿用已有 FileSessions 与 Transfers。

### 07 四类隧道规则

- 实施提交 `ec0a312adf8571b92b0aed969d355a74a7a34178`，实施记录 `a5b07925eb61c53929423e5352b472135ecae256`。
- 计划到期触发的夹具与复测记录 `10356ffe496c5a1f123af06f398d2834ef1afdb9`。
- Local、Remote、SOCKS5 和 HTTP CONNECT 均可选择固定端口或自动分配。工作台显示 Engine 实际绑定或远端请求和服务端确认端口，监听与目的地已连通分别呈现。运行时编辑先停止旧监听再保存。
- Remote 在启动未确认时允许取消，迟到的服务器回执用其实际端口取消。已有实例停用和改规则会回收在途流及对应监听，手动停止后恢复计划跳过该规则。
- 恢复用原运行的完整链与出站版本做核对。SSH 隧道恢复计划可以在 Automations 查看、调频、暂停和删除。桌面及获邀 Web 使用同一 Workbench 转发规则，外部工具维持自己主体的连接与现有授权。
- 夹具用 HTTP 431 和 SOCKS5 未完成握手验证输入上限与超时，已建立的连接继续收发。四节点回环每种模式交换 512 KiB，并在停止时验证实际端口不可再连接。
- 真实计时夹具中，Automations 在 30 秒计划到期后恢复同一路由，恢复的监听器可交换数据。手动停止后实际端口关闭，计划保持等待实际中断。

### Linux 验证

下列 Linux 定向命令逐文件持锁执行，统一使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock volta run --node 24.22.1` 前缀。

- `pnpm exec vitest run plugins/ssh/test/terminal-runtime.test.ts`，5 通过。[terminal-runtime.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/terminal-runtime.log)
- `pnpm exec vitest run plugins/ssh/test/manager.test.ts -t 'isolated panes|detach'`，2 通过。[manager.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/manager.log)
- `pnpm exec vitest run plugins/ssh/test/sftp.test.ts`，14 通过。[06-sftp.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/06-sftp.log)
- `pnpm exec vitest run plugins/ssh/test/transfer-publication.test.ts`，13 通过。[06-publication-final.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/06-publication-final.log)
- `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'client SSH upload|binds byte transfers'`，3 通过。[06-client-download.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/06-client-download.log)
- `pnpm exec vitest run plugins/ssh/test/forwarding.engine.test.ts`，8 通过。[07-forwarding-final.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/07-forwarding-final.log)
- `pnpm exec vitest run plugins/ssh/test/public-resources.engine.test.ts -t 'owns fixed, dynamic and acknowledged remote forwards'`，2 通过。[07-owned-forwarding.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/07-owned-forwarding.log)
- `pnpm exec vitest run plugins/ssh/test/forwarding.engine.test.ts -t 'recovers only an interrupted listener'`，1 通过（复测）。[07-scheduled-recovery.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/07-scheduled-recovery.log)
- `pnpm --filter @huhu/ui run typecheck`，0 错误。[ui-typecheck.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/ui-typecheck.log)
- `pnpm --filter @huhu/plugin-ssh run typecheck`，0 错误。[07-typecheck.log](/home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace/07-typecheck.log)
- 逐票提交通过 `git diff --check`。依赖和 lockfile 无改动。
- 原始日志目录 — /home/wta/projects/huhu/temp/dev/2026-11-30-issue-20-ssh-workbench/05-terminal-workspace

### Lead 运行的 Playwright 用例

- `tests/e2e/workflows/ssh-workspaces.spec.ts`
  - A06 dragging and keyboard resizing a running workspace retain the original shells
  - A06 workspace tab actions rename and close neighboring tabs without replacing retained shells
  - H6.1 附属文件跟随活动分栏，独立双栏保持原连接和单独目录
- `tests/e2e/ssh/remaining.spec.ts`
  - H5.2 终端工具栏移动与设备偏好不重连，纵向按同目标分组
  - A06 独立 Web 通过键盘切换 SSH 标签，保留桌面原分栏会话
  - A06 中文输入法组合期间不向远端发送拼音，确认后只发送一次所选汉字
- `tests/e2e/ssh/client-files.spec.ts`
  - D01 D04 D05 Web 从客户端分块上传和下载，保留同名远端原件
- `tests/e2e/workflows/ssh-workspaces.spec.ts`
  - H6.3 远端编辑保持权限和文本格式，版本冲突保留两份内容
  - H7.2 两个回环端点按前缀续传、暂停和继续，前缀失配保留原目标
  - H7.1–2 批量目录逐项确认，拖放保留内容并阻止链接逃逸
- `tests/e2e/ssh/forwarding.spec.ts`
  - A10 Workbench forwards bytes in all four modes and releases each loopback listener
  - P07 Workbench ViaShell confirms a TCP exit and cannot be selected for Remote

### 未验证项

- Lead 的桌面及获邀 Web E2E、同状态截图、慢消费的实际 xterm、vim/top 以及高缩放，待实际验收。
- Lead 的桌面及获邀 Web E2E、实际不支持 SFTP 的服务器行为与跨客户端设备文件系统，待验收。CLI/MCP 真实大文件组合归 09。4 GiB 是协议上限，本轮没有发送 4 GiB 的文件。
- Lead 的实际浏览器场景及上游同状态截图待验收。Linux 夹具验证恢复计划可管理、旧规则版本不可使用且闲置规则保持停止。生产规则保持回环监听，夹具只证实服务器接受的端口和转发路径。
- 未验证（用户自测）Windows、macOS、真实 SSH 主机、真实密钥、真实远程机器和 release 打包。A、B、C、D 夹具使用一个本机 TCP 入口与仅由上一跳映射打开的 Unix socket，测试未启动独立网络命名空间或 OpenSSH。
- Playwright、全仓类型检查、构建、打包和截图未运行。

## 阻碍与接续

无。

## Lead 验收

清单：t243 task04.md → done（派发层面）。E2E 由 Lead 运行。后续：task05.md（修复 + #20 09）。
