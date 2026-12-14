# Issue #21 统一 Host 的行为规格

**已签原型**　`9ea7d6ddbf62`，2026-12-06 用户确认。[原型入口](prototype/index.html) · [签收范围](prototype-review.md#用户确认)

## 问题与目标体验

桌面用户需要在手机或另一台电脑继续编辑刚打开的 Vault。Linux 管理员需要在没有图形桌面的机器上提供相同工作台。外部工具需要同一对外地址，并只看见获准开放的能力。一个 Host 管理一个物理 Vault，Electron、电脑 Web、手机 H5 与授权工具使用它的同一份数据、写者、插件和调度器。

两条交付旅程分别从「桌面打开 Vault → 开启 LAN」和「Linux 安装运行包 → 启动前台服务」开始，都要走到访问 Key、浏览器读写、同端口工具调用。后一条还要实际走过重启、反代和备份恢复。[Issue 原文与讨论](source/issue-21.md) · [架构理由](design.md) · [实施计划](plan.md)

## 依据、基线与现状

来源为 2026-12-03 更新的 Issue #21、0 条评论及已归档的 JSON。规格采用 2026-12-05 的 `main@b391f0a6993dc616db1ba985c9532411cac8a6f2`。对比 Issue 基线 `ab05a941`，有 189 个提交，1,071 个文件变化。下表记录该次调查时的入口。12 月 7 日复核时，`packages/workbench-app` 与 `apps/web` 已存在，`boot.ts` 仍创建旧 `WebShareService`。01/02 的完成证据与 03–09 的剩余接线、联验分列在[计划](plan.md)和[父批次接续](../process_2026-12-05-program-issues-21-24-25/handoff.md)。[来源说明](source/README.md) · [漂移对账](research.md#2-基线漂移对账ab05a941b391f0a6) · [项目规则](../../../../../../../AGENTS.md)

| 区域 | 在此基线实际存在的行为，以及本期差距 |
| --- | --- |
| Engine 和 CLI | `apps/engine/src/main.ts`、`boot.ts`、桌面 `EngineSupervisor` 已能启动/attach。`WebShareService` 已能在桌面开启 LAN 分享。`startEngineServer` 上的 MCP 和 `/healthz` 属回环入口。boot 没有按公开配置自动监听，无公开 `/readyz`。CLI 的显式 `--engine` 仅支持回环隧道。 |
| 认证和操作 | `GatewayTokens` 只存哈希、未分用途，`WebInvitations` 以 generation 管理邀请/会话，没有绝对到期和注销。`operationOwner` 含随机 caller，`filterKnowledgeEvent` 当前以 caller 代 subject，`browser-drafts.ts` 换 scope 会清草稿。现有 `taskScanPrincipalCurrent` 只看私有 server registry 和有效 token。 |
| 装配与界面 | `apps/desktop/src/web/main.tsx` 已共用桌面 `WorkbenchApp`，构建在 `out/web`。装配包与独立 Web app 待建。`browserLocation`、`webAssetRoutes` 的业务回退只有 tasks/notes。#22 已有 T3 抽屉、820px 断点、工具条、密度、DataTable 和样式层，桌面装配新增按 Vault 的外观绑定。 |
| HTTP LAN | Ledger/SSH 直接生成 UUID，Safe、Notes 有手动复制基础。调查清单含 22 处剪贴板使用/条件与别名调用，涉及 `WebSharePanel`、`CliSection`、`ReviewDiff`、`TerminalView` 和新增的 Homecli `WorkspaceDirectory`、`ScopedTerminal`。宿主推断还包括 Mail、Tasks、Notes、Dashboard 及终端传 token。需逐一核对实际调用，含装配和 #24 更新后的消费者。 |
| 文件与凭据 | 无 FilePicker 的 SSH 下载上限 32 MiB，并在页内拼 Blob。Mail 已有二进制上传，数据包能力当前有 `desktopOnly` 和工作台 caller 限制。HTML 只走 Electron 的 `huhu-preview:`。Mail OAuth 用 loopback。本机模块凭据依赖 userData/系统钥匙串，尚无 server provider。 |
| 复用与版本 | SDK 锁定 `@modelcontextprotocol/sdk@1.32.2`。已有 `web-share.spec.ts` 和 `web-terminal-widgets.spec.ts` 是桌面分享基线。服务包、真实非安全上下文与手机需独立取证。 |

Huhu 实现先于上游复刻。DeepSeek Harness 固定树 `841f76d3` 的 9 个路径已在本地核验，用于 CLI/桌面共用启动、路由组合和静态资源。其 MCP 包用于连接外部服务。复用台账已核验 Magpie `a8371c0b` 的 7 个固定文件，含单端口分流与分用途 Key。#24/#25 的 `packages/boot/plugin-manager/...`、`apps/web/tests/preview-boot.e2e.ts`、`ThreadAutomationsPanel.tsx` 均为上游路径。后续复制时按固定提交写入复用台账。[DeepSeek Harness 固定源码](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/apps/cli/src/profile-boot.ts) · [Magpie 的 Issue 固定引用](https://github.com/yetone/magpie/blob/a8371c0b93818a180e5e8888ca0ea8aab349f4b3/internal/gui/web.go) · [本地核验状态](reuse.md#1-上游固定提交的核验状态) · [D10](decisions.md#d10)

## 场景与行为契约

<a id="host"></a>

### 在桌面或 Linux 提供同一个 Vault

- 桌面默认本机使用。用户开启 LAN 时设置 `enabled/bind/port/publicOrigin?`，看到实际网卡地址、端口、Engine 模式与寿命。支持回环、指定 IPv4/IPv6 与通配监听。可点击 URL 使用可访问的地址。端口占用和浏览器禁用端口给出具体原因。桌面托管的 temporary Engine 退出即停 LAN，attach 到 resident 的桌面退出后服务继续运行。
- `PublicHostConfigService` 负责唯一配置、应用和状态。`public-host.json` 格式 1 与 `vaultId/rootBinding` 绑定，私有权限原子发布。写者冲突拒绝第二实例。复制至不同目录须重新配置。修改 bind/端口只经桌面 `host.configure` 或本机 control，Web 可看状态。公开 MCP URL 取匹配的外部地址，私有 MCP 地址显示「仅本机」。
- 两种宿主都调用 `boot`。按「Vault/偏好 → 注册插件 → #25 内置插件期望激活 → #24 内置动作注册并确保计划 → 私有回环 → #25 外部扩展协调与 #24 获准外部动作注册 → #21 公开 Host 与 `McpRegistries`」接线。`huhu serve` 的 `required` 模式在资源缺失、监听失败、私有状态或 Vault 不可写时清理并非零退出。`optional` 模式报告公开失败，保有本机工作台。终止时先停止接入并取消在途连接，释放端点、socket、锁。resident 在所有浏览器关闭后继续调度。[D04](decisions.md#d04) · [D08](decisions.md#d08) · [D11](decisions.md#d11)

<a id="web-app"></a>

### 独立 Web 与宿主能力

- `packages/workbench-app` 装配现有插件 UI、Provider、`PluginFilter`、`appearance.bindVault`/`setForVault`。`apps/web` 和桌面 renderer 各自导入它。插件与基础 workbench 的依赖指向下层。Web 只导入浏览器可用的闭包，独立构建出 `apps/web/dist`，桌面和 Linux 包携带同一份结果。
- Vite helper 及 PDF.js 资源插件迁到根 `scripts/`。编辑器、Lingui、emoji、CMap、标准字体、WASM 随包离线可用。bootstrap/About 显示 Vault、连接状态、Host/Web 版本和实际能力。旧 `apps/desktop/src/web`、旧 Vite 入口、`build:web`、`out/web` 及其打包脚本、fixture 引用同批替换/清除。
- `EngineEndpoint.host` 以 `kind` 判别桌面 token 与浏览器 `sessionId/draftScopeId/generation`。协议差异用 `kind`，系统窗口/目录选择等看 `host()` 方法，服务端业务由能力发现和实际授权决定。Web 不注入 preload。按钮标出服务器执行位置，原生能力有等价入口时提供入口，权限或宿主缺失时解释具体原因。
- 在真实 LAN HTTP 上，UUID v4 字段用共享 `randomUuidV4`，原生缺失时从 `getRandomValues` 置 v4/variant 位。`createRequestId` 的 32 位 hex 仅作普通 ID。22 处剪贴板使用按功能走宿主/浏览器/手动复制。`copied` 只在写入成功后显示，API 缺失与拒绝分开反馈。终端读剪贴板缺失仍允许键盘粘贴。Safe 加解密在服务端，SSH 复用现有哈希。[D01](decisions.md#d01) · [D06](decisions.md#d06) · [HTTP 审计清单](research.md) · [剪贴板 API](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText)

<a id="identity"></a>

### 用 Key 登录、注销、重试与恢复

| 凭据 | 接受的入口与授权效果 |
| --- | --- |
| Web Key | 只在同源 `POST /api/v1/session` 的 Bearer 中交换短期浏览器 cookie（该登录端点忽略失效 cookie、成功时替换已有会话并覆盖 cookie，不触发业务端点的双凭据 400）。工作台仍受 KnowledgeAccess、宿主能力和只读约束。 |
| Web session | bootstrap、工作台 API、WS 和本会话的附件、传输、预览签发。不能作为 `/mcp` Bearer。 |
| Tool Key | 在公开 HTTP 和 `/mcp` 按工具开放配置鉴权。只此用途进入 `TokenTable` 的 `http` 身份。不能登录工作台。 |
| rendererToken、cliToken、任务专用 MCP token | 各自用于既有私有入口和获批任务。公开端口拒绝三者。 |

创建 Key 时 `purpose: "web" | "tool"` 必填。`gateways.json` 格式 2、严格 schema、原子写、`0600`。持久化只存哈希和元数据。损坏、缺 purpose、权限过宽都拒绝加载和覆写并提示本机处理。新增 Key 得到新 ID，明文仅第一次创建返回。Web 用 `#key=` 或输入框，页面挂载前取出并立即 `replaceState` 清 fragment，保留深链。即使登录失败，地址栏也已清除 Key。长期 Key 仅短期内存在，日志、存储、错误、WS query 和普通启动输出中均须排除。凭据越权返回明确拒绝。管理用 `access.keys.{list,create,revoke}`，三项全部为 `exposable:false`，仅授权桌面、Web 工作台与本机 control 可调用，Tool（`http`）身份调用任一项均拒绝。

会话由独立 32 字节随机 token 派生，内存只保存 session token 的 SHA-256 哈希、sessionId、webKeyId、创建/到期时间、代次和取消信号。24 小时绝对期限到点主动终止。每 Key 最多 16 个并存会话，达到上限先回收最早会话。实例满 256 个拒绝新登录。失败限流按单来源五分钟 10 次或全局每分钟 120 次，429 附 `Retry-After`，计数过期淘汰。cookie 带 `HttpOnly`、`SameSite=Strict`、`Path=/`。`hostTag` 取 `sha256(vaultInstance)` 的前 12 位十六进制。HTTP 名为 `huhu-s-<hostTag>`，HTTPS 对外 origin 使用 `__Host-huhu-s-<hostTag>` 并加 `Secure`。浏览器按主机名发送 cookie，不以端口隔离。注销、到期只结束自身。撤销 Key 结束其全部会话。监听重绑、重启结束该代会话。撤销及时中断活动的 HTTP/WS/句柄。重启后原有效 Key 能再登录。[D02](decisions.md#d02)

操作写入、普通幂等、重试和查询共用 `stablePrincipal(caller, subject)`。Web 持久 owner 为 `[vaultInstance,"web",webKeyId]`，其他 caller 保有其种类和 subject。上传、事件 journal、终端连接保有 `web:<sessionId>`，结束连接不擅自删除后台会话。#24 的 `TaskScanOccurrences`、新 `PlanService/Occurrence` 意图摘要消费同一函数。HTTP 知识读写、回执、WS 知识事件及下载均按当前主体/权限过滤。响应丢失先用 `operationId` 或 `capability + intentKey` 查原回执。不能证明尚未执行的副作用显示「结果未知」。

bootstrap 返回非秘密 `draftScopeId`，对序列化元组 `["huhu-draft",vaultInstance,webKeyId]` 取 SHA-256，再以 base64url 编码。浏览器按 `[vaultId,draftScopeId]` 隔离。弱网保留本地检查点。确定会话失效时冻结，停止写入/自动提交。重登同 Key 而服务器版本未变，用户可显式恢复。已变则显示两侧冲突。其他 Key/Host 看不到原草稿。主动注销可选保留、导出、清除，永久撤销后提供本机清除入口。浏览器前台恢复时补取状态，核对版本和回执。Tasks 详情在壳卸载前移交差量、打开版本/editHash 与在途操作 ID；确认失效后零新提交。主动返回或跳去提醒中心才进入普通离开选择。[D03](decisions.md#d03)

<a id="ingress"></a>

### 公开 HTTP、WebSocket、MCP 与反代

在同一 origin 的根路径分流。`/mcp` 在会话中间件、静态资源和 SPA fallback 之前。`/healthz` 报 `200 ok`。`/readyz` 就绪返回 `200 ready`，可响应的启动与关闭阶段分别返回 `503 starting`、`503 closing`。`/api/v1/call`、`capabilities`、`operations` 复用现有 Capability HTTP。`/ws/events` 沿用 epoch/seq 重放与过滤，`/ws/terminal/:sessionId` 经会话、终端归属再桥接。未知 `/api/*` 返回 JSON 404，`/mcp` 的认证或方法错误保留协议响应。运行包静态资源缺失返回 404。公开路由表完全排除 `/attach`、私有 `/stop`、control 数据和 rendererToken。

直连以实际绑定地址及端口验 Host，拒绝转发头。反代以配置的 `publicOrigin` 验 Host，保留 Host 的代理可发转发头，Engine 忽略其值。两类匹配不相互回退。浏览器写请求与 WS 校验精确同源。工具可以无 Origin，带 Origin 必须匹配。接受工作台 cookie 或 Tool Bearer 的业务端点（`/api/v1/{call,capabilities,operations}`）同时收到两者时返回 400 `ambiguous-credentials`；`POST /api/v1/session` 仅校验同源与 Web Key Bearer，忽略失效或旧 cookie 并在成功时替换会话，不因浏览器自带旧 HttpOnly cookie 返回 400。不开放跨站 CORS。HTTPS 根路径反代同时支持 WS upgrade、MCP 流、附件长度/超时和禁缓冲、no-store。HTTP LAN 明文性质在部署文档明确说明。

两入口各自持有 MCP 活动 registry，`boot` 聚合查询，在停止/重绑/启动失败时准确注销。恢复文件、配额、工具目录与服务配置共用，恢复须核对 `vaultInstance`、credentialId、服务代次及证明。服务只对能配置 Bearer 请求头的客户端承诺当前锁定 SDK 实测的协议，文档记下协商版本。`plugins.list` 的 `desiredEnabled/selectionSource/runtimeState/reasonCode`、Dispatcher、曝光授权与 MCP 开关共同决定真实接入。启停时拒新调用、释放旧访问、更新 UI/API/MCP 发现。#25 的 `plugin-disabled` 统一投影，#24 被阻计划保留并经 `ensureBuiltin` 恢复。不得另存公开插件启停表。[D03](decisions.md#d03) · [D04](decisions.md#d04) · [D11](decisions.md#d11)

<a id="cli"></a>

### 服务运行、管理与发行

- `huhu serve --vault <path> [--listen <bind>:<port>] [--public-origin <url>] [--state-dir <dir>]` 是本期拟交付前台入口。编译后 CLI 调同进程 `runEngine()/boot`，PID 即托管服务 PID，使用 resident/required。缺配置明示失败。覆盖参数同样通过配置服务。运行包自行定位 compiled Engine 与 Web。
- `huhu host status|configure`、`huhu access create|list|revoke` 通过 `findOrStart` 连接唯一 writer 的受保护本机 socket，支持首次创建 Web/Tool Key。D12 的受限 GET/POST/DELETE 协议只做对应动作。根密钥初始化 `huhu host init-credentials --state-dir <dir>` 独立操作私有根。Windows 的 Host/Key 管理由桌面设置提供。既有 `engine start|status|stop` 复用生命周期。普通公开 `--engine` 仅以 `HUHU_ACCESS_KEY` 作 Tool Bearer，使用 `redirect:"error"`。确认为原显式回环隧道时保留其既有凭据规则。[D12](decisions.md#d12)
- Node 24+、Linux amd64 运行包带 CLI、Engine、Web、插件、必要原生库与第三方说明。在无 Electron、X11/Wayland、Secret Service、开发依赖或桌面 IPC 的干净环境运行。独立 `stateRoot` 默认 `$XDG_STATE_HOME/huhu` 或 `~/.local/state/huhu`，容器示例 `/var/lib/huhu`，须在 Vault 外。server provider 使用 32 字节根密钥文件（含 `HUHU_CREDENTIAL_KEY_FILE`）及同用户私有权限。HKDF-SHA256 按 keyId 与命名空间 `HUHU.Workbench.ModuleCredentials.v1` 派生密钥，AES-256-GCM 的包裹条目保存在 `<stateRoot>/module-credentials/protected/<sha256(keyId)>.json`。根密钥缺失、权限/属主不符或认证解密失败明确拒绝，既有条目独占保护，备份丢根后重新录入。桌面钥匙串及 Safe 主密码走既有业务规则。[D05](decisions.md#d05)
- 发布含 Dockerfile、Compose、systemd、HTTPS 反代、停止/重启/更新和状态排错、首 Key 与丢失 Key 后的本机恢复、Windows 防火墙、备份/恢复实操。备份 Vault、Key 哈希与 Host 配置、私有状态与根密钥，恢复核对物理绑定并重新认证。部署文档记录真实 SDK/协议、平台和浏览器。桌面 CI 同时产出 Windows x64、macOS Apple Silicon、Linux x64 安装包。Linux arm64 只有相符原生依赖和运行证据才能列为支持。[Issue §9](source/issue-21.md#9-linux-交付凭据与部署文档)

<a id="files"></a>

### 上传、下载、数据包、预览与外部邮箱

Notes 从浏览器 File 上传，Mail 复用 beginAttachmentUpload 与 `/api/v1/mail/attachments/:handle`，SSH/SFTP 复用分块、hash、预期版本及回执。服务端保有路径、大小、类型和授权判定。客户端设备只交所选文件的内容。

模块签发有期限（默认十分钟）、一次性、有会话归属的 UUID 句柄。浏览器无 FilePicker 或拒绝授权时可选择常规下载。用户取消保存时结束本次操作。`GET /api/v1/transfers/<handle>` 验证 cookie、所属会话、资源权限与版本后流式返回，包含准确 MIME、安全 `Content-Disposition` 文件名、已知长度、禁缓存与 `nosniff`。页内内存随块有界。导入用受限 `PUT` 写私有临时区，再调相同数据包业务。UI 明确「服务器路径/保存到服务器」与「下载到本机/从本机上传」。公开句柄不接收客户端任意绝对路径，继续维护 KnowledgeAccess、OperationLog 和版本控制。错误、取消、磁盘满或流中断应有真实结果。原 JSON 8 MiB 限额独立。[D06](decisions.md#d06) · [现有数据包权限与路径守卫](../../../../../../../packages/kernel/src/capabilities/package.ts)

Web 的 `notes.preview.grant` 为已保存文档版本签发绑定会话的 128 位 nonce。`/preview/<nonce>/<Vault 相对路径>` 只供 GET/HEAD，默认十分钟或会话结束即失效。每次检查 nonce、文档及相对资源授权、Vault 路径守卫。iframe 和响应头均施加 `sandbox allow-scripts` 且省略 `allow-same-origin`，直接打开也隔离。CSP 阻止连接和表单，限定脚本、样式、图片、字体与父框架。工作台允许同源 frame，预览无父页指令/凭据传递，桌面保留 `huhu-preview://`。源码编辑与已授权相对附件均须可用。

Web Mail OAuth 依赖 HTTPS `publicOrigin`、自备 Web 客户端、精确注册的 `/mail/oauth/callback`。沿用服务端 PKCE、state 和期限，授权页由用户手势打开。回调校验已发起且仍有效的事务，不依赖跨站回跳携带工作台 cookie。HTTP LAN/未配置时说明限制与设置方法，已有邮箱收发与 IMAP 密码路径可用。部署方提供 `HUHU_MAIL_GOOGLE_WEB_CLIENT_ID`、`HUHU_MAIL_GOOGLE_WEB_CLIENT_SECRET`、`HUHU_MAIL_MICROSOFT_WEB_CLIENT_ID`。桌面继续使用本机 loopback 回调。[D07](decisions.md#d07)

<a id="mobile"></a>

### 深链、H5 与体验确认

`WEB_MODULE_ROUTES` 在 `@huhu/contracts` 定义 module 和 segment，覆盖 home、notes、tasks、inbox、ledger、mail、safe、homecli、ssh、automations、versioning、gateway、health、plugins、settings 共 15 项。客户端解析、格式化、历史和服务端 SPA 回退消费同一注册表。路径进入、刷新、前进、后退保留模块和可定位目标，中文逐段编码解码，禁用插件的已注册路径仍进入壳并说明 `plugin-disabled`。认证、API 和静态资源路径须优先匹配。#24 计划/发生链接保留其目标语义。

电脑沿用现有多栏，<820px 复用 `useNarrowNavigation`、`SlideDrawer`、`data-control-toolbar`、`DataTable` 与 `appearance.density`（default/compact/touch）。CSS 层顺序为 `theme, tokens, base, vendor, components, shell, modules`。手机在约 360–430px 竖屏和横屏可走列表、详情、返回及抽屉焦点/滚动恢复。Notes 单栏编辑/预览可达全部主要工具。Tasks/Inbox 创建、转换、评论。Ledger/Safe、Mail 读写、SSH/Homecli 独立终端均有触摸等价操作。表格/看板局部滚动，触摸可完成 hover/右键/拖动动作。终端控制条含 Ctrl、Esc、Tab、方向和粘贴，适配输入法、软键盘、尺寸改变、前后台重连。验收涵盖安全区、字体缩放、暗色、读屏、减少动效，保留页面缩放。

P1 覆盖登录/限流/冻结恢复、注销选择、Host 与 Key 设置。P2 覆盖数据包去向、OAuth 提示、H5 主从/抽屉和终端控制条。对应新界面在 `dev-prototype` 产出可交互版本并取得用户针对固定内容指纹的确认后实施。记录以 `prototype-review.md` 的页面/状态及确认范围为准，用户已于 2026-12-06 确认 P1 和 P2 的固定版本。前端每次实施前执行 `zh-modern-web-guidance` 的 search/retrieve。Web 以 Baseline Widely available 和目标真机为准，Electron 按捆绑 Chromium 核对。[D08](decisions.md#d08) · [D09](decisions.md#d09) · [T3 设计系统](../../../../notes/context/design-system.md)

<a id="acceptance"></a>

## 验收矩阵

以下 43 项按原 Issue §12 的编号及判据收录，按冻结候选统一验收，分票已取得的证据见各票报告。票据与验证入口逐项见计划。[原矩阵](source/issue-21.md#12-验收矩阵) · [计划反查表](plan.md#coverage)

### A. 同一后端与部署

- [ ] A01：桌面打开 Vault 并开启 LAN，另一台电脑和手机经真实 IP/公开端口访问同一数据；通过 Web 写入后桌面刷新可见，反向亦然。 <a id="a01"></a>
- [ ] A02：干净 Linux 无 Electron/X11/桌面 IPC 启动同一 Engine，独立创建 Web Key 并进入全部已装配模块；不是从桌面启动分享充当 server 测试。 <a id="a02"></a>
- [ ] A03：Web、Capability HTTP、事件/终端 WS、/mcp 共用一个公开 origin/port；用户不用分别开放一组外部端口。 <a id="a03"></a>
- [ ] A04：桌面 attach 已有 resident Engine 不重复启动插件、自动化或 listener；同一物理 Vault 的第二写者被拒。 <a id="a04"></a>
- [ ] A05：端口被占用、资源缺失、Vault/私有状态不可写时启动不报 ready；退出释放端口、writer lock、socket，无本任务残留进程。 <a id="a05"></a>
- [ ] A06：常驻服务在所有浏览器关闭后继续执行既有自动化；桌面托管 Engine 退出时 LAN 服务停止且界面/文档说明一致。 <a id="a06"></a>
- [ ] A07：Compose/systemd 的主进程、SIGTERM、有序关闭、重启和配置持久性符合文档；首版 Linux amd64 有真实运行证据。 <a id="a07"></a>

### B. Key、授权与恢复

- [ ] B01：Web Key 经链接和输入框均可登录；进入后地址栏无 Key，常规日志/本地存储无长期明文 Key；hash 存储和创建时一次返回符合约定。 <a id="b01"></a>
- [ ] B02：Tool Key 不能换 Web session；Web Key/cookie 不能冒充 /mcp Tool Bearer；renderer/cli/任务专用 token 不能通过公开入口获得通用访问。 <a id="b02"></a>
- [ ] B03：退出和到期只结束当前 session；撤销 Key 结束该 Key 的全部 session。上述动作终止相应 HTTP/WS/附件连接及后续访问，其他有效会话/Key 正常。 <a id="b03"></a>
- [ ] B04：Engine 重启保留 Key、清除旧内存 session；同一 Key 重新进入可核对原持久回执，其他 Key 不能查询。 <a id="b04"></a>
- [ ] B05：同一意图响应丢失后重新登录核对，不重复建任务/派发；结果未知的外部副作用不会被自动重放。 <a id="b05"></a>
- [ ] B06：同一 Key 的两个浏览器，其终端连接、上传句柄和事件连接分别受自身 session lifetime 约束；结束一个不关闭另一个的连接，也不擅自删除 Host 后台任务或终端会话。 <a id="b06"></a>
- [ ] B07：Knowledge API 与事件过滤使用一致主体；未授权内容不因公开 WS 或文件下载泄漏。 <a id="b07"></a>
- [ ] B08：公开端口没有 /attach、私有 /stop、rendererToken 或 control 数据路径；访问 Key 管理对 Tool 身份不可调用。 <a id="b08"></a>
- [ ] B09：过期/错误 Key、异常 session 创建、损坏凭据文件均有明确结果；密钥文件不会被当空配置静默覆盖。 <a id="b09"></a>

### C. 路由、MCP、CLI 与反代

- [ ] C01：公开 /mcp 除握手/初始化外，完成 tools/list、有权限工具调用、禁用工具拒绝、取消/断线和实际任务扫描；使用锁定 SDK/协议的真实客户端。 <a id="c01"></a>
- [ ] C02：关闭公开 Host 终止其 MCP/WS registry；原本机任务通道与其他有效入口按约定运行，不留下 phantom principal。 <a id="c02"></a>
- [ ] C03：/api 或 /mcp 的错误仍为正确协议响应；未知 API、缺失 assets 不返回 SPA 成功页。 <a id="c03"></a>
- [ ] C04：伪造 Host/Origin、伪造 forwarding headers、跨站写入、身份混用被按入口策略处理；无 Origin 的合法原生 Tool 客户端正常。 <a id="c04"></a>
- [ ] C05：HTTPS 反代下登录、深链刷新、WS 终端、流式 MCP、上传下载均可用；cookie Secure 与 publicOrigin 一致。 <a id="c05"></a>
- [ ] C06：公开 --engine CLI 使用 Tool Key，并遵守相同工具开放与持久回执；不发送本机 cliToken，不携带凭据跨 origin 重定向。 <a id="c06"></a>
- [ ] C07：页面启停插件、变更工具开放、MCP 开关后，工作台/HTTP/MCP 的实际能力与状态一致，未出现平行权限表。 <a id="c07"></a>

### D. Web 与真实 HTTP LAN

- [ ] D01：apps/web 独立构建，资源完整；同一共享 WorkbenchApp 在桌面和浏览器运行，无复制的业务界面和循环依赖。 <a id="d01"></a>
- [ ] D02：真实 http://LAN-IP:port、isSecureContext=false、无“将来源视为安全”启动参数下完成登录、Notes 中文保存/附件、Tasks 创建/修改。 <a id="d02"></a>
- [ ] D03：同一 HTTP LAN 下完成 Safe 服务端解锁/显示、Ledger 固定收支与 SSH 高亮规则；randomUUID 缺失不造成客户端异常。 <a id="d03"></a>
- [ ] D04：Clipboard/FilePicker 缺失或拒绝权限时可手动复制/常规下载，不能假报已复制或已保存；localhost 成功不替代此验证。 <a id="d04"></a>
- [ ] D05：各模块深链、刷新、后退/前进和中文路径正常；session 失效页面可以重新输入 Key。 <a id="d05"></a>
- [ ] D06：弱网/会话撤销/服务重启期间保留必要草稿，未确认写入不显示服务端保存成功；恢复提示不把草稿写到别的 Host/Key。 <a id="d06"></a>

### E. 文件、业务与宿主能力

- [ ] E01：手机选择图片/文件上传无需客户端物理路径；Notes/Mail/SSH 沿用既有文件名、大小、hash、预期版本和授权检查。 <a id="e01"></a>
- [ ] E02：下载和数据包导入导出明确客户端/服务器位置；在无 FilePicker 环境完成超过旧 32 MiB Blob 阈值的下载，页面内存不随完整文件大小增长。 <a id="e02"></a>
- [ ] E03：取消、过期句柄、磁盘满、权限撤销和中断不产生“空文件成功”；不允许任意绝对路径或越过 Vault/资源授权。 <a id="e03"></a>
- [ ] E04：Web HTML 预览可用且不能访问父工作台凭据或任意宿主资源；PDF/字体/CMap/WASM/emoji 无遗漏。 <a id="e04"></a>
- [ ] E05：Notes、Tasks/Inbox、Ledger、Safe、Mail、SSH、Homecli、Automations 按各自当前能力完成代表性读写旅程；真正桌面专用功能有明确、合理的 Web 呈现。 <a id="e05"></a>
- [ ] E06：无 Secret Service 的 Linux 环境可通过 server provider 保存/使用模块凭据；密钥缺失明确报错，无明文回退或覆盖。 <a id="e06"></a>
- [ ] E07：Agent/SSH/邮件等动作显示真实执行 Host；它们在服务器执行，不误导为手机本地进程。 <a id="e07"></a>

### F. 手机 H5 与发布

- [ ] F01：Android Chrome 和 iPhone Safari 真机完成约 360–430px 竖屏、横屏、导航/详情返回；页面主体无非预期横向溢出。 <a id="f01"></a>
- [ ] F02：中文输入法、软键盘、选区、保存、弹窗确认、安全区、字体缩放和暗色正常；核心操作不依赖右键/hover。 <a id="f02"></a>
- [ ] F03：SSH/Homecli 终端完成输入、粘贴、控制键、尺寸变化和网络恢复；不以删除整个模块代替 H5 适配。 <a id="f03"></a>
- [ ] F04：锁屏、切后台、Wi-Fi/移动网络切换后恢复会重新取数/核对状态，未执行的写入不盲目重试。 <a id="f04"></a>
- [ ] F05：记录固定设备和数据样本下启动、列表/编辑、事件恢复、上传下载的资源与响应基线；没有实测不编造性能收益。 <a id="f05"></a>
- [ ] F06：桌面原有 Windows/macOS/Linux 构建矩阵保持；server/web 产物和文档互相对应，未验证环境明确列出。 <a id="f06"></a>
- [ ] F07：旧浏览器入口、临时邀请产品、重复构建配置/样式/能力描述与相关旧文档清理完成，无原离线同步计划混入实施。 <a id="f07"></a>

## 验证与交付边界

实施者每次只运行一份受影响的单测，并交回已编写的 Playwright spec 路径和用例名。Lead 负责定向 E2E、运行包、真实网络与真机验证。最终在同一候选版本串行验收，记录每项的设备/环境、版本、入口、可观察状态和证据。模拟视口、loopback HTTP、fixture 或 SDK 初始化各自只证明所走的路径。缺真机、代理、外部账号或架构的项目单列「未运行」，实测前不填写通过。Android Chrome 与 iPhone Safari 真机证据按[批次 G05](../process_2026-12-05-program-issues-21-24-25/program.md#2-已确认的-ux-参数和发布口径)在本批补丁中豁免放行，不视为 F01 或其他真机覆盖通过。[项目验证分工](../../../../../../../AGENTS.md) · [计划与接续点](plan.md)

本期排除手机原生工程、本地 Vault、离线副本/同步、LiveSync/CouchDB、跨设备调度归属、CRDT、多租户/账号/RBAC、OAuth 登录中心、MCP 协议升级及 kernel/vault 的预先拆分。旧邀请 CRUD/UI、`#invite=`、旧 Key 格式/能力、`StoredMcp.transport`、`mcpRecoveryGeneration()` 的 `"legacy"` 分支和旧 Web 构建链在替换调用方时一并清理，用户文件只由用户处置。应用内邮箱 OAuth 是独立的模块授权。

D02 的限额、D05 的显式根密钥初始化、D07 的 Web OAuth 部署条件均已于 12 月 6 日确认。#25 已签的 11 插件矩阵为 tasks、notes、automations 开启，其他八项（含内核 mcp）关闭。本 Change 消费结果，测试需显式启用涉及的插件。#24 负责意图摘要与计划恢复，#21 先提供唯一 `stablePrincipal`，共享接线按 #25 → #24 → #21 交付，七项在同一候选终验。[决定总览](decisions.md) · [#25 决定](../feature_2026-12-05-issue-25-plugin-default-enabled/decisions.md) · [#24 决定](../feature_2026-12-05-issue-24-automations-refactor/decisions.md)
