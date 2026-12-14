# #21 / 08 已保存 HTML 预览回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cy`
- task — `task07.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/task07.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report07.md`
- 业务验收报告 — [08-browser-file-transfer-and-preview.md](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/evidences/08-browser-file-transfer-and-preview.md)，由 Lead 维护
- 执行结果 — `done`，待 Lead 验收

## 成果与运行指针

主检出 `/home/wta/projects/huhu`，派发基线 `ae83337a`。沿用公开 Router `eaf08120` 与会话 HTTP `20bef4a2`。会话精确查询及对应测试已按 [session-lookup-handoff.md](session-lookup-handoff.md) 单独交给 Lead，已在 `6d29cf13`。预览其余改动在主检出交回。

| 路径 | 交付 |
| --- | --- |
| `packages/vault/src/html-preview.ts`、`packages/vault/src/index.ts`、`apps/desktop/src/main/preview-protocol.ts` | 将路径、符号链接、受保护目录、大小、MIME 和 CSP 组装共享给两种传输。Electron 的 `huhu-preview:`、既有 grant、CSP 与主进程协议保持原行为。 |
| `plugins/notes/src/engine/index.ts`、`plugins/notes/huhu-plugin.json` | `notes.preview.grant` 注册到真实 Notes。只接受 Web 会话调用，使用 Dispatcher 提供的 `caller`、`subject`，从库中读取 HTML 并匹配 `notes.read` 的保存版本。入参 `{ path, expectedVersion, resources? }` 的路径均为 Vault 相对路径。`resources` 明列最多 64 个可读的图片、CSS、JS、字体或音视频文件。返回 `{ url, expiresAt }`。 |
| `packages/kernel/src/server/public-preview-http.ts` | `PublicHtmlPreviews` 为入口和明确列出的资源固定文件版本。每次请求复查当前知识路径权限、监听代次、会话期限与撤销。HTML 重存也使旧 nonce 的配套资源失效。`GET`／`HEAD` 使用 128 位随机 nonce，期限取十分钟和会话结束时间的较早者。 |
| `packages/kernel/src/server/public-host-http.ts`、`public-ingress.ts` | `Origin: null` 例外限已接入 handler 且 URL 携规范 nonce 的预览 `GET`／`HEAD`。放行后仍须通过授权。只有成功的非 HTML 资源请求获得 `Access-Control-Allow-Origin: null`，无需提供 Cookie 或 Bearer。Host、代理及业务 Origin 策略继续生效。 |
| `packages/kernel/test/public-preview-http.test.ts` | 用真实临时 Vault、Notes、Dispatcher、Web Key/Cookie、KnowledgeAccess 和公开 Router。覆盖直开 HTML、相对模块和图片、HEAD、请求来源边界、保存版本变化、权限变化、过期、注销与 Key 撤销。 |

Web 响应头使用 D07 的 `'self'` 资源策略，`sandbox allow-scripts` 由响应头强制应用。路径的授权范围由服务器逐文件执行。核对了固定提交中的既有 [HtmlPreview.tsx](https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/notes/src/ui/viewers/HtmlPreview.tsx)，并执行 `zh-modern-web-guidance` 的 sandbox 主题 `search` 和 `retrieve security,html`。IPv4 LAN 与 IPv6 字面量也需浏览器验证，CSP 显式 IP host-source 有规范匹配限制。[CSP Level 3](https://www.w3.org/TR/CSP3/#grammardef-host-source) · [MDN sandbox](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/sandbox)

从项目根通过 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <文件>` 逐个运行，最终均退出 0。

| 文件 | 结果 |
| --- | --- |
| `packages/kernel/test/public-preview-http.test.ts` | 4 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_public-preview-http.test.ts.1796479036468175457.log) |
| `packages/kernel/test/web-sessions.test.ts` | 6 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_web-sessions.test.ts.1796478855064129265.log) |
| `packages/kernel/test/public-host-http.test.ts` | 9 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_public-host-http.test.ts.1796478974460492874.log) |
| `apps/desktop/test/preview-protocol.test.ts` | 15 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_desktop_test_preview-protocol.test.ts.1796478860404114315.log) |
| `apps/desktop/test/preview-session.test.ts` | 4 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_desktop_test_preview-session.test.ts.1796478978200106564.log) |

首轮 fixture 未创建 Vault 根目录，四个用例在启动前失败。补建根目录和 fixture 清理后复跑通过。[首轮日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_public-preview-http.test.ts.1796478736782688950.log)

## 阻碍与接续

实施项无阻碍。生产接线由 Lead 在 Kernel index 导出 `PublicHtmlPreviews` 与 `PublicHtmlPreviewOptions`，在 Engine 中每个已打开的 Vault 构造 `new PublicHtmlPreviews({ root: vault.root, session, allowPath })`。`session(caller, subject)` 调当前监听代次的 `principal(caller, subject)`。`allowPath(principal, relative)` 用实际 Notes 启用状态和 `knowledgeAccess.guard(principal).allowPath(relative)`。将实例传给 `notes.apply` 的 `NotesOptions.preview`，将 `previews.handle` 放入公开 Router 的 `handlers.preview`。Engine 关闭时调用 `previews.close()`。

Linux 浏览器取证入口按生产接线后的 Host 验证。

1. 在临时 Vault 保存 `Docs/保存预览.html`、同目录下的 `assets/module.js` 和 `assets/pixel.png`。HTML 用相对 `<script type="module" src="assets/module.js">` 和 `<img src="assets/pixel.png">`，模块设一个可见标记。用 Web Key 通过同源 `POST /api/v1/session` 登录，以会话 Cookie 在 `/api/v1/call` 调用 `notes.read` 取得 `version`，随后调用 `notes.preview.grant`，提交 `{ "path": "Docs/保存预览.html", "expectedVersion": "<version>", "resources": ["Docs/assets/module.js", "Docs/assets/pixel.png"] }`。
2. 直接 `page.goto` 得到的 `/preview/<nonce>/…`，在独立、无凭据的浏览器上下文核对模块标记、图像完成加载与 `self.origin === "null"`。再从同源页面嵌入该地址，iframe 仅设 `sandbox="allow-scripts"`。用 Network 核对相对模块的 `Origin: null`、图片 `200`，以及子资源请求未携业务 Cookie。
3. 分别在实际 HTTP LAN 与有有效证书的 HTTPS 反代重走，核对未授资源、知识权限收回、重存 HTML、退出或撤销 Key 后旧地址不可读。Electron 复验入口为 `tests/e2e/workflows/viewers.spec.ts` 的 F05 保存文件预览、图片与隔离场景。

未运行真实 Linux 浏览器、Electron E2E、部署 TLS、IPv6 浏览器、类型检查、全仓检查、构建或打包。已有结果来自真实 HTTP socket 和服务拼装，生产 `boot` 接线及 P2 客户端仍待对应责任方验收。

## Lead 验收

Lead 核对预览和 Notes 共享接入提交 `580af31b`。Linux 真实网卡 Chromium 158 发现父页的 CSP 拦住 iframe，`539f4a8b` 修正 Web 入口后，单独打开和嵌入均为 opaque origin，脚本、图片与样式实载，撤权和撤销返回 404。Kernel 夹具的 unknown 响应在 `81f58d61` 显式校验，Kernel 与 Notes 定向类型检查通过。预览生产 boot 和 P2 页面按票交接。
