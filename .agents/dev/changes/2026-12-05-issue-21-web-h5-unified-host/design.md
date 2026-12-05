# 一个 Engine 同时服务桌面、浏览器与外部工具

## 问题与约束

桌面已能用临时邀请分享一个 Vault。Linux 部署者还缺独立运行包，手机重新登录会失去原会话的操作归属，工具客户端只能从私有入口进入 MCP。三类调用者必须落到同一写者、Dispatcher、插件实例和 Automations 调度器。公开端口可直接暴露的权限小于本机控制口，入口怎样装配、凭据在何时失效，决定了能否安全共用业务代码。基线为 `b391f0a6`。[Issue 原文](source/issue-21.md) · [基线调查](research.md) · [决定 D01–D12](decisions.md)

## 调用者怎样使用

1. **桌面用户与 Linux 管理员。** 用户打开 Vault，在「Host 与访问」启用 LAN，看到实际网卡地址和当前 Engine 的寿命。桌面通过 `host.configure` 交给 Engine。管理员显式初始化服务凭据后，运行拟新增的 `huhu serve --vault <path> --listen 0.0.0.0:8080 --state-dir <dir>`。两条路都经 `boot`、同一个 `PublicHostConfigService` 和公开 listener。桌面 attach 到常驻实例后改变的是该实例的配置。端口占用在设置页或 CLI 中显示 `port-in-use`，前台服务清理并非零退出。[D04](decisions.md#d04) · [D12](decisions.md#d12)
2. **浏览器作者。** 作者打开带 `#key=` 的笔记深链或在输入页粘贴 Web Key。入口先清地址栏，再换 cookie，读取 `GET /api/v1/bootstrap`。在 `POST /api/v1/call` 写出前保存本次意图。响应丢失后按 `operationId` 或 `capability + intentKey` 查询 `GET /api/v1/operations`。过期时冻结未提交正文。同一 Key 重新进入后核对服务端版本，由作者恢复草稿或处理冲突。换 Key 产生不同作用域。[D02](decisions.md#d02) · [D03](decisions.md#d03)
3. **工具使用者。** 管理员启用 MCP 插件、监听开关并开放所需工具，把 Tool Key 交给已配置请求头的客户端。客户端用 Bearer 在同一 origin 的 `/mcp` 初始化、`tools/list` 并调用已开放能力。脚本用 `HUHU_ACCESS_KEY` 调 `huhu capabilities list --engine https://huhu.example.org`，随后通过 `call` 和 `operation` 走公开 Capability HTTP。两种传输各自保留现有的授权与回执绑定。其他 Key 无法读取这些回执。[D04](decisions.md#d04) · [D11](decisions.md#d11) · [D12](decisions.md#d12)

## 形态

### 无环工作台与一次业务装配

下图箭头从导入方指向依赖方。应用层只装配贡献。Web 构建产物位于 `apps/web/dist`，桌面包和服务包从同一产物取资源。

```mermaid
flowchart TD
  desktop["apps/desktop renderer"] --> app["@huhu/workbench-app"]
  web["apps/web"] --> app
  app --> plugin["plugins/*/ui"]
  app --> workbench["@huhu/workbench"]
  plugin --> workbench
  plugin --> ui["@huhu/ui"]
  workbench --> ui
  workbench --> contracts["@huhu/contracts 浏览器可用契约"]
  desktopBuild["桌面 renderer 构建"] --> vite["根 scripts 的 Vite 与 PDF.js 资源规则"]
  webBuild["apps/web 构建"] --> vite
```

`WorkbenchApp`、Provider、`PluginFilter` 和 `appearance.bindVault` 随装配包整体迁入。桌面入口保有 preload、窗口和退出保存语义，Web 入口拥有地址栏、cookie 和 bootstrap。共享装配只引用包内或下层的纯导航函数。实际 Web 导入闭包只含 UI/shared。两份构建共同携带编辑器别名、Lingui、离线 emoji、PDF.js CMap、标准字体和 WASM。[D01](decisions.md#d01)

物理 Vault 的写者锁归 `boot`。装配顺序为 Vault/偏好 → 插件注册 → #25 内置插件期望状态激活 → #24 内置动作注册与 `ensureBuiltin` → 私有回环入口 → #25 外部扩展协调与 #24 获准外部动作注册 → #21 公开 Host 与 `McpRegistries` 登记。私有端点描述和支持平台的本机 control 就绪才接入公开请求。`PublicHostConfigService` 为唯一写者，在 `public-host.json` 原子保存格式 1、Vault 与物理根绑定及 `{enabled, bind, port, publicOrigin?}`，权限 `0600`。状态同时给出请求配置、实际监听代次/地址或失败原因，串行处理重配。复制的 Vault 不沿用原物理目录的公开配置。`required` 启动失败释放全部已取得资源，`optional` 单独报告公开服务错误。停止先拒绝新接入，再结束该代连接，最后由 Engine 原有关闭流程释放写锁和端点。[D04](decisions.md#d04) · [D08](decisions.md#d08) · [D11](decisions.md#d11)

### 同端口分流与鉴权顺序

公开 listener 先匹配已配置的目标 Host，确定本次使用的 origin。直连只接受实际绑定地址与端口并拒绝转发头。反代只接受配置的 `publicOrigin.host`，代理保留 Host，Engine 忽略转发值。随后按路径、方法或 upgrade 选择下表的认证方式。在可接受工作台 cookie 或 Tool Bearer 的业务端点（`/api/v1/{call,capabilities,operations}`）上，Cookie 与 Bearer 同时出现返回 400 `ambiguous-credentials`；`POST /api/v1/session` 仅校验同源与 Web Key Bearer，忽略失效 cookie 并在成功时替换旧会话，不触发 400。浏览器写请求与 WS 必须携带精确同源 Origin。原生工具可省略 Origin，提供时须匹配。通过校验后才进入业务 handler。私有 listener 单独执行 `checkIngress`。[D04](decisions.md#d04)

| 公开入口，按分发顺序 | 输入和结果 |
| --- | --- |
| `/mcp` | Tool Bearer → `createMcpHttpHandler({sessions, admit})` → 现有 `McpSessions`。关闭返回 404 JSON，错误保留 MCP/HTTP 状态。 |
| `/healthz`、`/readyz` | 只返回存活或启动状态。就绪必须是 Engine 与该公开 listener 均已可服务。 |
| `/api/v1/session`、`/api/v1/bootstrap` | POST 验同源与 Web Key Bearer（忽略失效 cookie、成功时替换旧会话并覆盖 cookie），DELETE 验当前会话并清 cookie，GET bootstrap 验 cookie。 |
| `/api/v1/{call,capabilities,operations}` | cookie → Web principal，Tool Bearer → `http` principal。共用 `registerCapabilityHttp` 和 Dispatcher 对实际插件、知识和工具开放的判定。 |
| `/api/v1/mail/attachments/:handle`、`/api/v1/transfers/:handle` | 会话与所属句柄同时成立才传输。其余未知 `/api/*` 返回 JSON 404。 |
| `/preview/<nonce>/<path>`、精确 `/mail/oauth/callback` | 分别检查文档 grant 和服务端 OAuth 事务，在静态资源和 `/mail/*` 模块回退前处理。 |
| 随包静态目录、模块深链 | 资源缺失 404。最后才为 `/`、已登记模块及子路径返回无业务数据的应用壳。 |
| Node `upgrade` 事件 | 仅 `/ws/events`、`/ws/terminal/:sessionId`。同源 cookie 加会话 lifetime，终端另查归属。其余升级拒绝。 |

每个监听代次独立拥有活动 MCP 连接。`boot` 将私有和已成功启用的公开 registry 加入 `McpRegistries`，供 `taskScanPrincipalCurrent` 查实际存活主体，并保留现有非 MCP token 活性判断。停用/重绑先摘除该代再关闭连接。共用 Dispatcher、TokenTable、工具目录、配置代次信号及恢复存储。`mcp-recovery.json` 的恢复证明、代次、`vaultInstance`、`credentialId` 和配额由同一存储仲裁，两入口并发恢复只允许一次消费生效。私有任务 token 限于批准的任务通道。[D03](decisions.md#d03) · [D04](decisions.md#d04)

### Key、会话与操作主体的生命周期

| 当前状态 | 事件 | 新状态与可观察结果 |
| --- | --- | --- |
| 无 Key | 授权管理者创建并指定 `purpose` | `GatewayTokens` 原子存哈希、稳定 ID 和元数据。私有文件格式 2，明文仅本次返回。Tool 登记 TokenTable，Web 进入对应哈希索引。 |
| Web Key 有效 | 同源换会话 | `WebSessions` 保存独立随机 session 的哈希、时间、Key、代次和 AbortController。每 Key 上限 16，替换最早会话。全局 256 满拒绝新登录。 |
| 会话活动 | 业务请求或订阅 | 临时资源沿用 `web:<sessionId>`，subject 为 `webKeyId`。持久调用经 `stablePrincipal(caller, subject)` 归一为 `[vaultInstance, "web", webKeyId]`。HTTP 与 WS 知识过滤消费同一对 caller/subject。 |
| 会话活动 | 注销、达到 24 小时绝对期限 | 摘除该会话索引、清计时器、主动 abort 在途 HTTP、WS、传输与预览。注销清除 cookie。后台 SSH/Agent 作业由模块依原规则管理。 |
| Key 有效 | 撤销或 Host 重绑/退出 | 撤销永久结束该 Key 及其派生访问。重绑/退出仅结束相应监听代次的会话。原 Key 可重登，形成新 session。 |
| 草稿活动 | 无网、会话失效或登录其他 Key | 保留本地检查点，标为「尚未保存到服务器」，冻结失效作用域的写入与自动提交。bootstrap 提供由物理实例和 Key 得出的非秘密 `draftScopeId`。 |
| 草稿冻结 | 原 Key 重认证 | 按 `[vaultId, draftScopeId]` 读取，核对服务器版本后显式恢复或展示两侧冲突。注销可保留、导出或清除。新 Key、新实例隔离。 |
| 状态未知 | 写响应丢失 | 用原 `intentKey` 或 `operationId` 查回执，重新验证当下权限。发信、SSH 执行等仍未知时显示「结果未知」，等待人处理。 |

登录失败按 socket 地址五分钟 10 次、全局每分钟 120 次有界计数，限流返回 429 和 `Retry-After`。Cookie 为 `HttpOnly`、`SameSite=Strict`、`Path=/`，名称带物理实例哈希前 12 位。HTTP 用 `huhu-s-<hostTag>`，HTTPS 对外 origin 用 `__Host-huhu-s-<hostTag>` 和 `Secure`。同域不同端口共用主机 cookie 作用域。已有会话或持失效 cookie 的浏览器打开新 `#key=` 链接或输入 Key 登录时，`POST /api/v1/session` 仅以 Web Key Bearer 鉴权，忽略失效 cookie；若旧 cookie 指向仍活跃的会话，前端先按当前草稿作用域冻结/保留草稿，服务端签发新会话时吊销被替换会话并覆盖 cookie。[D02](decisions.md#d02) · [D03](decisions.md#d03) · [Cookie 的作用域](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies)

### 二进制句柄、HTML 和 OAuth

- **文件。** 模块先检查业务权限、归属、路径和预期版本，签发默认十分钟的一次性 UUID v4 句柄。Kernel 的 `TransferHandles` 绑定签发会话和 signal。浏览器 GET `/api/v1/transfers/<handle>`，校验当前 cookie 后独占领取，流按背压交给浏览器下载管理器。响应给准确类型、安全文件名及 `filename*`、已知长度、`no-store`、`nosniff`。并发领取只有一次成功。取消、超时、撤权或磁盘失败中断流并清临时文件，重新请求须获新授权。数据包上传走有上限的二进制 PUT，落私有临时区后接 `vault.importPackage`。服务器路径导出和浏览器下载共用 `vault.exportPackage`。Notes/Mail/SSH 的既有附件和版本、哈希检查继续属于模块，JSON 上限为 8 MiB。[D06](decisions.md#d06)
- **HTML。** `notes.preview.grant` 只为已保存版本、已授权文档和相对资源签发 128 位 nonce，跟随当前会话，默认十分钟。GET/HEAD 对每个请求重新核对 grant、Vault 路径守卫和 KnowledgeAccess，越界返回 404。nonce 只授权该预览。iframe 与直接访问响应都以 `sandbox allow-scripts` 建立 opaque origin，省略 `allow-same-origin`。响应 CSP 的 `default-src 'none'`、资源允许项、`connect-src 'none'`、`form-action 'none'`、`frame-ancestors 'self'` 按 D07 生效，配合 `no-store`、`no-referrer`、`nosniff`。能力 URL 不进入诊断。父页不向 iframe 传凭据或接受其命令。工作台 CSP 用 `frame-src 'self'`。桌面继续用 `huhu-preview://`，共享路径解析与 MIME。验收须同时看到授权相对图片可读与父页/其他文档隔离。[D07](decisions.md#d07) · [CSP sandbox](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/sandbox)
- **外部邮箱授权。** 桌面保有 loopback 回调。Web 由用户手势打开授权页，只有部署方配置 HTTPS `publicOrigin`、Web 客户端和精确注册的 `/mail/oauth/callback` 时开放。回调依据服务器保存的 PKCE、state、有效期与发起会话完成一次事务。会话结束、state 不匹配或地址未注册时不保存凭据。普通 HTTP LAN 可使用已配置账号与 IMAP 密码流程。Web OAuth 的部署取舍是 D07 待确认项。[D07](decisions.md#d07)

### Linux 凭据宿主和本机 control

桌面向 `createModuleCredentialHost` 提供 userData 和系统钥匙串，服务端提供 Vault 外绝对 `stateRoot` 和 `ServerCredentialProtection`。业务模块只调用 `LocalCredentialProtection.read/create/remove`，Safe 主密码继续在既有后端处理。服务根按 `--state-dir`/`HUHU_STATE_DIR` 或 XDG 默认确定。显式 `huhu host init-credentials` 用排他创建初始化 32 字节根密钥。可向 `HUHU_CREDENTIAL_KEY_FILE` 指定宿主 secret，验证普通文件、属主及最多 `0600` 权限。HKDF-SHA256 以根密钥、keyId 和既有命名空间派生包裹密钥，AES-256-GCM 包裹模块数据密钥，每次包裹使用新 nonce。私有目录内以 `sha256(keyId)` 命名条目，完整发布且拒绝覆盖。根密钥缺失/过宽、密文认证失败走 `LocalProtectionError("unavailable")`。只有保全根密钥与匹配状态才可恢复已有凭据。[D05](decisions.md#d05)

本机 Unix socket 校验同用户受保护的端点与 cliToken。`GET /host`、`POST /host/configure`、`GET /access/keys`、`POST /access/keys`、`DELETE /access/keys/<keyId>` 只委托给对应服务，服务持有 Vault 唯一写权。既有 `/attach`、`/status`、`/stop` 继续限于本机。除显式根密钥初始化外，离线管理经 `findOrStart` 取得 writer 后才更改配置。Windows 在桌面设置中管理。远程 CLI 限定显式 origin、环境中的 Tool Key、`redirect: "error"`。纯回环隧道保有原有凭据语义。[D12](decisions.md#d12)

## 候选比较与取舍

| 结构选择 | 调用方承担什么 | 状态归属、成本与决定 |
| --- | --- | --- |
| 同进程挂载两个入口，或在公开端口反代私有 Engine | 直接挂载时，客户端只选路径和凭据。内部反代还要传递身份、取消和恢复归属。 | 采用直接挂载。连接表分代次，恢复存储和执行器单一。代价是要从现有 Node HTTP 分支抽出 MCP handler。反代会把本机信任规则带入公开转发链。 |
| <a id="c2"></a>薄应用装配包，或将所有插件改为向基础 workbench 注入 UI | 两个应用入口都只导入一个 `WorkbenchApp`。基础包注入方案要求每个调用方理解插件注册、装载时序和构建边界。 | 采用薄包。业务代码、T3 组件和宿主接口已有直接消费者，迁移集中于装配与构建。直接把 WorkbenchApp 搬到底层会形成环。 |
| 稳定 Key 对应短期 session，或所有资源直接绑定 Key | 前者在重新登录时需查回执、核对草稿。后者无法单独退出一部手机或取消其上传。 | 采用前者。把长期凭据、连接资源和持久账本划给不同寿命的所有者。每次重绑要重新登录，能准确终止旧连接。 |
| 同端口受控预览，或独立预览域名/端口 | 同端口只需一个访问地址。独立站点还需配置 DNS、TLS 及第二套资源授权。 | 采用 opaque-origin 沙箱与短期 grant，将复杂度集中在预览协议。代价是必须实测相对资源和直接打开 URL 两种沙箱边界。 |

`PublicHostConfigService` 的接口足够深，调用方只交配置并读实际状态，感知不到写者锁、实例绑定、重绑和连接清退。`stablePrincipal` 只处理跨会话身份，没有权力延长任何一次连接。`TransferHandles` 只管理传输所有权与寿命，读取版本和数据的知识仍在对应模块。DeepSeek Harness 的启动与路由装配可供对照。Magpie 仅按 Issue 固定 URL 引用，复制前须取得指定对象再核对。[复用台账](reuse.md) · [D10](decisions.md#d10)

## 接受的权衡与开放问题

- LAN HTTP 提供同网段设备可达性，链路以明文传输。互联网部署使用 HTTPS 反代。文件传输与手动复制须在非安全上下文实测。反代按 socket 看到的来源地址限流，部署者须考虑共享代理的失败配额。[D04](decisions.md#d04)
- 部署者能否接受显式初始化根密钥，以及 Web OAuth 仅在自备 HTTPS 回调和 Web 客户端时可用？会话期限、数量和限流使用 D02 默认提案，确认归入原决定。仅影响相应切片。P1/P2 的新交互须取得具体指纹版本的用户确认。[D02](decisions.md#d02) · [D05](decisions.md#d05) · [D07](decisions.md#d07) · [D09](decisions.md#d09)
- MCP 恢复配额、沙箱内相对资源、软键盘与后台重连在真实 listener、Android Chrome、iPhone Safari 上验证。部署前须以 SDK 1.32.2 的实际协商协议与客户端组合记载支持范围。[验收矩阵](spec.md#acceptance)

## 下一步实现

先交付共享主体契约和可执行的归属样例，使 #24 的计划与发生意图、#21 的回执写入和查询使用同一个函数。[01 共享主体与契约](tasks/01-shared-principal-and-contracts.md)
