# SSH 模块

主机定义和登录密文同写 `.huhu/ssh/hosts/index.json`。同一资料库中的 `.huhu/ssh/credentials/key.json` 保存密钥封装，`unlock.json` 保存对应的解锁材料。首次保存使用独立口令。完整复制、完整备份恢复及带齐三份文件的 Git 新副本可以直接使用已保存的密码。分享副本没有自动解锁材料，需输入原独立口令。错误口令、损坏或配对不符时应拒绝解锁，保留原件。导入的密钥和代理认证由模块凭据宿主管理。临时输入、外部代理与本机身份文件另行处理。详见[换机和凭据同步](../../../../../docs/workbench.md#换机和凭据同步)。

适用：改 `plugins/ssh`、主机认证、工作区终端、SFTP、转发或监控。2026-12-02 按 main `ff0d8ec3` 核对（含 #20 与 v0.0.1 P05 交付，归档见 [#7](../../archive/changes/implemented/feature_2026-11-19-issue-7-ssh-module/evidence.md) · [#20](../../archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/evidence.md) · [P05](../../archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P05-ssh-files-and-panels-redesign.md)）。

## 当前结构

- **唯一执行层是 Node 侧的独立 `ssh2` 管理器（无 HC 依赖）**：`plugins/ssh/src/engine/manager.ts` 持有连接、四跳路由、Shell、有界 Exec 作业与等待项。原计划的 Motty Go 核心未采用（H1.2）；原复用随包 Herdr Core 的私有本机 PTY（`local-pty-herdr.ts`）已在 #20-02 彻底删除，SSH 模块在无 `hc` 且停用 `homecli` 时完全独立运行。
- **对象与身份**：主机、密钥、四跳路由、转发规则、工作区模板和监控面板用稳定 ID 和 revision 保存；规则保存不拨号，面板保存不采样。Attempt 在请求到达客户端前就可查询；Host 可有多个 Connection，只在兼容身份（用户、端口、认证、路由版本相同）下共享。ForwardRule 与 ForwardRun、MonitorSubscription 与采样分离。
- **连接与文件会话**。[文件工作区](../../../../../plugins/ssh/src/ui/FileWorkspace.tsx) 用 `ssh.fileSessions.bindShell` 绑定当前 Shell，切换时按 `shellId` 拒绝迟到结果。[主机密钥对话框](../../../../../plugins/ssh/src/ui/HostKeyDialog.tsx) 区分拒绝和主动取消。拒绝显示警告，取消或按 Escape 中止连接尝试并显示中性状态。
- **分窗移交（H4.3）**：终端与工作区弹出窗口（`SshTerminalWindow`、`SshWorkspaceWindow`）在原生窗口处于 `show: false` 暂存态时，必须通过 `TerminalView` 的 `attachWhenHidden` 立即连接并发送 `claim-handoff`，收到控制权回执后再显示窗口、重新测量尺寸并聚焦（详见 [Electron E2E 陷阱](../errors/electron-e2e-and-ui-pitfalls.md)）。 [终端弹出窗](../../../../../plugins/ssh/src/ui/SshTerminalWindow.tsx) · [工作区弹出窗](../../../../../plugins/ssh/src/ui/SshWorkspaceWindow.tsx)
- **凭据与外部入口**：MCP/CLI 的主机、会话、作业分开，管理授权与使用授权共用策略 CAS；同 token 不同会话不能跨会话读取或取消作业。
- **产品决定**：删除被引用主机须先移除或改绑引用；只保存「目标 → 直接跳板」的路由模型，不迁入旧配置（[2026-11-21 批次决定](../../archive/changes/implemented/feature_2026-11-19-huhu-issues-3-10/decisions-2026-11-21.md)）。

## 连接工作区

[连接工作区](../../../../../plugins/ssh/src/ui/ConnectionWorkspace.tsx) 顶部用单行 36px 控制栏集中显示连接信息、视图切换和操作，下面是 34px Shell 行。连接标签和引擎状态归入主机目录。打开连接信息可复制地址、查看实际跳板路径及终端、文件、隧道数量。[工作区样式](../../../../../plugins/ssh/src/ui/workbench.css) · [主机目录](../../../../../plugins/ssh/src/ui/HostSidebar.tsx)

右侧抽屉切换文件、隧道、监控和传输。SFTP 默认宽 350px，拖动或用键盘调节，最小 220px，最大 560px，分栏时给终端保留至少 320px。工作区可用宽度低于 600px 时改用覆盖抽屉。全宽文件视图隐藏终端，切换视图保留会话。[宽度计算](../../../../../plugins/ssh/src/ui/device-preferences.ts)

四处原生 `<details>` 已移除。连接日志使用 `Disclosure` 显示时刻、跳序和阶段，失败时默认展开。[快捷文本与广播](../../../../../plugins/ssh/src/ui/TerminalActions.tsx)使用 `AnchoredPopover`，关闭时撤销预览并回焦。错误原因直接显示。

连接日志、[主机概况](../../../../../plugins/ssh/src/ui/HostOverview.tsx)的连接记录和[管理授权](../../../../../plugins/ssh/src/ui/Authorizations.tsx)使用 `formatVaultInstant` 显示本库时间。授权仍提交原截止日 `expiresOn`，所选 UTC 日全天有效，次日 00:00 UTC 起失效。换算只用于展示，详见[网关授权](mcp-gateway.md#主机与授权核对)。

## 已踩过的坑

- **ssh2 序列化 Ed25519 密钥时丢掉前导零字节**：随机密钥约 1/256 概率触发，SSH CA 用例因此偶发失败。修复在 `fcdd2a37`，回归在 `plugins/ssh/test/host-certificate.test.ts`、`identity-certificate.test.ts`。升级 ssh2 或改证书代码时先跑这两个文件。
- **换机后的主机信任**。用隔离设备目录和完整备份恢复资料库，核对已保存密码仍可用，再逐跳确认主机指纹和证书签发机构没有随库复制。保留测试进程隔离，避免访问真实用户配置。见[认证与备份](../../../../../plugins/ssh/test/host-auth.engine.test.ts)、[独立桌面 H12.1](../../../../../tests/e2e/ssh/lifecycle.spec.ts)及[设备绑定](../../../../../apps/engine/src/builtin-ssh.ts)。
- **执行层边界**：单一 `ssh2` 执行层、不并建 Go 执行器（[H1.2](../../archive/changes/implemented/feature_2026-11-19-issue-7-ssh-module/evidences/H1.2-executor-boundary.md)），也不依赖或同步 `homecli` 远端机器配置。

## 历史验证覆盖

Linux 桌面与独立 Web 在 `main@10e28897`（`0.0.2`：`ff0d8ec3`）完成全量 SSH E2E（92/92，含无 HC 独立运行、四跳隔离夹具、Web 分块上传下载、获邀四跳、H4.3 换窗、H6.4 Bash/Zsh 目录跟随及 P05 面板动作与视觉终审）。真实远端 SSH 主机、真实密钥/证书/OTP、四节点实网性能对比与 Windows/macOS 实机留待用户自测。
