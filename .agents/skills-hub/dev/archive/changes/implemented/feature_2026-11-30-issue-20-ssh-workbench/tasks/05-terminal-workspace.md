# 05 在同一工作区切换终端、分栏与文件入口

用户能从活动 pane 开新终端、移动分栏、打开同连接的文件面板。慢视图、切页或关闭一个 pane 后，其他资源仍可用。

- **规格范围**　S3，规格 §2–3，主验 C01–C06、G02。[本地规格](../spec.md) · [原 Issue](../source/issue-20.md)
- **直接依赖**　[04 从密码主机经 A、B、C 登录 D](04-password-route.md) 提供稳定的活动连接、逐跳状态与确认过的工作台交互。标签栏依赖 [U01](../../bug-fix_2026-11-30-workbench-ux-repair/tasks/U01-shared-layout.md)。
- **实施范围**　主导航、Tab/Pane、工具栏、SSH 终端桥与适配器。本票负责用 [U01](../../bug-fix_2026-11-30-workbench-ux-repair/tasks/U01-shared-layout.md) 的共享标签栏替换 SSH 私有菜单。现有 TerminalView 可先接入，若需公共接口调整由 [#19 08](../../feature_2026-11-30-issue-19-homecli/tasks/08-terminal-canvas.md) 统一落地。用现有文件/转发资源验证关闭和绑定。大文件、隧道新能力另有专票。

当前实现可从以下位置查阅。[画布](../../../../../../../../plugins/ssh/src/ui/WorkspaceCanvas.tsx) · [运行视图](../../../../../../../../plugins/ssh/src/ui/WorkspaceRunView.tsx) · [终端桥](../../../../../../../../plugins/ssh/src/engine/terminal-bridge.ts) · [共享终端](../../../../../../../../packages/ui/src/components/TerminalView.tsx)。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#ssh-工作台)

## 验收

- [x] 四向分栏、移动/交换、比例、键盘焦点、最大化及 Tab 重排都命中正确上下文。用终端运行 ID 验证布局变化未重新登录，独立文件视图及排队任务仍指原连接。
- [x] 在真实 PTY 核对 vim/top、Ctrl-C、IME、宽字符、备用屏幕、搜索与 resize。用慢观察者、控制者交接和所有视图脱离验证 ACK 代次、缺口与队列上限。单个慢 shell 不拖住同链 SFTP/隧道。
- [x] 桌面与获邀 Web 的首次连接、各类等待、失败、取消、插件停用、窄屏高缩放均有可达操作。切页与关闭面板保留仍占用连接的资源。

## 验证入口

复用 [terminal-runtime](../../../../../../../../plugins/ssh/test/terminal-runtime.test.ts)、[工作区 E2E](../../../../../../../../tests/e2e/workflows/ssh-workspaces.spec.ts)。Lead 用慢消费的真实终端、同状态参考截图及两个客户端观察绑定和资源。

[本票验收报告](../evidences/05-terminal-workspace.md)
