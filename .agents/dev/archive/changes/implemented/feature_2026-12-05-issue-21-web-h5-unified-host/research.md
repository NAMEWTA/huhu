# Issue #21 源码现状调研（research）

- 范围：GitHub Issue #21「Web / 手机 H5 统一 Engine 的桌面局域网与 Linux 服务部署」，原文快照见 [source/issue-21.md](source/issue-21.md)。
- 调研基线：Issue 引用的 `ab05a941`（2026-12-03）；本次实查的 `main` HEAD 为 `b391f0a6993dc616db1ba985c9532411cac8a6f2`（2026-12-05）。
- 方法：只读 `git grep`、`git show`、`git diff`、`git ls-files` 与只读 `grep`；未修改任何源码、测试、配置或依赖；未运行构建、测试、类型检查或 E2E；未派发子 Agent。
- 对象：`ab05a941..b391f0a6`（189 个提交）的完整漂移，以及 Issue 正文中列出的源码路径与断言。

## 1. 结论摘要

1. **T3 设计系统（#22）已把一部分 H5 基础落地**：窄屏抽屉导航（`SlideDrawer`）、`data-control-toolbar` 控件工具条、`appearance.density` 三档密度、`DataTable` 与 820px 断点均已存在。#21 应复用这些能力，不应重做。
2. **服务端公开入口仍是基线形态**：没有公开 Host 配置，没有 `/readyz`，Web 会话没有过期时间，Web 与 Tool 用途的 Key 尚未区分（`gateway-tokens.ts` 无 `purpose` 字段），服务凭据宿主仍只有桌面 Secret Service 实现。Issue §1、§5、§6 的现状描述在 HEAD 仍成立。
3. **独立 Web 仍是 `apps/desktop` 内的第二个入口**：`apps/desktop/src/web/main.tsx` 直接引用 `../renderer/workbench.js`；仓库中不存在 `apps/web` 或 `packages/workbench-app`。
4. **Issue §8.4 的非安全上下文清单基本准确，但有遗漏**：需补列 `WebSharePanel` 的剪贴板回退、`CliSection` 与 `VaultPage` 的无保护剪贴板调用、`ReviewDiff`、homecli 的 `WorkspaceDirectory` 与 `ScopedTerminal`，以及多处以 `!!endpoint.token` 推断桌面环境的分支（见 §3.4）。
5. **Web 深链几乎未覆盖**：`web-assets.ts` 的 SPA 回退只声明 `/`、`/index.html`、`/notes`、`/notes/*`、`/tasks`、`/tasks/*`；`browserLocation` 只识别 tasks 与 notes。
6. **CSP 与 HTML 预览不适配 Web**：`apps/desktop/src/web/index.html` 的 `frame-src` 仅允许 `huhu-preview:`，HTML 预览只走桌面协议。
7. **上游核对不完整**：DeepSeek Harness 固定提交 `841f76d3` 可核实；Magpie 固定提交 `a8371c0b` 不在本地 `temp/sources/magpie`（该仓库为浅克隆），M 系列引用无法按固定 SHA 核对，只能以本地存在的 `700f4127` 作旁证（见 [reuse.md](reuse.md)）。
8. **共享代码与上游出处。** 三项 Change 按顺序交接 `boot.ts`，#25/#24 交接 `external.ts`，#25/#21 交接 Web 分享回归。#21 和 #24 共用 Tasks 的持久操作主体。#24 快照的 `apps/web/src/components/chat/ThreadAutomationsPanel.tsx` 属于 T3 Code，#25 的插件管理器和 Web 启动测试属于 DeepSeek Harness。[文件与上游对照](#4-跨-change-耦合2524)

## 2. 基线漂移对账（ab05a941..b391f0a6）

### 2.1 总量

- `git log --oneline ab05a941..b391f0a6`：189 个提交。
- `git diff --shortstat ab05a941 b391f0a6`：1071 个文件变更，+49320 / −10067；状态分布 A 345、M 535、D 52、R 139，其中绝大多数位于 `.agents/`（归档、Change、文档）。
- 运行时源码目录（`git diff --name-status ab05a941 b391f0a6 -- apps packages plugins scripts`）在该区间内变更分布为 A 37、M 328、D 0、R 0（无删除或重命名）；修改集中在下表。
- 与 Issue 直接相关的 Huhu 仓库内源码路径共 59 个（Issue 正文 `H` 系列固定文件链接去重后），全部存在于 HEAD，其中 18 个在基线之后有改动（见 §2.4）；`D`/`M` 系列分属 DeepSeek Harness 与 Magpie 上游仓库，见 [reuse.md](reuse.md)。

