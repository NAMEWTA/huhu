# #21 08 浏览器文件传输、数据包、预览与 Web 邮箱授权

接续 `65a6890d` 的宿主连接与复制，复用 `677b2477` 的公开监听、会话、传输和预览服务。保全 `5b21bc33` 在 Notes 编辑面使用公共宿主 accessor 的修复。

## 实现

| 范围 | 入口与结果 |
| --- | --- |
| SSH | `plugins/ssh/src/ui/client-file-download.ts` 在浏览器缺少保存器或拒绝授权时查询当前文件属性，按修订申请 `ssh.sftp.download.grant`，再以同源下载交给浏览器。原 FilePicker 逐块校验与写入保留，用户取消不会发起 GET。移除整文件 Blob 和 32 MiB 阈值。区分「已保存文件」和「已提交浏览器下载」。 |
| 包传输 | `packages/kernel/src/capabilities/package.ts` 中 `vault.browserPackage.{list,save,download,restore,upload}` 使用现有导出／恢复核心。服务器包及恢复目录由物理 Vault 和当前 Web Key 约束，只接受文件名及恢复目录名。服务器源按文件修订拒绝旧选择。临时 ZIP 从同一会话的一次性 GET 流出，在读取结束、取消、未领取到期或注销时清理。浏览器 File 以二进制 PUT 发送，服务器私有暂存收到完整且限量的文件才导入。上传压缩包限 1 GiB，原 JSON 限制独立，解包前保留 200 MiB 单条及 4 GiB 总量检查。 |
| 数据包去向 | `packages/workbench/src/settings/BrowserPackages.tsx` 接在数据与存储的导出与迁移分区。明确下载到本机、保存到服务器、从本机上传和从服务器导入，恢复目标一直是服务器新 Vault。有对话原型确认的选择和取消回执。桌面原生路径及 Tool 既有接口继续用原有入口。 |
| Notes | `HtmlPreview.tsx` 从已保存文档快照收集直接声明的相对图片、脚本、样式及媒体，申请带版本的 `notes.preview.grant`。iframe 保留只有 `allow-scripts` 的沙箱和禁止 referrer 的设置，响应级隔离沿用公开路由。浏览器与桌面预览传输分别接已存在的服务。笔记操作中的「选择附件」复用编辑器既有原生 File 选择和 `notes.attach`，取消不上传。 |
| Mail OAuth | `oauth-sessions.ts` 复用服务端 state、PKCE、签名验证、账号校验、凭据保存、持久回执及超时。Web 发起返回临时授权 URL，用户点击时预开授权页，阻挡弹窗时提供安全链接。HTTPS 回跳以受理 origin、一次性 state 和发起 Web 会话完成，跨站回跳不依赖 Cookie。HTTP 或未部署客户端有相应提示。桌面、CLI 及已授权工具的 loopback 保留。账号续期用已持久化的客户端身份选择对应 OAuth 配置。 |
| Mail 密码配置与附件 | 浏览器可用原 IMAP 密码测试、保存及取消能力，临时配置绑定真实会话，桌面专有的改名和管理控件保持原权限。浏览器 File 附件继续使用现有会话绑定的登记和二进制上传。 |

## Lead 生产接点

以下接口使用真实公开 Host 已有实例，生产 Engine 文件保持 Lead 的写入边界。

