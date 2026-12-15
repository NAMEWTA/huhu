# SSH 模块

主机直接保存的登录材料使用独立的资料库口令。定义和绑定密文同写 .huhu/ssh/hosts/index.json，密钥封装在 .huhu/ssh/credentials/key.json。仅本副本的 .huhu/local/ssh/passphrase 受文件权限限制，Huhu 包与同步跳过整棵 local。手工复制整个目录可能同时复制解锁材料。新副本用原口令解锁，错口令或封装损坏均不得重建覆盖。独立密钥与代理沿用原策略。

适用：改 `plugins/ssh`、主机认证、工作区终端、SFTP、转发或监控。2026-12-02 按 main `ff0d8ec3` 核对（含 #20 与 v0.0.1 P05 交付，归档见 [#7](../../archive/changes/implemented/feature_2026-11-19-issue-7-ssh-module/evidence.md) · [#20](../../archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/evidence.md) · [P05](../../archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P05-ssh-files-and-panels-redesign.md)）。

## 当前结构

- **唯一执行层是 Node 侧的独立 `ssh2` 管理器（无 HC 依赖）**：`plugins/ssh/src/engine/manager.ts` 持有连接、四跳路由、Shell、有界 Exec 作业与等待项。原计划的 Motty Go 核心未采用（H1.2）；原复用随包 Herdr Core 的私有本机 PTY（`local-pty-herdr.ts`）已在 #20-02 彻底删除，SSH 模块在无 `hc` 且停用 `homecli` 时完全独立运行。
- **对象与身份**：主机、密钥、四跳路由、转发规则、工作区模板和监控面板用稳定 ID 和 revision 保存；规则保存不拨号，面板保存不采样。Attempt 在请求到达客户端前就可查询；Host 可有多个 Connection，只在兼容身份（用户、端口、认证、路由版本相同）下共享。ForwardRule 与 ForwardRun、MonitorSubscription 与采样分离。
- **连接工作区、单行文件抽屉与五面板（#20 + P05）**：主机概览与可视化跳板链、两栏主机编辑对话框（递归路由/草稿测试/共用跳板影响预览）与终端分栏共用右侧可收起/调宽的 4 标签抽屉（`文件 | 隧道 | 监控 | 传输`）。文件抽屉采用单行地址栏 + 单行工具栏 + 按需 `FloatingMenu`（支持 Popover 与非 Popover 回退），文件面板通过 `ssh.fileSessions.bindShell` 绑定当前 Shell 并用 `shellId` 守卫并发切换竞态；主机密钥拒绝渲染 `role="alert"`，用户主动取消/Escape 中止底层连接尝试并渲染中性 `role="status"`。 [连接工作区](../../../../../plugins/ssh/src/ui/ConnectionWorkspace.tsx) · [文件工作区](../../../../../plugins/ssh/src/ui/FileWorkspace.tsx) · [浮动菜单](../../../../../plugins/ssh/src/ui/FloatingMenu.tsx) · [主机密钥对话](../../../../../plugins/ssh/src/ui/HostKeyDialog.tsx)
- **分窗移交（H4.3）**：终端与工作区弹出窗口（`SshTerminalWindow`、`SshWorkspaceWindow`）在原生窗口处于 `show: false` 暂存态时，必须通过 `TerminalView` 的 `attachWhenHidden` 立即连接并发送 `claim-handoff`，收到控制权回执后再显示窗口、重新测量尺寸并聚焦（详见 [Electron E2E 陷阱](../errors/electron-e2e-and-ui-pitfalls.md)）。 [终端弹出窗](../../../../../plugins/ssh/src/ui/SshTerminalWindow.tsx) · [工作区弹出窗](../../../../../plugins/ssh/src/ui/SshWorkspaceWindow.tsx)
- **凭据与外部入口**：MCP/CLI 的主机、会话、作业分开，管理授权与使用授权共用策略 CAS；同 token 不同会话不能跨会话读取或取消作业。
- **产品决定**：删除被引用主机须先移除或改绑引用；只保存「目标 → 直接跳板」的路由模型，不迁入旧配置（[2026-11-21 批次决定](../../archive/changes/implemented/feature_2026-11-19-huhu-issues-3-10/decisions-2026-11-21.md)）。

## 已踩过的坑

- **ssh2 序列化 Ed25519 密钥时丢掉前导零字节**：随机密钥约 1/256 概率触发，SSH CA 用例因此偶发失败。修复在 `fcdd2a37`，回归在 `plugins/ssh/test/host-certificate.test.ts`、`identity-certificate.test.ts`。升级 ssh2 或改证书代码时先跑这两个文件。
- **macOS 包内测试找不到钥匙串**：测试隔离 `HOME` 导致找不到默认钥匙串，需要保存凭据的包内用例在 macOS 保留真实 `HOME`（`tests/e2e/packaged/packaged.spec.ts` 的 `systemKeychain` 选项）。
- **执行层边界**：单一 `ssh2` 执行层、不并建 Go 执行器（[H1.2](../../archive/changes/implemented/feature_2026-11-19-issue-7-ssh-module/evidences/H1.2-executor-boundary.md)），也不依赖或同步 `homecli` 远端机器配置。

## 验证覆盖

Linux 桌面与独立 Web 在 `main@10e28897`（`0.0.2`：`ff0d8ec3`）完成全量 SSH E2E（92/92，含无 HC 独立运行、四跳隔离夹具、Web 分块上传下载、获邀四跳、H4.3 换窗、H6.4 Bash/Zsh 目录跟随及 P05 面板动作与视觉终审）。真实远端 SSH 主机、真实密钥/证书/OTP、四节点实网性能对比与 Windows/macOS 实机留待用户自测。
