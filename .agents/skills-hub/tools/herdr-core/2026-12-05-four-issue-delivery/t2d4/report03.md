# #21 07 普通 HTTP 的宿主、能力、复制与终端

共享主检出已交付实现与验收源。基础协议为 `19056564025e08e6f356759373c0caeaebc4473d` 的 Workbench endpoint 联合。Web 的登录、草稿和离开保护由 Lead 的 P1 差量负责。此次沿用 `browserSessionLifetime(endpoint)`，能力发现收到 401 时与业务调用一样立即中止会话。冻结后新写入在客户端发包前拒绝。

## 22 处复制与剪贴板基线

审计按 `b391f0a6` 及 07 票的计数，保留能力检查和 Safe 别名写入各自的计数。21 处已切换，旧分享面板的 1 处随 04 的继任入口收口。

| 基线位置 | 数量 | 当前实现和可观察结果 |
| --- | ---: | --- |
| `VaultPage` | 1 | Vault ID 使用宿主写入或浏览器 API。成功才显示「已复制标识」。缺失或拒绝打开手动复制，ID 自动选中。 |
| `StoragePage` | 1 | 文件内容的复制按钮与内容加载状态绑定，使用共享成功和手动复制反馈。 |
| `CliSection` | 1 | CLI 指令逐条接入共享复制，原生安装、卸载与状态由各宿主方法决定。 |
| `WebSharePanel` | 1 | 04 负责替换旧页面。新的 Host/Key 地址和一次性 Web Key 链接可直接接 `CopyFeedbackButton value={link} writeText={host()?.copyText}`。旧分享页面保留原有可选择链接。 |
| `GatewayModule` | 1 | MCP 客户端配置使用共享复制。当前临时分享入口由已发现的 `web.share.start` 控制。最终 Host 页面分别按 `host.status`、`host.configure`、`access.keys.*` 决定读取与操作。 |
| `ReviewDiff` | 1 | 补丁按点击生成，复制走共享回执与手动路径。Notes 文档、纯文本查看器、Versioning 差异页传入宿主复制。只读 Git 比较入口没有复制按钮。 |
| `TerminalView` | 1 | 自动选区复制优先使用原生写入，缺失与拒绝显示不同状态。原有终端选区和系统快捷键仍可用。 |
| `NoteEditorSurface` | 1 | 编辑器的附件路径走共享复制。 |
| `NotesModule` | 1 | 文件路径复用手动复制框及焦点处理。系统打开和文件位置另看宿主方法。 |
| `MailModule` | 2 | 会话参与者复制按钮在 HTTP 下仍可见，实际写入及回执使用共享组件。 |
| `MailReader` | 2 | 邮件正文的按钮随文本出现，复用写入和反馈。正文链接另用宿主打开及手动复制。 |
| `PersonalWorkspace` | 2 | Safe 不支持浏览器剪贴板时先给提示，不主动读取秘密。拒绝时区分反馈，仍可主动显示密码。支持 ClipboardItem 时在点击内登记异步写入。Electron 继续由主进程执行 30 秒限时清理。 |
| `KeyLibraryPanel`、`ProxySharePanel`、`SshSharedTools` | 3 | 各自复用宿主写入、回执和手动文本。 |
| `WorkspaceDirectory` | 1 | 工作目录复制改接共享反馈。宿主拒绝时手动文本为当前目录，旧会话延迟回执不会点亮新会话。 |
| `ScopedTerminal` | 3 | 选区复制接共享回退。粘贴合并原有检测与读操作，通过可区分的状态说明拒绝或缺失，并恢复终端焦点供键盘粘贴。 |
| **合计** | **22** | **21 处切换，1 处交 04 的新页面。** |

新增及整合路径也已复核。Mail 桌面配置指南和外链手动复制使用共享写入，Mail 原生选件通过真实桥方法提供，浏览器上传须同时有浏览器会话和发现的上传能力。Homecli Machines、实时工作区终端及 SSH 通用终端传入宿主写入。首方渲染进程的浏览器 Clipboard API 直接调用集中到 `packages/ui/src/components/clipboard.tsx`，另有明确交给 04 的旧分享调用。基线扫描沿用 research §3.4 对 vendored 上游代码的范围定义。

## UUID、发现与连接

