# 07 在普通 LAN HTTP 上完成复制、UUID 操作与权限判断

**交付**　同一真实局域网 IP 在非安全上下文中能录入固定收支、保存 SSH 高亮等 UUID 字段、手动复制并进入有权使用的业务。页面区分授权、宿主方法与连接类型。[规格](../spec.md#web-app) · [D06](../decisions.md#d06) · [基线审计](../research.md)

## 直接依赖

- [04 公开 Host](04-public-host-routing.md) 交付可访问的 LAN origin 和最终 Host/Key 面板。此前的 02/03 已切换独立入口、bootstrap/草稿作用域及 Key 消费者。可先盘点所有消费者，在目标面板与入口上一次切换，避免遗漏或并行覆盖。

## 改动边界

1. 从 `createPlanIntentId` 抽出 `@huhu/workbench` 的 `randomUuidV4()`，可用时走 `crypto.randomUUID`，否则用 `getRandomValues` 按 RFC 9562 设置 v4/variant 位。保有 `createRequestId` 的普通 ID 语义。覆盖 `Recurring.tsx` 三处和 `QuickConnectionDialog`、`SshModule`、`TerminalHighlightSettings`、`SshTerminalWindow`、`WorkspaceRunView` 五处。真正桌面专用的连接仍走其原有权限。
2. 在 `@huhu/ui` 统一 `copyText(text)` 的 `copied/unavailable/denied` 结果，保有现有宿主复制及 Safe 的敏感内容限时清理，避免 ui 反向依赖 workbench。浏览器写入确实完成才报「已复制」，缺失/拒绝提供可选中文本和反馈。终端读剪贴板不可用给出说明并保留键盘粘贴。按下表核销原 22 处，包括能力检测和 Safe 的局部变量调用。被前票替换的文件核对其继任组件。

| 使用处（`b391f0a6`） | 处数与要点 |
| --- | --- |
| VaultPage、StoragePage、CliSection、WebSharePanel、GatewayModule | 5，包括复制含 Web Key 的一次性链接 |
| ReviewDiff、TerminalView | 2，共享补丁和终端选区 |
| NoteEditorSurface、NotesModule | 2，编辑器与路径 |
| MailModule、MailReader | 4，按钮可见性和实际写入 |
| PersonalWorkspace | 2，Safe 功能检测和别名写入 |
| KeyLibraryPanel、ProxySharePanel、SshSharedTools | 3，SSH 工具 |
| WorkspaceDirectory、ScopedTerminal | 4，Homecli 新路径和选区复制/读粘贴 |

3. `EngineEndpoint` 在桌面、浏览器、preload 映射、fixture、EngineClient、React provider 和所有消费者同批改成 `host.kind` 联合。删除可选 `endpoint.token/browserSessionId`。回查 `!!engine.endpoint.token`、`endpoint?.token`、`browserSessionId` 及终端 token 传递。重点包括 `GatewayModule`、`useDashboard`、`TaskMcpAuthorization`、`KnowledgeAgent/KnowledgeSources`、Mail 附件/复制、两端装配、Homecli/SSH 终端、#24 更新后的 Automations 视图。原生操作看 `host()` 方法，服务端能力看发现/授权，连接与错误文案才看 `kind`。桌面私有 WS 使用现有 Bearer 子协议，浏览器使用 cookie。保持按 Vault 外观绑定和 #25 插件过滤。
4. 前端实施前逐模式执行 `zh-modern-web-guidance` search/retrieve。范围是现有 UI 的能力退化和可访问反馈。P1/P2 中已定义的新页面由对应票按确认指纹实施。[浏览器剪贴板条件](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText)

## 验收与验证

- 用真实 `http://LAN-IP:port`、`isSecureContext=false`、无安全来源例外参数。完成登录、Notes 中文保存/附件、Tasks 创建/修改、Safe 服务端解锁、Ledger 固定收支、SSH 高亮与受限快速连接提示。逐类验证复制成功/拒绝/缺失与手动路径，录下真实状态。无 FilePicker 的大文件下载在 08/10 联验。（D02–D04、E05/E07）
- 全仓反查所有原调用点及整合后新增消费者，记录每处的替换/合法协议分支，核算 22 项。不能靠搜索计数判定交互成功。Web 不伪造 `window.huhuHost` 或桌面身份。SSH/Homecli 继续通过各自模块访问实际 Host。
- 实施者每次仅跑一个定向单测，例如 `pnpm exec vitest run packages/workbench/test/engine-client.test.ts`，另为 UUID 和剪贴板的缺失/拒绝返回补定向用例。编写拟新增 `tests/e2e/workflows/http-lan-capabilities.spec.ts`「非安全上下文的 UUID 与复制」，交 Lead 在实际 LAN 运行。本地 localhost 成功另记。
