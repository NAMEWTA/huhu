# #21 04 公开路由、请求来源与入口资源回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cz`，Lead `t2cw`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/task05.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cz/report05.md`
- 原票 — [04-public-host-routing](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/04-public-host-routing.md)
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/evidences/04-public-host-routing.md`，由 Lead 汇总
- 执行结果 — `done`，主检出从 `dc37cbeef466f4cc698bc8cca5364c85d6434283` 接手，本票改动由 Lead 提交

## 实现

- `checkPublicIngress(req, hostStatus, requireOrigin)` 从活动监听代次读取直连地址和实际端口。保留配置 Host 的代理先匹配 `publicOrigin`，忽略转发头值。直连拒绝项目现有清单中的任何转发头。指定的 Origin 必须精确匹配。Web 写入和 WS 要求同源，Tool Bearer 的业务调用允许无 Origin。来源判定返回匹配的 origin、直连或反代和活动代次，供后续授权使用。[public-ingress.ts](../../../../../../packages/kernel/src/server/public-ingress.ts)
- `createPublicHostHttpHandler` 按路径和方法分发 MCP、健康与就绪、API、OAuth、预览、静态文件和 SPA。业务端点收到会话 cookie 和 Bearer 返回 JSON `400 ambiguous-credentials`，登录交换保留原请求给会话处理器。占位路径给对应的 JSON 或文本 404／405。普通 HTTP 的 `/ws` 和私有控制路径返回 404。进程探针仅返回 `ok`、`ready`、`starting` 或 `closing`。`createPublicMcpHttpHandler` 复用现有 HTTP/MCP 协议处理器，公开入口使用 Tool token table，私有任务凭据仍由私有入口处理。[public-host-http.ts](../../../../../../packages/kernel/src/server/public-host-http.ts)
- 静态入口用 `WEB_MODULE_ROUTES` 生成已登记的 SPA 回壳，保留 4 个离线 emoji JSON。已知静态文件缺失给文本错误，未登记的 `/api/*` 给 JSON 错误。精确 `/mail/oauth/callback` 及其子路径在 SPA 前处理。[web-assets.ts](../../../../../../packages/kernel/src/server/web-assets.ts)
- 已核对本机已有 Vite 产物 `apps/desktop/out/renderer/index.html` 的带散列入口 `script src` 和 `link rel="stylesheet"`。启动检查按同一静态资源目录解析生成的 index，检查直接引用的同源 `/assets/` JS 和 CSS 是否为可读文件。支持根相对及相对引用，不依赖散列名。范围为 index、主脚本和样式，图片及仅标记 modulepreload 的条目不影响启动。保留 index 单独移除主 JS 或 CSS 时，`optional` 返回 `state: "error", reason: "assets-unavailable"`，`required` 抛同一原因，配置依旧保存，旧监听已关闭。补齐对应文件后可启动新代次。[public-host-config.ts](../../../../../../packages/kernel/src/server/public-host-config.ts) · [配置回归](../../../../../../packages/kernel/test/public-host-config.test.ts)

## 定向验证

使用 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 逐文件运行，4 份定向测试共 119 项通过。

| 测试文件 | 通过 | 日志 |
| --- | ---: | --- |
| `packages/kernel/test/public-host-http.test.ts` | 5 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_public-host-http.test.ts.1796476584946678344.log) |
| `packages/kernel/test/public-host-config.test.ts` | 12 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_public-host-config.test.ts.1796476519317776521.log) |
| `packages/kernel/test/web-assets.test.ts` | 1 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_web-assets.test.ts.1796476598192467100.log) |
| `packages/kernel/test/kernel-exposure.test.ts` | 101 | [运行日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_kernel-exposure.test.ts.1796476607523059689.log) |

公开入口测试通过实际 `PublicHostConfigService` 绑定真实端口，以 Node HTTP 客户端保留反代 Host，验证反代转发头忽略、直连拒绝转发头、端口和 Origin 匹配、重绑后的来源切换、健康与就绪、静态资源与协议错误。公开 MCP 走实际 MCP handler 验证禁用、Tool 凭据、桌面与私有任务凭据拒绝、方法错误、初始化、`tools/list`、`tools/call`。会话、能力、附件、传输、OAuth、预览的业务回调用测试代入，验证分发及其来源边界。[端口回归](../../../../../../packages/kernel/test/public-host-http.test.ts)

## 后续接线

- **#21 03 会话与 Cookie**。在 `handlers.session` 接 `POST/DELETE /api/v1/session` 与 `GET /api/v1/bootstrap`。由 `WebSessions.openGeneration(generation)` 提供登录、认证、注销和清退。使用 D02 的 Host Cookie 命名及属性；`hasSessionCookie(cookie, ingress)` 按同一规则检查名字是否出现，过期或失效值仍计为出现。登录把旧 cookie 交给 session 交换，使用 `req.socket.remoteAddress` 做限流输入。Cookie 安全属性依据 D02 与已匹配来源，保留统一 bootstrap 和草稿作用域。生产默认值由 03 和 Lead 确认。[WebSessions](../../../../../../packages/kernel/src/server/web-sessions.ts)
- **#21 03／04 Capability HTTP**。在 `handlers.capabilities` 接现有 `registerCapabilityHttp`，用当前代次的 Web session 或公开 Tool Bearer 构建 principal，继续传 `subject` 与 `signal`。访问 Key 管理继续依赖能力自身权限、用途和 Dispatcher 曝光。邮箱附件接现有 Mail 上传服务。#21 08 在 `transfer`、`preview` 与 `mailOAuth` 接受控句柄、沙箱和精确回调，继续验证句柄、当前会话及授权，待后续覆盖真实业务。[Capability HTTP](../../../../../../packages/kernel/src/server/capability-http.ts) · [08 票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/tasks/08-browser-file-transfer-and-preview.md)
- **#21 04 boot、WS 与 MCP registry**。Lead 在 Kernel 根导出 `createPublicHostHttpHandler`、`createPublicMcpHttpHandler`、`checkPublicIngress` 和需要的类型。取得 #25 04 与 #24 07 的 boot 交接后，`boot.ts` 消费同一个 `PublicHostConfigService.status()`，在 `onBound` 按活动代次登记公开 `McpSessions`、Web session 和 `attachWorkbenchStreams`。WS 使用 `checkPublicIngress(req, status, true)` 加该代 cookie 鉴权，沿用事件过滤与终端归属。私有与公开持各自 registry，由 `McpRegistries` 聚合，复用 `McpSessionResources` 和协议服务信号。Engine 完成启动后标 ready，关闭时先标 closing，再清退公开入口，然后按既定顺序关闭私有入口和 Vault。公开解绑仅清理该公开代次。[boot.ts](../../../../../../apps/engine/src/boot.ts) · [WS 接口](../../../../../../packages/kernel/src/server/ws-workbench.ts) · [MCP 聚合](../../../../../../packages/kernel/src/server/mcp-registries.ts)
- **发行与 UI**。#21 06／07 将已装配的独立 Web 构建绝对路径与 Host 启动选项交 boot，按发行实物核对缺资源、反代与服务生命周期。#21 03／04 的登录和 Host 设置交 P1 确认后接线；#21 09 浏览器导航沿用 `WEB_MODULE_ROUTES`，H5 随 P2 确认。[规格](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/spec.md)

## 未运行的验证

未运行构建、发行包、E2E、全量单测、类型检查、Lint。待 Lead 在接线后的验收树运行 `public-host-routing.spec.ts` 的「同端口与双 registry」「配置冲突与反代来源」，验证真正的 Cookie、HTTPS 反代、WS 和 MCP SDK 客户端，以及 #21 08 的二进制业务与 #21 09 的模块导航。当前反代验证是在真实监听端口用原生 HTTP 保留 Host，未部署 TLS 代理。

## Lead 验收

公开协议和入口资源检查已提交 `eaf0812035f15d53d9c8a93cc43e7449b1ec7d6c`。使用 Kernel 包导出供 Engine 和 CLI 整合。四个定向文件 119 项通过，真实 TLS、WS、生产 boot 及所有专用业务处理仍由对应票完成。
