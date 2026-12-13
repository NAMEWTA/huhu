# GitHub Issue #21：[Web / 手机 H5] 统一 Engine 的桌面局域网与 Linux 服务部署：独立 Web、同端口 HTTP/WS/MCP、访问密钥授权

## 来源与抓取范围

- 平台类型与实例：GitHub Issues（`github.com`）
- 账号、工作区及项目或仓库：`NAMEWTA/huhu`
- 原生报告 ID 与编号：`I_kwDOVmq61M8AAAABk5mILw`（#21）
- 原生引用：https://github.com/NAMEWTA/huhu/issues/21
- 作者与来源更新时间：`NAMEWTA`（Anner）；创建 `2026-12-03T14:51:27Z`，更新 `2026-12-03T16:05:25Z`
- 来源状态与关联对象：状态 `OPEN`；标签：无
- 抓取时间：`2026-12-05T12:10:00+08:00`（经 `gh issue view 21 --repo NAMEWTA/huhu`）
- 完整度：已取得完整标题、正文（39516 字符）、元信息与全部评论（0 条）；正文无内嵌待下载图片附件。
- 所属 Change 与当前契约：`.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/`；现行行为契约见 `../spec.md`，需求简报见 `../brief.md`。

## 原始正文

## 0. 本次收敛后的目标与决定

本 Issue 按用户 2026-12-03 的最新决定完整重写，替代此前的多端离线副本方案。当前唯一目标是：

**把 Huhu 现有桌面后端扩展成可独立部署、可供电脑浏览器和手机 H5 使用的同一个 Host；保留桌面客户端，复用同一份 Web 工作台和同一套 Node Engine。**

### 必须交付

- Windows/macOS/Linux 桌面打开 Vault 并启用局域网访问后，其他设备通过该桌面的 IP 和公开端口访问同一 Vault。
- Linux 无桌面环境启动同一 Node Engine，部署产物不要求安装或运行 Electron，提供完整 Web 工作台。
- 电脑 Web 与手机 H5 使用同一个响应式应用、同一业务能力、同一份服务器数据。
- 对外一个地址与端口提供 Web、Capability HTTP、工作台 WebSocket、附件传输和 MCP。MCP 使用 /mcp 路径，不另要求一个外部端口。
- 使用简单的访问密钥，不引入账号注册、密码找回、组织、角色管理或 OAuth 登录中心。Web 链接/输入密钥换浏览器会话；机器客户端使用 Bearer。
- 尽量复制和复用已有实现，补齐独立构建、headless 启动、公开路由、Web 宿主适配和 H5 体验。

### 已移出本期

Capacitor、Android/iOS 原生工程、手机本地 Vault、离线副本、文件双向同步、LiveSync/CouchDB、跨设备自动化归属协议、移动端领域运行时，以及为这些目标而做的 kernel/vault 大拆分，都不属于本次实施。

保留浏览器现有草稿防丢、断线重连和版本冲突提示，但不将它们称为离线同步。桌面 Host 与 Linux Host 若打开不同物理目录，就是两个独立实例；希望各端看到同一份数据时，全部连接同一个 Host。

**就绪结论：可认领实施。** 核心选择已确定；下文原型、构建、集成和真机验证是实施验收，当前调查未执行，不填写假通过结果。

### 0.1 源码基线

