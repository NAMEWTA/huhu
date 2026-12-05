# Issue #21 复用台账（reuse）

- 依据：根 AGENTS.md「强制执行复用优先原则」与「复制复刻不受许可证限制」；顺序为 ① Huhu 现有实现 → ② temp/sources 中的成熟实现 → ③ 现有依赖与框架 → ④ GitHub 其他项目 → ⑤ 小范围适配 → ⑥ 确无合适实现时自研。
- 核验基线：Huhu HEAD b391f0a6993dc616db1ba985c9532411cac8a6f2；Issue 基线 ab05a941；上游见下表。
- 本次未检索 GitHub 其他项目：Issue 正文已给出两个参考仓库与其固定提交，且 ① 至 ③ 已覆盖主要需求。若实施中发现缺口，再补 ④ 的检索并记录。

## 1. 上游固定提交的核验状态

| 来源 | 固定提交 | 本地状态 | 核验结果 |
| --- | --- | --- | --- |
| Huhu 基线 | ab05a941 | 本地仓库存在该提交 | 漂移对账见 research.md §2 |
| DeepSeek Harness | 841f76d3c51966375ebed9b25512ebce4ac02079 | temp/sources/deepseek-harness 存在该提交（2026-11-28 合并提交 #9462 的父链） | 9 个 D 系列路径全部存在；符号见下表 |
| Magpie | a8371c0b93818a180e5e8888ca0ea8aab349f4b3 | GitHub commit API 返回 tree `82e286d9325deb99ea4a798eb86d5d7f9679fee9`。原件位于 `temp/sources/pinned/magpie-a8371c0b/` | 七个引用路径逐项以固定 ref 读取。文件长度与 Git blob ID 已从原始字节复算。 |