- `packages/workbench/src/engine-client/client.ts` 的 `randomUuidV4()` 使用原生 UUID，普通 LAN HTTP 上用 `getRandomValues` 并设置 RFC 9562 版本与变体位。Ledger `Recurring` 三处及 SSH `QuickConnectionDialog`、`SshModule`、`TerminalHighlightSettings`、`SshTerminalWindow`、`WorkspaceRunView` 五处，共八处，均调用共享生成器。普通请求 ID 保持原有十六进制回退，计划意图复用 UUID helper。
- `EngineClient.capabilities()` 走正常 `GET /api/v1/capabilities?view=names`，校验返回的名称列表，并按当前连接代次缓存。普通浏览器使用同源 cookie，桌面 HTTP 携带私有 Bearer。桌面事件与终端 WebSocket 使用原有 Bearer 子协议，浏览器事件与终端用 cookie。发现失败的权限控件关闭。
- 首页、Gateway、Notes Knowledge、Tasks MCP、Mail 及 Automations 读取实际发现的能力。`gateway.get` 返回 `canManageToolPolicy`，让工作台同时区分工具策略及 SSH 管理授权与普通 SSH 主机授权。浏览器可能发现同名的 `gateway.policy.update`，仍按服务端允许的参数范围呈现控件。快速连接在无 `ssh.quickConnections.start` 时阻止提交并显示可使用已授权主机的提示。Automations 检查 SSH 监控列表及样本读取权限，浏览器可打开获准面板。Dashboard 的离页保护使用连接 kind，浏览器附件上传的传输分支也使用 kind。
- Electron 启动、preload/renderer、Workbench 装配和 Homecli／SSH 终端采用 `host.kind` 联合。源码及测试反查无 `endpoint.token`、`endpoint?.token`、`browserSessionId` 或别名对旧端点 token 的访问。CLI、Tool Key 等各自的凭据类型仍用于原有独立协议。
- Workbench 的 `app-shell-motion`、`engine-reconnect`、`engine-client`、Dashboard、外观和 `system-motion` 已更新。网关 fixture 补 `useHasCapability`，保留 t2d6 的网关断言。Desktop、Notes、Mail、Safe、Tasks、Automations、Homecli、SSH、Versioning 相关 fixture 与桌面 E2E 帮助均迁到嵌套宿主。Engine 写入边界和 SSH Web 旅程改用公开 Host、Web Key 登录及实读 Bootstrap。
- `client-file-download.ts` 先探测是否为可调用 picker。安全上下文或权限不满足时保留普通浏览器小文件保存，用户取消仍为取消，内存回退限 32 MiB。普通 HTTP 无 picker 的大文件通过 08/10 验收服务端流式下载。

## 文件入口

| 范围 | 路径 |
| --- | --- |
| 服务端授权范围 | `packages/kernel/src/capabilities/system.ts`、`plugins/notes/src/ui/KnowledgeAgent.tsx` |
| 共享复制与终端 | `packages/ui/src/components/clipboard.tsx`、`feedback.tsx`、`ReviewDiff.tsx`、`TerminalView.tsx`、`packages/ui/test/control-feedback.test.tsx` |
| 工作台协议和系统页 | `packages/workbench/src/engine-client/{client.ts,react.tsx,query.ts}`、`gateway/{CliSection,GatewayModule}.tsx`、`settings/{VaultPage,StoragePage}.tsx`、`home/HomeModule.tsx`、`home/useDashboard.ts` |
| 插件消费 | `plugins/notes/src/ui/{NotesModule,NoteDocument,documents/NoteEditorSurface,viewers/TextFileView}.tsx`、`plugins/mail/src/ui/{MailModule,MailComposer,MailReader,MailAccountDialog}.tsx`、`plugins/safe/src/ui/PersonalWorkspace.tsx`、`plugins/versioning/src/ui/VersioningModule.tsx`、`plugins/automations/src/ui/PlanDirectory.tsx` |
| 终端与 SSH | `plugins/homecli/src/ui/{WorkspaceDirectory,ScopedTerminal,LiveWorkspaceTerminal,HcMachinesDialog}.tsx`、`plugins/ssh/src/ui/{QuickConnectionDialog,SshModule,KeyLibraryPanel,ProxySharePanel,SshSharedTools,SshTerminal}.tsx`、`client-file-download.ts` |
| 验收源 | `tests/e2e/workflows/http-lan-capabilities.spec.ts`，以及使用 Electron `huhuHost.engine()` 的测试、辅助函数和调试读取 |

