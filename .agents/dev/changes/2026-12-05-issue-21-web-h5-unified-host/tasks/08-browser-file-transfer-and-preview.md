# 08 浏览器传输大文件、使用数据包并隔离预览

**交付**　手机用 File 上传附件，在缺 FilePicker 的 HTTP LAN 下载超过 32 MiB 的文件。作者能区分服务器路径与本机文件，预览保存版 HTML，并在已配置的 HTTPS Host 使用邮箱授权回调。[规格](../spec.md#files) · [D06](../decisions.md#d06) · [D07](../decisions.md#d07)

## 直接依赖

- [04 同端口 Host](04-public-host-routing.md) 提供 listener、专用路径接点、会话认证、入口代次和统一取消。
- [07 浏览器能力](07-http-lan-browser-capabilities.md) 提供最终 endpoint 判别联合、宿主方法选择和手动回退。流式处理可在 04 到位后先行。数据包集成接收 [#24 02](../../2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) 的本机状态排除规则。

**体验前置**　数据包去向、Web OAuth 的可用/不可用反馈属 P2。由 Lead 指派前端/原型实施者在 `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/prototype/` 按 `dev-prototype` 完成 P2 并在 `prototype-review.md` 取得用户对覆盖这些状态的固定内容指纹确认，再实施界面。D07 对自备 Web 客户端/HTTPS 回调的产品选择在 Mail 分支实施前确认。这不阻塞传输、预览协议与其他后端。客户端先执行 `zh-modern-web-guidance` search/retrieve。

## 从模块授权到设备文件

- kernel 拟增 `TransferHandles`。模块先校验资源、当前调用主体、预期版本及 KnowledgeAccess，签发 UUID v4、方向、当前会话、期限与 signal。用同源 `GET /api/v1/transfers/<handle>` 将一次性领取的流交给浏览器下载管理器。模块保有实际读取、SFTP lease 和 hash 校验。路由做背压、断开清理、安全 MIME/文件名、`filename*`、已知 `Content-Length`、`no-store/nosniff`。默认十分钟，会话结束即作废。并发领取只能成功一次，错误在响应已开始时应中止流。
- `plugins/ssh/src/ui/client-file-download.ts` 删除 32 MiB 常量和整文件 Blob 路径。保有可用原生保存器、取消/拒绝反馈。普通下载用真实浏览器完成状态，页面只在有根据时报告成功。Notes `attach.ts`、Mail `beginAttachmentUpload` 和 `/api/v1/mail/attachments/:handle`、SSH 分块上传各用现有文件名/大小/hash/版本/权限约束。数据包本机上传走有上限的 `PUT /api/v1/transfers/<handle>`，成功写全才交导入，失败清私有临时文件。
- `packages/workbench/src/settings/StoragePage.tsx` 的 `dest/zipPath/targetDir` 现为 Host 路径。`packages/kernel/src/capabilities/package.ts` 同时有 `desktopOnly` 与工作台 caller 拒绝。为授权 Web 提供同一导入/导出业务的受控入口，保持允许的服务器目标、知识导出过滤、staging 校验、OperationLog、保全已有目的目录；并复用 [#24 02](../../2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md) 在 `packages/vault/src/package/package.ts` 对 `.huhu/automations/automations.sqlite*`（含 `-wal`/`-shm`/`-journal`）的排除契约，确保正在写入时的导出与解包到另一物理 Vault 均不夹带本机 Automations 运行库。明确标出「保存到服务器/从服务器导入」「下载到本机/从本机上传」。公开句柄只收服务端授权的资源引用，通用路由无法读写任意 Host 路径。保有 Tool 既有开放策略、桌面路径语义与 JSON 的 8 MiB 上限。
- 请求 `notes.preview.grant` 获得绑定保存版本、签发会话和授权路径的 128 位 nonce。`GET/HEAD /preview/<nonce>/<path>` 独立检查 grant、路径与知识权限。授权相对资源允许，越界/过期 404。iframe 与直接打开时的响应都启用 D07 沙箱/CSP，文档为 opaque origin。无父页凭据或 postMessage 命令。共享 `preview-protocol.ts` 的纯路径/MIME/CSP 逻辑。保留 Electron `huhu-preview:` 独立传输。核对带相对资源、授权撤销及父页的 `frame-src`。
- `plugins/mail/src/engine/oauth-sessions.ts` 复用 PKCE/state/过期与一次性消费。Web 只在 HTTPS `publicOrigin` + 已注册客户端时用精确 `/mail/oauth/callback`。用户手势打开授权页，回调根据发起会话和服务器保管的 state 继续。LAN HTTP 提示配置条件，桌面 loopback 与 IMAP 路径可用。06 拥有部署示例，本票验证与那里的变量、地址一致。

## 验收与验证

- 用两个会话与一份大于 32 MiB 的样本。记录输入长度/哈希、下载结果与分块资源占用。比较两个已知不同大小文件，页内无与整份文件等量增长的缓存。交叉领取、双领取、过期、取消、磁盘满、版本变更、权限撤销和中断各有真实失败，临时区可回收。数据包两种去向分别实际导入并核对内容。（E01–E03、B03/B06/B07）
- 经授权 Web 入口，在 Automations 写事务进行且真实 `-journal` 存在时导出。核对 ZIP 条目、包清单与解包到另一物理 Vault 的文件，三者均无本地 `automations.sqlite` 及 `-journal/-wal/-shm`，普通业务哨兵保持一致，新目的地未继承源计划、发生与领取。再导入含本机条目的样本，核对同一过滤生效。[#24 02](../../2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md)
- HTTP 和 HTTPS 走预览/附件。校验相对图片能显示、直接打开仍隔离，未授权内容不可访问。HTTPS 测有效/错误/已用 OAuth state，HTTP 验证配置指引，使用实账号与测试 provider 的结果分别记。（E04/E05、C05、D04）
- 实施者每次仅跑一个定向单测，如 `pnpm exec vitest run plugins/ssh/test/transfer-publication.test.ts` 或 `plugins/mail/test/oauth-engine.test.ts`。编写拟新增 `tests/e2e/workflows/web-file-transfer.spec.ts`「无保存器大文件与数据包」「隔离预览与邮箱回调」，由 Lead 执行。预览隔离/真实下载均需浏览器入口证据。