实施核验清单位于 `temp/dev/2026-12-05-program-issues-21-24-25/runs/pin-magpie.json`，记录 commit、tree、每个路径、blob 和 SHA-256。固定版本的 `internal/gui/web.go` 在第 278 行定义 webGuard，第 607 行调用 onePort，第 791 行定义 onePort。其余入口为 lan.go 第 559 行的 lanGuard、mcp_key.go 第 182 行的 mcpKeyGuard、mcp.go 第 51、75 行的 runMCP 和 mcpProxy。[固定提交](https://github.com/yetone/magpie/commit/a8371c0b93818a180e5e8888ca0ea8aab349f4b3)

## 2. 复用台账

| 需求 | ① Huhu 现有（已核实） | ②/④ 上游（固定提交） | 决定 | 不照搬的部分 |
| --- | --- | --- | --- | --- |
| 统一 Engine 启动与宿主装配 | apps/engine/src/main.ts、boot.ts（startEngineServer 被 9 个文件引用）、WebShareService（boot.ts 装配）、apps/desktop/src/main/engine-supervisor.ts（EngineSupervisor） | [apps/cli/src/profile-boot.ts](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/apps/cli/src/profile-boot.ts) 的 runProfile（第 281 行）被 CLI 与桌面宿主共用；[apps/desktop-host/src/index.ts](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/apps/desktop-host/src/index.ts) | 复用 Huhu 的 boot 与 supervisor；借鉴“同一运行函数被多个宿主调用”的结构，落在 Huhu 既有 boot | DSH 的 profile 体系与 Cordis 上下文 |
| 公开 HTTP 监听与地址规范 | packages/kernel/src/server/web-listener.ts（local 与 lan；:: 失败回退 0.0.0.0；返回 LAN 地址）、listen-http.ts（listenHttp、BlockedHttpPort） | [packages/host/webserver/src/index.ts](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/host/webserver/src/index.ts) 的 isWildcardHost、isLoopbackHost、normalizeBindAddress、bindUrlHost（第 266–305 行）与 WebServer 类（第 432 行） | 复用 Huhu 的 WebListener；对通配地址与 IPv6 的 URL 生成做逐项对照，有缺口才做小范围适配 | DSH 的 Service 基类与注入机制 |
| 静态前端与深链回退 | packages/kernel/src/server/web-assets.ts（serveStatic；回退列表 /、/index.html、/notes、/notes/*、/tasks、/tasks/*）、web-share.ts 的 webAssetRoutes | [packages/host/frontend-static/src/index.ts](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/host/frontend-static/src/index.ts)（apply，第 130 行） | 复用 web-assets；回退列表改为由模块 URL 映射表生成 | DSH 的 inject 声明 |
| 浏览器一次性链接与 cookie 会话 | apps/desktop/src/renderer/web-host.ts 的 joinBrowserWorkbench（读取 #invite= 并 replaceState 清除）、packages/kernel/src/server/web-session-http.ts（POST /api/v1/session，HttpOnly、SameSite=Strict、Path=/） | [packages/host/authentication-token/src/browser-auth.ts](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/host/authentication-token/src/browser-auth.ts)（BrowserAuth 类，第 261 行）；[packages/host/authentication-token/src/index.ts](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/host/authentication-token/src/index.ts)（apply，第 31 行） | 借鉴“链接引导、清除 URL、cookie 承载会话”的流程；保留 Huhu 的 fragment 与 POST 方式 | DSH 的 token 持久化与插件注入 |
| 持久访问 Key 与用途区分 | packages/kernel/src/gateway-tokens.ts（哈希保存、稳定 keyId、撤销 abort，无 purpose）、packages/kernel/src/server/tokens.ts（TokenTable，11 个引用）、web-invitations.ts | [internal/gateway/mcp_key.go](https://github.com/yetone/magpie/blob/a8371c0b93818a180e5e8888ca0ea8aab349f4b3/internal/gateway/mcp_key.go) 中 mcpKeyGuard（Key 只能访问其 MCP 列表）；[internal/gui/web.go](https://github.com/yetone/magpie/blob/a8371c0b93818a180e5e8888ca0ea8aab349f4b3/internal/gui/web.go) 中 webGuard（?k= 换 cookie 后清除 URL） | 在 GatewayTokens 增加 purpose（web 或 tool），Web Key 不能作为工具身份，Tool Key 不能换取工作台会话；借鉴分用途规则 | Magpie 的通用 query key 回退与本机任意 key 例外（Issue §10.3 已排除） |
| 同一对外端口的 API、MCP、WS 分流 | packages/kernel/src/server/http-app.ts、web-share.ts、capability-http.ts 的 registerCapabilityHttp、mcp-http.ts 的 McpSessions、ws-workbench.ts 的 attachWorkbenchStreams | [internal/gui/web.go](https://github.com/yetone/magpie/blob/a8371c0b93818a180e5e8888ca0ea8aab349f4b3/internal/gui/web.go) 中 onePort（第 607 行调用，第 791 行定义） | 直接在 Huhu 的同一 Hono 应用上挂载 /mcp 与 Capability HTTP，不做跨进程代理 | Go 的 gateway 与本机反向代理接管机制 |
| MCP Streamable HTTP | mcp-http.ts（McpSessions）、packages/kernel/src/mcp.ts（createMcpServer）、@modelcontextprotocol/sdk 1.32.2（packages/kernel/package.json 与 pnpm-lock.yaml 第 2719 行） | [packages/mcp/README.md](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/mcp/README.md) 仅描述外部 MCP 连接，不是标准 /mcp Server 的来源；[internal/gateway/mcp.go](https://github.com/yetone/magpie/blob/a8371c0b93818a180e5e8888ca0ea8aab349f4b3/internal/gateway/mcp.go) 中 runMCP、mcpProxy 为中继 | 复用 Huhu 现有 MCP 实现与 SDK 1.32.2；不采用中继设计 | 不把 DSH 的外部 MCP 连接写成公开 /mcp 的参考实现；不升级 MCP 规范版本（Issue §4.2） |
| 独立 Web 装配 | apps/desktop/src/web/main.tsx、apps/desktop/src/renderer/workbench.tsx（WorkbenchApp，376 行）、renderer/web-host.ts | 无 | 按 Issue §3.1 抽薄装配包，迁移而非复制两套 WorkbenchApp | — |
| 浏览器能力回退（UUID、剪贴板） | packages/workbench/src/engine-client/client.ts（createRequestId，已有 getRandomValues 回退）、packages/workbench/src/state/automation-navigation.ts（createPlanIntentId）、StoragePage 与 NoteEditorSurface 的宿主 copyText 回退、Safe 的手动复制回退 | 无 | 抽命名准确的 UUID 与复制 helper，由现有函数调用；不新增 uuid 依赖 | createRequestId 输出 32 位 hex，不能替换 z.uuid() 字段 |
| 大文件的浏览器传输 | plugins/ssh/src/ui/client-file-download.ts（Blob 分块，32 MiB 回退）、plugins/ssh/src/engine/transfers.ts（后端业务已存在）、plugins/mail/src/engine/web-attachments.ts | 无 | 新增流式 HTTP 下载响应，业务与版本检查仍由各模块后端承担 | 不放大 JSON 接口的体积上限 |
| 服务凭据保护（无桌面环境） | apps/engine/src/module-credential-host.ts（LocalCredentialProtection 接口、SystemCredentialProtection，@napi-rs/keyring + secret-service） | 无 | 新增 server provider，读取受保护的根密钥文件，实现同一接口 | 不回退明文；不引入 KMS |
| 桌面能力的统一入口 | packages/workbench/src/settings/host.ts 的 host()（读取 globalThis.huhuHost） | 无 | 保持；浏览器不注入 huhuHost，各能力按有无宿主降级 | — |
| 窄屏抽屉、触摸控件、数据表 | SlideDrawer、useNarrowNavigation、data-control-toolbar、DataTable（T3 已落地） | 无 | 直接复用，不新建 H5 布局组件 | — |
| Vite 构建选项与资源规则 | `apps/desktop/vite.config.ts` 与 `apps/desktop/electron.vite.config.ts` 共用 `scripts/workbench-vite-options.ts` | [ORCA 固定提交的 PDF.js 资源插件](https://github.com/stablyai/orca/blob/7041ea022826ec19d627cd3a129b665822e7bf0a/config/build-plugins/pdfjs-viewer-assets.ts) | 同一配置保留编辑器别名、Lingui、PDF.js、离线 emoji 与 CSS 规则。PDF.js 从 Notes 插件解析，共享构建插件从仓库根解析。 | — |
| 二维码展示（可选） | 未找到现成组件的核实记录 | 无 | 本次不作结论，按 Issue 的可选项处理，不阻塞主线 | — |

## 3. 对 Issue §10.1 复用清单的核对

- 已核实存在于 HEAD 的 Huhu 符号：registerCapabilityHttp、McpSessions、createMcpServer、GatewayTokens、TokenTable、attachWorkbenchStreams、EngineClient、WebShareService、WebListener、WebInvitations、webSessionRoutes、acceptsWebOrigin、hasForwardingHeaders、startEngineServer、EngineSupervisor、createModuleCredentialHost、LocalCredentialProtection、SystemCredentialProtection、SlideDrawer、DataTable、WorkbenchApp、AppShell、beginAttachmentUpload、uploadMailAttachment、createPlanIntentId、createRequestId、browserDraftStorage、browserLocation、joinBrowserWorkbench、webAssetRoutes、Dispatcher、resolveAgentLaunch、TaskScanOccurrences、listenHttp、BlockedHttpPort、engineLifecycle、connectCapabilityEndpoint、readCapabilityOperation、MCP_HTTP_PATH。
- 未找到的符号：WS_HTTP_PATH（Issue 中未作为现有符号引用，只在拟议接口中出现，不计为缺口）。
- 自研候选（确无上游可直接用，需在规格中单独论证）：服务宿主根密钥 provider；流式浏览器下载适配；Key 用途、会话过期与 logout；模块 URL 映射表。

## 4. 不复用的内容（明确排除）

- DeepSeek Harness 的 Cordis 框架与 Remote API；DSH-Go、Flutter、PRoot 与移动宿主（Issue §10.2 与 §0 已移出本期）。
- Magpie 的 query key 回退、本机任意 key 例外、跨进程反向代理、Go 实现本身（Issue §10.3）。
- Huhu 的 Hono 与 Capability 框架不替换为任何上游框架。

## 5. 验证记录

- 实施期已读取 DeepSeek Harness 指定提交中 #21 和 #25 引用的全部 14 个文件。Git tree 为 `f8773521e7b44d33968e3f3e4d53ee09e12b7417`，逐文件核验清单在同一原件目录的 `pin-deepseek-harness.json`。
- Magpie 的七份固定源码可按第一节定位。最初规格阶段曾用 `700f4127` 作旁证，实施采用 `a8371c0b`。
- Huhu 符号：git grep HEAD 下逐一命中（见 §3）。