### 2.2 与 #21 直接相关的漂移

| 区域 | 基线到 HEAD 的已核实变化 | 对 #21 的影响 |
| --- | --- | --- |
| T3 设计系统（#22，归档 feature_2026-12-04-t3-ui-design-system，合入 22a490cc、7b987308、541d6b8d 等） | AppShell.tsx 第 184 行起用 useNarrowNavigation() 分支，第 447、513 行的 SlideDrawer 承载窄屏导航与分区导航；data-control-toolbar 出现在 21 个源文件（含 btn.css、SlideDrawer.tsx、GatewayModule.tsx）；packages/contracts/src/settings.ts 含 density 的 APPEARANCE_DENSITIES 枚举；DataTable 被 30 个文件引用；820px 断点见 btn.css、shell.css 与 ssh/workbench.css。 | H5 抽屉、44px 触摸命中区、密度与数据表基础已存在。#21 §8.3 应以它们为起点，只补真正缺失的交互（见 §3.6）。 |
| 工作台外壳与动效（feature_2026-12-02-workbench-interaction-motion） | shell.css 大幅重写（746 行变化）；AppShell.tsx 288 行变化；apps/desktop/src/web/index.html 增加 @layer theme, tokens, base, vendor, components, shell, modules; 的内联声明（提交 a24ba8d4）。 | Web 样式层顺序已固定。#21 的新 H5 样式须遵守 design-system 的分层约定。 |
| Tasks NextTodo（feature_2026-12-02-tasks-nexttodo，plugins/tasks 39 个文件） | 待办、文件夹、依赖、调度与结果投递等实现（如 plugins/tasks/src/engine/result-delivery.ts）。 | 与 Web 装配无直接耦合；/tasks 是目前有 URL 映射的两个业务模块之一（见 §3.6）。 |
| Home CLI 持久 Space（feature_2026-12-03-homecli-persistent-spaces，plugins/homecli 89 个文件） | WorkbenchSpaces.tsx 大改（三文件合计 +512 / −198）；新增 WorkspaceDirectory.tsx（28 行）与 plugins/homecli/src/engine/hc-machine-updates.ts。 | 新增未加保护的 navigator.clipboard 调用（WorkspaceDirectory.tsx 第 23 行，ScopedTerminal.tsx 第 135、146、150 行），必须纳入 #21 §8.4 清单。 |
| 桌面装配 apps/desktop/src/renderer/workbench.tsx（16 行变化） | 外观改为 useLayoutEffect 内 appearance.bindVault(client.endpoint) 与 setForVault，按 Vault 绑定并可取消读取。 | Web 入口复用同一 WorkbenchApp，#21 改装配时须保留按 Vault 的外观绑定。 |
| 版本与依赖 | 根 package.json 与 packages/kernel/package.json 的版本由 0.0.2 变为 0.0.3；pnpm-lock.yaml 中 @modelcontextprotocol/sdk 仍为 1.32.2。 | #21 §4.2 的 SDK 版本可按 1.32.2 书写，无需升级。 |
| 测试 | tests/e2e/workflows/web-share.spec.ts（+7 行）、web-terminal-widgets.spec.ts（23 行）有改动。 | 两个文件是 #21 的主要回归资产；#25 也引用 web-share.spec.ts。 |
| 服务端公开入口与凭据 | packages/kernel/src/server 下的 web-share、web-invitations、web-session-http、web-listener、web-assets、mcp-http、capability-http、ws-workbench、tokens、ingress；packages/kernel/src/gateway-tokens.ts、dispatcher.ts、knowledge-access.ts；apps/engine/src 下的 main、boot、local-control、mcp-listener、module-credential-host。以上文件自基线起内容未变（git diff 无记录）。 | Issue §1、§4、§5、§6 对这些文件的现状描述在 HEAD 仍成立；实施起点就是基线形态。 |

### 2.3 Issue §1 基线断言在 HEAD 的核对

