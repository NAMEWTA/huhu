# SSH 模块

适用：改 `plugins/ssh`、主机认证、工作区终端、SFTP、转发或监控。2026-11-29 按 main `b423453d` 核对。

## 当前结构

- **唯一执行层是 Node 侧的 ssh2 管理器**：`plugins/ssh/src/engine/manager.ts` 持有连接、Shell、作业与等待项。原计划优先验证的 Motty Go 核心提取没有采用（H1.2 结论），因此没有私有 Go 进程或 IPC。本机 PTY 另走 `engine/local-pty-herdr.ts`，复用随包 Herdr Core。
- **对象与身份**：主机、密钥、路由、转发规则、工作区模板和监控面板用稳定 ID 和 revision 保存；规则保存不拨号，面板保存不采样。Attempt 在请求到达客户端前就可查询；Host 可有多个 Connection，只在兼容身份（用户、端口、认证、路由版本相同）下共享。ForwardRule 与 ForwardRun、MonitorSubscription 与采样分离。
- **凭据**：SSH 自己的认证由 `engine/host-configurations.ts` 经 `ModuleCredentials` 保存，不读取旧 Safe 记录。宿主侧受保护存储见 `apps/engine/src/module-credential-host.ts`（`@napi-rs/keyring`，Linux 固定 Secret Service）。存储不可用时 `ssh.hosts.configure` 返回 `SSH_AUTH_FAILED`，`details.reason` 区分 `local-protection-unavailable`（未建宿主）与 `unavailable`（钥匙串调用失败），用户提示文案相同。
- **外部入口**：MCP/CLI 的主机、会话、作业分开，输出按 UTF-8 字节游标返回 `nextCursor`、截断与结束原因；同 token 的不同 MCP 会话不能按猜到的 jobId 互看或停止作业。
- **产品决定**：删除被引用主机须先移除或改绑引用；未发布产品只保存「目标 → 直接跳板」的新路由模型，不迁入旧配置（[2026-11-21 批次决定](../../archive/changes/implemented/feature_2026-11-19-huhu-issues-3-10/decisions-2026-11-21.md)）。

## 已踩过的坑

- **ssh2 序列化 Ed25519 密钥时丢掉前导零字节**：随机密钥约 1/256 概率触发，SSH CA 用例因此偶发失败，看起来像不稳定测试。修复在 `fcdd2a37`，回归在 `plugins/ssh/test/host-certificate.test.ts`、`identity-certificate.test.ts`。升级 ssh2 或改证书代码时先跑这两个文件。
- **macOS 包内测试找不到钥匙串**：测试为隔离把 `HOME` 指向临时目录，macOS 按 `HOME` 查找默认钥匙串，引擎报 `A default keychain could not be found`。需要保存凭据的包内用例在 macOS 上保留真实 `HOME`（`tests/e2e/packaged/packaged.spec.ts` 的 `systemKeychain` 选项）。真实用户不受影响。
- **执行层冲突按 inventory 定**：#7 原票首选 Go 私有执行组件，与 inventory S1「单一 ssh2 执行层」冲突，按用户规则以 inventory 为准，不并建第二执行层（[H1.2 报告](../../archive/changes/implemented/feature_2026-11-19-issue-7-ssh-module/evidences/H1.2-executor-boundary.md)）。

## 验证覆盖

Linux 桌面与独立 Web 在最终候选上验收（40 张 H 票，见[归档](../../archive/changes/implemented/feature_2026-11-19-issue-7-ssh-module/plan.md)）；0.0.3-rc.1 的 Windows/macOS 包内 SSH 回环用例在补包工作流中通过。真实远端主机、WSL 与各平台实机未验证。