1. `registerPackageCapabilities(..., { ...existing, browserTransfers: { principal: (caller, subject) => publicHost.principal(caller, subject), issue: (transfer) => publicHost.handles.issue(transfer) } })`。若在 publicHost 初始化前登记，用读取同一实例的闭包。公开 GET/PUT 路由及私有 staging 继续用原 `handlers.transfer`。
2. `notes.apply(..., { ...existing, preview: publicHost.previews })`。继续用当前 Vault 和真实 KnowledgeAccess。保持 `handlers.preview: previews.handle`、Web 父页的同源 frame CSP 与 Notes 活跃状态检查。SSH 的 `browserDownload` options 复用同一 principal 和 issue 函数。
3. `mail.apply` 第七参传 `webPrincipal: publicHost.principal`，并传 `webOAuth: { callbackOrigin, issuers: opts.mailOAuth?.webIssuers ?? createMailWebOAuthIssuers() }`。其中 `callbackOrigin(session)` 仅当 Web 会话以当前配置的 HTTPS `publicOrigin` 获准时返回规范化 Origin。直接 HTTP LAN 会话返回 undefined。真实登录入口需把已受理的 origin 和会话关联。同一个 principal 的 signal 负责注销、撤销、过期及换代。
4. 在 `apps/engine/src/public-host.ts` 的 `handlers.mailOAuth` 取得当前活动 Mail 插件的 `getService<MailWebOAuthCallback>(MAIL_WEB_OAUTH_SERVICE)`，传 `request, response, ingress.origin`。插件停用、服务未注册或 HTTPS 未配置时由公开 Host 回绝。该路由只应接精确 `GET /mail/oauth/callback`，不用公开 capability 的会话 Cookie 验证替代 state。
5. 部署方为 Google 与 Microsoft 的 Web 应用各注册精确 `https://<公开域名>/mail/oauth/callback`。Google 使用 `HUHU_MAIL_GOOGLE_WEB_CLIENT_ID`、`HUHU_MAIL_GOOGLE_WEB_CLIENT_SECRET`。Microsoft 使用 `HUHU_MAIL_MICROSOFT_WEB_CLIENT_ID` 和新增的 `HUHU_MAIL_MICROSOFT_WEB_CLIENT_SECRET`。D07 原列三项环境变量。Microsoft 要求其机密 Web 应用从服务端兑换授权码时携带客户端密钥，原 PKCE 和桌面公共客户端继续使用。 [Microsoft 授权码流程](https://learn.microsoft.com/en-us/entra/identity-platform/v2-oauth2-auth-code-flow)

## 待 Lead 运行

- `tests/e2e/workflows/web-file-transfer.spec.ts` 的「无保存器大文件与数据包」在真实非回环 IPv4 上观察默认 Chromium 的非安全上下文，用真实受控 SFTP 下载 4 MiB 和 40 MiB 样本，校验原生保存、实际长度、SHA-256 与已用句柄。它还走完整的两种数据包去向和两种导入入口。
- 同文件的「隔离预览与邮箱回调」以真实 Web 工作台和 HTTPS 反代验证嵌入及直接打开均为 opaque，显示授权相对图片，使用 FilePicker 取消及插入实际附件。它从同一个 Host 的 HTTP 直连核对 OAuth 禁用，再用受控发证方和 IMAP 夹具检查 HTTPS 地址、浏览器弹窗、错误／有效／重放 state 与账号落地。测试专用 TLS 使用现有回环自签夹具及 Playwright 的 `ignoreHTTPSErrors`，正式 TLS 信任另验。
- `tests/e2e/ssh/client-files.spec.ts` 迁到公开 Host 登录和原生下载行为，取消检查在签发阶段执行。关闭追踪、截图和视频的用例中使用临时 Web Key。未运行 E2E、类型检查、构建、打包或真机取证。真实 Google/Microsoft 账号及部署 TLS 未测试。生产 Host 装配仍由 Lead 接续。

## 定向验证

由 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one` 每次串行执行一个文件，16 个文件共 223 项通过，`git diff --check` 通过。

| 用例文件 | 通过 | 最近一次日志 |
| --- | ---: | --- |
| `packages/kernel/test/browser-package.test.ts` | 1 | `packages_kernel_test_browser-package.test.ts.1796516278212028542.log` |
| `packages/kernel/test/transfer-http.test.ts` | 6 | `packages_kernel_test_transfer-http.test.ts.1796516005484954680.log` |
| `packages/kernel/test/public-preview-http.test.ts` | 4 | `packages_kernel_test_public-preview-http.test.ts.1796515762499234957.log` |
| `packages/kernel/test/kernel-exposure.test.ts` | 108 | `packages_kernel_test_kernel-exposure.test.ts.1796516213025201220.log` |
| `packages/vault/test/package.test.ts` | 20 | `packages_vault_test_package.test.ts.1796516294129581538.log` |
| `packages/editor/test/upload-routes.test.ts` | 6 | `packages_editor_test_upload-routes.test.ts.1796516324754830902.log` |
| `plugins/ssh/test/client-file-download.test.ts` | 4 | `plugins_ssh_test_client-file-download.test.ts.1796516308092538681.log` |
| `plugins/ssh/test/browser-transfer.test.ts` | 8 | `plugins_ssh_test_browser-transfer.test.ts.1796516166686749640.log` |
| `plugins/ssh/test/transfer-publication.test.ts` | 13 | `plugins_ssh_test_transfer-publication.test.ts.1796516203915527407.log` |
| `plugins/notes/test/preview-resources.test.ts` | 1 | `plugins_notes_test_preview-resources.test.ts.1796515742624838164.log` |
| `plugins/notes/test/crossfade-views.test.tsx` | 8 | `plugins_notes_test_crossfade-views.test.tsx.1796516008895573329.log` |
| `plugins/mail/test/web-oauth-callback.test.ts` | 2 | `plugins_mail_test_web-oauth-callback.test.ts.1796516300608156712.log` |
| `plugins/mail/test/oauth-engine.test.ts` | 16 | `plugins_mail_test_oauth-engine.test.ts.1796516120607798437.log` |
| `plugins/mail/test/oauth-catalog.test.ts` | 1 | `plugins_mail_test_oauth-catalog.test.ts.1796515772983625238.log` |
| `plugins/mail/test/account-dialog.test.tsx` | 20 | `plugins_mail_test_account-dialog.test.tsx.1796516080520928609.log` |
| `plugins/mail/test/web-draft-attachments.engine.test.ts` | 5 | `plugins_mail_test_web-draft-attachments.engine.test.ts.1796516153942326565.log` |

数据包测试在 SQLite 真实写事务和回滚日志存在时验证两种导出及恢复、归属、坏修订、一次领取、注销和临时区清理。真实 SFTP 测试及下载组件测试分别证明公开二进制路径和大文件 URL 下发。受控 OAuth 测试核验真实令牌交换的 PKCE、签名、HTTPS 回调地址和发起会话。初轮桌面 OAuth 用例仍从旧 HTTP 分享启动桌面回调，已转为分别验证 HTTP 拒绝与桌面回调。克隆 Vault 的回执隔离测试补了新的插件启停 fixture。

受上游授权和既有准备阶段约束，真实 LAN/HTTPS 浏览器 E2E、手机真机、生产 Boot 接线及真实账号仍待 Lead 验收。报告里的 Node 级 OAuth 回归使用受控发证方和回调服务，浏览器验收源另覆盖 P2 页面。前端按 Modern Web Guidance 对原生文件选择、表单、精确 origin 与沙箱边界进行复核。