| Issue 断言 | HEAD 核对结果 | 状态 |
| --- | --- | --- |
| Engine main 支持 --vault、--create、resident/temporary；boot 装配 Dispatcher、插件、HTTP/MCP | apps/cli/src/main.ts 的 engine 子命令为 start（--mode temporary 或 resident，默认 resident）、status、stop；boot.ts 与 main.ts 未变化 | 仍成立 |
| boot 只创建 WebShareService，不自动启动 | boot.ts 中有 new WebShareService(...)（约第 755 行）与 webShare.stop()（第 781、852 行）；本次 grep 未见 webShare.start 或 listen 的 boot 调用 | 仍成立（启动路径实施时再核实） |
| WebListener 支持 local 与 lan；LAN 绑定 :: 失败回退 0.0.0.0；返回 LAN 地址 | web-listener.ts 第 70–76 行列出 LAN 地址；第 115–121 行绑定 ::，失败回退 0.0.0.0 | 成立 |
| GatewayTokens 哈希保存、稳定 ID、撤销即 abort | gateway-tokens.ts 存在；TokenTable 被 11 个文件引用 | 成立，但无 purpose 用途字段（全仓 purpose 在 gateway-tokens.ts 与 server/tokens.ts 中无匹配） |
| Web 邀请与会话在内存中、绑定 generation；链接用 #invite=，POST 换 HttpOnly cookie | web-invitations.ts（84 行）以内存 Map 保存邀请与会话；web-session-http.ts 第 34–38 行 POST /api/v1/session 设置 cookie huhu-workbench-session（HttpOnly、SameSite=Strict、Path=/）；web/main.tsx 的 joinBrowserWorkbench 读取 #invite= 并 replaceState 清除 | 成立；补充：Invitation 与会话结构中没有 expiresAt，会话无过期 |
| Web 来源校验按内部 HTTP 地址判断，拒绝转发头 | web-session-http.ts 的 acceptsWebOrigin 与 hasForwardingHeaders | 成立 |
| apps/desktop/src/web 共用 WorkbenchApp，Vite 单独产出 out/web | web/main.tsx（55 行）引入 ../renderer/workbench.js 的 WorkbenchApp；apps 下只有 cli、desktop、engine | 成立（仍在 apps/desktop 内） |
| 服务凭据保护有桌面 userData 与 keyring 假设 | module-credential-host.ts（80 行）使用 @napi-rs/keyring，且 linux 配置为 store secret-service；没有服务宿主根密钥 provider | 成立 |
| /mcp 未启用时返回 404 | http-app.ts 第 28 行注释与 MCP_HTTP_PATH 分支 | 成立（未逐行复跑） |
| /healthz 存在，/readyz 不存在 | http-app.ts 第 64 行有 /healthz；全仓无 readyz | 成立 |
| 全仓无公开 Host 配置 | 检索 publicOrigin、publicHost、lanEnabled，仅命中 SSH 插件中的无关符号 | 成立 |

### 2.4 引用路径的存在性与改动

- 59 个仓库内源码路径全部存在于 HEAD（git cat-file -e HEAD:路径 核验）。上游仓库的路径在 [reuse.md](reuse.md) 中另行核验。
- 改动过的路径（18 个）包括：apps/desktop/src/renderer/workbench.tsx、apps/desktop/src/web/index.html、apps/cli/src/main.ts（2 行）、packages/kernel/package.json（版本行）、packages/workbench/package.json、plugins/notes/package.json、plugins/tasks/package.json（各 2 行），packages/workbench/src/shell/AppShell.tsx、shell.css，packages/workbench/src/settings/VaultPage.tsx、StoragePage.tsx，plugins/notes/src/ui/notes.css、plugins/mail/src/ui/mail.css、plugins/ssh/src/ui/workbench.css、plugins/ssh/src/ui/TerminalHighlightSettings.tsx、plugins/safe/src/ui/PersonalWorkspace.tsx，以及两个 E2E 规格。
- 行号漂移：Issue 中的行号以基线为准。例如 Safe 的剪贴板分支在 HEAD 中为 658 行（条件选择）与 691 行（写入）。实施时以符号与 HEAD 行为准，不以 Issue 行号为准。

## 3. 逐子系统现状审计

### 3.1 Engine、公开入口与会话