## Lead 验收

- `tests/e2e/workflows/http-lan-capabilities.spec.ts` 的「非安全上下文的 UUID 与复制」以真实非回环 IPv4、端口 0 及当前 Vault 配置公开 Host，通过 `access.keys.create` 和 `webKeyLink` 进入 Web，关闭跟踪、自动截图及视频。测试断言真实浏览器 `isSecureContext=false`、缺少 Clipboard API 和原生 `randomUUID`、没有虚构宿主，片段登录后立即清空。
- 同一用例核对匿名 discovery 401、cookie 会话列出 Notes/Tasks/Safe 及 Host 查询、桌面专用能力不出现。Vault ID 在桌面写入后反馈，普通 HTTP 点击复制打开只读且已选中文本。Notes 中文和图片落盘并渲染，Tasks 创建与改名回读，Safe 服务端解锁，Ledger 新建并启用固定收支且规则 ID 为 v4，SSH 高亮 ID 为 v4 并保存，快速连接明确拒绝。
- 04 最终 Host/Key 页面可复用上述用例的 `webKeyLink` 和 07 的共享复制按钮，以实际页面发 Key、复制浏览器访问地址、校验权限拒绝时的手动复制。当前用例以真实后端能力配置 Host 和创建临时 Key，最终页面入口、实际剪贴板拒绝、终端键盘粘贴和 LAN 录证仍需 Lead 联验。
- 当前工作树的 Engine 启动仍登记旧 `web.share.*`。最终公开 Host 的集成到位后，运行上述 E2E 并复跑 `apps/engine/test/write-boundaries.test.ts` 和 `plugins/ssh/test/web-journey.engine.test.ts`。两项依赖最终 Host 与完整 Bootstrap，当前不计通过。
- 实施者未运行类型检查、构建、全量单测、E2E、截图或打包。未提交，未新增 worktree 或 Agent 会话。前端动手前执行 Modern Web Guidance `search` / `retrieve`，采用原生对话框及焦点、等待写入结束、权限缺失回退、浏览器 API 探测准则。

## 插件中心 E2E 同期修复

`tests/e2e/shell.spec.ts:1281` 已改为轮询 `.huhu/plugins.json` 的 `overrides.notes.enabled` 等于 false。该用例没有其他旧字段引用，原有的停用、Rail 消失、重启和重新启用断言都保留。Lead 单独复跑及验收。

## 定向验证

