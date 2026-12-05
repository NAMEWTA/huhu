# 04 在一个公开端口服务 Web、API、WS 和 MCP

**交付**　桌面用户管理 Host 和 Key，另一设备访问同一 Vault。已启用的工具客户端通过同端口 `/mcp` 完成真实调用。关闭公开 Host 后私有回环与获批任务通道继续工作。[规格](../spec.md#ingress) · [D04](../decisions.md#d04) · [D11](../decisions.md#d11)

## 直接依赖

- [03 Key 与会话](03-access-keys-and-browser-sessions.md) 提供单一 `GatewayTokens/WebSessions`、会话 principal 和新版 Web bootstrap。其上游已提供共享路由/配置契约及 Web assets。公开 router 的路径/方法判定可先按这些契约准备。
- **跨 Change `boot.ts` 交接**：本票接入 `apps/engine/src/boot.ts` 的公开 Host 启动与 `McpRegistries` 登记段前，须取得 [#25 04](../../2026-12-05-issue-25-plugin-default-enabled/tasks/04-external-install-and-trust.md) 与 [#24 07](../../2026-12-05-issue-24-automations-refactor/tasks/07-legacy-removal-and-lint-gate.md) 完成各自 `boot.ts` 写入后的交接提交 SHA（公开路由、配置服务与 `createMcpHttpHandler` 本身可先并行开发）。

**体验前置**　P1 的「Host 与访问」含 LAN 开关、bind/port/publicOrigin、当前 Engine 模式、访问/仅本机 MCP 地址、Key 用途、一次展示/复制、撤销确认。由 Lead 指派前端/原型实施者在 `.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/prototype/` 按 `dev-prototype` 交付 P1 并在 `prototype-review.md` 取得用户对固定内容指纹与上述范围的确认，再实施该 UI。前端先做 `zh-modern-web-guidance` search/retrieve。handler、配置、registry 聚合可先行。[D09](../decisions.md#d09)

## 改动边界

- `PublicHostConfigService` 是 `vault.runtimeDir/public-host.json` 的唯一写者，按格式、物理实例绑定、权限与预期配置启停 listener。串行处理重配和关闭。「端口已用/资源缺失/只读」必须显示为真实状态。桌面 `host.configure` 为 `desktopOnly` 且 `exposable:false`。授权 Web 可查看状态和管理 Key，变更 bind/port 仅交本机。复用 `WebShareService/WebListener` 和现有 `BlockedHttpPort`。
- `packages/kernel/src/server/http-app.ts` 提取 `createMcpHttpHandler`。公开 HTTP 分类鉴权、Host/Origin 与转发头策略按规格。`/mcp` 先分流，健康/就绪、API、受控预览/精确 OAuth 回调、静态资源、登记过的 SPA 路径依次处理。08 补传输、预览与回调 handler，09 通过同一模块表扩全深链。为尚未挂载的专用路径保留协议错误边界，禁止交给 HTML fallback。公开 WS upgrade 逐连接验 cookie/Origin，严禁暴露私有 control 与任务 token。
- `apps/engine/src/boot.ts` 仅改公开监听/退出边界。启动顺序固定为：Vault/偏好 → 插件注册 → `#25` 内置插件期望激活 → `#24` 内置动作注册/`ensureBuiltin` → 私有回环监听 → `#25` 外部扩展协调与 `#24` 获准外部动作注册 → `#21` 公开 Host 启动与 `McpRegistries` 登记。公开与私有各持 `McpSessions`，`McpRegistries` 汇总存活 principal 供现有 `taskScanPrincipalCurrent` 查询。恢复存储、配额、票据绑定与 `mcpSignal()` 共用。重绑或失败只注销该公开代次。协调关闭顺序，保全私有任务。桌面 attach 不重复装配。#25 拥有 `PluginPreferences`/`ExposureStore` 与插件期望状态，#24 拥有任务扫描业务代码。
- MCP 可用性取 `mcp` 插件实际状态与监听开关，开放工具取 Dispatcher/ExposureStore 当前授权。#25 建议默认关闭 mcp，真实用例显式启用。Gateway 面板展示对外地址、本机地址、只读状态和权限原因。

## 验收与验证

- 通过桌面/本机配置访问同一数据。验地址、重复 attach、写者冲突、启动失败、资源释放。比较 temporary 与 resident 寿命。`/healthz` 存活和 `/readyz` 就绪有区别，失败不输出 ready。（A01、A03–A06）
- 按合法直连和保留 Host 的代理分别走真实协议。业务端点带两种凭据返回 400 `ambiguous-credentials`，同时核对 `POST /api/v1/session` 携有效/失效旧 cookie 登录与换 Key 正常；错 Origin、直连转发头、私有凭据、Tool 调 `access.keys.{list,create,revoke}`、未知 API 及缺资源给出各自错误。真实 SDK 除 initialize 还需 list、开放/禁用工具调用、任务扫描、取消/断开和恢复。关闭公开代次后只在私有入口保有其原活动主体。#25 停用/重启插件，发现目录、实际执行及 #24 阻塞原因一致。（B02/B03/B07/B08、C01–C05/C07）
- 实施者只运行一份受影响单测，如 `pnpm exec vitest run packages/kernel/test/mcp-recovery.test.ts`。E2E 仅编写并提交拟新增 `tests/e2e/workflows/public-host-routing.spec.ts`「同端口与双 registry」「配置冲突与反代来源」。由 Lead 运行，08 的二进制路由与 09 的完整导航交 10 在同一候选上复查。