- Engine 装配：apps/engine/src/main.ts（188 行）、boot.ts（902 行）、local-control.ts（52 行，本机控制 socket）、mcp-listener.ts（92 行，本机 MCP 入口）。以上均未随基线变化。
- HTTP 应用：packages/kernel/src/server/http-app.ts 提供 /healthz；/mcp 由 MCP_HTTP_PATH 控制，未启用时 404；/ws/terminal/:sessionId 的鉴权与来源检查后交给桥接；没有 /readyz。没有公开 Host 配置（见 §2.3）。
- Web 分享：packages/kernel/src/server/web-share.ts（156 行）挂载 webSessionRoutes、/api/v1/mail/attachments/:handle 上传、webAssetRoutes 静态资源，并对 WS 与附件做 session 认证。
- Web 会话路由：packages/kernel/src/server/web-session-http.ts（49 行）。POST /api/v1/session 以 Authorization Bearer 提交邀请，成功返回 204 并设置 cookie；GET /api/v1/bootstrap 返回 vaultId、generation、sessionId。没有 DELETE /api/v1/session，没有 logout。
- 邀请与会话：packages/kernel/src/server/web-invitations.ts（84 行）。邀请与会话全部保存在内存 Map 中，无过期时间、无持久化；revoke 会 abort 会话的 AbortController。
- 监听：packages/kernel/src/server/web-listener.ts（142 行）支持 local（127.0.0.1）与 lan（:: 失败回退 0.0.0.0），并记录 generation。
- 静态资源与 SPA 回退：packages/kernel/src/server/web-assets.ts（40 行）第 27 行的回退路径仅为 /、/index.html、/notes、/notes/*、/tasks、/tasks/*。
- 桌面托管：apps/desktop/src/main/engine-supervisor.ts 与基线相同，仍有 attach 与 utilityProcess 两种方式；Mail OAuth 回调要求 127.0.0.1 与 /mail/oauth/callback 路径（engine-supervisor.ts 第 41–46 行），依赖桌面本机回调端口。
- CLI：apps/cli/src/main.ts 的 engine 子命令为 start、status、stop；另有 call、operation、capabilities list、vault info、ssh upload/download/cancel-upload、tasks、inbox、notes 等。--engine 仅指向显式配置的回环隧道。没有 Key 管理命令，也没有公开 Host 配置命令，与 Issue §6.2 的拟议接口相比是缺口。

### 3.2 凭据、Key 与模块凭据

- gateway-tokens.ts 保存哈希与稳定 keyId，创建时一次性返回明文，撤销可 abort；没有用途（web 或 tool）区分，也没有 purpose 校验。server/tokens.ts 的 TokenTable 被 11 个文件引用。
- module-credential-host.ts（80 行）：SystemCredentialProtection 使用 @napi-rs/keyring，Linux 使用 secret-service，且注释要求保留数据密钥；createModuleCredentialHost(vault, userData, protection) 以 userData 绝对路径为根。没有服务宿主 provider、根密钥文件或无桌面环境的保护实现。
- Dispatcher 对 web:* 与 http、cli 身份的授权差异沿用 Issue §5.1 的描述，本次未逐行复核。

### 3.3 Web 装配与构建闭包

- 独立入口：apps/desktop/src/web/main.tsx（55 行）引入 ../renderer/web-host.js 与 ../renderer/workbench.js；apps/desktop/src/web/index.html 为入口页。仓库中没有 apps/web 或 packages/workbench-app。
- 桌面与 Web 共用的装配：apps/desktop/src/renderer/workbench.tsx（376 行）注册 notes、tasks、inbox、ledger、mail、safe、homecli、automations、ssh、versioning、设置、网关、健康、首页与插件中心等贡献。
- 依赖方向：packages/workbench 的 package.json 不依赖任何 @huhu/plugin-*；10 个插件依赖 @huhu/workbench。因此把 WorkbenchApp 放进 packages/workbench 会形成反向依赖，与 Issue §3.1 的判断一致。
- 构建配置：apps/desktop/vite.config.ts（11 行）与 apps/desktop/scripts/workbench-vite-options.ts（22 行）本次未改动。PDF CMap、字体、WASM、emoji 的打包路径本次未逐项核实，留待实施时核对。

### 3.4 普通 HTTP 与非安全上下文的浏览器能力（Issue §8.4 复核）

全仓扫描范围：apps、packages、plugins、scripts 下的源码，排除测试、vendor 与 .agents 文档。扫描模式：randomUUID、navigator.clipboard、showOpenFilePicker、showSaveFilePicker、showDirectoryPicker、endpoint.token、window.huhuHost 与 globalThis.huhuHost、crypto.subtle、getRandomValues。

**randomUUID（UI 侧，基线 9 处，HEAD 9 处）**

| 位置 | 现状 | Issue §8.4 是否列出 | 处理建议 |
| --- | --- | --- | --- |
| packages/workbench/src/engine-client/client.ts 第 14 行 | 先检测 crypto.randomUUID，再回退 getRandomValues 生成 32 位 hex | 已列为可复用 | 保留；注意它不是 UUID 格式，不能替换 z.uuid() 字段 |
| plugins/ledger/src/ui/Recurring.tsx 第 190、232、277 行 | 直接 crypto.randomUUID() 生成 intentId 与草稿 id | 列出 | 复用 UUID 格式化 helper，保留 schema 要求 |
| plugins/ssh/src/ui/QuickConnectionDialog.tsx 第 39 行 | 直接 crypto.randomUUID() | 列出（另有 desktopOnly 能力） | 分开处理 UUID 与真实宿主依赖 |
| plugins/ssh/src/ui/SshModule.tsx 第 421 行 | 直接 crypto.randomUUID() | 列出 | 同上 |
| plugins/ssh/src/ui/TerminalHighlightSettings.tsx 第 114 行 | 新建规则直接 crypto.randomUUID()，ID 必须是 UUID | 列出 | 同上 |
| plugins/ssh/src/ui/SshTerminalWindow.tsx 第 22 行、plugins/ssh/src/ui/WorkspaceRunView.tsx 第 96 行 | handoffId 直接 crypto.randomUUID()；WorkspaceRunView 的分支以 desktop 守卫开头 | 未列出 | 本次核对为桌面守卫路径，Web 中不会进入；实施时仍需确认 SshTerminalWindow 在浏览器分支是否可达 |

**navigator.clipboard（HEAD 共 22 处，基线同为 22 处）**

| 位置 | 现状 | Issue §8.4 是否列出 | 处理建议 |
| --- | --- | --- | --- |
| packages/workbench/src/settings/VaultPage.tsx 第 158 行 | 直接 navigator.clipboard.writeText(info.id)，无功能检测；在非安全上下文中 navigator.clipboard 为 undefined，会同步抛出 TypeError | 列出 | 功能检测、失败提示，不假报成功 |
| packages/workbench/src/settings/StoragePage.tsx 第 521 行 | 有宿主 copyText 优先，否则回退 navigator.clipboard | 列出 | 回退分支补功能检测 |
| packages/workbench/src/gateway/CliSection.tsx 第 116 行 | onClick 直接 void navigator.clipboard.writeText(l) | 列出 | 同上 |
| plugins/notes/src/ui/documents/NoteEditorSurface.tsx 第 188 行 | 有 host.copyText 优先，否则 navigator.clipboard | 列出 | 同上 |
| packages/workbench/src/gateway/WebSharePanel.tsx 第 107 行 | 无宿主时 else 分支直接 navigator.clipboard.writeText(text)，复制的是 Web 分享链接 | 未列出 | 必须补：这是 LAN HTTP 下最关键的复制入口 |
| packages/workbench/src/gateway/GatewayModule.tsx 第 100 行 | 有 desktop.copyText 优先，否则 navigator.clipboard | 未列出 | 补功能检测 |
| packages/ui/src/components/ReviewDiff.tsx 第 366 行 | 直接 navigator.clipboard.writeText(patch()) | 未列出 | 共享组件，影响 homecli 与其它审查视图，补功能检测 |
| packages/ui/src/components/TerminalView.tsx 第 202 行 | 使用可选链，失败静默 | 未列出 | 保持不假报成功，补用户反馈 |
| plugins/homecli/src/ui/WorkspaceDirectory.tsx 第 23 行（新增文件） | 无宿主时 navigator.clipboard.writeText(directory) | 未列出（基线后新增） | 补功能检测 |
| plugins/homecli/src/ui/ScopedTerminal.tsx 第 135、146、150 行 | 复制选区使用可选链与 catch；粘贴分支先检测 readText | 未列出 | 粘贴在 HTTP 下不可用，需明确降级提示 |
| plugins/mail/src/ui/MailModule.tsx 第 1358、1373 行，plugins/mail/src/ui/MailReader.tsx 第 271、392 行 | 以 host().copyText 或 navigator.clipboard 为条件渲染与复制 | 未列出 | 与 Mail 的 desktop 判断一并处理（见下表） |
| plugins/notes/src/ui/NotesModule.tsx 第 382 行 | desktop 优先，否则 navigator.clipboard.writeText(path) | 未列出 | 补功能检测 |
| plugins/safe/src/ui/PersonalWorkspace.tsx 第 658、691 行 | 仅在 !desktop 时使用 navigator.clipboard；基线已有“显示后手动复制”回退 | 列出（作为可复用回退） | 保留回退；补 HTTP 下的无剪贴板提示 |
| plugins/ssh/src/ui/KeyLibraryPanel.tsx 第 119 行、ProxySharePanel.tsx 第 48 行、SshSharedTools.tsx 第 92 行 | 直接 navigator.clipboard.writeText | 未列出 | 统一走共享复制 helper |

**其它浏览器能力**

| 能力 | 现状 | 处理建议 |
| --- | --- | --- |
| showOpenFilePicker、showSaveFilePicker、showDirectoryPicker | 全仓仅 plugins/ssh/src/ui/client-file-download.ts 第 74 行检测 showSaveFilePicker；无保存器时第 75 行限制 32 MiB（第 6 行常量），第 81–126 行用 Blob 分块拼接 | 按 §8.5 改为流式 HTTP 下载 |
| crypto.subtle | 全仓 UI 侧无调用（Safe 加解密在 Node 后端） | 无需处理 |
| getRandomValues | 仅 client.ts 第 14 行附近的回退 | 保留 |
| window.huhuHost | 直接访问仅在 apps/desktop/src/renderer/main.tsx、workbench.tsx 与 plugins/mail/src/desktop-attachments.ts；工作台统一通过 packages/workbench/src/settings/host.ts 的 host() 读取 globalThis.huhuHost | host() 已是唯一入口，Web 不注入该对象，符合 §8.1 |
| endpoint.token 作为桌面判断 | 见下表 | 替换为能力或宿主特征判断 |

**endpoint.token 与 !!endpoint.token 推断桌面（Issue §8.1 要求替换）**

Web 入口的 browserEndpoint 只返回 baseUrl、vaultId、generation、browserSessionId，不含 token（apps/desktop/src/renderer/web-host.ts 的 browserEndpoint 函数），因此下列判断在 Web 中全部为假：

| 位置 | 作用 | Web 中的结果 |
| --- | --- | --- |
| packages/workbench/src/gateway/GatewayModule.tsx 第 73、231、507 行 | 未取得 token 时的提示；WebSharePanel 仅在有 token 时显示；SSH 主机授权 desktop 参数 | 网关页的 Web 分享面板被隐藏，Web 中无法在网关管理分享链接 |
| plugins/mail/src/ui/MailModule.tsx 第 220 行、plugins/mail/src/ui/MailComposer.tsx 第 174 行 | desktop = !!engine.endpoint.token，决定附件与复制的分支 | 被当作非桌面处理，走 Web 附件上传；复制走 navigator.clipboard |
| plugins/tasks/src/ui/TaskMcpAuthorization.tsx 第 18 行 | writable = !task.readOnly 且有 token | Web 中 MCP 授权始终只读 |
| plugins/notes/src/ui/KnowledgeAgent.tsx 第 111 行 | 无 token 时禁用工具按钮 | Web 中按钮被禁用 |
| packages/workbench/src/home/useDashboard.ts 第 102、109 行 | 有 token 时跳过脏数据守卫 | 与桌面行为不一致，需确认意图 |
| packages/workbench/src/engine-client/client.ts 第 73、123 行 | 错误文案与 WS 子协议按 token 分支 | Web 使用 cookie，错误文案“浏览器会话已失效”，WS 不带 bearer 子协议 |
| plugins/homecli 与 plugins/ssh 的终端组件（如 HomecliModule.tsx 第 2230 行、SshTerminalWindow.tsx 第 78 行） | 把 token 传给终端组件 | Web 中 token 为 undefined，依赖 cookie 通过的终端能力需逐一验证 |

Issue 未列出的 homecli、mail、tasks、notes 处 endpoint.token 分支必须一并纳入替换清单。

**Issue §8.4 的修正结论**

- 列出的 4 个 randomUUID 文件与 4 个 clipboard 文件属实。
- 漏列的高优先级项：WebSharePanel（Web 分享链接复制）、CliSection（Web 中可直接复现的 TypeError）、ReviewDiff（共享组件）、homecli 新增的 WorkspaceDirectory、ScopedTerminal 的粘贴分支、以及上表全部 endpoint.token 推断。
- 漏列的低风险项：SshTerminalWindow 与 WorkspaceRunView 的 randomUUID 位于 desktop 守卫之后。

### 3.5 文件传输、预览与外部登录（Issue §8.5 复核）

| 功能 | HEAD 现状 | 结论 |
| --- | --- | --- |
| SSH 文件保存（浏览器） | plugins/ssh/src/ui/client-file-download.ts：无 showSaveFilePicker 时拒绝超过 32 MiB 的文件；超过则报错；否则 Blob 分块拼接后下载 | 与 Issue 描述一致；需要流式 HTTP 下载替代，并以超过阈值样本验收 |
| Mail 附件上传 | plugins/mail/src/engine/web-attachments.ts、packages/kernel/src/server/web-share.ts 的 /api/v1/mail/attachments/:handle 已存在，并由会话认证与大小限制保护 | 可复用 |
| Notes 附件、SSH 上传 | 分别经 plugins/notes/src/ui/attach.ts、plugins/ssh/src/ui/ClientFileUpload.tsx 进入；本次只核对到入口存在 | 可复用，需在实施时按 Web 入口核对 |
| HTML 预览 | plugins/notes/src/ui/viewers/HtmlPreview.tsx 使用 iframe sandbox="allow-scripts" 加载 grant.url（huhu-preview:// 协议，主进程签发）；apps/desktop/src/web/index.html 的 CSP 为 frame-src huhu-preview:，因此 Web 中没有可用的预览来源 | 需要 Web 的隔离预览适配（§8.5 要求的方案） |
| Mail OAuth | apps/desktop/src/main/engine-supervisor.ts 第 41–46 行校验回调必须是 127.0.0.1 上的 http 端口，且为固定的 Mail 回调路径，依赖桌面本机回调；Web 入口不具备这一回调环境 | Web 上 Mail OAuth 需要服务器侧回调设计，不能依赖手机或浏览器的 localhost |
| CSP | apps/desktop/src/web/index.html 第 9 行：default-src self；connect-src self 加 127.0.0.1 与 ws 的 127.0.0.1；frame-src huhu-preview: | 127.0.0.1 条目只对本机有效；公开地址依赖 self 同源，需在 LAN 与 HTTPS 下实测 |

### 3.6 模块深链、H5 布局与交互差距

- 深链映射：apps/desktop/src/renderer/web-host.ts 的 browserLocation 只识别 /tasks 与 /notes（第 33–44 行）；workbench.tsx 第 140 行用 browserLocation(location.pathname) 决定首个激活模块，其余模块只能由 openModule 状态切换，没有 URL。
- 历史记录：自动化使用 history.replaceState 与 popstate（packages/workbench/src/state/automation-navigation.ts、plugins/automations/src/ui/AutomationsModule.tsx）；workbench.tsx 第 291 与 301 行的 openLocation 同时处理 browserLocation 与 popstate。
- 服务端回退：web-assets.ts 只为 /notes 与 /tasks 注册 SPA 回退，其余模块深链刷新会落到 404。Issue §8.2 要求的 URL 映射与服务端回退同步注册，尚未实现。
- 窄屏外壳：useNarrowNavigation 与 SlideDrawer 已存在（T3），手机主从切换的基础可复用；§8.3 逐项可达性（Notes 小屏工具栏、表格与看板的触摸等价、SSH 终端的软键盘与控制键、safe-area 与可用视口高度）需在实施时逐页核对，本次只确认抽屉与断点已有实现。
- 草稿：packages/workbench/src/state/browser-drafts.ts 的 browserDraftStorage 以 vaultId 与 browserSessionId 组成草稿 scope，session 结束即切换 scope（switchBrowserDraftScope 清理旧 scope）。Issue §5.4 要求草稿改用稳定的 Host、Vault 与 Web Key 归属，与当前实现不同，是一项明确改动。

### 3.7 现有测试基线（只读统计，未运行）

- 单元测试：git ls-files 中 test 目录下的 *.test.ts 与 *.test.tsx 共 351 个；kernel 相关 Web 测试为 packages/kernel/test/web-invitations.test.ts、web-assets.test.ts、server.test.ts，另有 mcp-*.test.ts 系列。
- E2E：tests/e2e 下 spec.ts 共 129 个。Web 相关：tests/e2e/workflows/web-share.spec.ts（590 行，3 个 test 用例：#19 homecli 工作区跨入口、Web 分享两份邀请与三个会话、F06 刷新前询问与恢复草稿）、web-terminal-widgets.spec.ts、external-task-web.spec.ts，以及 tests/e2e/helpers/candidate-web-assets.ts。
- 本次未运行任何测试。按根 AGENTS.md，开发阶段只跑受改动影响的单测，E2E 由 Lead 按 spec 路径运行。

## 4. 跨 Change 耦合（#25、#24）

源快照路径取自 issue-25.md 与 issue-24.md 正文中的仓库路径，并与 Issue #21 引用的 59 个路径求交集。

| 文件 | 涉及的 Change | 耦合点 | 建议的同批约定 |
| --- | --- | --- | --- |
| apps/engine/src/boot.ts | #25、#24、#21 | #25 负责插件默认启停装配，#24 负责动作注册与内置计划确保，#21 负责公开 Host 启动与 MCP 注册表汇总 | 由同一 Lead 按 #25 → #24 → #21 顺序交接唯一写者；公开 Host 启动放在私有回环与外部协调之后 |
| tests/e2e/workflows/web-share.spec.ts | #21、#25 | #25 的验收会覆盖 Web 分享入口的插件可见性 | #25 只增加其自身用例；不改 #21 的 Web 分享用例 |
| plugins/automations/src/engine/task-scan-occurrences.ts | #21、#24 | #21 §5.4 要求操作身份以稳定 webKeyId 归属，并与 Dispatcher、知识授权、WS 使用同一主体规则；#24 要重构自动化扫描 | 稳定主体规则由 #21 定义，#24 在重构中直接采用，避免两次改同一函数 |
| plugins/automations/src/engine/task-scan-tools.ts | #21（不在 #24 列表） | #21 §4.1 第 7 条要求任务扫描检查所有存活的 MCP 注册表 | 需通知 #24 负责人，该文件不在 #24 快照中 |
| packages/kernel/src/exposure.ts、packages/kernel/src/plugin-manager.ts、packages/kernel/src/capabilities/system.ts | #25（#21 的 /mcp 与 capabilities 依赖其结果） | #21 §4.1 要求公开 /mcp 与插件管理保持同一事实源 | 插件启停只在 #25 定义的一处生效，#21 的公开 MCP 与 /api/v1/capabilities 只读取该结果 |
| packages/kernel/src/plugins/external.ts | #25、#24 | #25 维护安装、准入、信任与启停，#24 为获准的动作绑定本扩展命令 | #25 04 交接后由 #24 02 写动作接线，#21 使用最终 Dispatcher 投影 |
| packages/workbench/src/plugins/PluginCenterModule.tsx、contributions.ts | #25 | #21 的 H5 装配同样注册插件贡献 | #21 复用装配，不另建插件中心；#25 的默认启停在 Web 与桌面同时生效 |

**上游路径归属澄清（以下路径属于参考仓库 URL，非 Huhu 仓内路径）**

- `packages/boot/plugin-manager/src/index.ts` 与 `apps/web/tests/preview-boot.e2e.ts`：属于 DeepSeek Harness（`841f76d3`）上游路径，并非 Huhu 仓内路径（Huhu 仓内仅有 `packages/{contracts,editor,herdr-client,kernel,ui,vault,workbench}`）。
- `apps/web/src/components/chat/ThreadAutomationsPanel.tsx`：属于 T3 Code 上游路径，并非 Huhu 仓内路径（Huhu 拟新增的 `apps/web` 由本 Change #21 定义，与上游路径无关）。

## 5. 待核实项、风险与未覆盖范围

1. Magpie 固定提交 a8371c0b 不在本地，M 系列引用未按固定 SHA 核对（见 reuse.md）。
2. 公开监听的启动路径：boot 中未见 WebShare 的 start 调用，需在实施时确认由桌面还是 Engine 启动，以及 resident 模式下的行为。
3. Dispatcher 对 web:* 与 http 身份的授权差异，本次只沿用 Issue 描述，未逐行核对。
4. 浏览器能力（剪贴板、文件选择、preview）只在源码层面核对，未在真实 HTTP 非安全上下文中运行；Issue §8.4 的“HTTP 下可用”结论需在 Linux 真实 LAN 地址上验证。
5. H5 布局（§8.3）、移动端 SSH 终端、homecli 在手机上的可达性未验证。
6. 静态资源打包（PDF CMap、字体、WASM、emoji）与依赖图的环检测未运行工具验证；本次只确认 workbench 不依赖 plugins。
7. 会话过期、logout、密钥用途区分等 Issue 新增要求为设计，不是现状；实施时需要新增测试。
8. 服务端凭据的无桌面环境保护方案（§9.2）尚无候选实现；需要单独决策，不能以“空 stub 假成功”代替。

## 6. 调查命令与依据

- 基线与 HEAD：git log、git diff --name-status、git diff --shortstat、git grep、git ls-files、git cat-file -e。
- 上游：git -C temp/sources/deepseek-harness cat-file -e 841f76d3:<path>；git -C temp/sources/magpie cat-file（a8371c0b 不存在，700f4127 存在）。
- 未使用：构建、测试、类型检查、lint、E2E、截图、子 Agent。