通过 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one` 单文件串行运行，31 文件 540 项通过。`git diff --check` 通过。以下为各文件最近一次通过的日志。

| 文件 | 通过 | 日志文件 |
| --- | ---: | --- |
| `packages/workbench/test/engine-client.test.ts` | 49 | `packages_workbench_test_engine-client.test.ts.1796514822985639501.log` |
| `packages/workbench/test/system-motion.test.tsx` | 11 | `packages_workbench_test_system-motion.test.tsx.1796514577405394194.log` |
| `packages/workbench/test/engine-reconnect.test.tsx` | 1 | `packages_workbench_test_engine-reconnect.test.tsx.1796513871994320747.log` |
| `packages/workbench/test/app-shell-motion.test.tsx` | 20 | `packages_workbench_test_app-shell-motion.test.tsx.1796513874252315132.log` |
| `packages/workbench/test/dashboard-draft.test.tsx` | 5 | `packages_workbench_test_dashboard-draft.test.tsx.1796514170644537739.log` |
| `packages/workbench/test/appearance-density.test.tsx` | 6 | `packages_workbench_test_appearance-density.test.tsx.1796514818831133807.log` |
| `packages/ui/test/control-feedback.test.tsx` | 7 | `packages_ui_test_control-feedback.test.tsx.1796514290872578287.log` |
| `packages/kernel/test/kernel-exposure.test.ts` | 108 | `packages_kernel_test_kernel-exposure.test.ts.1796514589631005046.log` |
| `apps/desktop/test/use-dashboard.test.ts` | 5 | `apps_desktop_test_use-dashboard.test.ts.1796514323537193655.log` |
| `apps/desktop/test/mcp-sources-panel.test.ts` | 5 | `apps_desktop_test_mcp-sources-panel.test.ts.1796514325864819110.log` |
| `plugins/notes/test/archive-browser.test.tsx` | 12 | `plugins_notes_test_archive-browser.test.tsx.1796514378870508278.log` |
| `plugins/notes/test/crossfade-views.test.tsx` | 8 | `plugins_notes_test_crossfade-views.test.tsx.1796514303247698570.log` |
| `plugins/notes/test/document-session.test.ts` | 119 | `plugins_notes_test_document-session.test.ts.1796514312419581493.log` |
| `plugins/notes/test/file-viewer-routing.test.tsx` | 7 | `plugins_notes_test_file-viewer-routing.test.tsx.1796514384185888345.log` |
| `plugins/notes/test/image-view.test.tsx` | 24 | `plugins_notes_test_image-view.test.tsx.1796514389059420153.log` |
| `plugins/notes/test/knowledge-detail-pane.test.tsx` | 6 | `plugins_notes_test_knowledge-detail-pane.test.tsx.1796514583946641164.log` |
| `plugins/mail/test/account-dialog.test.tsx` | 19 | `plugins_mail_test_account-dialog.test.tsx.1796513915125214601.log` |
| `plugins/mail/test/composer-attachments.test.tsx` | 1 | `plugins_mail_test_composer-attachments.test.tsx.1796513888111636807.log` |
| `plugins/mail/test/pane-save.test.tsx` | 7 | `plugins_mail_test_pane-save.test.tsx.1796513902145437493.log` |
| `plugins/mail/test/motion-adoption.test.tsx` | 5 | `plugins_mail_test_motion-adoption.test.tsx.1796514187263442944.log` |
| `plugins/safe/test/personal-workspace.test.tsx` | 14 | `plugins_safe_test_personal-workspace.test.tsx.1796513879150295516.log` |
| `plugins/tasks/test/dispatch-panel.test.tsx` | 7 | `plugins_tasks_test_dispatch-panel.test.tsx.1796514182719311806.log` |
| `plugins/automations/test/motion-adoption.test.tsx` | 4 | `plugins_automations_test_motion-adoption.test.tsx.1796514191655473210.log` |
| `plugins/homecli/test/workbench-motion.test.tsx` | 41 | `plugins_homecli_test_workbench-motion.test.tsx.1796514205308685403.log` |
| `plugins/homecli/test/workspace-canvas.test.tsx` | 9 | `plugins_homecli_test_workspace-canvas.test.tsx.1796514286646667599.log` |
| `plugins/ssh/test/workbench-motion.test.tsx` | 12 | `plugins_ssh_test_workbench-motion.test.tsx.1796514195935114311.log` |
| `plugins/ssh/test/connection-drawer.test.tsx` | 11 | `plugins_ssh_test_connection-drawer.test.tsx.1796514282220193804.log` |
| `plugins/ssh/test/host-sidebar.test.tsx` | 6 | `plugins_ssh_test_host-sidebar.test.tsx.1796514317662050503.log` |
| `plugins/ssh/test/client-file-download.test.ts` | 4 | `plugins_ssh_test_client-file-download.test.ts.1796514461959120818.log` |
| `plugins/ssh/test/scp-download.test.ts` | 1 | `plugins_ssh_test_scp-download.test.ts.1796513924532014434.log` |
| `plugins/versioning/test/remote-auth.engine.test.ts` | 6 | `plugins_versioning_test_remote-auth.engine.test.ts.1796514471583626293.log` |

首次核对发现 JSDOM 未提供原生对话框方法、SSH 抽屉 mock 缺 `terminalToken`，以及插件选择改版后 Versioning 认证 fixture 未显式启用 Safe。补齐后重跑通过。文件保存测试通过 mock 区分 picker 缺失、权限拒绝、用户取消和内存上限，并核对小文件保存的数据字节。网关与 SSH 动效日志仍有原有 React `act` 和 JSDOM `search` 标签提示。

Lead 首轮类型检查指出两处测试夹具缺口。Appearance 重建连接时改为复制完整的桌面端点并更新 Vault ID，事件刷新夹具改用 EventBus 定义的 `{id, state: "disabled"}`。两文件分别复跑 6 项和 49 项通过。类型复验由 Lead 执行。
