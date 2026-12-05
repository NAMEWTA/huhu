# Issue #21 决策记录

本文件记录 Issue #21「Web／手机 H5 统一 Host」进入规格前已定的架构与产品取舍。编号 D01–D12 供 [spec.md](spec.md)、[design.md](design.md)、[plan.md](plan.md) 与 `tasks/*.md` 引用。

- 基线：`main@b391f0a6993dc616db1ba985c9532411cac8a6f2`（2026-12-05）。Issue 调研基线 `ab05a941` 到 HEAD 的漂移见 [research.md §2](research.md#2-基线漂移对账ab05a941b391f0a6)。
- 来源：[Issue 快照](source/issue-21.md)、[需求简报](brief.md)、[复用台账](reuse.md)、[项目指令](../../../../AGENTS.md)，以及 Lead 在 `.agents/system/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md` 锁定的八项跨 Change 契约（下称“跨 Change 契约 N”）。
- 决定人：架构方案角色（Claude Code `claude-opus-5-5` high）按 Issue 已定方向与跨 Change 契约推导，Lead 验收。标“2026-12-06 已确认”的条目改变部署方操作、外部服务注册或安全默认值，必须在对应票开工前取得用户确认；确认结果写回本文件同一条目。
- 项目规则优先：Issue 或参考材料中出现兼容、迁移或保留旧入口的表述时，按 [AGENTS.md「未发布阶段：不做任何兼容」](../../../../AGENTS.md) 执行，本文件逐条注明。

## 总览

| 编号 | 决定 | 回应 | 主要票据 |
| --- | --- | --- | --- |
| [D01](#d01) | 新增薄装配包 `packages/workbench-app` 与独立 `apps/web`，共用根 `scripts/` Vite helper，同批删除 `apps/desktop/src/web` | Issue §3；brief 范围 2 | 02 |
| [D02](#d02) | `GatewayTokens` 增加必填 `purpose: "web" \| "tool"`；`#key=` 替换 `#invite=`；内存会话 24h 绝对期限、到期主动 abort、注销、限流 | Issue §5.1–5.3；brief 待决 1；跨 Change 契约 2 | 03 |
| [D03](#d03) | 共享函数 `stablePrincipal` 生成持久归属 `[vaultInstance, "web", webKeyId]`；`draftScopeId` 与草稿冻结恢复；多 MCP registry 聚合 | Issue §5.4、§4.1-7；跨 Change 契约 5 | 01、03、04 |
| [D04](#d04) | 根路径部署；直连 LAN 与 `publicOrigin` 分开校验；拒绝身份歧义；`/mcp` 在 SPA fallback 前分流；Host 配置单一写入口 | Issue §4、§6.1、§7.2 | 04 |
| [D05](#d05) | Headless Linux 的 `ServerCredentialProtection`：Vault 外受保护根密钥文件 `0600`，显式初始化，缺失或解密失败 fail-closed | Issue §9.2；brief 待决 5 | 06 |
| [D06](#d06) | 非安全上下文全仓修复：UUID v4 helper、全部 22 处剪贴板、全部 `!!endpoint.token`；会话授权流式下载；数据包区分服务器与本机 | Issue §8.1、§8.4、§8.5；research §3.4 | 01、07、08 |
| [D07](#d07) | Web HTML 预览使用 opaque-origin 沙箱路由；Mail OAuth 在 Web 中走 `publicOrigin` 服务器回调 ⚠ | Issue §8.5；brief 待决 3、4 | 08 |
| [D08](#d08) | 全模块深链与 SPA fallback 共用 `@huhu/contracts` 注册表；复用 T3 设计系统；桌面托管 Engine 退出即停止 LAN | Issue §6.1、§8.2、§8.3；brief 待决 2、6；跨 Change 契约 6 | 04、09 |
| [D09](#d09) | 新可见交互在对应 UI 票实施前须完成 `dev-prototype` 交互原型并获用户确认 | 跨 Change 契约 7 | 03、04、08、09 |
| [D10](#d10) | 上游核验诚实边界；澄清 #24/#25 中的上游路径 | brief 待决 8、9；跨 Change 契约 8 | 全部 |
| [D11](#d11) | 跨 Change 接口：启动顺序、插件启停事实源、#24 复用主体函数、共享 E2E 文件归属 | brief 待决 7；跨 Change 契约 1、3、4、6 | 01、02、04、10 |
| [D12](#d12) | CLI：`huhu serve` 同进程运行 Engine；`host`／`access` 只经本机 control；远程 `--engine` 只用 Tool Key | Issue §6.2、§6.3 | 05 |

<span id="d01"></span>

## D01 无环独立 Web 装配

**决定**

1. 新增 `packages/workbench-app`（包名 `@huhu/workbench-app`）。把 `apps/desktop/src/renderer/workbench.tsx` 的贡献注册、Provider、`WorkbenchApp` 与 `PluginFilter` 原样迁入，依赖 `@huhu/workbench` 与各插件的 `/ui` 子入口。插件和 `@huhu/workbench` 不得依赖它，包依赖保持 `ui → workbench → plugins/*/ui → workbench-app → {desktop renderer, web}` 单向。
2. 新增 `apps/web`（包名 `@huhu/web`）。迁入 `apps/desktop/src/web/{main.tsx,index.html}` 与 `apps/desktop/src/renderer/web-host.ts` 的浏览器部分（`browserEndpoint`、`joinBrowserWorkbench`），产出 `apps/web/dist`。构建它不启动 Electron。
3. `apps/desktop/scripts/workbench-vite-options.ts` 与 `pdfjs-viewer-assets` 插件迁到根 `scripts/workbench-vite-options.ts` 与 `scripts/pdfjs-viewer-assets.ts`，桌面渲染构建与 `apps/web/vite.config.ts` 共同引用。Lingui 配置路径、编辑器 alias、okScope、离线 emoji、PDF.js CMap／标准字体／WASM 规则不变。
4. 同批删除 `apps/desktop/src/web/`、`apps/desktop/vite.config.ts`、`apps/desktop` 的 `build:web` 脚本与 `out/web` 产物路径。桌面安装包改为携带 `apps/web/dist`，Engine 仍经 `HUHU_WEB_ASSETS_DIR` 或运行包内固定相对路径定位它（[D12](#d12)）。`tests/e2e/helpers/candidate-web-assets.ts` 同批改指新产物。
5. 迁移时必须保留 `PluginFilter`（配合 #25 修复 `contributions.ts` 首屏 `enabled === null` 时隐藏插件贡献）与 `useLayoutEffect` 内的 `appearance.bindVault(client.endpoint)`／`setForVault` 按 Vault 绑定外观逻辑（research §2.2，T3 之后的漂移）。

**理由**：插件依赖 `@huhu/workbench`，把 `WorkbenchApp` 放进基础包会形成环（research §3.3）。薄装配包只搬已有装配代码，不重写插件 UI，满足 Issue §3.1 与复用优先。

**替代方案**：① 把 `WorkbenchApp` 放进 `@huhu/workbench` 并改插件为注入式注册，需要改 10 个插件的依赖方向，范围过大；② 继续让 `apps/web` 相对导入 `apps/desktop/src/renderer`，Web 构建仍挂在桌面包内部，违反“独立构建、不留双轨”。比较见 [design.md 候选二](design.md#c2)。

**兼容处理**：不保留 `apps/desktop/src/web` 转发入口或旧产物路径。

<span id="d02"></span>

## D02 访问 Key 用途与浏览器会话

**决定**

1. `GatewayTokens` 记录增加必填 `purpose: "web" | "tool"`。`gateways.json` 改为带 `format: 2` 的严格 zod schema，写入沿用临时文件加 `rename` 的原子替换，新增文件权限 `0600`。读取失败、schema 不符或权限过宽时 Engine 不加载任何 Key 并给出明确错误，绝不把文件当空表覆盖。
2. **不做兼容（按 AGENTS.md）**：不写“缺省用途视为 tool”之类的读取分支。同批删除同一文件里的旧格式分支：`StoredMcp.transport` 只读字段与 `mcpRecoveryGeneration()` 的 `"legacy"` 代次。开发者已有的旧 `gateways.json` 会被拒绝加载，错误提示里写明删除后重建 Key。程序不删除该文件，也不删除任何 Vault 业务文件。
3. 只有 `purpose: "tool"` 的 Key 以 `http` 身份登记进 `TokenTable`，subject 为 keyId。`purpose: "web"` 的 Key 只进 `WebSessions` 的哈希索引，永不成为 `TokenTable` 中的 `http` 主体。
4. 浏览器链接 fragment 由 `#invite=` 一次切换为 `#key=`（回应 brief 待决 1）。前端在挂载前读取、写入短期内存、`history.replaceState` 清除，再 `POST /api/v1/session`（`Authorization: Bearer <WebKey>`）。同源登录请求可能携带已过期、已撤销或旧会话的 HttpOnly cookie：`POST /api/v1/session` 仅校验同源与 Web Key Bearer，忽略失效 cookie 并在签发新会话成功时吊销被替换的旧会话、覆写 cookie，不走业务端点的双凭据 400 拒绝。长期 Key 不写 `localStorage`／`sessionStorage`、日志、错误上报或 WS query。
5. `WebInvitations` 由 `WebSessions` 替换。保留随机 session token（32 字节 base64url）、SHA-256 哈希索引与每会话 `AbortController`，新增：
   - 绝对有效期，默认 24 小时（不滑动）。到期由内部计时器主动执行与注销、撤销相同的释放路径：移除索引、`abort()`，终止该会话的 HTTP 在途调用、WS、上传／下载句柄与预览授权。
   - `DELETE /api/v1/session`：同源校验后清 cookie 并结束当前会话。
   - 每 Key 最多 16 个并存会话，超出时结束最旧的一个；全实例最多 256 个，超出时拒绝新登录（429）。
   - 登录失败限流：同一来源地址 5 分钟内 10 次失败后返回 429 与 `Retry-After`；全局每分钟失败 120 次后同样限流。失败计数表有界，按时间淘汰。
   - listener 重新绑定或 Engine 退出时全部会话失效，原 Key 仍可重新登录。
6. Cookie 为 `HttpOnly; SameSite=Strict; Path=/`。名字带稳定 Host 标识 `hostTag`（`sha256(vaultInstance)` 前 12 位 hex）：HTTP 下为 `huhu-s-<hostTag>`；对外 origin 为 HTTPS（`publicOrigin` 以 `https:` 开头）时为 `__Host-huhu-s-<hostTag>` 并加 `Secure`。文档写明 cookie 按主机名而非端口隔离。
7. 同批删除 `web.invitations.*` 能力、`WebSharePanel` 的邀请 CRUD 与文案、`packages/kernel/test/web-invitations.test.ts` 及 E2E 中的邀请流程，改写为 Key 流程（[D11](#d11) 说明共享 E2E 文件的归属）。
8. Key 管理能力改名为 `access.keys.list`／`access.keys.create`／`access.keys.revoke`，输入输出含 `purpose`，替换 `gateway.tokens.*`，全部调用方同批切换。三项管理能力全部为 `exposable: false`，仅限授权工作台（桌面与 Web 会话）及本机 control 调用；Tool（`http`）身份调用 `list`、`create` 或 `revoke` 均一律拒绝（严格对齐 Issue §5.5 与 B08）。

**理由**：Issue §5 已定“简单 Key，不建账号”，用途区分保持现有“完整工作台”与“仅开放工具”的边界。只让 Tool Key 进入 `TokenTable`，类型层面就排除了“Web Key 冒充 Tool Bearer”。

**2026-12-06 已确认（低影响默认值）**：24 小时绝对有效期、每 Key 16 会话、两档限流阈值。用户未另行指定时按上述值实施。

<span id="d03"></span>

## D03 稳定操作主体、草稿归属与多 MCP registry

**决定**

1. 在 `@huhu/contracts` 新增共享规范化函数：

   ```ts
   /** 持久归属：跨会话、跨传输保持稳定。Web 会话归一到 Web Key。 */
   export function stablePrincipal(caller: Caller, subject: string): readonly [kind: string, subject: string];
   // web:<sessionId> + subject=webKeyId → ["web", webKeyId]；其它调用者 → [caller, subject]
   ```

   Web 会话认证后得到 ``{ caller: `web:${sessionId}`, subject: webKeyId, signal }``。运行时 caller 不变，上传句柄、事件 journal、终端连接仍按会话归属。
2. `Dispatcher.operationOwner` 改为 `JSON.stringify([vaultInstance, ...stablePrincipal(caller, subject)])`，即 Web 的持久回执归属为 `[vaultInstance, "web", webKeyId]`。写入、重试与 `readOperation` 使用同一函数，普通幂等 owner（`dispatcher.ts` 的 `subject === caller ? caller : [caller, subject]`）也经该函数生成。
3. `Dispatcher.filterKnowledgeEvent` 与 WS 授权改为接收 `(caller, subject)`，不再用 `subject: caller`。HTTP 的 `KnowledgeAccess.guard` 与事件过滤使用同一主体。Web 会话在 KnowledgeAccess 中的现有权限语义（非 `desktop` 所有者）本期不改，只统一主体。
4. **给 #24 的接口（跨 Change 契约 5）**：`TaskScanOccurrences` 及新 `PlanService`／`Occurrence` 的意图摘要改用 `stablePrincipal`，替换现有 `[owner, vaultId, principal.caller, principal.subject, intentId]` 中的 caller／subject 两项。#24 在自身重构中采用该函数，#21 不再改 `task-scan-occurrences.ts`。函数由 [01](tasks/01-shared-principal-and-contracts.md) 交付，可先于 #24 合入。
5. **多 MCP registry 聚合**：`boot.ts` 新建 `McpRegistries` 聚合对象，提供 `add(registry)`／`remove(registry)`／`hasPrincipal(caller, subject)`。私有回环 `McpSessions` 启动时登记；公开 Host 每个 listener 代次的 `McpSessions` 绑定时登记、停止时注销。`taskScanPrincipalCurrent` 改为查询聚合对象，不再只查 `serverRef.current`。
6. **草稿**：`GET /api/v1/bootstrap` 返回非秘密 `draftScopeId = base64url(sha256(["huhu-draft", vaultInstance, webKeyId]))`，前缀可区分 Host 与 Key，不暴露 keyId 本身。`browserDraftStorage` 以 `[vaultId, draftScopeId]` 为作用域：
   - 会话失效（到期／撤销／重启）时作用域**冻结**：保留已存草稿，停止写入与自动提交，界面标明“尚未保存到服务器”。不再执行 `switchBrowserDraftScope` 的立即清除。
   - 同一 Key 重新登录（`draftScopeId` 相同）后，逐个草稿读取服务器版本：版本未变时提示“恢复草稿”，版本已变时提示冲突并显示两侧内容，均由用户显式恢复。
   - 不同 Key 或不同 Host 的 `draftScopeId` 不同，不读取也不提交他人草稿。
   - 用户主动注销时询问草稿：保留、导出为文件或清除。Key 被撤销后，作用域保留到用户在登录页选择清除。
7. 断线或响应丢失时，客户端先按 `intentKey` 调 `GET /api/v1/operations` 查询原回执。发送邮件、SSH 执行等无法证明未发生的副作用保持“结果未知”，不自动重放。

**理由**：随机 session caller 进入持久 owner 会让重新登录后查不到回执（Issue §5.4），只给 subject 加 keyId 而 owner 仍含 caller 也不够（`dispatcher.ts:178`）。共享一个函数避免 #21、#24 各写一套规则。

<span id="d04"></span>

## D04 公开 Host 路由、Origin／反代策略与 `/mcp` 同端口分流

**决定**

1. **配置**：`PublicHostConfig = { enabled: boolean; bind: string; port: number; publicOrigin?: string }` 存于 `vault.runtimeDir/public-host.json`，内容为 `{ format: 1, vaultId, rootBinding, config }`，`0600`，原子写。沿用 `mcp-listener.json` 的物理实例绑定：Vault 复制到其他目录后配置不生效，避免复制的 Vault 自动对局域网开放。唯一写入口是 Engine 内的 `PublicHostConfigService`，桌面设置页（能力 `host.configure`，`exposable: false`、`desktopOnly: true`）与本机 control（[D12](#d12)）都调用它，禁止分别维护桌面与 Linux 两份配置。
2. **地址**：`bind` 支持 `127.0.0.1`、指定 IPv4／IPv6 地址、`0.0.0.0`、`::`。通配地址不显示为可点击 URL，界面列出实际网卡地址。端口被占用时直接报 `port-in-use`，不换端口。浏览器禁用端口沿用 `BlockedHttpPort`。
3. **根路径部署**：Web、API、WS、MCP 都在 origin 根下。子路径部署不在本期。
4. **入口校验**（公开 Host 专用 `checkPublicIngress`，私有回环的 `checkIngress` 不变）：
   - 直连：允许的 Host 来自实际绑定地址与端口（`WebListener.status().addresses`）。请求带任何转发头（现有 `FORWARDING_HEADERS`）时拒绝。
   - 反代：配置 `publicOrigin` 后，Host 等于其 `host` 的请求按反代处理。转发头一律忽略，不读取、不据此推断协议或客户端地址，也不授予本机权限。反代必须保留 Host。
   - 两类白名单分开判定：请求 Host 先决定走哪条规则，不在两者之间回退。
   - 浏览器写请求（非 GET／HEAD）与 WS 升级必须带 Origin 且等于匹配到的 origin。读请求允许无 Origin。
   - Tool Bearer 的 API 与 `/mcp` 可以没有 Origin。带 Origin 时必须等于匹配到的 origin，否则 403。
   - 在接受工作台 cookie 或 Tool Bearer 任一身份的业务端点（`/api/v1/call`、`/api/v1/capabilities`、`/api/v1/operations`）上，同一请求同时带 Web 会话 cookie 与 `Authorization: Bearer` 直接返回 400 `ambiguous-credentials`，不择一采用。`POST /api/v1/session` 为专用 Web Key 登录交换端点，不受此双凭据拒绝约束（见 [D02](#d02) 第 4 条）。
   - 不开放 CORS。
5. **路由顺序**（Node `http.Server` 请求分发，自上而下）：
   1. `/mcp`：Tool Bearer 专用，未启用 404 JSON，错误均为 JSON 或 MCP 协议响应。
   2. `/healthz`（进程存活，`200 ok`）与 `/readyz`（Engine 启动完成且公开 Host 运行中为 200，否则 503，正文只含 `ready`／`starting`／`closing`）。
   3. `/api/*`：会话路由（`POST`／`DELETE /api/v1/session`、`GET /api/v1/bootstrap`）、Capability HTTP（cookie 或 Tool Bearer 二选一）、邮件附件上传、传输句柄与预览授权（[D06](#d06)、[D07](#d07)）。未知 `/api/*` 返回 404 JSON。
   4. `/preview/*`：HTML 预览隔离路由（[D07](#d07)）。
   5. 静态资源目录（`assets`、`cmaps`、`standard_fonts`、`wasm` 及 emoji 资源目录），缺失返回 404 文本。
   6. SPA fallback：只对 [D08](#d08) 注册表中的路径返回 `index.html`，其余 404。WS 升级（`/ws/events`、`/ws/terminal/:sessionId`）在 `upgrade` 事件中按 Web 会话 cookie 授权。
6. **MCP 挂载**：从 `startEngineServer` 提取 `createMcpHttpHandler({ sessions, admit })`，私有与公开入口共用实现、`Dispatcher`、`TokenTable`、工具目录与 `gatewayTokens.mcpSignal()`。每个监听代次拥有自己的 `McpSessions` 实例与连接。公开入口的 `admit` 只接受 `TokenTable` 中 caller 为 `http` 的 Tool Key，不接受任务专用 MCP token（`TaskMcpCredentials`）、rendererToken、cliToken。MCP 恢复文件（`mcp-recovery.json`）按 `vaultInstance` 与 `credentialId` 绑定，公开与私有实例共用同一恢复存储与配额。
7. **启停**：`boot` 在私有回环入口、本机 control 与端点描述发布后再启动公开 Host（跨 Change 契约 6 的最后一步）。`BootOptions.publicHost` 取 `"required"`（`huhu serve`）或 `"optional"`（桌面托管与 `engine start`）。`required` 时启动失败、资源缺失或 Vault／私有状态不可写，Engine 清理后以非零码退出，不报 ready。`optional` 时失败写入状态，桌面设置页显示具体原因。关闭公开 Host 只终止该入口的会话、WS 与 MCP 连接，并从 [D03](#d03) 聚合对象注销其 registry，私有入口与任务通道不受影响。
8. 公开端口不提供 `/attach`、`/stop`、`/status`、rendererToken 或任何 control 数据，这些只在本机 Unix socket 上（`local-control.ts`）。
9. 状态展示：公开 MCP 显示真实对外 URL（优先 `publicOrigin`，否则实际 LAN 地址）；本机 MCP 地址（`mcp-listener.ts` 的 `127.0.0.1` URL）标为“仅本机”。

**替代方案**：转发头白名单（指定可信代理地址并读取 `X-Forwarded-*`）。本期未采用：固定 `publicOrigin` 加保留 Host 已能满足反代部署，且不需要信任任何转发值。代价是登录限流按反代的 socket 地址计数，由全局限流兜底；需要按真实客户端限流时另立 Change。

<span id="d05"></span>

## D05 Headless Linux `server` 凭据宿主

**决定**

1. 新增 `apps/engine/src/server-credential-protection.ts`，`ServerCredentialProtection implements LocalCredentialProtection`。`createModuleCredentialHost(vault, stateRoot, protection)` 接口不变，模块凭据业务不改。
2. 私有状态根 `HUHU_STATE_DIR`（`huhu serve --state-dir` 同义）必须是绝对路径且位于 Vault 之外，沿用 `createModuleCredentialHost` 现有的“不在 Vault 内”检查。默认值为 `$XDG_STATE_HOME/huhu`，未设置时为 `~/.local/state/huhu`；容器示例为 `/var/lib/huhu`。
3. 根密钥：32 字节随机值，文件默认 `<stateRoot>/credential-root.key`，可由 `HUHU_CREDENTIAL_KEY_FILE` 指向 Docker／systemd secret。要求是普通文件、属主为当前用户、权限不含 group／other（等同 `0600` 或更严）。
4. 数据密钥：每个 `keyId` 用 AES-256-GCM 包裹，加密密钥由 HKDF-SHA256（根密钥 + `keyId` + 命名空间 `HUHU.Workbench.ModuleCredentials.v1`）导出，包裹结果存于 `<stateRoot>/module-credentials/protected/<sha256(keyId)>.json`，`0600`，`wx` 原子创建。
5. Fail-closed：根密钥缺失、权限过宽、长度不符、解密失败一律抛 `LocalProtectionError("unavailable")`。不回退明文，不在内存保底，不自动生成新根密钥覆盖旧的。`create` 遇已存在的条目抛错，不覆盖。
6. 初始化只能显式进行：`huhu host init-credentials --state-dir <dir>` 以 `O_EXCL` 创建根密钥。文件已存在时拒绝。`huhu serve` 发现根密钥缺失时以明确错误退出，提示上述命令。
7. 桌面继续使用 `SystemCredentialProtection`（系统钥匙串），`desktopUserData` 路径不变。`boot` 新增 `moduleCredentialRoot` 选项：由 `--state-dir` 或 `HUHU_DESKTOP_USER_DATA` 二选一提供，provider 由宿主决定，不按平台猜测。Safe 主密码模型不变。

**2026-12-06 已确认**：根密钥是否改为“首次 `serve` 发现不存在且无任何已包裹条目时自动创建”。默认按显式初始化实施；备份文档必须写明丢失根密钥后已保存的模块凭据无法恢复，只能重新录入。

<span id="d06"></span>

## D06 浏览器能力与文件传输边界

**决定**

1. **UUID**：从 `packages/workbench/src/state/automation-navigation.ts` 的 `createPlanIntentId` 抽出 `randomUuidV4()`（`crypto.randomUUID` 可用时直接用，否则 `getRandomValues` 按 RFC 9562 设置版本与变体位），放在 `@huhu/workbench` 并导出。research §3.4 列出的全部直接调用（Ledger `Recurring.tsx` 3 处、SSH `QuickConnectionDialog`、`SshModule`、`TerminalHighlightSettings`、`SshTerminalWindow`、`WorkspaceRunView`）改用它；`createPlanIntentId` 改为调用它。`EngineClient.createRequestId` 的 32 位 hex 用于非 UUID 字段，保持不变，禁止用于 `z.uuid()` 字段。
2. **剪贴板**：在 `@huhu/ui` 新增 `copyText(text): Promise<"copied" | "unavailable" | "denied">`。顺序为宿主 `copyText`（桌面）→ `navigator.clipboard?.writeText` → 结果 `unavailable`。调用方据结果展示 T3 已有的复制回执，或打开手动复制框（可选中文本），不得在失败时显示“已复制”。research §3.4 的 22 处 `navigator.clipboard` 全部改走该 helper，粘贴（`ScopedTerminal` 的 `readText`）不可用时给出明确提示并保留键盘粘贴。
3. **宿主判断**：`EngineEndpoint` 改为判别联合 `host: { kind: "desktop"; token } | { kind: "browser"; sessionId; draftScopeId; generation }`，删除可选 `token`／`browserSessionId` 字段。research §3.4 表中全部 `!!endpoint.token`／`endpoint.token` 判断改为：原生能力看 `host()` 是否提供对应方法；服务器业务能力看能力发现与权限结果；只有连接方式差异（WS 子协议、错误文案）才看 `host.kind`。浏览器不注入 `window.huhuHost`。
4. **流式下载**：kernel 新增通用 `TransferHandles`。模块后端通过各自能力创建一次性、有期限（默认 10 分钟）、绑定当前会话 `signal` 的下载句柄，返回 `handle`（UUID v4）。浏览器以同源 `<a href="/api/v1/transfers/<handle>" download>` 交给浏览器下载管理器。路由校验 cookie 会话为句柄创建者，流式输出模块提供的 `ReadableStream`，带准确的 `Content-Type`、RFC 6266 `Content-Disposition`（`filename*`）、已知大小时的 `Content-Length`、`Cache-Control: no-store` 与 `X-Content-Type-Options: nosniff`。SSH `client-file-download.ts` 在没有 `showSaveFilePicker` 时改走该句柄，删除 32 MiB Blob 回退与常量。读取与版本校验仍在 SSH 后端。
5. **上传**：Notes 附件、Mail 附件（沿用 `/api/v1/mail/attachments/:handle`）、SSH 分块上传沿用现有路径。数据包导入的“从本机上传”使用 `TransferHandles` 的上传句柄（`PUT /api/v1/transfers/<handle>`，`application/octet-stream`，有大小上限）写入服务器私有临时区，再调用同一导入业务。
6. **数据包**：Web 中的导出／导入对话框明确提供“保存到服务器”（现有 Host 路径流程，路径标为“服务器路径”）与“下载到本机”／“从本机上传”两种目标，最终调用同一后端业务。
7. 句柄不接受客户端绝对路径，不是绕过登录的下载令牌。路径守卫、KnowledgeAccess、OperationLog 与预期版本继续生效。取消、过期、磁盘满、权限撤销都返回真实失败，不产生“空文件成功”。JSON API 的 8 MiB 上限（`MAX_BODY_BYTES`）不放大。

<span id="d07"></span>

## D07 Web HTML 预览隔离与 Mail OAuth 回调

**HTML 预览决定**

| 方案 | 隔离 | 单端口 | 复杂度 | 结论 |
| --- | --- | --- | --- | --- |
| A 同端口 `/preview/<nonce>/<Vault 相对路径>`，响应头 `Content-Security-Policy: sandbox allow-scripts` 等，iframe `sandbox="allow-scripts"` 不带 `allow-same-origin` | 文档为 opaque origin，无法读工作台 cookie、DOM、存储；单独打开该 URL 也被 CSP sandbox 强制隔离 | 是 | 中：nonce 授权、路径守卫、CSP 头 | **采用** |
| B 独立 origin（另一端口或子域） | 真正的跨源 | 否，违背同端口与根路径部署 | 高：额外监听、证书与反代配置 | 不采用 |
| C `blob:`／`srcdoc` 内联 | 依赖父页拼装，相对资源需全部内联 | 是 | 高：资源改写易漏 | 不采用 |
| D Web 中禁用预览，只看源码 | 无风险 | 是 | 低 | 不满足 E04，不采用 |

1. 能力 `notes.preview.grant`（Web 会话可调用）为当前已保存版本签发一次一页的 nonce（128 位随机），绑定会话 `signal` 与签发文档所在 Vault 路径，默认 10 分钟或会话结束即失效。nonce 是路径中的能力 URL，与 cookie 无关。opaque origin 的子请求本来就不会带 `SameSite=Strict` cookie。
2. `/preview/<nonce>/<path>` 只读 GET／HEAD，URL 根即 Vault 根（复刻桌面 `apps/desktop/src/main/preview-protocol.ts` 的路径模型），相对引用经同一路径守卫与 KnowledgeAccess 判定，越界返回 404。响应头为 `Content-Security-Policy: sandbox allow-scripts; default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self'; script-src 'self' 'unsafe-inline'; connect-src 'none'; form-action 'none'; frame-ancestors 'self'`，加 `Cache-Control: no-store`、`Referrer-Policy: no-referrer`、`X-Content-Type-Options: nosniff`。
3. 工作台 `apps/web/index.html` 的 CSP `frame-src` 改为 `'self'`，`connect-src` 去掉 `127.0.0.1` 条目。预览不接收 postMessage 指令，父页不向预览传 cookie、Key 或会话信息。
4. 桌面继续使用 `huhu-preview://` 协议。桌面与 Web 共用的纯函数（路径解析、MIME、CSP 字符串）抽到一个共享模块，两端各自只保留传输层。

**Mail OAuth 决定 2026-12-06 已确认**

1. 桌面不变：loopback 回调（`plugins/mail/src/engine/oauth-sessions.ts` 在 `127.0.0.1` 随机端口监听 `/mail/oauth/callback`），由 Electron 打开系统浏览器。
2. Web 会话中发起 OAuth 时，只有配置了 HTTPS `publicOrigin` 且部署方提供“Web 应用”类型 OAuth 客户端时才可用。回调地址固定为 `<publicOrigin>/mail/oauth/callback`，由公开 Host 路由交给 Mail 插件的 OAuth 会话处理，沿用现有 PKCE、`state` 校验与会话期限。授权页由浏览器在用户手势中直接打开（`window.open`），不经 Engine 的 `openBrowser`。
3. **需部署方操作**：在 Google Cloud Console／Microsoft Entra 为该客户端注册精确回调 URL `https://<你的域名>/mail/oauth/callback`，并通过环境变量 `HUHU_MAIL_GOOGLE_WEB_CLIENT_ID`、`HUHU_MAIL_GOOGLE_WEB_CLIENT_SECRET`、`HUHU_MAIL_MICROSOFT_WEB_CLIENT_ID`（变量名在 [06](tasks/06-server-credentials-and-linux-release.md) 文档中定稿）提供。HTTP LAN 与未配置 `publicOrigin` 时，Web 账户页显示“此 Host 未配置 Web OAuth 回调”及配置指引。IMAP 密码类账户不受影响。
4. 不把手机或浏览器的 `localhost` 当回调地址，不在公开 Host 上开放 `127.0.0.1` 回调监听。

**需用户确认**：是否接受“Web 中 OAuth 邮箱只在 HTTPS `publicOrigin` + 部署方自备 Web 客户端时可用，HTTP LAN 下只支持桌面端添加 OAuth 账户”。拒绝时可选的退路是本期 Web 不支持新建 OAuth 账户（已在桌面添加的账户在 Web 中照常收发）。

<span id="d08"></span>

## D08 全模块深链、T3 设计系统复用与桌面关闭语义

**决定**

1. **统一注册表**：`@huhu/contracts` 新增 `WEB_MODULE_ROUTES`，每项含 `module`（工作台模块 ID）与 `segment`（URL 首段），覆盖 `workbench.tsx` 注册的全部模块：`home`、`notes`、`tasks`、`inbox`、`ledger`、`mail`、`safe`、`homecli`、`ssh`、`automations`、`versioning`、`gateway`、`health`、`plugins`、`settings`（回应 brief 待决 2：本期全部覆盖）。服务端 `webAssetRoutes` 由它生成 fallback 模式（`/`、`/<segment>`、`/<segment>/*`），客户端 `parseWebLocation`／`formatWebLocation` 由它解析与生成，替换只认 tasks／notes 的 `browserLocation`。新增模块只改这一张表。插件停用时路径仍返回应用壳，由前端显示 `plugin-disabled` 状态，不返回 404。
2. **T3 复用**：H5 只用 #22 已落地的 `SlideDrawer`、`useNarrowNavigation`、`<820px` 断点、`data-control-toolbar`、`appearance.density`（`default`／`compact`／`touch`）、`DataTable` 与 CSS `@layer theme, tokens, base, vendor, components, shell, modules` 顺序。不新建 H5 布局组件库，新样式按设计系统分层归属。实施前端前执行 `zh-modern-web-guidance`。
3. **桌面关闭语义**（回应 brief 待决 6，沿用 Issue §6.1）：桌面托管的 Engine（`utilityProcess`，`temporary`）随桌面退出，其公开 Host 一并停止。桌面 attach 到常驻 Engine（`resident`）时，公开 Host 属于常驻 Engine，桌面退出不影响。设置页开启 LAN 时显示当前 Engine 模式和这一后果，并提示需要持续服务时改用常驻或 `huhu serve`。不偷装系统服务。
4. 桌面 attach 常驻 Engine 时只读取并展示其公开 Host 状态与配置，修改经同一能力写入常驻 Engine，不在桌面进程再起监听。

<span id="d09"></span>

## D09 UI／H5 交互原型前置门禁

**决定**：下列新可见交互在对应 UI 实施前，必须用 `dev-prototype` 在本 Change 的 `prototype/` 生成可交互原型，并在 `prototype-review.md` 记录用户对固定内容指纹版本的确认。后端、契约、独立 Web 装配、Headless、CLI、凭据、部署票不受此门禁阻塞。

| 原型 | 覆盖 | 阻塞的 UI 部分 |
| --- | --- | --- |
| P1 访问与 Host | Web Key 登录页（链接进入、输入、错误、限流、过期、撤销、草稿冻结提示与恢复）；注销确认（保留／导出／清除草稿）；“Host 与访问”设置页（LAN 开关、bind／port／publicOrigin、Engine 模式说明、Key 列表、按用途创建、一次性明文与复制链接、撤销确认、公开 MCP URL） | [03](tasks/03-access-keys-and-browser-sessions.md) 登录与注销界面；[04](tasks/04-public-host-routing.md) 设置页 |
| P2 手机 H5 | ≤819px 主从切换与返回、模块抽屉、Notes 小屏工具入口、表格／看板触摸等价操作、SSH／Homecli 终端控制条（Ctrl／Esc／Tab／方向键／粘贴）、安全区与软键盘；数据包“保存到服务器／下载到本机”选择、Web OAuth 不可用提示 | [08](tasks/08-browser-file-transfer-and-preview.md) 数据包与 OAuth 界面；[09](tasks/09-deep-links-and-h5.md) 全部 H5 布局 |

原型沿用 T3 设计系统与现有组件（[D08](#d08)），不另起视觉语言。原型内容变化后旧确认失效，按新指纹重新确认。

<span id="d10"></span>

## D10 上游核验诚实边界与路径澄清

1. `deepseek-harness@841f76d3` 已在本地 `temp/sources/deepseek-harness` 核验 9 个 D 系列路径与符号（[reuse.md §1](reuse.md#1-上游固定提交的核验状态)）。
2. `magpie@a8371c0b` 不在本地（浅克隆，只有旁证 `700f4127`）。文档中的 Magpie 引用均为“依据 Issue 固定 URL 引用”，复制源码前由实施者 `git fetch` 该提交并核对路径与行号，结果写入复用台账。未核对前不把 `onePort`、`webGuard` 等符号写成已在 `a8371c0b` 验证。#21 只借鉴其结构（单端口分流、分用途 Key），不复制 Go 实现，且 Huhu 同进程挂载，不复刻其本机反向代理。
3. `orca@272f5641`、`t3code@6a00740f`、`Cronicle@58594f35`、`Kestra@61fba498` 来自 #24 的参考资料。
4. DeepSeek Harness 的固定提交包含 `packages/boot/plugin-manager/src/index.ts` 与 `apps/web/tests/preview-boot.e2e.ts`。#24 快照引用 T3 Code 的 `apps/web/src/components/chat/ThreadAutomationsPanel.tsx`。Huhu 自己的 `apps/web` 由本 Change 新建。[上游对照](research.md#4-跨-change-耦合2524) · [#24 原文](../2026-12-05-issue-24-automations-refactor/source/issue-24.md) · [D01](#d01)

<span id="d11"></span>

## D11 跨 Change 接口与写入边界

1. **顺序**：推荐 `#25 → #24 → #21`（跨 Change 契约 1）。本 Change 的 [01](tasks/01-shared-principal-and-contracts.md) 不依赖 #25／#24，可先行合入，供 #24 采用 `stablePrincipal`。
2. **boot 顺序**（跨 Change 契约 6）：Vault／偏好 → 插件注册 → #25 内置插件期望状态激活 → #24 内置动作注册与 `ensureBuiltin` → 私有回环监听 → #25 外部扩展协调与 #24 获准外部动作注册 → #21 公开 Host 监听与 `McpRegistries` 登记。#21 在私有回环与外部协调完成后追加公开 Host 启动，不改前面各步。
3. **插件启停事实源**（跨 Change 契约 3、4）：公开 `/mcp`、`/api/v1/capabilities` 与 Web 工作台只读取 #25 的 `plugins.list` 投影（`desiredEnabled`、`selectionSource`、`runtimeState`、`reasonCode`）与 Dispatcher 的拒绝结果，不另建公开 Host 专用的权限或启停表。11 个内置插件的默认启停矩阵由 #25 定义，#21 不改。
4. **前端装配**：基础 `packages/workbench/src/contributions.ts` 保留在 `@huhu/workbench` 原包；#25 的 03 先完成 `contributions.ts` 首屏隐藏与 `PluginFilter` 改动后，#21 的 [02](tasks/02-standalone-web-assembly.md) 将 `WorkbenchApp`、`PluginFilter` 与 `appearance.bindVault` 整体搬入 `packages/workbench-app`，不重做。若该迁移早于 #25 06 合入，后续 UI 票使用迁后的组件位置。
5. **共享 E2E**：`tests/e2e/workflows/web-share.spec.ts` 由 #21 的 [03](tasks/03-access-keys-and-browser-sessions.md) 改写为 `tests/e2e/workflows/web-host.spec.ts` 并删除原文件。#25 已加入的用例按原断言迁入新文件，不丢弃。
6. **#24 接口**：`task-scan-occurrences.ts` 与新 `PlanService`／`Occurrence` 的主体摘要由 #24 改用 `stablePrincipal`。`task-scan-tools.ts` 的 `taskScanPrincipalCurrent` 回调签名不变，由 #21 在 `boot.ts` 中改为查询 `McpRegistries`，#24 不需改动该回调。

<span id="d12"></span>

## D12 CLI 管理面与本机 control 协议

1. `huhu serve --vault <path> [--listen <bind>:<port>] [--public-origin <url>] [--state-dir <dir>]`：在同一进程内调用 Engine 导出的 `runEngine()`（从 `apps/engine/src/main.ts` 提取），`mode: "resident"`、`publicHost: "required"`，主进程 PID 即 Engine（适合 systemd 与容器，不 fork 到后台）。带 `--listen`／`--public-origin` 时先经 `PublicHostConfigService` 写入配置再启动，与 `host configure` 同一入口。没有可用配置时报错退出。
2. 本机 control（`local-control.ts`，Unix socket，cliToken 鉴权）在现有 `/attach`、`/stop`、`/status` 之外新增有限操作：`GET /host`、`POST /host/configure`、`GET /access/keys`、`POST /access/keys`、`DELETE /access/keys/<keyId>`。直接调用 `PublicHostConfigService` 与 `GatewayTokens`，不提供调用任意能力的通用入口。
3. `huhu host status|configure|init-credentials` 与 `huhu access create|list|revoke`：先 `findOrStart` 取得该 Vault 唯一写者（已有 Engine 则连接，否则以 `temporary` 启动），再走 control。CLI 不直接改写 `gateways.json` 或 `public-host.json`。`access create` 只在本次输出中返回一次明文 Key 与完整 `#key=` 链接。`init-credentials` 只写状态根，不需要 Engine。
4. Windows 不提供 `host`／`access` CLI（control 依赖 `process.getuid` 与 Unix socket），桌面设置页负责管理。帮助文本如实说明。
5. 远程 `--engine <origin>` 扩展到配置的 `http(s)` origin，凭据只从 `HUHU_ACCESS_KEY` 读取 Tool Key，作为 Bearer 访问公开 Capability HTTP 与 `/api/v1/operations`，身份为 `http`。不读取本机端点文件中的 cliToken 发往远端，`fetch` 使用 `redirect: "error"`，不带凭据跨 origin 跳转。原有回环隧道写法不变。
6. 运行包自动定位编译后的 Engine 与 `apps/web/dist`（相对 CLI 入口的固定布局），正常部署不需要 `HUHU_ENGINE_ENTRY` 或 `HUHU_WEB_ASSETS_DIR`；两个变量仍可用于开发。

## 2026-12-06 用户确认

用户确认 D02 Web 会话有效期 24 小时，每 Key 16、每实例 256，同一来源每 5 分钟 10 次失败、全局每分钟 120 次。D05 采用显式 `huhu host init-credentials`，根文件 0600，缺根时阻止服务启动。D07 采用 HTTPS 与部署方自备 Web OAuth 客户端。 [原型确认记录](prototype-review.md#用户确认)