| 项目 | 本次实际核验版本 | 用途 |
| --- | --- | --- |
| Huhu main | [ab05a94158dba601804aa4251e2dcb30e8789dc8](https://github.com/NAMEWTA/huhu/commit/ab05a94158dba601804aa4251e2dcb30e8789dc8) | 当前结构、行为与规范 |
| DeepSeek Harness | [841f76d3c51966375ebed9b25512ebce4ac02079](https://github.com/deepseek-ai/deepseek-harness/commit/841f76d3c51966375ebed9b25512ebce4ac02079) | 共用 profile boot、Host、HTTP/WS 路由与静态前端 |
| Magpie | [a8371c0b93818a180e5e8888ca0ea8aab349f4b3](https://github.com/yetone/magpie/commit/a8371c0b93818a180e5e8888ca0ea8aab349f4b3) | 桌面 Browser access、headless Web、同一对外端口分流、访问密钥 |

调研日期为 2026-12-03（UTC+8）。实施前核对 main 漂移；本文链接固定到已读提交。沿用已完成的 [#6](https://github.com/NAMEWTA/huhu/issues/6) 工具与 Web 入口，以及现有自动化、知识库、homecli、SSH 能力，不重开历史计划。

## 1. 当前已具备什么、真正缺什么

| 当前已核实事实 | 本次增量 |
| --- | --- |
| apps/engine/main 已支持 --vault、--create、resident/temporary、SIGTERM/SIGINT；boot 装配统一 Vault、Dispatcher、插件、HTTP/MCP | 给同一 boot 增加统一公开 Host 配置、自动启动、资源定位和发布产物；不另写业务服务端 |
| 桌面 EngineSupervisor 会 attach 已有 Engine，或通过 utilityProcess 启动 | 桌面与 headless 继续共享生命周期；attach 不重复创建 Engine 或抢公开端口 |
| startEngineServer 绑定 127.0.0.1，已经提供 HTTP API、WS 和 /mcp | 保留本机入口；将可复用 handler 挂到公开 Host，而非直接把整个私有 listener 改成 0.0.0.0 |
| WebShareService + WebListener 已有 local/LAN、Web 静态资源、cookie API、事件/终端 WS、邮件附件上传 | 从现有实现扩展为统一公开 Host，加入 /mcp、持久配置和密钥登录 |
| boot 当前只创建 WebShareService，不会自动启动它 | Linux 启动读取配置，显式启动公开服务，完成后才报告 ready |
| GatewayTokens 已将密钥哈希、名称、稳定 ID 存在 gateways.json，明文创建时仅返回一次，撤销会 abort | 在同一实现增加 Web 用途，不另写密钥数据库 |
| Web 邀请和会话保存在内存，绑定 listener generation；现有链接采用 #invite=，POST 换 HttpOnly cookie | 持久访问 Key 与短期浏览器 session 分开；重启后原 Key 可重新进入 |
| apps/desktop/src/web 已共用 WorkbenchApp，Vite 已单独产出 out/web | 抽成真正独立的 apps/web 交付；只迁装配层，不重写插件 UI |
| EngineClient 已有 cookie 模式、事件重连、草稿保护和部分浏览器文件路径 | 补齐 headless 访问页、所有模块深链、H5 布局与遗漏的浏览器适配 |
| Web 来源校验目前按内部 HTTP 地址判断，并拒绝 forwarding headers | 公开 Host 支持固定 publicOrigin 与明确反代策略，私有入口原规则不变 |
| --engine 当前只允许显式回环隧道；key 创建等管理能力不能由普通 CLI 工具身份调用 | 在现有 CLI/本机 control 增加管理动作；需要远程 CLI 调用时使用公开工具凭据，不能传播 cliToken |
| 服务凭据保护当前带桌面 userData/keyring 假设 | 补无 Secret Service 的 Linux 服务宿主保护实现；保留同一模块凭据接口 |

证据：[Engine main][H-main]、[boot][H-boot]、[桌面 supervisor][H-supervisor]、[本机 HTTP][H-http]、[WebShare][H-share]、[listener][H-listener]、[GatewayTokens][H-keys]、[TokenTable][H-tokens]、[Web 会话][H-session]、[Web 入口][H-web-main]、[EngineClient][H-client]、[CLI connect][H-cli-connect]、[凭据宿主][H-credentials]。

“已有基础”不等于当前产物已完成独立 Linux 部署、公开 MCP、完整手机体验或 HTTP LAN 全流程验证。

## 2. 目标架构：同一个 Engine，一个对外地址

```mermaid
flowchart TB
  B["电脑浏览器"] --> P["公开 Host：Web、API、WS、MCP"]
  M["手机 H5"] --> P
  A["HTTP / MCP 客户端"] --> P
  P --> C["同一 Dispatcher 与业务插件"]
  D["Electron 桌面"] --> L["私有回环入口"]
  L --> C
  C --> V["当前 Host 的 Vault"]
```

Windows 桌面和 Linux server 是同一 Engine 的不同启动方式；图中的公开 Host 与私有入口使用同一个 Vault 写者、Capability registry、Dispatcher、插件实例和 Automations。

### 2.1 必须保留的边界

- “一个对外端口”不要求删掉内部回环 listener 或本机 Unix control socket。它们不对局域网暴露。
- 公开请求直接调用同进程现有 handler/Dispatcher；不拿 rendererToken 或 cliToken 去代理本机接口。
- 一份物理 Vault 只允许一个写入 Engine。桌面 attach 常驻 Engine 时复用它；写者冲突、端口占用有可操作错误。
- 一个 Host 实例管理当前一个 Vault。多个 Vault 可分别部署；本期不增加多租户控制平台、统一账号或跨实例数据复制。
- Node 文件系统、SQLite 索引、Cordis、Agent、SSH、SMTP、OperationLog 都继续在 Host 上执行，浏览器只负责界面与授权调用。
- 用户看到的路径明确是“服务器/当前 Host 的路径”；上传文件来自浏览器设备，下载结果进入浏览器设备，不能混淆。
- 所有业务周期任务继续由现有 Automations 管理；页面关闭不再等于计划停止，只要该 Engine 仍在线。

## 3. 独立 Web 的代码组织：只抽应用装配

### 3.1 不能把 WorkbenchApp 直接塞进基础 workbench 包

当前 WorkbenchApp 导入各插件 /ui，而 Notes、Tasks、Mail、SSH 等插件又依赖 @huhu/workbench。若让基础包反过来依赖这些插件，会形成 workbench → plugins → workbench 环。

采用一个薄应用装配包即可：

| 位置 | 改动 |
| --- | --- |
| packages/workbench | 保留 AppShell、EngineClient、HostApi、共享状态和通用组件，不反向依赖业务插件 |
| packages/workbench-app（拟新增） | 将当前 workbench.tsx 的 UI 注册、Provider 和 WorkbenchApp 基本原样迁入；依赖 workbench 与插件 /ui |
| apps/desktop/src/renderer | 保留 Electron endpoint、preload、窗口/退出保存等启动逻辑，导入 workbench-app |
| apps/web（拟新增） | 迁入现有 BrowserRoot、session/bootstrap、index.html；独立构建与启动开发入口 |
| apps/engine | 保留统一 main/boot；增加公开 Host 的配置装配、headless 宿主适配 |
| apps/cli | 扩展既有 engine 管理命令、Host 配置/Key 管理及公开工具调用 |
| 根 scripts 的共用构建 helper | 迁移并共用现有 Vite 选项、编辑器 alias、CSS、Lingui、PDF.js、emoji 等资源规则 |

不额外创建 server-domain、mobile-runtime、portable-vault 等包，也不复制两套 WorkbenchApp。插件不得反向依赖 workbench-app。

依据：[WorkbenchApp][H-workbench-app]、[基础包依赖][H-workbench-package]、[Notes 依赖][H-notes-package]、[Tasks 依赖][H-tasks-package]、[Web Vite][H-vite]、[共用构建规则][H-vite-shared]。

### 3.2 构建与产物契约

- Web 产物必须能单独构建；构建它不启动 Electron。
- 桌面安装包继续携带同一 Web 产物，用于本机/LAN 分享。
- Linux server 包包含已构建 Engine、CLI、Web assets、必要原生依赖、插件资源和第三方说明，不需要启动时临时安装开发依赖。
- Web 导入闭包仅包含 UI/shared/浏览器可用契约；发现实际 Node runtime 泄漏时做小范围子入口修正，不预先重构全部 contracts/kernel/vault。
- PDF CMap/字体/WASM、编辑器资源、emoji 必须一起交付，不能只拿 index.html 和一份 JS。
- Bootstrap/About 返回 Web 与 Host 版本；浏览器不用 Electron appInfo/notices 才能显示基本版本信息。
- 构建配置、包导出、资源定位、测试 fixture 与文档同批切换；按 [AGENTS][H-agents] 删除被替换路径，不保留旧入口双轨。

## 4. 对外路由与同端口协议

下表“沿用”是当前真实路径；“新增”需在本次实现，不能当作当前部署命令使用。

| 路径 | 用途 | 授权与实现 |
| --- | --- | --- |
| / 与各模块深链 | Web/H5 页面 | 可返回不含业务数据的静态应用壳；未认证只显示密钥输入页 |
| /assets/*、现有 PDF 等资源目录 | 构建资源 | 仅限随包静态文件，不能映射 Vault 根目录 |
| POST /api/v1/session | Key 换 Web session，沿用路径 | 只接受 Web Key，验证来源，签发独立随机 HttpOnly cookie |
| GET /api/v1/bootstrap | 当前工作台信息，沿用 | Web session；返回 Vault、会话、Host 版本、实际能力与非秘密 draftScopeId |
| DELETE /api/v1/session（新增） | 退出当前浏览器会话 | Web session + 同源校验；清 cookie 并 abort 当前会话 |
| POST /api/v1/call | 业务能力，沿用 | Web session 或明确的 Tool Bearer，分别遵守对应权限；共用 registerCapabilityHttp |
| GET /api/v1/capabilities、/api/v1/operations | 能力发现、持久回执，沿用 | 与调用使用同一认证主体和授权规则 |
| /api/v1/mail/attachments/:handle | 现有邮件二进制上传 | 沿用会话所属句柄、大小限制和取消信号 |
| /ws/events | 工作台事件，沿用 | Web session；复用现有重连、epoch/seq 和过滤 |
| /ws/terminal/:sessionId | SSH / Agent 终端，沿用 | Web session + 终端归属；复用现有 bridge |
| /mcp | 现有 MCP Streamable HTTP 实现挂到公开入口 | 仅 Tool Bearer；保留现有工具开放、会话与恢复约束 |
| /healthz、/readyz（公开入口拟新增） | 存活/就绪 | 仅最小状态；不返回路径、密钥或业务数据 |

### 4.1 组合规则

1. 从现有 startEngineServer 提取可挂载的 MCP 分发部分；WebShareService 直接组合它，继续复用 McpSessions，不新建一套 MCP Server/工具执行器。
2. /mcp 分发在 SPA fallback 前完成；协议错误、401/403/404/405 不能被 index.html 吞掉。
3. 不把当前 webSessionRoutes 的全路径 middleware 原样套到 MCP 上。浏览器 cookie、机器 Bearer 的 Origin/认证策略各自处理，共用明确的公开 Host 边界。
4. 浏览器业务 API 使用 cookie；Tool Bearer 调用同一路径仍是 http 工具身份。若请求同时带两种身份，拒绝歧义，不自动采用权限更大的一个。
5. 原生 MCP/CLI 请求可以没有 Origin；存在 Origin 时必须符合该公开入口策略。浏览器写操作和 WS 必须验证允许来源；本期不开放任意跨站 CORS。
6. 每个 listener 的 MCP 会话注册表有自己的生命周期；实现代码、Dispatcher、token store、工具目录与服务配置共用。停止公开 listener 只终止该入口连接，不意外关闭本机任务通道。
7. boot 当前的 taskScanPrincipalCurrent 只查询私有 serverRef；增加公开 MCP 后，须统一查询所有存活 registry，并在关闭时注销，避免 initialize 成功而任务扫描被误判无效。
8. 核验共享恢复文件的读写、会话绑定及配额，不能只复制类实例而遗漏实际归属。沿用本机任务专用 MCP token 的限制，它不能成为公开入口通用密钥。
9. MCP 开关与现有插件管理仍是唯一事实源；公开 MCP 状态展示真实对外 URL，本机 MCP 地址仍明确标成“仅本机”。
10. 所有外部 API、WS、下载和预览都必须经过相应授权；静态资源公开不等于用户资料公开。

依据：[HTTP/MCP 挂载][H-http]、[McpSessions][H-mcp]、[Capability HTTP][H-cap-http]、[WS][H-ws]、[本机 MCP 配置][H-local-mcp]、[boot][H-boot]。

### 4.2 MCP 版本与客户端范围

当前 kernel manifest 使用 @modelcontextprotocol/sdk ^1.32.2，已有实现包含自己的会话与恢复逻辑。本 Issue 复用锁文件实际版本及其支持的协议，不顺带升级 MCP 规范或重写恢复系统。

官方 /latest 在本次核验时为 2026-07-28，已与旧会话式 transport 有差异；不得把当前实现的方法/会话描述成“最新 MCP 的唯一形式”。交付文档列出实测 SDK、协议版本与客户端组合。

首版支持能配置 Authorization: Bearer 的 MCP 客户端；预共享 Key 不宣称实现了 MCP 标准 OAuth 登录发现。只支持 OAuth、不能配置请求头的客户端不作为本期承诺。Token 不放 /mcp?key= 或路径中。

依据：[当前依赖][H-kernel-package]、[官方 transport][N-mcp-transport]、[官方 authorization][N-mcp-auth]。

## 5. 简单访问密钥：复用 GatewayTokens，不引入账号系统

### 5.1 两种用途，共用一份管理实现

扩展现有 GatewayTokens 记录，增加必填 purpose: web | tool；继续复用随机生成、SHA-256 哈希、稳定 keyId、创建时一次返回、撤销信号。为持久文件补 schema 校验、原子写与私密权限；按项目无兼容要求同批更新记录与所有调用方，不新增“旧格式默认用途”等读取分支。旧开发配置需要重新创建密钥时明确提示，不删除用户业务文件。

| 凭据 | 允许用途 | 不允许用途 |
| --- | --- | --- |
| Web Access Key | 浏览器登录接口换取完整工作台 session；仍受真正的宿主能力限制 | 直接当 HTTP/MCP 工具令牌 |
| Tool Access Key | 公开 /mcp、公开 Capability HTTP；身份仍为 http，受工具开放配置控制 | 换 Web session、打开完整管理工作台 |
| rendererToken / cliToken | 原有桌面、本机工具与本机 control | 公开 Host 登录或通用远程授权 |
| 任务专用 MCP token | 原有任务批准范围和生命周期 | 公开入口的长期通用凭据 |
| Web session cookie | 浏览器 HTTP/WS/附件与受控下载 | 替代 Tool Key 调用 /mcp |

这不是新增多用户 RBAC：持有 Web Key 就拥有该 Vault 的工作台访问权限。用途区分用于延续当前已有的“完整工作台”和“仅开放工具”边界，避免把一个提供给外部 Agent 的工具 Key 变成工作台管理员入口。

当前 Dispatcher 对 web:* 与 http/cli 的授权确实不同；不能用“任意有效 Token 都可登录”实现此功能。[Dispatcher][H-dispatcher]、[GatewayTokens][H-keys]、[TokenTable][H-tokens]。

### 5.2 用户看到的访问方式

以下是目标行为，端口为示例：

```text
Web / 手机 H5：
http://192.168.1.20:8080/#key=<WebAccessKey>

已建立会话后的页面：
http://192.168.1.20:8080/notes/...

MCP：
http://192.168.1.20:8080/mcp
Authorization: Bearer <ToolAccessKey>

HTTPS 部署：
https://huhu.example.com/
https://huhu.example.com/mcp
```

Web 链接使用 fragment 延续当前实现。fragment 不作为 URL path/query 发送给服务器；前端在启动最早阶段提取密钥到短期内存并清除地址栏，随后 POST /api/v1/session。链接可一次打开，普通书签无有效 cookie 时显示密钥输入框。支持复制访问链接；已有二维码组件可复用，缺少时不为二维码阻塞本期。

不使用 `/<secret>/mcp`、`?key=` 等方式把机器凭据放进请求 URL，不把长期 Key 写进 localStorage、诊断日志、错误上报、外部链接或 WS query。密钥创建命令/界面向操作者一次返回明文属于明确交付；普通服务启动日志仅显示不含密钥的地址。

### 5.3 浏览器会话生命周期

复用 WebInvitations 已有的随机 session、哈希索引和 AbortController，将“临时邀请管理”替换为持久 Web Key 的校验与会话派生：

1. 启动先尝试解析新链接 Key；用户输入 Key 走同一 POST。
2. 校验用途和当前有效性；只有 Web Key 可以创建会话。
3. 生成独立随机 session token，cookie 值不是长期 Web Key；服务器保存会话哈希、sessionId、keyId、createdAt/expiresAt 与 AbortController。
4. cookie 为 HttpOnly、SameSite=Strict、Path=/；HTTPS 对外 origin 时为 Secure。cookie 名包含稳定 Host 标识，减少同域名不同端口实例互相覆盖，但不宣称 cookie 能按端口隔离。
5. 首版 session 保留在 Engine 内存，设置有界有效期（默认 24 小时）；不引入用户库或持久 session 数据库。到期使用与 logout/revoke 相同的释放路径：移除索引、触发 AbortController，终止已建立的 WS、附件传输和授权连接；不能只在下次 HTTP authenticate 时检查。计时器和清理资源随会话结束释放。
6. 页面刷新可使用尚有效的 cookie。Engine 重启、服务停止、到期或注销后 session 失效；持久 Web Key 仍有效，原链接或输入同一 Key 即可重新进入。
7. logout 只结束当前 session；revoke Key 结束该 Key 的全部 session 与在途授权连接，其他 Key 不受影响。
8. listener 重新绑定使其会话失效，客户端提示重新进入；不能继续使用旧 generation 的回调或上传句柄。
9. 无 Key/错误 Key/到期/撤销统一返回清楚的登录状态，不暴露业务数据；失败次数有有界限流，不能让一个恶意来源无限增长会话或内存 Map。
10. 实现只保留一套凭据真源与一套会话服务；删除被替代的临时邀请 CRUD、文案和测试，不同时运行两套授权产品。

当前代码来源：[WebInvitations][H-invites]、[session routes][H-session]、[fragment 客户端][H-web-host]。

### 5.4 稳定操作身份与临时资源身份分别处理

保持 runtime caller = `web:<sessionId>`，为认证 principal 增加稳定 subject = webKeyId，避免改变上传句柄与事件 journal 的现有会话归属。终端 WebSocket 连接随当前 session 撤销/过期关闭；Host 上的 SSH/Agent 会话继续遵循各模块既有授权和生命周期，不因浏览器注销自动删除后台会话，也不为本次改造新增终端归属系统。

持久操作则使用同一个规范化函数形成 [vaultInstance, "web", webKeyId]，写入、重试、readOperation 都使用它；不能只给 subject 加 keyId，却仍把随机 session caller 算进回执归属。

必须一同核对：

- Dispatcher 的持久操作 owner、普通幂等及查询。
- Automations TaskScanOccurrences 自己包含 caller/subject 的意图摘要，和有关工作台业务回执，使用相同的稳定身份规则。
- KnowledgeAccess 与 WS 的 filterKnowledgeEvent 使用同一 principal subject，避免 HTTP 与事件授权不一致。
- 事件连接、终端连接、上传句柄及运行中的编辑连接仍绑定当前 session lifetime；跨登录能核对业务回执，不代表自动复活旧会话资源。
- 可恢复的未提交草稿采用稳定 Host/Vault/Web Key 归属，与 session generation 分开；bootstrap 返回非秘密 draftScopeId。旧 session 失效时冻结草稿，不能继续沿用当前 scope 变化立即清除的行为；同一 Key 重新认证后，核对服务器版本并由用户明确恢复。其他 Key/Host 不自动读取或提交旧草稿；退出或永久撤销时提供明确的保留、导出、清除处理。[当前草稿 scope 实现][H-browser-drafts]。
- 断线或响应丢失先查询原回执；发送邮件、SSH 等无法证明未发生的副作用保持“结果未知”，不盲重放。

这里只修复 Key/session 的边界，不引入此前副本方案中的 device/account/replica 身份平台。

证据：[Dispatcher][H-dispatcher]、[知识授权][H-knowledge-access]、[WS journal][H-ws]、[任务扫描意图][H-scan-occurrences]、[工作台扫描入口][H-scan-tools]。

### 5.5 密钥与管理入口

- 桌面与授权 Web 工作台可在现有“工具/访问”设置中查看 Key 名称、用途、创建时间并创建/撤销。明文仅创建时显示；后续只有重建或输入原 Key，不能从哈希“找回链接”。
- Web Key 的工作台管理范围可以包含访问 Key、工具开放和 MCP 开关；这些能力保持 exposable:false，普通 Tool Key 不能通过能力调用来创建更强凭据。
- 公开监听 bind/port、Engine 停止、/attach 等本机进程控制继续由桌面或本机管理 CLI 完成。Web 可查看访问状态；不开放返回 rendererToken 的管理路由。
- Linux 首次创建 Key 使用本机 CLI/control；已有 gateway.tokens.create/revoke 不能简单通过普通 cli 身份开放，否则改变工具边界。
- 本机 CLI 管理扩展 existing local-control 的有限操作和同用户凭据校验；不创建可调用任意内部能力的管理万能接口。
- Key 被撤销后原 Key 永远不恢复；重新创建得到新 keyId。一个 Key 授权多个浏览器会话时共享持久操作归属，正常 UI 必须为每个新操作生成独立意图 ID。

## 6. 同一启动流程、两种宿主方式

### 6.1 统一配置与启动

公开 Host 配置采用同一 schema/service，包含 enabled、bind、port、可选 publicOrigin。应用中只有一个写入与生效入口，桌面设置和本机 CLI 调用它，禁止分别维护独立的“桌面 Web 配置”和“Linux Web 配置”。

- 桌面默认保持本机使用；用户开启 LAN 后才绑定公开地址，展示实际 IP、端口与访问方式。
- Linux foreground resident 启动读取明确配置并启动公开 Host；服务端不需要桌面 IPC 才能发现 Web assets 或创建访问 Key。
- bind 支持 127.0.0.1、指定地址、0.0.0.0/IPv6；不能把 0.0.0.0 显示为可点击访问地址。
- 端口支持明确配置；冲突报具体错误，不偷偷换端口后仍输出旧链接。
- boot 完成 Vault/插件/凭据/私有入口后，再完成公开 Host 启动；所请求的公开服务或 Web assets 不可用时，服务器模式启动失败并清理，不报健康假成功。
- 一个 Engine 只装配一次业务插件和 Automations。桌面 attach resident 实例时复用其公开 Host 和设置。
- 退出停止接入、abort 入口连接、处理在途操作、释放 writer lock、socket 和端口，复用现有 shutdown 顺序。
- 桌面关闭窗口后的进程寿命沿用实际 Engine 模式并明确告知：桌面托管 Engine 退出后 LAN 服务也停止；要持续运行使用 resident/server 方式，不额外偷偷安装系统服务。

### 6.2 拟新增/完善的 CLI 交付

以下为面向 Linux 服务部署/本机管理的拟议接口，当前尚不存在的命令或选项必须实际实现后才能写成安装指南。Windows 桌面继续使用已有桌面宿主管理，不把现有 Unix control 的平台假设直接套到 Windows：

```text
# 前台服务：复用现有 Engine main/boot，便于 systemd / container 托管
huhu serve --vault <path> --listen 0.0.0.0:8080

# 本机受保护管理：不向公开 HTTP 暴露 control token
huhu host status --vault <path>
huhu host configure --vault <path> ...
huhu access create --vault <path> --purpose web --name phone
huhu access create --vault <path> --purpose tool --name agent
huhu access list --vault <path>
huhu access revoke <keyId> --vault <path>

# 已有生命周期命令继续使用统一实现
huhu engine start --vault <path> --mode resident
huhu engine status --vault <path>
huhu engine stop --vault <path>
```

serve 是既有 foreground resident runner 的薄入口，不是第二套后端。已运行实例的管理通过现有本机 control；不允许 CLI 直接并发改写运行 Engine 的 gateways.json。首次初始化/离线管理同样要取得现有实例/写者归属，不能绕开 Vault 锁。

服务器无 Key 时保持拒绝业务访问，可显示不含数据的输入页；管理员通过本机 access create 取得第一条链接。密钥只在该管理操作结果里返回，不在每次启动自动轮换或重复输出。运行包自动定位 compiled Engine 和 Web assets，正常部署不要求手工设置 HUHU_ENGINE_ENTRY 指向源码 .ts。

### 6.3 普通 CLI 的远程调用范围

已有 --engine 只允许 http://127.0.0.1:port 隧道，不能描述成已经能直接连公网。[CLI connect][H-cli-connect]。

本次可将显式 --engine 扩展到配置的 HTTP/HTTPS origin，使用新明确的 Tool Key 输入（如 HUHU_ACCESS_KEY）；公开调用通过现有 Capability HTTP，保持 http 工具权限。不从本机 endpoint 文件读取 cliToken 再发往远端，不自动跳转带凭据请求到其他 origin，不增加路径/URL 代取代理。

本机无 --engine 的 CLI 和原有回环隧道能力沿用私有边界。公开 HTTP 不接受 renderer/cli/任务 token。端点、凭据用途与调用权限在帮助文本里说明，所有可接受远程参数的现有子命令同批更新。

依据：[CLI main][H-cli-main]、[CLI connect][H-cli-connect]、[local control][H-control]、[Engine main][H-main]、[supervisor][H-supervisor]。

## 7. HTTP 局域网与 HTTPS 反代

### 7.1 普通 LAN HTTP 是必须支持的场景

浏览器访问 http://真实局域网IP:端口，完成进入工作台、Notes/Tasks、文件选择上传、服务端执行和支持的浏览器下载。不能以仅在 localhost 的测试通过代替，也不能为了用某个增强 API 把整个应用改成必须 HTTPS。

HTTP 与 HTTPS 共用业务路由。HTTPS 的 TLS 终止由常见反向代理提供即可，本期不自建证书签发/续期系统；公开互联网部署文档使用 HTTPS。HTTP 本身没有传输加密，文档如实说明，不把简单 Key 认证描述成加密链路。

### 7.2 publicOrigin 与入口校验

- 首版使用域名根路径部署，所有 Web/API/WS/MCP 相对同一 origin。子路径部署不作为本期必交，不能在文档示例中默认承诺。
- 直连 LAN 的允许 Host 来自实际绑定配置/本机地址；反代模式使用显式 publicOrigin，不从任意请求 Host 自动建立信任。
- publicOrigin 决定外部链接和 cookie Secure。保留 Host/Origin 校验，不关闭现有防护以换取反代可用。
- 固定 publicOrigin + 代理保留 Host 的模式不需要依赖任意 forwarding headers 推断身份；若读取转发信息，仅信任明确的代理来源和规定的头。拒绝或忽略不可信转发值，绝不据此给予本机权限。
- 私有回环入口继续执行原来的 checkIngress；不能把公开入口允许的 Origin/代理规则扩散到本机 /attach 或 renderer 通道。
- Web 写请求与 WS 校验同源；Tool Bearer API/MCP 可以无 Origin，但不能接受伪造浏览器 Origin 或降级成 cookie 管理身份。
- 反代同时处理 WebSocket upgrade、流式响应、附件大小、超时及 no-store；/mcp 流不能被缓冲成普通网页。
- Cookie 按 host 作用域而非端口隔离；独立 Host 标识避免误覆盖，同一域名不同端口并不是强隔离。正式不同实例可采用不同域名。
- 入口错误区分无权限、密钥失效、服务未启用、端口冲突和网络失败，H5 不展示裸内部堆栈。

## 8. Web 与 H5 的界面、宿主和文件适配

### 8.1 同一界面与能力来源

沿用当前 WorkbenchApp、插件 UI、设计 token、图标、语义组件和 AppShell。新增手机主从切换、抽屉和返回路径，不重写一套 H5 CRUD，不整体换框架。

将现有 !!endpoint.token 等“有 token 就是桌面”的判断替换为准确的宿主特征/已授权能力判断。真正依赖 Electron 窗口、系统目录打开等能力仍由 HostApi 提供；服务器可完成的业务功能按同一能力暴露。浏览器不伪造 window.huhuHost 或 desktop 身份。

### 8.2 用户主流程

1. 打开链接或普通地址，输入 Key/使用已有 cookie；错误时可重试，不再提示“必须从桌面获取邀请”。
2. 进入同一 Vault，清楚显示实例名称、连接状态与数据位于当前 Host。
3. 电脑使用现有工作台布局；手机默认单主区域，模块导航/列表在抽屉或主从页中切换。
4. 列表进入详情、返回、浏览器前进后退、刷新深链保持一致；为各已装配模块定义 URL 映射，服务端 SPA fallback 同步注册。
5. 失去网络时保留已有草稿并显示“尚未保存到服务器”；恢复后先刷新版本/核对回执，不重复发送副作用操作。
6. 到期或撤销时显示输入页，同时保护可恢复草稿；同一 Key 重新进入原实例可以提示恢复，不把旧草稿自动提交到其他 Key/Host。
7. 打开多个浏览器仍操作同一服务器文件，沿用现有版本检查、编辑冲突和保存逻辑；本期不新增多人实时 CRDT 协作。
8. 手机切后台/锁屏后 WebSocket 可以中断；返回前台后重新连接、补取状态，不假定网页永久在后台运行。

### 8.3 H5 必须可达的交互

- 约 360–430px 竖屏与横屏下，导航、搜索、列表、详情和主要按钮可达，主体无非预期横向溢出。
- Notes 小屏当前隐藏部分工具栏，需提供等价操作入口；默认单栏编辑/预览，分屏只在有空间时启用。
- 复用现有 SlideDrawer、Mail 主从布局；抽屉/弹窗关闭后焦点与滚动位置正确。
- Tasks/Inbox 创建、编辑、转换、评论；Ledger/Safe 常用操作；Mail 阅读/写信；SSH/Homecli 的已有浏览器终端均进入适配清单。
- SSH 主机列表、工作区和终端在手机上以明确的主视图切换；软键盘、中文输入、粘贴、Ctrl/Esc/Tab 等常用控制键有可操作入口。
- 表格、看板拖动、右键/悬停菜单提供触摸等价操作；需要二维空间的内容可局部滚动，不让整页失控。
- safe-area、可用视口高度、键盘遮挡、字体缩放、暗色模式、读屏、减少动效均纳入验收；不通过全局禁止缩放解决布局。
- 前端实现开始前按仓库 zh-modern-web-guidance 执行针对性的 search/retrieve；Web 默认 Baseline Widely available，Electron 按捆绑 Chromium 单独验证。使用未覆盖所有目标浏览器的增强 API 时按实际能力降级。

源码：[AppShell][H-shell]、[shell CSS][H-shell-css]、[Notes CSS][H-notes-css]、[Mail CSS][H-mail-css]、[SSH CSS][H-ssh-css]、[终端][H-terminal]、[前端规范][H-web-guidance]。

### 8.4 普通 HTTP 下的浏览器能力审查

已核实的可复用实现：

- EngineClient.createRequestId 已在 randomUUID 不可用时使用 getRandomValues；Notes 保存、草稿和 TaskQuickAdd 已使用它。
- Safe 的 scrypt/AES-GCM 在 Node 后端，H5 无需重写加解密或引入移动安全存储。
- SSH 文件传输已有 @noble/hashes SHA-256，不必为了 HTTP 引入另一套哈希实现。
- Safe 的“显示密码后手动复制”、Notes 的路径复制对话框，已有可复用的剪贴板回退。

已发现的具体遗漏：

| 位置 | 问题 | 本次修正 |
| --- | --- | --- |
| Ledger Recurring | 新建及计划操作直接 crypto.randomUUID() | 复用现有安全随机 UUID helper，保留 schema 要求 |
| SSH TerminalHighlightSettings | 新建规则直接 randomUUID，ID 必须 UUID | 同上 |
| SSH QuickConnectionDialog / SshModule | 直接 randomUUID，另有 desktopOnly 权限约束 | 分别处理 UUID 和真实宿主依赖；不能仅修前端就声称 Web 已可用 |
| VaultPage / StoragePage / CliSection / NoteEditorSurface | 部分路径直接调用 navigator.clipboard | 功能检测、拒绝反馈、可选中文本/手动复制，不假报成功 |
| SSH 文件保存 | FilePicker 不可用时走 Blob，当前回退上限 32 MiB | 按下一节补浏览器传输；不能单纯扩大内存上限 |

createRequestId 的 HTTP 回退输出为 32 位 hex，不是 UUID；对 z.uuid()/uuidv4 字段不能机械替换。复用 createPlanIntentId 已有的 v4 格式化逻辑，必要时抽一个命名准确的小 helper，再由原函数调用，不新增重复 UUID 库。

Crypto.randomUUID/subtle、Clipboard 和 File System Access 的安全上下文限制不同；增强 API 要逐项检测。即使 HTTPS 也不等于所有手机浏览器都实现或授权。目标浏览器的能力回退属于本期实现，不是保留旧业务格式兼容器。

依据：[随机 ID 与请求][H-client]、[UUID 格式化][H-plan-id]、[Ledger Recurring][H-recurring]、[高亮设置][H-highlight]、[快速连接][H-quick-ui]、[快速连接权限][H-quick-cap]、[Safe 后端][H-safe-crypto]、[Safe 回退][H-safe-ui]、[Clipboard 示例][H-clipboard]、[Crypto 规范][N-crypto]、[Clipboard 规范][N-clipboard]、[文件选择规范][N-filesystem]。

### 8.5 文件、预览与服务器路径

| 功能 | 复用方式与目标 |
| --- | --- |
| Notes 普通附件 | 复用 File → notes.attach → 后端受控落盘；保持实际大小/类型限制，手机选择照片和文件无需物理路径 |
| Mail 附件 | 复用 beginAttachmentUpload + 现有二进制上传路径、会话句柄和取消 |
| SSH/SFTP 上传 | 复用现有分块、hash、版本条件与完成回执；不重写 SSH 文件业务 |
| 浏览器下载 | 使用同源、会话授权的二进制下载响应。大文件不整份 base64/Blob 堆在页面内存里；既有模块继续提供读取与版本校验 |
| 数据包导入/导出 | 当前 dest/zipPath/targetDir 是 Host 路径。增加浏览器上传/下载的薄适配，最终调用同一后端业务；“保存到服务器”和“下载到本机”明确区分 |
| HTML 预览 | 现有 huhu-preview 协议只适用 Electron。增加 Web sandbox/隔离预览适配，保留源码编辑；不能把用户 HTML 作为特权工作台同源脚本运行 |
| 本机文件夹/窗口/系统程序 | 桌面继续 HostApi；浏览器提供有意义的服务器侧或下载替代，没有对应能力时说明具体限制 |
| Mail OAuth 等外部登录 | 审查当前依赖桌面 openBrowser/本机回调的流程；服务器提供授权 URL 与实际可达回调适配，按 provider 配置要求说明，不能把手机 localhost 当服务器 |

文件传输只补入口差异：

- 上传/导出先由现有模块创建有归属、有期限的操作/句柄，二进制路由仍验证当前 cookie、用途与资源授权。
- 句柄不是绕过登录的万能下载 token，不接受客户端任意绝对路径；路径守卫、KnowledgeAccess、OperationLog 和预期版本继续生效。
- 下载响应使用准确 Content-Type/Content-Disposition，文件名与目录跳转安全处理；取消、过期、磁盘满和写入失败有真实结果。
- 单独保留 JSON API 的体积限制；大文件不通过放大所有 /api/v1/call 请求体上限解决。
- 现有 SSH 无 FilePicker 的 32 MiB 回退限制有明确来源；以复用后端读取的流式 HTTP 下载消除这项浏览器内存瓶颈，并以超过该阈值样本验收，而非只改常量。
- Web HTML 预览的 iframe、CSP、资源授权和 postMessage 均限定边界；不组合 allow-scripts 与 allow-same-origin 去加载不可信同源内容，不向预览传工作台 cookie/Key。相对附件访问仍经已有文件授权规则。
- 服务端操作所需能力继续在对应插件内拥有，公共 HTTP 层只做传输和认证；不为每个文件入口新造一套后端。

依据：[Notes File 入口][H-attach]、[Mail 上传][H-mail-compose]、[SSH 上传][H-ssh-upload]、[SSH 下载][H-ssh-download]、[StoragePage][H-storage]、[HTML 预览][H-preview]、[Web CSP][H-web-html]、[HostApi][H-host-api]、[Engine 中的桌面 OAuth 桥][H-main]。

## 9. Linux 交付、凭据与部署文档

### 9.1 发布产物

- Node 24+ 的独立 Engine/CLI/Web 运行包，与当前项目基线一致。
- Dockerfile + Compose 示例，只需要 Huhu 本身及其文件/私有状态挂载；不增加数据库、CouchDB、账号服务或同步服务。
- systemd 示例运行前台 resident 入口；进程生命周期由 systemd/container 管理，不能在容器里先 fork 到后台再让主进程退出。
- 服务版不依赖 Electron、X11/Wayland、桌面窗口或启动时下载开发工具。区分“源码开发安装会包含 Electron 开发依赖”和“发行运行时不需要 Electron”。
- Linux amd64 为首版必验环境；若提供 arm64 镜像/产物，须有相应原生依赖和运行证据，未验证不得标支持。
- 桌面原有 Windows/macOS/Linux 发行继续使用同一业务版本与 Web 产物，不因新增 server 破坏原发行矩阵。

### 9.2 Headless 凭据与宿主适配

当前 module-credential-host 的保护实现带 desktopUserData 和 Linux Secret Service 假设。本期必须让 SSH、Mail、Git、Agent 等已有模块在无桌面服务环境中按现有 CredentialProtection 接口工作。[凭据宿主][H-credentials]。

- 增加 server host provider，根密钥从受保护的宿主 secret 文件读取，私有凭据目录位于业务内容之外。
- 缺少密钥或无法解密时明确失败，不能回退明文，不能自动覆盖旧密钥。
- 最小部署使用私有文件权限与独立挂载即可；本期不引入 KMS 平台或复杂密钥管理系统。
- 桌面继续原有系统钥匙串路径；后端模块不因部署方式不同重写凭据业务。
- Safe 保持原主密码/密文和后端运算模型。
- 本机路径选择、系统回收站、打开外部浏览器、通知、窗口交接等逐项确认：服务端已有实现继续复用，只有桌面原生语义的操作在 Web 明确限制或提供等价入口，不通过空 stub 假成功。

### 9.3 文档必须给出的完整操作

1. 安装/解压或 Compose 启动，准备 Vault 与私有状态目录。
2. 配置监听地址/端口，使用本机 CLI 创建第一条 Web Key，浏览器首次进入。
3. 创建 Tool Key，复制真实 /mcp 地址与 Bearer 配置，完成一次 tools/list 与有权限的工具调用。
4. Windows 桌面开启 LAN，同网段手机通过实际 IP 访问；说明 Windows 防火墙需允许所选监听程序/端口。
5. HTTPS 反向代理示例覆盖 Host、WebSocket、流式 MCP、上传下载和超时，根路径可直接使用。
6. 关闭/重启/更新/查看状态；端口冲突、构建资源缺失、权限不足、Key 失效的处理。
7. 备份 Vault、Gateway Key 哈希及配置、Host 私有凭据和根密钥；恢复时尊重现有物理实例绑定，明确需要重新进入的浏览器会话。
8. 浏览器会话不承诺跨 Engine 重启持久；原 Key 仍可登录。失去所有 Key 后通过本机 access 管理恢复，不建立邮件找回账号系统。
9. 已安装版本、真实支持的 MCP 协议/客户端、浏览器与平台验证范围；部署示例禁止将示意命令写成当前已可执行事实。

## 10. 复制复刻与复用台账

优先顺序仍为现有 Huhu → 已有成熟实现/依赖 → 上游具体代码 → 小范围适配。记录完整 URL、固定 commit、源符号、目标路径、改动和对应测试。

### 10.1 Huhu：直接复用的核心

| 当前实现 | 本次用途 |
| --- | --- |
| boot / main / EngineSupervisor | 同一 Engine、前台/桌面生命周期与 attach |
| WebShareService / WebListener | 公开 Host 装配、绑定、启停、静态资源与 Web 会话 |
| registerCapabilityHttp / Dispatcher | 所有业务 API、授权、工具开放与持久回执 |
| McpSessions / createMcpServer | 原有 MCP 工具与传输，补公开挂载 |
| GatewayTokens / TokenTable | 持久 Key、用途校验、撤销、信号 |
| attachWorkbenchStreams / EngineClient | 事件、终端、断线恢复 |
| WorkbenchApp / AppShell / 插件 UI | 一个工作台，按宿主与屏幕尺寸适配 |
| 现有 Notes/Mail/SSH 文件实现 | 浏览器文件传输，保留业务与版本语义 |
| Automations | 所有已有周期计划；新增维护工作也走统一登记 |

### 10.2 DeepSeek Harness：学习统一 Host，不照搬全部框架

- [CLI bin][D-bin] → [profile-boot][D-profile] → 同一 runProfile；[desktop-host][D-desktop-host] 也调用它。复用“启动适配与业务装配分开”的结构，落到 Huhu 既有 boot。
- [WebServer][D-webserver] 统一命名 HTTP route、fallback、upgrade；[FrontendStatic][D-static] 挂静态资源，[API gateway][D-api] 挂自有 API。复制合适的路由组合/冲突检查/退出处理，而不替换 Huhu 的 Hono 和 Capability。
- [浏览器认证][D-browser-auth] 与 [authentication-token][D-token] 可参考链接引导、清除 URL、cookie 和来源边界；Huhu 继续用已有 fragment/POST 会话实现。
- DSH 的 /api 是自己的 Remote API；本次读取的 [MCP package][D-mcp] 主要连接外部 MCP，不能写成 DSH 已默认提供标准 /mcp Server 的证据。

### 10.3 Magpie：同一对外端口与简单 Key

- [Web CLI][M-cli]、[backend][M-backend]、[app page][M-apppage]：桌面 Browser access 与 headless 共用后台和 Web handler，设备能力通过 webHost 适配。
- [web.go 的 onePort/toGateway][M-web]：Web 端口按路径把 API/MCP 请求交给同一 gateway。内部默认仍有 Web/gateway listener，不是“整个程序只有一个 socket”。
- huhu 同进程已拥有 Dispatcher/MCP，可直接挂载 handler，无需复制 Magpie 为跨进程 gateway 准备的本机反向代理/接管机制。
- [web.go 的 webGuard][M-web]：?k= 换 cookie 后跳转清 URL、固定 Web Key 可重启复用。Huhu 保留自身 fragment 入口与独立随机 session，不照搬长期 Key 本身作为 cookie 值的细节。
- [lanGuard][M-lan]、[MCP 路由][M-mcp]、[MCP Key 限制][M-mcp-key]：Web 管理 Key 与 API/MCP Key 分用途；公开代理请求不能因来自 loopback 就免认证。
- Magpie 的通用 query key 回退、本机任意 key 例外和 Go 实现不直接搬入 Huhu；本次复刻其合适的结构/交互，在现有 TypeScript 边界中实现。

DSH-Go 不再是本期主要实现来源：手机只运行 H5，不需要其 Flutter、PRoot、移动 Node 或原生宿主。

## 11. 实施计划与依赖

| 阶段 | 范围与产出 | 前置与完成证据 |
| --- | --- | --- |
| P0 当前契约冻结 | 当前入口/依赖图；公开路由表；Key 用途与 session/持久身份；Host 配置；Web/H5 页面能力清单；复用台账 | 以此 Issue 为当前完整范围；实际源码漂移被合并，不保留原离线同步设计 |
| P1 独立 Web 装配 | workbench-app、apps/web、共用构建 helper、资源路径、桌面导入切换、版本信息 | P0；独立 Web 构建与原 Electron 工作台均运行，依赖无环 |
| P2 公开 Host 与 Key | 共用 HTTP/MCP/WS 挂载、Key 用途、浏览器登录/注销、稳定回执、Origin/反代、registry 聚合 | P0；同端口协议联验、用途交叉拒绝、撤销、重新登录幂等、公开 MCP 实际工具执行 |
| P3 Headless 与管理 | 复用 runner 的 serve、配置/密钥 CLI、私有 control、启动就绪/退出、server credential provider、运行包 | P2；干净 Linux 无 Electron/X11 启动，独立创建 Key，重启/停止/凭据使用正常 |
| P4 H5 与浏览器完整旅程 | 响应式导航/深链、触摸/键盘、HTTP UUID/clipboard 修复、文件传输/导入导出/预览、各模块宿主适配 | P1/P2；真实 LAN HTTP、HTTPS、Android Chrome 与 iPhone Safari 证据；不只截图 |
| P5 整合发布与清理 | 现有回归+新增集成、Linux/桌面产物、Compose/systemd/反代/备份文档、旧路径删除 | P1–P4；完成验收矩阵，记录实测范围和未运行项，更新正式架构资料 |

P1 与 P2 在 P0 契约冻结后可以并行；P3 和 P4 分别在其依赖完成后推进。按仓库资源与 Lead/worker 规则安排验证，重负载不能并发。

所有新行为的 UI、描述符、CLI、MCP、测试与文档同批切换。禁止仅完成一个会显示登录页的 Web 壳就关闭 Issue。

## 12. 验收矩阵

以下均为待实施验证，当前没有勾选通过。

### A. 同一后端与部署

- [ ] A01：桌面打开 Vault 并开启 LAN，另一台电脑和手机经真实 IP/公开端口访问同一数据；通过 Web 写入后桌面刷新可见，反向亦然。
- [ ] A02：干净 Linux 无 Electron/X11/桌面 IPC 启动同一 Engine，独立创建 Web Key 并进入全部已装配模块；不是从桌面启动分享充当 server 测试。
- [ ] A03：Web、Capability HTTP、事件/终端 WS、/mcp 共用一个公开 origin/port；用户不用分别开放一组外部端口。
- [ ] A04：桌面 attach 已有 resident Engine 不重复启动插件、自动化或 listener；同一物理 Vault 的第二写者被拒。
- [ ] A05：端口被占用、资源缺失、Vault/私有状态不可写时启动不报 ready；退出释放端口、writer lock、socket，无本任务残留进程。
- [ ] A06：常驻服务在所有浏览器关闭后继续执行既有自动化；桌面托管 Engine 退出时 LAN 服务停止且界面/文档说明一致。
- [ ] A07：Compose/systemd 的主进程、SIGTERM、有序关闭、重启和配置持久性符合文档；首版 Linux amd64 有真实运行证据。

### B. Key、授权与恢复

- [ ] B01：Web Key 经链接和输入框均可登录；进入后地址栏无 Key，常规日志/本地存储无长期明文 Key；hash 存储和创建时一次返回符合约定。
- [ ] B02：Tool Key 不能换 Web session；Web Key/cookie 不能冒充 /mcp Tool Bearer；renderer/cli/任务专用 token 不能通过公开入口获得通用访问。
- [ ] B03：退出和到期只结束当前 session；撤销 Key 结束该 Key 的全部 session。上述动作终止相应 HTTP/WS/附件连接及后续访问，其他有效会话/Key 正常。
- [ ] B04：Engine 重启保留 Key、清除旧内存 session；同一 Key 重新进入可核对原持久回执，其他 Key 不能查询。
- [ ] B05：同一意图响应丢失后重新登录核对，不重复建任务/派发；结果未知的外部副作用不会被自动重放。
- [ ] B06：同一 Key 的两个浏览器，其终端连接、上传句柄和事件连接分别受自身 session lifetime 约束；结束一个不关闭另一个的连接，也不擅自删除 Host 后台任务或终端会话。
- [ ] B07：Knowledge API 与事件过滤使用一致主体；未授权内容不因公开 WS 或文件下载泄漏。
- [ ] B08：公开端口没有 /attach、私有 /stop、rendererToken 或 control 数据路径；访问 Key 管理对 Tool 身份不可调用。
- [ ] B09：过期/错误 Key、异常 session 创建、损坏凭据文件均有明确结果；密钥文件不会被当空配置静默覆盖。

### C. 路由、MCP、CLI 与反代

- [ ] C01：公开 /mcp 除握手/初始化外，完成 tools/list、有权限工具调用、禁用工具拒绝、取消/断线和实际任务扫描；使用锁定 SDK/协议的真实客户端。
- [ ] C02：关闭公开 Host 终止其 MCP/WS registry；原本机任务通道与其他有效入口按约定运行，不留下 phantom principal。
- [ ] C03：/api 或 /mcp 的错误仍为正确协议响应；未知 API、缺失 assets 不返回 SPA 成功页。
- [ ] C04：伪造 Host/Origin、伪造 forwarding headers、跨站写入、身份混用被按入口策略处理；无 Origin 的合法原生 Tool 客户端正常。
- [ ] C05：HTTPS 反代下登录、深链刷新、WS 终端、流式 MCP、上传下载均可用；cookie Secure 与 publicOrigin 一致。
- [ ] C06：公开 --engine CLI 使用 Tool Key，并遵守相同工具开放与持久回执；不发送本机 cliToken，不携带凭据跨 origin 重定向。
- [ ] C07：页面启停插件、变更工具开放、MCP 开关后，工作台/HTTP/MCP 的实际能力与状态一致，未出现平行权限表。

### D. Web 与真实 HTTP LAN

- [ ] D01：apps/web 独立构建，资源完整；同一共享 WorkbenchApp 在桌面和浏览器运行，无复制的业务界面和循环依赖。
- [ ] D02：真实 http://LAN-IP:port、isSecureContext=false、无“将来源视为安全”启动参数下完成登录、Notes 中文保存/附件、Tasks 创建/修改。
- [ ] D03：同一 HTTP LAN 下完成 Safe 服务端解锁/显示、Ledger 固定收支与 SSH 高亮规则；randomUUID 缺失不造成客户端异常。
- [ ] D04：Clipboard/FilePicker 缺失或拒绝权限时可手动复制/常规下载，不能假报已复制或已保存；localhost 成功不替代此验证。
- [ ] D05：各模块深链、刷新、后退/前进和中文路径正常；session 失效页面可以重新输入 Key。
- [ ] D06：弱网/会话撤销/服务重启期间保留必要草稿，未确认写入不显示服务端保存成功；恢复提示不把草稿写到别的 Host/Key。

### E. 文件、业务与宿主能力

- [ ] E01：手机选择图片/文件上传无需客户端物理路径；Notes/Mail/SSH 沿用既有文件名、大小、hash、预期版本和授权检查。
- [ ] E02：下载和数据包导入导出明确客户端/服务器位置；在无 FilePicker 环境完成超过旧 32 MiB Blob 阈值的下载，页面内存不随完整文件大小增长。
- [ ] E03：取消、过期句柄、磁盘满、权限撤销和中断不产生“空文件成功”；不允许任意绝对路径或越过 Vault/资源授权。
- [ ] E04：Web HTML 预览可用且不能访问父工作台凭据或任意宿主资源；PDF/字体/CMap/WASM/emoji 无遗漏。
- [ ] E05：Notes、Tasks/Inbox、Ledger、Safe、Mail、SSH、Homecli、Automations 按各自当前能力完成代表性读写旅程；真正桌面专用功能有明确、合理的 Web 呈现。
- [ ] E06：无 Secret Service 的 Linux 环境可通过 server provider 保存/使用模块凭据；密钥缺失明确报错，无明文回退或覆盖。
- [ ] E07：Agent/SSH/邮件等动作显示真实执行 Host；它们在服务器执行，不误导为手机本地进程。

### F. 手机 H5 与发布

- [ ] F01：Android Chrome 和 iPhone Safari 真机完成约 360–430px 竖屏、横屏、导航/详情返回；页面主体无非预期横向溢出。
- [ ] F02：中文输入法、软键盘、选区、保存、弹窗确认、安全区、字体缩放和暗色正常；核心操作不依赖右键/hover。
- [ ] F03：SSH/Homecli 终端完成输入、粘贴、控制键、尺寸变化和网络恢复；不以删除整个模块代替 H5 适配。
- [ ] F04：锁屏、切后台、Wi-Fi/移动网络切换后恢复会重新取数/核对状态，未执行的写入不盲目重试。
- [ ] F05：记录固定设备和数据样本下启动、列表/编辑、事件恢复、上传下载的资源与响应基线；没有实测不编造性能收益。
- [ ] F06：桌面原有 Windows/macOS/Linux 构建矩阵保持；server/web 产物和文档互相对应，未验证环境明确列出。
- [ ] F07：旧浏览器入口、临时邀请产品、重复构建配置/样式/能力描述与相关旧文档清理完成，无原离线同步计划混入实施。

## 13. 验证安排、来源与完成定义

### 13.1 沿用现有验证基础

复用 [web-share E2E][H-test-web]、[Web 终端/组件 E2E][H-test-terminal]、Web assets/invitations、CLI lifecycle 与 Endpoint contract 的已有测试思路，增加独立 Node server fixture、公开 MCP 集成和真实非安全上下文/H5 验证。现有测试从桌面开启分享，并不能代替 headless/Safari 证据。

开发阶段只跑受影响的定向用例；Lead 按根 AGENTS 统一安排重负载与最终门禁，遵守串行、worker、内存/磁盘限制。将单测、构建、模拟器、真实浏览器与真机结果分开，未运行项不填写通过。

现有可用命令包含 pnpm format:check、lint、typecheck、test、build、e2e、e2e:packaged、knip、notices；新增独立 Web/server 命令必须在实现中落地并核验。对当前源码的静态调查不代表这些命令已运行。

### 13.2 维护权威记录

本 Issue 为当前远程权威方案，正文已完整替换旧范围。实施后在 .agents/dev/changes/<日期-主题>/ 留存来源快照、spec、plan、必要原型及正式验证结论，长期决定进入 .agents/dev/notes/，复制复刻来源记录到 docs/upstream/ledger.md；原始执行日志按仓库规定放 temp/dev。

所有上游路径固定到已读取提交。不存在的拟新增目录/命令均已标注；不把本机未提交文档当作远程已交付附件。

### 13.3 完成条件

用户可以完成两条等价旅程：

**桌面打开 Vault → 开启 LAN → 创建 Web Key → 手机/电脑浏览器访问 → 读写同一 Vault → 同端口配置 Tool Key 与 /mcp。**

**Linux 安装服务包 → 启动同一 Engine → 本机 CLI 创建 Key → 浏览器/H5 完整使用 → 重启/更新/反代/备份按文档操作。**

后端仍只有一套，前端仍是一套共享工作台，公开访问保留原有工具与工作台边界。达到这些条件后关闭 Issue，不以“生成了一个 Web 包”“首页能打开”“MCP initialize 成功”单独作为完成。

## 固定源码与官方资料索引

下列引用支持当前事实和复刻入口；拟议设计仍以正文的行为契约为准。

[H-main]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/apps/engine/src/main.ts
[H-boot]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/apps/engine/src/boot.ts
[H-supervisor]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/apps/desktop/src/main/engine-supervisor.ts
[H-http]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/kernel/src/server/http-app.ts
[H-share]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/kernel/src/server/web-share.ts
[H-listener]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/kernel/src/server/web-listener.ts
[H-keys]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/kernel/src/gateway-tokens.ts
[H-tokens]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/kernel/src/server/tokens.ts
[H-session]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/kernel/src/server/web-session-http.ts
[H-web-main]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/apps/desktop/src/web/main.tsx
[H-client]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/workbench/src/engine-client/client.ts
[H-cli-connect]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/apps/cli/src/connect.ts
[H-credentials]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/apps/engine/src/module-credential-host.ts
[H-workbench-app]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/apps/desktop/src/renderer/workbench.tsx
[H-workbench-package]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/workbench/package.json
[H-notes-package]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/notes/package.json
[H-tasks-package]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/tasks/package.json
[H-vite]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/apps/desktop/vite.config.ts
[H-vite-shared]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/apps/desktop/scripts/workbench-vite-options.ts
[H-agents]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/AGENTS.md
[H-mcp]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/kernel/src/server/mcp-http.ts
[H-cap-http]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/kernel/src/server/capability-http.ts
[H-ws]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/kernel/src/server/ws-workbench.ts
[H-local-mcp]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/apps/engine/src/mcp-listener.ts
[H-kernel-package]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/kernel/package.json
[H-dispatcher]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/kernel/src/dispatcher.ts
[H-invites]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/kernel/src/server/web-invitations.ts
[H-web-host]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/apps/desktop/src/renderer/web-host.ts
[H-knowledge-access]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/kernel/src/knowledge-access.ts
[H-scan-occurrences]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/automations/src/engine/task-scan-occurrences.ts
[H-scan-tools]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/automations/src/engine/task-scan-tools.ts
[H-cli-main]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/apps/cli/src/main.ts
[H-control]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/apps/engine/src/local-control.ts
[H-shell]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/workbench/src/shell/AppShell.tsx
[H-shell-css]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/workbench/src/shell/shell.css
[H-notes-css]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/notes/src/ui/notes.css
[H-mail-css]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/mail/src/ui/mail.css
[H-ssh-css]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/ssh/src/ui/workbench.css
[H-terminal]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/ssh/src/ui/SshTerminal.tsx
[H-web-guidance]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/.agents/skills/zh-modern-web-guidance/SKILL.md
[H-plan-id]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/workbench/src/state/automation-navigation.ts
[H-recurring]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/ledger/src/ui/Recurring.tsx
[H-highlight]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/ssh/src/ui/TerminalHighlightSettings.tsx
[H-quick-ui]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/ssh/src/ui/QuickConnectionDialog.tsx
[H-quick-cap]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/ssh/src/engine/quick-connection-capabilities.ts
[H-safe-crypto]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/safe/src/engine/crypto.ts
[H-safe-ui]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/safe/src/ui/PersonalWorkspace.tsx
[H-clipboard]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/workbench/src/settings/VaultPage.tsx
[H-attach]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/notes/src/ui/attach.ts
[H-mail-compose]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/mail/src/ui/MailComposer.tsx
[H-ssh-upload]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/ssh/src/ui/ClientFileUpload.tsx
[H-ssh-download]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/ssh/src/ui/client-file-download.ts
[H-storage]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/workbench/src/settings/StoragePage.tsx
[H-preview]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/plugins/notes/src/ui/viewers/HtmlPreview.tsx
[H-web-html]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/apps/desktop/src/web/index.html
[H-host-api]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/workbench/src/settings/host.ts
[H-test-web]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/tests/e2e/workflows/web-share.spec.ts
[H-test-terminal]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/tests/e2e/workflows/web-terminal-widgets.spec.ts
[D-bin]: https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/apps/cli/src/bin.ts
[D-profile]: https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/apps/cli/src/profile-boot.ts
[D-desktop-host]: https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/apps/desktop-host/src/index.ts
[D-webserver]: https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/host/webserver/src/index.ts
[D-static]: https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/host/frontend-static/src/index.ts
[D-api]: https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/api/gateway/src/index.ts
[D-browser-auth]: https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/host/authentication-token/src/browser-auth.ts
[D-token]: https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/host/authentication-token/src/index.ts
[D-mcp]: https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/mcp/README.md
[M-cli]: https://github.com/yetone/magpie/blob/a8371c0b93818a180e5e8888ca0ea8aab349f4b3/internal/cli/web_cli.go
[M-backend]: https://github.com/yetone/magpie/blob/a8371c0b93818a180e5e8888ca0ea8aab349f4b3/internal/gui/backend.go
[M-apppage]: https://github.com/yetone/magpie/blob/a8371c0b93818a180e5e8888ca0ea8aab349f4b3/internal/gui/apppage.go
[M-web]: https://github.com/yetone/magpie/blob/a8371c0b93818a180e5e8888ca0ea8aab349f4b3/internal/gui/web.go
[M-lan]: https://github.com/yetone/magpie/blob/a8371c0b93818a180e5e8888ca0ea8aab349f4b3/internal/gateway/lan.go
[M-mcp]: https://github.com/yetone/magpie/blob/a8371c0b93818a180e5e8888ca0ea8aab349f4b3/internal/gateway/mcp.go
[M-mcp-key]: https://github.com/yetone/magpie/blob/a8371c0b93818a180e5e8888ca0ea8aab349f4b3/internal/gateway/mcp_key.go
[N-mcp-transport]: https://modelcontextprotocol.io/specification/2026-07-28/basic/transports
[N-mcp-auth]: https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization
[N-crypto]: https://w3c.github.io/webcrypto/#crypto-interface
[N-clipboard]: https://w3c.github.io/clipboard-apis/#navigator-interface
[N-filesystem]: https://wicg.github.io/file-system-access/#api-showopenfilepicker
[H-browser-drafts]: https://github.com/NAMEWTA/huhu/blob/ab05a94158dba601804aa4251e2dcb30e8789dc8/packages/workbench/src/state/browser-drafts.ts


## 原始讨论

本次读取无评论。

## 抓取与版本说明

- 原始 API JSON 快照保存在同目录 [issue-21.json](issue-21.json)。
- Issue 正文声明的 Huhu 基线提交为 `ab05a94158dba601804aa4251e2dcb30e8789dc8`；本次建立 Change 时的本地 `main` HEAD 为 `b391f0a6993dc616db1ba985c9532411cac8a6f2`。
- 本快照仅保留原样抓取材料，不包含需求分析、决策或实施结论；分析与契约请见同 Change 的 `brief.md`、`research.md`、`decisions.md`、`design.md`、`spec.md` 与 `plan.md`。
