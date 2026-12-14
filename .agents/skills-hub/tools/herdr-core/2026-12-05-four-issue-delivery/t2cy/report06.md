# #21 / 03 公开 Host 会话 HTTP 回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cy`
- task — `task06.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/task06.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report06.md`
- 业务验收报告 — [03-access-keys-and-browser-sessions.md](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-21-web-h5-unified-host/evidences/03-access-keys-and-browser-sessions.md)，由 Lead 维护
- 执行结果 — `done`，待 Lead 验收

## 成果与运行指针

主检出 `/home/wta/projects/huhu`，派发基线 `29a6a850`，消费该提交的真实 GatewayTokens、`bd7d0f96` 的 WebSessions 和 `eaf08120` 的公开 Router。改动交给 Lead 提交。

| 路径 | 交付 |
| --- | --- |
| `packages/kernel/src/server/public-web-session-http.ts`、`packages/kernel/src/index.ts` | 导出 `createPublicWebSessionHttp`。按已匹配的来源及监听代次处理 POST 登录、DELETE 注销和 GET bootstrap，复用真实会话及 Key 验证信号。HTTP 与 HTTPS 使用 D02 的同一 Vault 入参和不同协议 Cookie 名，注销使用相同属性清 Cookie。同源但已失效的退出请求回 401 并清浏览器 Cookie。按 socket 地址向会话服务提交登录失败计数，取其重试时间设置 `Retry-After`。 |
| `packages/kernel/src/server/public-host-http.ts` | 将 `webSessions` 设为必填输入，直接分发 session/bootstrap。三个业务端点用同一对象判断对应来源的 Cookie 名。带失效或格式错误的同名 Cookie 仍按混用凭据拒绝。登录端点接受旧 cookie 并由当前代次服务管理替换。 |
| `packages/kernel/test/public-host-http.test.ts` | 用实际 Vault、持久 Key、公开监听、真实 Dispatcher 和会话替换原协议占位。按实测验证 Host/Origin、代理 Secure Cookie、网络重绑、旧 cookie、到期重登、限流、实际身份和在途取消。 |

Bootstrap 使用共享 `WebBootstrapSchema` 及调用方提供的 Host/Web 实际版本。能力调用实际 `dispatcher.discover(principal.caller)`。现有发现入口按 caller 类别、插件启停和 Dispatcher 权限逻辑输出名字。测试验证 Web 能力目录排除仅桌面和停用插件的能力，实际调用中的 `subject` 等于真实 Web Key ID。bootstrap 通过服务端哈希产生 `draftScopeId`，响应中没有 Key ID 或凭据。真实在途请求撤销后收到 401。

从仓根使用指定串行入口逐文件运行，均退出 0。

| 命令 | 结果及原件 |
| --- | --- |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/kernel/test/public-host-http.test.ts` | 9 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_public-host-http.test.ts.1796477708954817201.log) |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/kernel/test/web-sessions.test.ts` | 6 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_web-sessions.test.ts.1796477712943696870.log) |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/kernel/test/gateway-tokens.test.ts` | 18 通过。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_gateway-tokens.test.ts.1796477714528874938.log) |

开发中的两个测试失败分别为预期目录顺序与真实发现顺序不同、重绑后测试 Fetch 池复用已关闭连接。测试改为核对真实顺序并在监听重绑前后使用新连接，最终通过。[目录断言日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_public-host-http.test.ts.1796477534470794147.log) · [连接日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_public-host-http.test.ts.1796477641459576330.log)

## 阻碍与接续

当前分项无阻碍。正式装配以 `@huhu/kernel` 的 `createPublicWebSessionHttp({ vaultInstance, generation, dispatcher, hostVersion, webVersion })` 构造 HTTP 会话对象，并作为 `createPublicHostHttpHandler` 的必填 `webSessions`。其中 `generation(id)` 只返回匹配且存活的 `WebSessionGeneration`。监听绑定后通过单一 `WebSessions.openGeneration(id)` 创建，停止先注销并关闭该代次。真实 Key 源传 `authenticateKey: (bearer) => gatewayTokens.authenticateKey(bearer)`。业务 HTTP、WS 和传输从同一对象的 `authenticate(cookieHeader, ingressMatch)` 取 `caller/subject/signal`。现有资源授权仍由 Dispatcher 和领域能力处理。生产策略按 D02 待确认后从上游传入。CLI 测试夹具的接口更新归 t2cz。

未运行类型检查、Lint、构建、打包或 E2E。测试用实际 HTTP socket 验证 HTTPS publicOrigin 的保留 Host 分支，部署 TLS、浏览器和最终 `boot` 接线归后续验收。

## Lead 验收

会话 HTTP 与公开 Router 提交 `20bef4a254c8857fe856b4a1fddae156aba695ae`。Lead 在独立检出重新通过 Kernel 类型与路由测试，使用真实 HTTP LAN 浏览器和验证证书的 TLS 反代通过登录、引导及同 Key 撤销。
