# 复制来源台账

| 编号 | 来源 | 提交 | 目标路径 | 说明 |
| --- | --- | --- | --- | --- |
| R-05 | DSH fcc0ad4 | vendor/{cordis,cosmokit,timer}/src/* | vendor/{cordis,cosmokit,timer}/src/* | 包名改为 @huhu/*，保留 MIT 许可文件与来源行 |
| R-08 | OK 44a2e0a | packages/server/src/file-watcher.ts | packages/vault/src/watch/ | 仅参照批处理/回退/重命名配对思路，按 HUHU 需求精简重写（模式，未复制代码） |
| R-09 | atomic-editor b6ed65f (kenforthewin, 0.6.2) | src/* | ~~packages/editor/src/vendor/atomic/~~（已删除） | **已退役**（知识库编辑器重构，R-46）：被 OK 编辑器取代，目录、样式 `editor-cm.css`、`atomic-initial-reveal-fade` 动画与“关于”页致谢一并删除；历史记录保留于此 |
| R-24 | open-knowledge 批注锚点 | packages/server/src/comments/anchor.ts、packages/core/src/comments/{passage-match}.ts、markdown/whitespace-char-ref.ts | plugins/notes/src/engine/comments/ | 复制（GPL-3.0-or-later，与本项目许可一致）；类型改为本地 Anchor，删除未使用导出，补 noUncheckedIndexedAccess 守卫 |
| R-40 | orca 7041ea0（Lovecast Inc.，MIT） | src/shared/agent-launch/catalog/tui-agent-config.ts、permissions/tui-agent-permissions.ts、agent-session/options/agent-session-option-catalog-claude-codex.ts、node-cli-command-resolution.ts、agent-launch/choices/agent-choice-cli-apply.ts | plugins/homecli/src/shared/catalog.ts、plugins/homecli/src/engine/{detect,launch}.ts | 智能体目录的检测命令、完全访问参数、模型 / effort / fast 的 CLI 映射、冲突标志表、安装目录表、启动参数合成顺序；按 HUHU 的三个智能体与数据驱动目录改写，并与本机 claude 2.1.323、codex 0.167.2 的 `--help` 核对 |
| R-41 | orca 7041ea0（Lovecast Inc.，MIT） | src/renderer/src/components/status-bar/icons.tsx（ClaudeIcon、OpenAIIcon）、components/agent/icons/agent-icon-glyphs.tsx（PiIcon） | plugins/homecli/src/ui/AgentIcon.tsx | 三个智能体的标识图形（仅用于标识对应工具）；改为数据表加首字母兜底 |
| R-42 | orca 7041ea0（Lovecast Inc.，MIT） | src/renderer/src/components/settings/agents/launch/{AgentDetectionCatalog,AgentCatalogRow,AgentLaunchDefaultsEditor}.tsx、tab-bar/{TabBarCreateEntry,QuickLaunchButton}.tsx、agent/AgentLaunchSetupPanel.tsx | plugins/homecli/src/ui/{AgentSettingsPage,LaunchMenu}.tsx | 仅复刻交互与结构（“已安装 N 个已检测”、逐条展开编辑、命令行预览；新建菜单的搜索、新终端、智能体行与子菜单、设置入口），按 HUHU 的组件与中文文案重写，未复制源码 |
| R-43 | orca 7041ea0（Lovecast Inc.，MIT） | src/renderer/src/components/editor/{pdf-viewer-session,pdf-document-loader,pdf-view-position,pdf-scale-preference,pdf-scale-preference-storage,pdf-js-document-options,pdf-orca-media-range-transport,image-viewer-zoom,use-pdf-viewer-find-shortcut}.ts、lib/scroll-cache.ts（部分） | plugins/notes/src/vendor/orca/pdf/ | 复制并改造（范围传输改为注入的读取器 → `vault.readRange`；i18n、存储键及当前分栏 Find 命令适配）；保留 MIT 许可文件与 `UPSTREAM.md` / `PATCHES.md`；PdfViewer / PdfFind 外壳按 Huhu 组件重写（未复制） |
| R-44 | orca 7041ea0（Lovecast Inc.，MIT） | config/patches/pdfjs-dist@6.3.289.patch、[config/build-plugins/pdfjs-viewer-assets.ts](https://github.com/stablyai/orca/blob/7041ea022826ec19d627cd3a129b665822e7bf0a/config/build-plugins/pdfjs-viewer-assets.ts) | patches/pdfjs-dist@6.3.289.patch、scripts/pdfjs-viewer-assets.ts | 复制：PDF.js 局部渲染补丁；cmaps / standard_fonts / wasm 的构建期本地打包与开发服务器中间件（pdfjs-dist 从 plugins/notes 解析） |
| R-45 | orca 7041ea0（Lovecast Inc.，MIT） | src/main/browser/document-preview/doc-preview-protocol.ts（CSP 与协议处理思路） | apps/desktop/src/main/preview-{protocol,session}.ts | 仅借鉴“独立协议 + 严格 CSP + 路径守卫”的思路，按 Vault 路径模型与 sandbox iframe 方案自行实现（模式，未复制代码） |
| R-46 | open-knowledge 44a2e0a（Inkeep，GPL-3.0-or-later） | packages/core/src/{extensions,markdown,bridge,registry,frontmatter,comments,schemas,…}、packages/app/src/{editor,lib,components(ui、属性面板),hooks,locales,globals.css,…}（历史闭包及当前逐文件来源见本文末尾） | packages/editor/src/vendor/open-knowledge/{core,app}/ | 复制（与本项目同为 GPL-3.0-or-later）：Tiptap / Yjs 编辑器内核、Markdown 管线、属性面板、编辑器渲染优化（editor-cache、display-lock、块级 content-visibility 等）。**补丁逐文件登记**在 `packages/editor/src/vendor/open-knowledge/PATCHES.md`，`scripts/ok-patches.mjs --check` 校验；来源与冻结说明 `UPSTREAM.md`；许可证 `LICENSE`（取自上游 `HEAD:LICENSE`） |
| R-47 | open-knowledge 44a2e0a | packages/app/src/comments/*（评论面板、线程卡、边距轨、选区入口、锚点装饰与分层、store） | packages/editor/src/vendor/open-knowledge/app/src/comments/；适配层 plugins/notes/src/ui/comments/ | 复制 + 适配：`comments-client` 换成适配 Huhu `comments.*`；AI 派发 / 队列 / 发送栏不接（decisions OP-D19 / Q2）；补丁 P-S4-xx |
| R-48 | open-knowledge 44a2e0a | packages/app/src/components/{FileTree,file-tree-*,use-file-tree-listing,OkFileTree,FileTargetMenuItems,…}.tsx，依赖 `@pierre/trees@1.0.0-beta.4`（精确锁定） | packages/editor/src/vendor/open-knowledge/app/src/components/；适配层 packages/editor/src/host/{explorer.tsx,routes/files.ts} | 复制 + 适配：数据源 `vault.list`，隐藏改写 `hiddenPaths`（不写 `.okignore`），去掉 Open with AI / 模板导入；补丁 P-S5-01～05 |
| R-49 | open-knowledge 44a2e0a | packages/server/src/{server-observers,map-driven-splice,bridge-watchdog,bridge-quiescence,pre-drain-discriminator,bridge-intake,bridge-loss-detector,cc1-broadcast,doc-extensions,agent-activity,md-manager}.ts | packages/editor/src/vendor/open-knowledge/server-bridge/ | 复制：OK 把“编辑树 ↔ 源文本”的跨 CRDT 桥放在服务端；本地宿主把它搬到渲染进程原样运行（`LocalDocProvider`，无 Hocuspocus） |
| R-50 | open-knowledge 44a2e0a | packages/{core,app}/src 中与闭包同目录的 `*.test.*`、助手与 fixtures（167 原样 + 1 适配，另 70 个因被测模块不在闭包而不迁入） | packages/editor/src/vendor/open-knowledge/ 同路径；`pnpm test:vendor` | 复制：结果与三分类见 [历史验证结果](../../.agents/dev/archive/changes/implemented/feature_2026-11-14-knowledge-ok-parity/verification/vendor-test-results.md)，原样基线 [tests-manifest.json](ok-parity/tests-manifest.json) |
| R-51 | open-knowledge 44a2e0a | patches/*.patch（9 条：@handlewithcare/remark-prosemirror、@lingui/core、@pierre/trees、@radix-ui/react-tooltip、@tiptap/extension-drag-handle、@tiptap/y-tiptap、cmdk、react-medium-image-zoom、y-indexeddb） | patches/ 与 pnpm-workspace.yaml 的 patchedDependencies | 原样复制；另 `pdfjs-dist@6.3.289` 补丁见 R-44 |
| R-52 | open-knowledge 44a2e0a | pnpm-lock.yaml 的解析版本 | pnpm-workspace.yaml 的 overrides（tiptap / ProseMirror / mdast / hast 等） | 版本对齐（行为基线）：浮动到更新的传递依赖会改变编辑器行为（例：mdast-util-gfm-task-list-item 2.0.1 把任务项序列化成 `- [ ] [ ] x`）；登记见 PATCHES.md P-D-01 |
| R-53 | prosemirror-view 1.41.8（MIT），参照 [1.42.9 聚焦修复](https://code.haverbeke.berlin/prosemirror/prosemirror-view/commit/2978d100a6c6f94bf59a97cbe88f53d3bcaf6f9d) 与 [1.43.0](https://www.npmjs.com/package/prosemirror-view/v/1.43.0) | `src/input.ts`、`dist/index.js`、`dist/index.cjs` | `patches/prosemirror-view@1.41.8.patch`，由 `pnpm-workspace.yaml` 登记 | B06 聚焦竞态。保留聚焦后形成的扩选。可编辑视图中，本次聚焦后的原生导航使折叠光标移动时，先让 DOM 观察器读取光标。无该导航时沿用原有恢复，组合输入期间不提前读取。升级依赖时复跑 `editor-selection-focus.spec.ts` 核对补丁能否移除。 |
| R-54 | Motty `2daa9db582e16edf60a60b7ada26f47f808f973c`（Apache-2.0） | `internal/sessionimport/sessionimport.go`、`internal/sessionimport/sessionimport_test.go`、`internal/sshconfig/{syntax,sshconfig}.go`、`LICENSE` | `plugins/ssh/src/engine/import/` | 参照格式、字段和分组映射，用 Huhu 主机模型与只读预览重新实现。导入诊断报告凭据、命令及未解跳板，数据不执行也不连接。未复制 Go 源码。 |
| R-55 | one-mail `d1be24d5bb83c2da7123b167f119d5abd169b0af`（AGPL-3.0-only） | `src/components/conversations/conversation-message-content.tsx`、`src/components/mail/mail-html.ts`、`src-tauri/src/mail/body/format.rs`、`src-tauri/src/mail/sync/imap.rs` | `plugins/mail/src/{ui/MailReader.tsx,ui/mail-html.tsx,engine/message-cache.ts}` | 参考正文进视口才标已读、外部资源默认屏蔽和复查 FLAGS 的交互与行为。用 Huhu 的缓存、ImapFlow 和工作台组件重新实现。 |
| R-56 | Motty `2daa9db582e16edf60a60b7ada26f47f808f973c`（Apache-2.0） | `internal/workbench/host_edit_save_failure_test.go`、`internal/workbench/host_auth.go` | `plugins/ssh/src/ui/{HostEditorDialog,HostRecordActionDialog}.tsx` | 参考认证草稿在保存失败时的保留与现有认证状态的显示。以 Huhu 的版本化主机能力和模块凭据重新实现。 |
| R-57 | Motty `2daa9db582e16edf60a60b7ada26f47f808f973c`（Apache-2.0） | `internal/workbench/known_hosts.go`、`internal/workbench/known_hosts_test.go` | SSH 工作台的首次信任、指纹变化和已知主机界面 | 参考独立核对、移除和重新询问的流程，用现有 SSH 信任事务、版本校验及工作台对话框实现。 |
| R-58 | one-mail `d1be24d5bb83c2da7123b167f119d5abd169b0af`（AGPL-3.0-only） | `src/components/account/account-list.tsx`、`src/components/account/account-form-types.ts` | `plugins/mail/src/ui/{MailModule,MailAccountDialog,MailAccountNameDialog}.tsx` | 参考提供商分组、折叠、选择和认证类型，用 Huhu 现有工作台组件、版本化账号能力及模块凭据实现。 |
| R-59 | one-mail `d1be24d5bb83c2da7123b167f119d5abd169b0af`（AGPL-3.0-only） | `src/components/conversations/conversation-workspace/conversation-pane.tsx`、`src-tauri/src/commands/data/conversations.rs`、`src-tauri/src/mail/smtp.rs` | `plugins/mail/src/{ui/MailReader.tsx,ui/MailComposer.tsx,engine/prepare-reply.ts,engine/outbox.ts,engine/smtp.ts}` | 参考回复入口、参与者和线程头，用 Huhu 的原信身份、草稿及 outbox 实现。地址解析调用已锁定的 `nodemailer/lib/addressparser`（10.6.0，MIT-0）。 |
| R-60 | one-mail `d1be24d5bb83c2da7123b167f119d5abd169b0af`（AGPL-3.0-only） | `src/components/account/remove-account-dialog.tsx` | `plugins/mail/src/ui/MailAccountRemovalDialog.tsx`、`plugins/mail/src/engine/account-removals.ts` | 参考账号删除入口和确认操作。用 Huhu 的版本化影响预览、账号清理记录、模块凭据及可核对投递结果实现。 |
| R-61 | one-mail `d1be24d5bb83c2da7123b167f119d5abd169b0af`（AGPL-3.0-only） | `src/components/conversations/conversation-workspace/conversation-pane.tsx`、`src/components/mail/mail-composer/index.tsx`、`src-tauri/src/commands/data/compose.rs` | `plugins/mail/src/{engine/prepare-reply.ts,ui/MailReader.tsx,ui/MailComposer.tsx}` | 参考原邮件的转发与新话题入口。复用 Huhu 草稿、原信身份、附件引用及投递状态。 |
| R-62 | herdr-app `317e673f1f1568b876cbaa0b41dabeb9153ecbea`、herdr-core v0.1.19 `06793ede1bedb1fed8d22d3cae476d3eb239edf0`（Apache-2.0） | `src/mirror_sync.rs`、Core `crates/herdr-core/src/api/doc.rs` 与 `crates/herdr-core/src/events.rs` | `plugins/homecli/src/engine/{workspace-layout,waiting}.ts` | 调用固定 Core 的 `doc.get`、`doc.set` 与无标签事件订阅。Huhu 筛选自己的文档、校验同 Space 会话及丢回包后的原版本。 |
| R-63 | orca `8bc232f5ed8b4b36fec0c5f0f85ab96b4c0ccdf3`（MIT） | `src/shared/workspace-layout/terminal-topology/terminal-pane-tree.ts` | `plugins/homecli/src/shared/workspace-layout.ts`、`plugins/homecli/src/ui/WorkspaceCanvas.tsx` | 参考递归插入与兄弟节点折叠。Huhu 自行管理稳定叶 ID、最小分栏尺寸和 TerminalView 的连接。 |
| R-64 | one-mail `d1be24d5bb83c2da7123b167f119d5abd169b0af`（AGPL-3.0-only） | `src-tauri/src/commands/data/conversations.rs` | `plugins/mail/src/engine/{conversations,message-cache,public-mail}.ts` | 参考按公开参与者过滤、归组和分页的流程。由 Huhu 校验原目录与账号身份，使用现有缓存及发件结果。 |
| R-65 | motty `2daa9db582e16edf60a60b7ada26f47f808f973c`（Apache-2.0） | `internal/workspace/spec.go`、`internal/workbench/workspace_launch.go` | `plugins/ssh/src/{shared/workspace.ts,engine/workspace-templates.ts,engine/workspace-runs.ts}` | 参考模板预设、阅读顺序和分栏启动流程。用 Huhu 主机目录、私有运行绑定和既有连接及信任状态机实现。 |
| R-66 | one-mail `d1be24d5bb83c2da7123b167f119d5abd169b0af`（AGPL-3.0-only） | `src-tauri/src/commands/data/conversations.rs`、`src/components/conversations/use-conversations.ts`、`src/components/conversations/conversation-workspace/global-search-dialog.tsx` | `plugins/mail/src/{engine/search-text.ts,engine/conversations.ts,ui/MailSearch.tsx}` | 参考自然日过滤、跨账号搜索和定位原件。由 Huhu 的缓存、公开正文投影和 Workbench 命令负责读取和交互。 |
| R-67 | Motty `2daa9db582e16edf60a60b7ada26f47f808f973c`（Apache-2.0） | `internal/sftpclient/{walk,text,worker}.go`、`write_protocol_test.go` | `plugins/ssh/src/engine/{file-sessions,sftp,transfers,transfer-io}.ts` | 参考绑定文件会话、文本保存、传输队列、续传及提交恢复。以 Huhu 的 SSH 连接身份、ssh2 流与 Workbench 界面实现。 |
| R-68 | Pi CLI 1.5.2，`b4afdddf44e059c67ccf5097e5317d913521b470`（MIT，Mario Zechner） | [会话格式](https://github.com/earendil-works/pi/blob/b4afdddf44e059c67ccf5097e5317d913521b470/packages/coding-agent/docs/session-format.md)、[加载和分支](https://github.com/earendil-works/pi/blob/b4afdddf44e059c67ccf5097e5317d913521b470/packages/coding-agent/src/main.ts)、[许可证](https://github.com/earendil-works/pi/blob/b4afdddf44e059c67ccf5097e5317d913521b470/LICENSE) | `plugins/homecli/src/engine/{history,launch.ts,sessions.ts}` | Huhu 读取原生 JSONL 的会话头和父子关系，调用本机 Pi 的 `--session` 和 `--fork`，根据实际扫描范围解析文件，经现有 Core 布局与启动对账执行。未复制或分发 Pi 源码。 |
| R-69 | Open Knowledge `b2af296a73049ddd47f6d679b36774ecbdd3d19b`（GPL-3.0-or-later） | `packages/desktop/src/main/window-chrome.ts` | `apps/desktop/src/main/window-chrome.ts` | 沿用按平台启用原生标题控件、更新 overlay 和检查存活窗口的结构。Huhu 使用自己的标题尺寸、根主题颜色、IPC 主框架检查和退出事务。 |
| R-70 | Motty `2daa9db582e16edf60a60b7ada26f47f808f973c`（Apache-2.0） | `internal/sshconn/integration.go`、`internal/sshconn/integration_unix_test.go`、`internal/term/cwd.go`、`LICENSE` | `plugins/ssh/src/engine/{shell-directory,manager,file-sessions}.ts` | 参考私有 Shell 启动脚本和提示符上报。Huhu 绑定现有 Shell 与 SFTP 会话，以一次性目录选择、工作区分栏和空闲状态约束反向切换。 |
| R-71 | open-knowledge 44a2e0a | `packages/server/src/link-preview/{guarded-fetch,html-metadata}.ts`、`packages/core/src/util/ip-classifier.ts` | `packages/editor/src/vendor/open-knowledge/server-bridge/link-preview/` | 复用网络地址验证、限量读取及标题和描述提取。桌面主进程在用户启用 Q3 后调用。补丁与来源见 [逐文件清单](../../.agents/dev/archive/changes/implemented/feature_2026-11-14-knowledge-ok-parity/verification/source-file-catalog.md)。 |
| R-72 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0） | `internal/keyidentity/generate.go`、`internal/workbench/stored_keys.go` | `plugins/ssh/src/engine/key-library.ts` | 移植粘贴规范化规则，使用 ssh2 生成和解析 Ed25519 密钥，由 ModuleCredentials 保护私钥。 |
| R-73 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0） | `internal/workbench/host_test_connection.go` | `plugins/ssh/src/{engine/draft-connection.ts,engine/manager.ts,ui/HostEditorDialog.tsx}` | 参照测试结果、30 秒窗口及草稿所有权，接入 Huhu 的 ssh2 跳板和主机信任。 |
| R-74 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0） | `internal/sshconn/{auth,conn}.go`、`internal/workbench/host_jump_row.go`、`internal/sshconfig/edit.go` | `plugins/ssh/src/{engine/manager.ts,engine/config-sync.ts,ui/RoutePanel.tsx}` | 参考逐轮认证、跳点轨迹和配置保留，沿用 Huhu 的主机版本、Vault 与 OpenSSH 解析器。 |
| R-75 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0） | `internal/workbench/{local_proxy_tunnel,local_proxy_ui}.go` | `plugins/ssh/src/engine/proxy-share.ts` | 参考远端回环检查和固定端口，复用 Huhu 的转发监听器、现有连接和 HTTP CONNECT 测试。 |
| R-76 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0） | `internal/workspace/spec.go`、`internal/workbench/{terminal_input_guard,terminal_recording}.go`、`internal/sessionlog/store.go` | `plugins/ssh/src/{ui/WorkspaceCanvas.tsx,engine/terminal-bridge.ts,engine/terminal-recordings.ts}` | 参考分栏阅读顺序和输入、录制生命周期，复用 Huhu 的终端视图、SSH Shell 和本机运行目录。 |
| R-78 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0） | `internal/workbench/terminal_recording.go`、`internal/sessionlog/{model,store}.go` | `plugins/ssh/src/{engine/terminal-recordings.ts,shared/recordings.ts,ui/TerminalRecordings.tsx}` | 参考相对时间、事件排序与索引上限。Huhu 使用现有录制文件的可选文本偏移和工作台纯文本播放器。 |
| R-79 | [ssh2 #1495 `d268d9b8de7783a4e8b4357a8cf2bf659cfe2dff`](https://github.com/mscdex/ssh2/commit/d268d9b8de7783a4e8b4357a8cf2bf659cfe2dff)（MIT，Copyright Brian White） | `lib/client.js`、`lib/protocol/{Protocol,keyParser}.js` | `patches/ssh2@1.17.0.patch` | 在锁定的 ssh2 v1.17.0 `844f1edfc41589737671f96a4f4e76afdf46abd4` 上适配 Ed25519 用户证书认证。单独保留证书 blob 与主体签名私钥，限定请求和内层签名的算法，沿用普通公钥解析、hostbased 与 KEX。许可证随 ssh2 分发。 |
| R-80 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0） | `internal/workbench/{proxy_batch,proxy}.go` | `plugins/ssh/src/{engine/route-edits.ts,ui/RoutePanel.tsx}` | 参考显式选择、跳过或覆盖现有跳板与行级结果。Huhu 以原子批次提交、版本核对和现有 SSH 连接实现。 |
| R-81 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0） | `internal/sshconn/certificate.go` | `plugins/ssh/src/engine/{host-configurations,identity-certificate}.ts` | 参考伴随文件命名和签名器配对。Huhu 在本机凭据租约操作内限量读取证书，核对 Ed25519 主体公钥，使用 R-79 的 ssh2 公钥认证。 |
| R-82 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0） | `internal/workbench/{toolbar_dock_ui,toolbar_dock,terminal_toolbar_settings,vertical_tab_groups}.go` | `plugins/ssh/src/ui/{WorkspaceRunView,WorkspacePaneTools}.tsx`、`{device-preferences,workspace-tab-groups}.ts` | 参考工具栏位置、快捷键替代、动作可见性和纵向标签分组。Huhu 复用工作台终端节点，以设备偏好控制展示。 |
| R-83 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0）；`socks@2.8.10`（MIT） | `internal/sshconn/{proxy,proxy_test}.go`、`internal/workbench/outbound_proxy.go`；`SocksClient` 发布接口 | `plugins/ssh/src/engine/{outbound-proxy-dial,outbound-proxies,manager}.ts` | 参考首段代理、握手余字节、超时和取消，Huhu 使用已锁定的 SocksClient 与 Node HTTP CONNECT。代理凭据留在模块私有存储，实际 SSH 验证沿每一跳进行。 |
| R-84 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0） | `internal/workbench/{snippets,snippet_groups,snippet_picker,snippet_send}.go` | `plugins/ssh/src/{engine/shortcuts.ts,ui/ShortcutPanel.tsx,ui/TerminalActions.tsx}` | 参考可搜索的分组与排序、预览及明确的目标和回车选择。Huhu 用 Vault 版本写入、同一 SSH 输入控制和安全粘贴。 |
| R-85 | ssh2 v1.17.0 `844f1edfc41589737671f96a4f4e76afdf46abd4`；Go x/crypto `729f1e841bcca28c2cd9f4034d6f7672604dbeda`（BSD-3-Clause）；OpenSSH 10.0p1 协议参考 | ssh2 `lib/protocol/{constants,kex}.js`、Go `ssh/certs.go`、OpenSSH `PROTOCOL.certkeys` | `patches/ssh2@1.17.0.patch` 与 `plugins/ssh/src/engine/{host-certificate,known-hosts,known-host-rules,ssh-wire}.ts` | 固定 ssh2 在显式证书策略下协商 Ed25519 主机证书，完整 K_S 进入交换哈希，由叶钥验签。Huhu 独立核对批准 CA、principal、时间、撤销及旧指纹。Go 与 OpenSSH 用于格式和行为核对。 |

| R-86 | Herdr App `0ac92e4e9d5dea2097375c26e6a0cb194a75c2f0`（Cargo 工作区声明 Apache-2.0） | `src/window.rs` 的 `shell`、`unix_agent_argv` | `plugins/homecli/src/engine/linux-interactive-program.ts`、`native/agent-pty/console_linux.go` | 参考 Agent 退出后返回同一终端交互 shell 的行为和参数边界；Huhu 用既有私有启动协议、Go 进程监督和 PTY 实现，未复制 Rust 源码。Linux 安装适配核对本机 Volta 记录、Codex 0.171.0（Apache-2.0）和 Pi 1.5.2（MIT）的发布包布局及 Claude 原生版本路径，不随补丁分发 provider。候选 `6874c619` 与探针 `6a510e6f` 的四种真实安装离线交互及返回 shell 已通过，f91a5515 同包 Linux 原生终端与批准规则已验；四种安装入口仍按 W7.3 的独立离线证据范围记录，不将同包结果扩大为所有线上 provider。 |
| R-87 | one-mail `d1be24d5bb83c2da7123b167f119d5abd169b0af`（README 声明 AGPL-3.0-only，固定根树无独立 LICENSE）；Nodemailer 10.6.0（MIT-0） | `src-tauri/src/mail/sync/graph_api.rs`；Nodemailer `lib/mail-composer` 发布接口 | `plugins/mail/src/engine/{graph-mail,graph-send,message-cache}.ts` | 只参考 Graph 分页、原生 ID 与最终 delta 游标提交的行为，没有复制或翻译 one-mail 源码。同步与缓存复用 Huhu Gmail/IMAP 设施；MIME 发信复用已锁定 MailComposer，Outbox 保留原认领和未知结果。实现已落地；Graph 分页、降权、恢复与发信边界有隔离发行方及回环 Engine 证据，真实线上账号仍待验，见 Linux 最终验收记录。 |
| R-88 | Herdr Core `ce81486e3d4032405060bb823687376fadaa087b`（Apache-2.0） | `crates/herdr-core/src/platform/windows.rs` 的 `batch_line` | `plugins/homecli/src/engine/codex-dispatch-helper.cjs` 的 `historyInvocation` | 将既有批处理参数编码小范围适配为 JavaScript：保留 TOML 引号、隔离百分号展开、处理反斜杠；两段原生历史启动共用构造，CR/LF/NUL 在列表和首次提交前拒绝。可移植参数和公开 Engine 回归已通过，Windows 实机回显未运行。 |
| R-89 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0）；PuTTY 0.83 Appendix C（格式文档）；`@noble/hashes@2.4.0`（MIT） | `internal/ppk/{ppk,ppk_test}.go`；`@noble/hashes/argon2.js` 发布接口 | `plugins/ssh/src/engine/putty-key.ts` | 参考 PPK v2/v3 容器的有界解析与 MAC 校验，按 PuTTY 附录 C 自行实现；v3 的 Argon2 优先用 Node 原生，Electron（BoringSSL 不支持 Argon2）回退到已锁定的 `@noble/hashes`。未复制 Go 源码。 |
| R-90 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0） | `internal/sftpclient/sudo.go` | `plugins/ssh/src/engine/privileged-sftp.ts` | 采用常见 `sftp-server` 路径列表与「先等私有 stderr 标记再进入二进制 SFTP」的启动顺序；Huhu 以 `sudo -n` 和一次性口令通道实现，口令不入持久回执。 |
| R-91 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0） | `internal/remotestats/{stats,local_unix,details}.go` | `plugins/ssh/src/engine/monitor-sample.ts` | 参考 Linux procfs 计数器与 Windows CIM 分支的固定探测脚本；Huhu 改为单一带版本标记的只读脚本，经原 SSH 连接执行。GPU 等其余指标未采用。 |
| R-92 | Motty v0.4.12 `102228261703d8f22c5eb98b1c500e2a24889dee`（Apache-2.0） | `internal/remotetools/{sudo,compose,container_environment}.go` | `plugins/ssh/src/engine/monitor-tools.ts` | 参考固定只读进程/容器查询与工具 sudo 分离；Huhu 增加 PID+命令名核对的进程终止、Docker 日志与容器终端，均绑定原主机与 Shell。 |


Motty v0.4.12 源码适配的条目沿用 Copyright 2026 Motty contributors。 [固定提交](https://github.com/t8y2/motty/commit/102228261703d8f22c5eb98b1c500e2a24889dee) · [LICENSE](https://github.com/t8y2/motty/blob/102228261703d8f22c5eb98b1c500e2a24889dee/LICENSE) · [NOTICE](https://github.com/t8y2/motty/blob/102228261703d8f22c5eb98b1c500e2a24889dee/NOTICE)

## 账本来源与领域合同（#11 L0a）

HomiBook 固定为 v1.2.4 `5d3d71713de805c95245378408b73f101f69659a`，完整提交已获取到 `temp/sources/homibook`。根 LICENSE 为 MIT，版权为 saaangxy（2026）。本阶段复用行为与边界样例，Huhu 合同独立实现。基线为 Huhu `825b0c0327954680c1133a4307730db5e94b33ca`。 [固定提交](https://github.com/saaangxy/HomiBook/commit/5d3d71713de805c95245378408b73f101f69659a) · [LICENSE](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/LICENSE)

| 固定源文件 | Huhu 适配与责任 |
| --- | --- |
| `backend/prisma/schema.prisma` 的 `AccountBook`、`Account`、`BalanceAdjustment`、`Record` 与 `RecordAttachment` | `packages/contracts/src/ledger.ts` 冻结账本、账户、余额基准、流水、转账、平账组及两条提交输入样例。JSON 金额使用最小单位整数字符串，加减用 BigInt。不同币种分别出账，两个转账端点独立保存。以首批合同中固定的币种精度表校验，未知币种进入待决。 |
| `backend/src/services/balance.ts`、`backend/src/lib/date-time.ts` | 保留期初/校准与真实资金变动关系。将上游浮点舍入替换成精确整数，账本自带 IANA 时区。以半开业务日区间归集，明确处理重复或不存在的来源壁钟时刻。 |
| `backend/src/services/offset-match.ts`、`backend/src/services/backup/{export,import}.ts` | 平账/恢复交互参照上游。后续 `plugins/ledger/src/domain/offset.ts` 复用候选排序的行为，Engine 复核组成员和版本。归档或缺失的凭证/知识资源保留可辨认状态，历史流水保持可读。迁入旧 `offsetAt` 时复核缺失关系，不捏造组身份。 |
| `backend/src/services/scheduler.ts`、`backend/src/routes/recurring.ts`、`frontend/src/pages/BooksPage.tsx` | UI 模块承接建账、流水、导入和报表。固定收支接 Automations 唯一 planId/revision，贷款历史显式确认。账本 owner 保存期次和入账关系，经现有 VaultFiles/OperationLog 做一致提交与恢复。 |

合同放在已装配且可单独验证的 `@huhu/contracts`，沿用 `CapabilityIntentKeySchema`。L1 建立插件时由账本 owner 消费此共享输入及本地提交约定。`packages/contracts/test/ledger.test.ts` 的固定样例验证宽金额、校准、时区、异常引用和受控导入确认输入。样例不代表 SQLite、Vault 写入或业务能力已经注册。

## 账本图表（#11 L5）

图表配置和评分分段取自 HomiBook v1.2.4 `5d3d71713de805c95245378408b73f101f69659a`（MIT，Copyright 2026 saaangxy）。图表沿用 Huhu 已确认的卡片、报表与明细界面。 [固定提交](https://github.com/saaangxy/HomiBook/commit/5d3d71713de805c95245378408b73f101f69659a) · [LICENSE](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/LICENSE)

| 固定源文件 | Huhu 适配 |
| --- | --- |
| `frontend/src/pages/HomePage.tsx` | [总览卡片](../../plugins/ledger/src/ui/OverviewActivity.tsx) 迁入近六个月收入和支出两条平滑面积折线，保留本月支出分类卡位并使用分布环图。 |
| `frontend/src/components/StatsOverview.tsx` | [报表图表](../../plugins/ledger/src/ui/ReportCharts.tsx) 迁入收入、支出、虚线结余，账户余额多线，净资产面积线及财务健康雷达。 |
| `frontend/src/components/StatsTimeView.tsx` | [报表图表](../../plugins/ledger/src/ui/ReportCharts.tsx) 迁入按业务日或月分组的支出分类堆叠柱图、期间雷达和分类下钻。 |
| `frontend/src/components/AnalysisPanel.tsx` | [报表](../../plugins/ledger/src/ui/Reports.tsx) 迁入收入及支出的分类和账户环图，图元与表格共用明细过滤条件。 |
| `frontend/src/components/BudgetDetailSheet.tsx` | [预算明细](../../plugins/ledger/src/ui/Budgets.tsx) 迁入分类环图及堆叠柱图，复用 Engine 的预算匹配与分页。 |
| `packages/core/src/financial-health.ts` | [评分规则](../../plugins/ledger/src/domain/financial-health.ts) 使用精确整数比率移植分段评分；缺少收入时所有指标为数据不足。 [报表 Engine](../../plugins/ledger/src/engine/reports.ts) 按所选期间、业务时区及单币种计算。 |

ECharts 配置使用 [Huhu token 及容器尺寸](../../plugins/ledger/src/ui/LedgerChart.tsx)。金融金额继续以最小单位整数字符串传输，图表坐标才转换成 ECharts 数值，Tooltip 和同页数据表读原始金额。时点资产包含所有正的账户余额，时点负债包含每个账户负余额的绝对值，以及该时点已开始、尚无对应还款流水的贷款本金。还款账户是资金来源，贷款本金从相应期次收据冲减。

HomiBook 许可全文

```text
MIT License

Copyright (c) 2026 saaangxy

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```


## 账本工作台九页（U05）

以 HomiBook v1.2.4 的页面结构和已确认账本原型为基线。下列布局及交互接入 Huhu 的 PageLayout、Card、DataTable、FormDialog 和 DateFields。已有图表配置继续使用，业务时区、资金账户、期次、凭证与 Vault 备份由原能力提供。[HomiBook 固定提交](https://github.com/saaangxy/HomiBook/commit/5d3d71713de805c95245378408b73f101f69659a) · [U05 原型](../../.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/prototype/app/mod-ledger.js)

| 页面 | 固定来源 | Huhu 落点 |
| --- | --- | --- |
| 页头与账本设置 | [MainLayout](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/layouts/MainLayout.tsx) · [BookSwitcher](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/components/BookSwitcher.tsx) · [BooksPage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/BooksPage.tsx) | [页头与账本设置](../../plugins/ledger/src/ui/index.tsx)沿用工作台九个入口，左侧同行放账本切换及新建，选择、归档和删除预览接原业务。 |
| 总览与报表 | [HomePage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/HomePage.tsx) · [StatsPage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/StatsPage.tsx) | [总览](../../plugins/ledger/src/ui/Records.tsx)和[报表](../../plugins/ledger/src/ui/Reports.tsx)使用三张金额卡与图表网格。图表保留数据表和明细查询。 |
| 流水与录入 | [RecordsPage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/RecordsPage.tsx) · [RecordFormDialog](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/components/records/RecordFormDialog.tsx) | [流水](../../plugins/ledger/src/ui/Records.tsx)接日期区间和表头全选。[录入](../../plugins/ledger/src/ui/RecordEditor.tsx)接双栏对话框，沿用跨币种和已平账的字段校验。 |
| 账户、预算、固定收支与贷款 | [AccountsPage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/AccountsPage.tsx) · [BudgetsPage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/BudgetsPage.tsx) · [RecurringTransactionsPage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/RecurringTransactionsPage.tsx) | [账户](../../plugins/ledger/src/ui/Accounts.tsx)、[预算](../../plugins/ledger/src/ui/Budgets.tsx)、[固定收支](../../plugins/ledger/src/ui/Recurring.tsx)和[贷款](../../plugins/ledger/src/ui/Loans.tsx)共享表头、空态及操作列。改期和贷款补记沿用原计划及分期。 |
| 日历、导入与恢复 | [CalendarPage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/CalendarPage.tsx) · [ImportDialog](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/components/ImportDialog.tsx) | [日历](../../plugins/ledger/src/ui/Reports.tsx)和[导入与恢复](../../plugins/ledger/src/ui/Backups.tsx)沿用业务日期和备份确认能力。 |

流水类型与账户筛选采用 HomiBook 的复选分组和已选标签交互，接入账本流水控件与查询契约。列表、分页汇总和 CSV 通过同一组 `types`、`accountIds` 筛选。转账按 Huhu 的任一账户端匹配，每笔只计一次。[Huhu 流水控件](../../plugins/ledger/src/ui/RecordFilterPicker.tsx) · [账本查询契约](../../plugins/ledger/src/shared/entries.ts) · [HomiBook 固定筛选实现](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/RecordsPage.tsx#L921-L945)

## MCP 聚合来源与合同（#12 P0）

首选 Huhu 现有 Dispatcher、MCP 会话、工作台接入中心、VaultFiles 及模块凭据宿主。实施机的 `temp/sources` 未预置 Magpie，本次取回 v0.1.4676 固定提交 `700f4127e8044ac6dfbb0e0cc937e91c59a601ac`，保存在 `temp/sources/magpie` 下的 `refs/huhu-research/issue12`。根 LICENSE 为 MIT，版权 yetone（2026）。P0 适配连接和工具路由行为，未复制 Go 源码。 [固定提交][mcp-magpie] · [LICENSE][mcp-magpie-license]

| 路径 | 实际交付与迁移目标 | 测试来源与边界 |
| --- | --- | --- |
| Magpie `docs/subsystems/mcp-router.md`、`docs/subsystems/library.md`、`internal/library/mcp_check.go`、`internal/library/mcp_accounts.go` | 服务列表、单连接、显式检查与身份绑定按 Huhu 组件和能力域适配，实际落在 [Gateway 来源面板](../../packages/workbench/src/gateway/McpSourcesPanel.tsx)、[管理插件](../../packages/kernel/src/mcp-sources/index.ts) 和 [凭据 owner](../../packages/kernel/src/mcp-sources/credentials.ts)。 [Router][mcp-magpie-router] · [Library][mcp-magpie-library] · [检查][mcp-magpie-check] · [账户][mcp-magpie-accounts] | [Gateway 用例](../../tests/e2e/workflows/mcp-aggregation.spec.ts) 覆盖 stdio、导入、四类目录和回环 OAuth。 |
| Magpie `internal/gateway/hub_mcp.go` 与 `hub_mcp_test.go` | `packages/kernel/src/mcp-routing.ts` 确认来源权限后按稳定公开键命中。延续有来源前缀的工具名与原生 MCP 结果。 [实现][mcp-magpie-hub] · [测试][mcp-magpie-hub-test] | `TestHubMCPListsAndRoutes`、`TestHubMCPGuarded`、`TestHubMCPNamesItsServers` 对应本票目录、缓存名和多来源样例。Magpie 仅聚合 Tools，其 `hubNamed` 的顺序后缀及 `TestHubMCPCallsAToolNoLongerListed` 的前缀回退均未移植。 |
| Magpie `internal/library/mcp_hub.go` 与 `mcp_hub_test.go` | 并发连接合并、有限分页、来源故障隔离及回收的 TypeScript 适配落在 [Runtime](../../packages/kernel/src/mcp-sources/runtime.ts) 和 [目录投影](../../packages/kernel/src/mcp-sources/catalog.ts)。 [实现][mcp-magpie-pool] · [测试][mcp-magpie-pool-test] | `TestHubToolsAndCalls`、`TestHubServerDiesAndIdles`、`TestHubEntrySwap` 为 [来源测试](../../packages/kernel/test/mcp-sources.test.ts) 的行为参考。 |
| TypeScript SDK 1.32.2（已锁定，提交 `3b73021a0a2272c0c04c3917bcdb03398b3ec63f`，MIT） | 依赖直接提供原生结果 schema、stdio、Streamable HTTP、旧版 SSE 与 URI 模板。Huhu 用 [传输适配](../../packages/kernel/src/mcp-sources/transport.ts)、[下游服务](../../packages/kernel/src/server/mcp-http.ts) 和 [OAuth 模块](../../packages/kernel/src/mcp-sources/oauth.ts) 保持请求及生命周期边界。 [协议版本][mcp-sdk] · [stdio][mcp-sdk-stdio] · [Streamable HTTP][mcp-sdk-http] · [SSE][mcp-sdk-sse] · [OAuth][mcp-sdk-auth] | [协议矩阵](../mcp.md#协议兼容范围) 及 [实际 SDK 回环客户端](../../apps/cli/test/mcp-aggregate.test.ts)。许可全文取自安装包 `LICENSE`，由声明生成器加入 [第三方声明](../../THIRD_PARTY_NOTICES.md)。 |
| #12 的 1MCP、MCPHub、MetaMCP 固定参考 | 1MCP 的快照/代次、模板与 supervisor 对应 P2、P3、P5；MCPHub 的服务/导入和资源/提示对应 P2、P3；MetaMCP 仅参照发现/调用双检。MCPHub 与 1MCP 的 SDK 2.x 包入口需转为现有 SDK。 [1MCP 快照][mcp-1mcp-cap] · [1MCP 模板][mcp-1mcp-template] · [1MCP 进程恢复][mcp-1mcp-stdio] · [MCPHub 导入][mcp-mcphub-import] · [MCPHub 资源][mcp-mcphub-resources] · [MCPHub 提示][mcp-mcphub-prompts] · [MetaMCP 过滤][mcp-metamcp-filter] | 1MCP 的同仓快照、模板和 supervisor 单测是后续迁移的用例来源。此行用 #12 固定路径标出后续来源，无直接复制。MetaMCP 查询异常时放行的分支不适用。 |

1MCP 与 MCPHub 的根许可证为 Apache-2.0，MetaMCP 为 MIT。以上项目为行为与测试参考。当前模板匹配、导入和回收分别由 [目录投影](../../packages/kernel/src/mcp-sources/catalog.ts)、[配置导入](../../packages/kernel/src/mcp-sources/import.ts) 与 [Runtime](../../packages/kernel/src/mcp-sources/runtime.ts) 实现。

[mcp-magpie]: https://github.com/yetone/magpie/commit/700f4127e8044ac6dfbb0e0cc937e91c59a601ac
[mcp-magpie-license]: https://github.com/yetone/magpie/blob/700f4127e8044ac6dfbb0e0cc937e91c59a601ac/LICENSE
[mcp-magpie-router]: https://github.com/yetone/magpie/blob/700f4127e8044ac6dfbb0e0cc937e91c59a601ac/docs/subsystems/mcp-router.md
[mcp-magpie-library]: https://github.com/yetone/magpie/blob/700f4127e8044ac6dfbb0e0cc937e91c59a601ac/docs/subsystems/library.md
[mcp-magpie-check]: https://github.com/yetone/magpie/blob/700f4127e8044ac6dfbb0e0cc937e91c59a601ac/internal/library/mcp_check.go
[mcp-magpie-accounts]: https://github.com/yetone/magpie/blob/700f4127e8044ac6dfbb0e0cc937e91c59a601ac/internal/library/mcp_accounts.go
[mcp-magpie-hub]: https://github.com/yetone/magpie/blob/700f4127e8044ac6dfbb0e0cc937e91c59a601ac/internal/gateway/hub_mcp.go
[mcp-magpie-hub-test]: https://github.com/yetone/magpie/blob/700f4127e8044ac6dfbb0e0cc937e91c59a601ac/internal/gateway/hub_mcp_test.go
[mcp-magpie-pool]: https://github.com/yetone/magpie/blob/700f4127e8044ac6dfbb0e0cc937e91c59a601ac/internal/library/mcp_hub.go
[mcp-magpie-pool-test]: https://github.com/yetone/magpie/blob/700f4127e8044ac6dfbb0e0cc937e91c59a601ac/internal/library/mcp_hub_test.go
[mcp-sdk]: https://github.com/modelcontextprotocol/typescript-sdk/blob/3b73021a0a2272c0c04c3917bcdb03398b3ec63f/src/types.ts
[mcp-sdk-stdio]: https://github.com/modelcontextprotocol/typescript-sdk/blob/3b73021a0a2272c0c04c3917bcdb03398b3ec63f/src/client/stdio.ts
[mcp-sdk-http]: https://github.com/modelcontextprotocol/typescript-sdk/blob/3b73021a0a2272c0c04c3917bcdb03398b3ec63f/src/client/streamableHttp.ts
[mcp-sdk-sse]: https://github.com/modelcontextprotocol/typescript-sdk/blob/3b73021a0a2272c0c04c3917bcdb03398b3ec63f/src/client/sse.ts
[mcp-sdk-auth]: https://github.com/modelcontextprotocol/typescript-sdk/blob/3b73021a0a2272c0c04c3917bcdb03398b3ec63f/src/client/auth.ts
[mcp-1mcp-cap]: https://github.com/1mcp-app/agent/blob/6e25f4a5b8b2728e74af06cd61981f5cd94c125c/src/core/capabilities/capabilityAggregator.ts
[mcp-1mcp-template]: https://github.com/1mcp-app/agent/blob/6e25f4a5b8b2728e74af06cd61981f5cd94c125c/src/sdk/legacy/shared/resourceTemplateRouting.ts
[mcp-1mcp-stdio]: https://github.com/1mcp-app/agent/blob/6e25f4a5b8b2728e74af06cd61981f5cd94c125c/src/core/server/backendStdioSupervisor.ts
[mcp-mcphub-import]: https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/frontend/src/components/JSONImportForm.tsx
[mcp-mcphub-resources]: https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/src/services/mcpResources.ts
[mcp-mcphub-prompts]: https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/src/services/mcpPrompts.ts
[mcp-metamcp-filter]: https://github.com/metatool-ai/metamcp/blob/05818ec2767b946f98d280ae9cefa401f0362d62/apps/backend/src/lib/metamcp/metamcp-middleware/filter-tools.functional.ts

## 安装包依赖

| 依赖 | 来源与许可 | 用途 |
| --- | --- | --- |
| `echarts@5.6.0`、`zrender@5.6.1`、`echarts-for-react@3.0.6` | 依次为 Apache-2.0、BSD-3-Clause、MIT，版本与发布包完整性固定在根锁文件。 [ECharts](https://github.com/apache/echarts/tree/5.6.0) · [zrender LICENSE](https://github.com/ecomfe/zrender/blob/5.6.1/LICENSE) · [React 绑定](https://github.com/hustcc/echarts-for-react) | 账本在桌面与独立 Web 共享 ECharts 的 Canvas 渲染，由 React 绑定管理实例；许可随第三方声明分发。 |
| `d3-dsv@3.0.2` | Mike Bostock，ISC。锁文件保留发布包完整性摘要。 [发布包](https://registry.npmjs.org/d3-dsv/-/d3-dsv-3.0.2.tgz) | SSH 导入使用 `csvParseRows` 读取 Netcatty CSV。账本使用 `csvParseRows` 和 `csvFormatRows` 解析、导出 CSV。 |
| SheetJS CE `xlsx@0.20.3` | Apache-2.0，发布包含 `LICENSE`。`pnpm-lock.yaml` 的完整性摘要为 `sha512-oLDq3jw7AcLqKWH2AhCpVTZl8mf6X2YReP+Neh0SJUzV/BdZYjth94tG5toiMB1PPrYtxOCfaoUCkvtuH+3AJA==`。 [官方发布包](https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz) · [安装说明](https://docs.sheetjs.com/docs/getting-started/installation/nodejs/) | 账本 Engine 在本机读取微信 XLSX。 |
| `@napi-rs/keyring@2.1.2`、`@napi-rs/keyring-win32-x64-msvc@2.1.2`、`@napi-rs/keyring-linux-x64-gnu@2.1.2`、`@napi-rs/keyring-darwin-arm64@2.1.2` | 上游 `52184fbebffeef8a061234f60f313c479b954f9f`，MIT，原生包附 `LICENSE.third-party.md`。 [发布元数据](https://registry.npmjs.org/@napi-rs%2Fkeyring/2.1.2) · [Entry 接口](https://github.com/Brooooooklyn/keyring-node/blob/52184fbebffeef8a061234f60f313c479b954f9f/src/entry.rs) | Engine 按可信 Vault 实例读取、创建与清理系统钥匙串中的精确数据键：Windows Credential Manager、macOS Keychain、Linux Secret Service（固定 `secret-service` 存储，不用内存 keyutils）。`apps/engine/src/module-credential-host.ts` 包装发布 API，桌面通过锁文件纳入对应平台的原生包，`electron-builder.yml` 按 `**/keyring.*.node` 解包。Linux x64 已实测；macOS、Windows 本轮未在当前候选实测。 |
| `imapflow@2.12.1` | Postal Systems OÜ，MIT。 [发布包](https://registry.npmjs.org/imapflow/-/imapflow-2.12.1.tgz) · [许可证](https://github.com/postalsys/imapflow/blob/master/LICENSE.txt) | Mail 的 IMAP 登录和文件夹发现复用发布接口。桌面将此依赖作为 Node 模块随包分发，传递依赖由工作区锁文件固定。 |
| `nodemailer@10.6.0` | Andris Reinman，MIT-0，按发布包固定版本与完整性摘要。 [发布包](https://registry.npmjs.org/nodemailer/-/nodemailer-10.6.0.tgz) | Engine 装配 Mail SMTP 传输，调用发布的 `nodemailer/lib/smtp-connection` 与 `nodemailer/lib/mail-composer` 构造器。Mail 自行管理草稿认领、收件人投递证据和故障恢复。该版本没有运行时传递依赖。 |
| `@zone-eu/mailsplit@5.4.31`、`parse5@8.1.1` | 本仓库已锁定的发布包。mailsplit 为 MIT OR EUPL-1.1+，parse5 为 MIT。 | Mail Engine 用 Splitter 解析 MIME 边界和传输编码。阅读器用 parse5 生成无网络副作用的数据树，按自身允许清单构造 React 节点。 |
| Go `1.26.7`、`golang.org/x/sys v0.50.0` | BSD-3-Clause。Go 提交 `e3336a22ad3f0a90bd252c95d8b5544e02674205`，x/sys 提交 `00227f1d192842e243cba7763c1f9a1fcb1c4344`。 [Go 标签](https://go.googlesource.com/go/+/refs/tags/go1.26.7) · [x/sys 标签](https://go.googlesource.com/sys/+/refs/tags/v0.50.0) | 使用 `windows/{syscall_windows,zsyscall_windows,types_windows}.go` 的 Win32 调用构建 Windows 受保护 PTY。Huhu 实现身份核验和授权协议，`native/agent-pty/go.sum` 固定依赖摘要，应用随 Windows 安装资源交付两份许可和专利文件。 |
| `github.com/creack/pty v1.1.24` | MIT，提交 `edfbf75025b0ba4ee17c19f52d9b600fad80a787`，Go 模块缓存发布元数据与 `go.sum` 固定。 [固定来源](https://github.com/creack/pty/tree/edfbf75025b0ba4ee17c19f52d9b600fad80a787) | Linux Agent helper 调用 `pty.Open` 建立真实 PTY。未改上游模块，Huhu 的 `console_linux.go` 负责进程监督、输入转发、尺寸与生命周期。许可 `native/agent-pty/LICENSE-creack-pty.txt` 随包交付。 |
| `golang.org/x/term v0.46.0` | BSD-3-Clause，提交 `6226200ed12cba417a9d9e799c2a7179d3fc0e27`。 [固定来源](https://go.googlesource.com/term/+/6226200ed12cba417a9d9e799c2a7179d3fc0e27) | Linux Agent helper 复用 `IsTerminal`、`MakeRaw`、`Restore`，未改上游模块；`LICENSE-x-term.txt` 与 `PATENTS-x-term.txt` 随包交付。Linux 构建另复用已锁定的 x/sys Unix 接口，实际 Go 工具链由构建日志及 `go version -m` 记录，本轮为 Go 1.27.1，许可和专利文件已与本机工具链逐字节比对一致。 |
| `react-grid-layout@2.3.0` | Samuel Reed，MIT。npm gitHead `9b01a614bcdd13e7e921cf3f4b1c7e77942421c1`，本地审查 pin `ec4ab79c97448947b04601c2237b2861d94a0fcb`，实际安装摘要由根锁文件固定。 [发布包](https://registry.npmjs.org/react-grid-layout/-/react-grid-layout-2.3.0.tgz) | Desktop 与独立 Web 的看板直接使用原包装配 `GridLayout`、容器测量、格点约束及样式。Huhu 负责草稿、空位和碰撞策略，不复制 RGL 源码。 |

### react-grid-layout 2.3.0 许可证

```text
The MIT License (MIT)

Copyright (c) 2016 Samuel Reed

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 黄金往返测试夹具

- Open Knowledge 固定在 `44a2e0a`（Inkeep，GPL-3.0-or-later）。`packages/editor/test/golden-roundtrip.test.ts` 直接从对应的 vendor 目录 `packages/editor/src/vendor/open-knowledge/core/src/markdown/fixtures/` 读取，目录映射到上游 `packages/core/src/markdown/fixtures/`。该目录有 10 个 Markdown 数据文件、6 个 JSON 数据文件、4 个 `.gitkeep` 和 2 个 TypeScript 管理文件。6 个 JSON 文件按 `markdown`、`input`、`source`、`blockForm`、`inlineForm` 展开共 109 个 Markdown 样本。数据文件与原测试副本逐字节一致。原项目许可证保留在 vendor 的 `LICENSE`。
- Huhu 的三份文本样本位于 `packages/editor/test/fixtures/golden/huhu/`。加密 PDF 是 Huhu 本地合成的测试夹具，位于 `tests/fixtures/password-protected.pdf`。使用本地单页 PDF 作输入，执行 `gs -q -dBATCH -dNOPAUSE -sDEVICE=pdfwrite -dCompatibilityLevel=1.4 -dEncryptionR=3 -dKeyLength=128 -sOwnerPassword=owner-fixture -sUserPassword=reader-fixture -sOutputFile=tests/fixtures/password-protected.pdf input.pdf`。

## 知识库移植的文件级来源

- R-43 至 R-45 的 ORCA 文件和 R-46 至 R-51 与 R-71 的 OK vendor 文件按固定上游路径查询[逐文件清单与重放命令](../../.agents/dev/archive/changes/implemented/feature_2026-11-14-knowledge-ok-parity/verification/source-file-catalog.md)。
- 初始依赖闭包保留在[归档 closure-manifest.json](ok-parity/closure-manifest.json)。R-50 另见归档的 [vendor 测试结果](../../.agents/dev/archive/changes/implemented/feature_2026-11-14-knowledge-ok-parity/verification/vendor-test-results.md)。

## 工作台第二波待移植来源

2026-11-30 的四个 Change 共用一份[固定源码索引](../../.agents/dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/sources.md)。下表登记已选来源与目标，各票在实际移植后补上准确的目标文件、采用方式、差异及验收证据。既有 R 编号仍表示前述已经落地的工作。

| 实施范围 | 首选上游与固定文件 | Huhu 目标与实施票 |
| --- | --- | --- |
| 统一知识库、持续 Wiki 与长期记忆 | [Knowledge Wiki notebook](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/distill_documents_into_knowledge_wiki.ipynb) · [Organizer](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/prompts/organizer_system.md) | Notes 的编译、校验发布与只读查询，Automations 的有界发生。M0 冻结 R16-a–i 的映射，M7a/M9a 打通首条 Wiki 链。[其余固定来源与落点](../../.agents/dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/sources.md#知识库) |
| homecli 的本地、远端和工作台 | [herdr-app Spaces](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/spaces/main.js) · [HC OpenRPC](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/hc.openrpc.json) | 现有 Agent 插件、herdr-client 和 TerminalView。01/02/03 核对发现与传输，07–09 按官方工作台布局、动作与关闭语义移植，10 一次切名。[源码与落点](../../.agents/dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/sources.md#homecli) · [01 动作与协议矩阵、身份夹具及 Linux 探针](../../.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/evidences/01-baseline.md#7-动作与协议) · [02 机器传输、官方命令与附着验证](../../.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/evidences/02-remote-transport.md#实施记录) · [03 宿主发现与官方安装](../../.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/evidences/03-host-runtime.md#实施记录) · [04 目标机工作区、Git 与布局导出](../../.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/evidences/04-target-workspaces.md#实施记录) · [05 原生历史分页与 M5 合同](../../.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/evidences/05-native-history.md#实施记录) · [06 Task 原生回执与观察计划](../../.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/evidences/06-controlled-runs.md#实施记录) |
| #19 09 Agents、工作区工具与终端路径 | [Agents](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/agents/main.js) · [Peek](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/peek/main.js) · [Files](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/files/main.js) · [Changes](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/changes/main.js) · [Worktree](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/worktree/main.js) · [新建菜单](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/new-menu/main.js) · [状态栏](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/workspace-status/main.js) · [终端路径](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/terminal/drag_paths.rs) · [链接](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/links.rs) | 在 Huhu 的共享命令、对话框、TabStrip、TerminalView 和主题上接入同机状态、按需工具、目标 Git 与安全路径插入。 [实施记录](../../.agents/dev/archive/changes/implemented/feature_2026-11-30-issue-19-homecli/evidences/09-workbench-tools.md#实施记录) |
| SSH 连接、分栏、终端、文件、隧道 | [Termix 跳板链](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/backend/hosts/jump-host-chain.ts) · [文件工作区](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/frontend/FileManager.tsx) | SSH 插件的主机、工作区、FileSessions 和转发。03–07 复刻 Termix 与三个插件，对接既有 ssh2 连接及资源释放。[R01–R12 文件与落点](../../.agents/dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/sources.md#ssh-工作台) |
| 日期、任务行、账本、邮件、扩展与网关 | [React Aria DatePicker](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/src/DatePicker.tsx) · [one-mail 三栏工作区](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/features/mailbox/mailbox-workspace/mailbox-workspace-view.tsx) | U02–U06、U08 复用 React Aria、已引入的 Open Knowledge、Super Productivity、HomiBook、one-mail 和 MCPHub，接入现有模块。U01/U07 以 Huhu 自身组件为起点。[各页文件与落点](../../.agents/dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/sources.md#工作台界面) |
| U06 邮件三栏工作区 | [工作区](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/features/mailbox/mailbox-workspace/mailbox-workspace-view.tsx) · [账号列表](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/components/account/account-list.tsx) · [会话列表](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/components/conversations/conversation-workspace/index.tsx) · [阅读区](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/components/conversations/conversation-workspace/conversation-pane.tsx) · [添加邮箱](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/components/account/add-account-dialog.tsx) · [写信](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/components/mail/mail-composer/index.tsx) · [全局搜索](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/components/conversations/conversation-workspace/global-search-dialog.tsx) | 将账号分组、会话行的头像和未读角标、主题分隔、双向气泡、编辑与搜索结构移植到 `plugins/mail/src/ui`。Huhu 的共享页头、字段与模态框承载现有缓存、草稿和投递入口。会话摘要使用现有元数据，打开邮件后才从缓存加载正文。[U06 实施票](../../.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/tasks/U06-mail.md) |
| U08 扩展卡片与网关能力目录 | [MarketServerCard](https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/frontend/src/components/MarketServerCard.tsx) · [ServerToolConfig](https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/frontend/src/components/ServerToolConfig.tsx) · [ToolCard](https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/frontend/src/components/ui/ToolCard.tsx) | 移植卡片主体、分类标签、底部操作、按来源勾选及行级开关到 Workbench。Huhu 的共享 Card、DataTable、ChoiceSwitch、Popover 和 Dialog 承载已确认原型。内置工具与外部 MCP 各用各自的 CAS，SSH 主机授权通过独立面板插槽挂载。[U08 实施票](../../.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair/tasks/U08-extensions-gateway.md) |

### #20 SSH 工作台 R01–R12

01 核对并冻结以下采用范围。右栏给出各实施票与 Huhu 所有者，由后续票登记实际移植和验证。[能力与测量基线](../../plugins/ssh/test/workbench-baseline.md) · [批次固定副本](../../.agents/dev/archive/changes/implemented/feature_2026-11-30-program-workbench-wave/sources.md#ssh-工作台)

| Issue 编号 | 固定上游文件 | 采用部分与 Huhu 所有者 |
| --- | --- | --- |
| R01 | [Termix jump-host-chain.ts](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/backend/hosts/jump-host-chain.ts) | 04 采用上一跳 `forwardOut` 的流进入下一跳 `sock`、准确标识失败跳点及逆序清理。SSH Engine 的 `manager.ts` 和 `ssh-request.ts` 管理拨号与迟到流回收，`route.ts` 限定单父链及四节点上限。 |
| R02 | [Termix HostKeyVerificationDialog.tsx](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/ui/ssh/dialogs/HostKeyVerificationDialog.tsx) · [build-host-tree.ts](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/ui/sidebar/build-host-tree.ts) | 03/04 采用首次和变更指纹、算法、当前节点和确认/拒绝，主机树用分组、最近和状态点。SSH 的 HostKeyDialog 和 KnownHostsPanel 展示待核对的节点及原指纹，Engine 按前置跳板路径隔离同地址的已知主机记录。 |
| R03 | [Termix split-tree.ts](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/ui/shell/split/split-tree.ts) · [SplitView.tsx](https://github.com/Termix-SSH/Termix/blob/c43f799d72db2253b24568cc581cf95b8a7a18c3/src/ui/shell/split/SplitView.tsx) | 03/05 采用树形分栏、四向插入、拖换和焦点，落到 SSH 的 WorkspaceLayout/WorkspaceCanvas 和现有运行 ID。 05 将生产 U01 的 TabStrip 接到工作区与主机终端，分栏操作沿用已有树和运行 ID。 |
| R04 | [Tabby splitTab.component.ts](https://github.com/Eugeny/tabby/blob/dc72f059410a5dd51bfd9ca40242abc9d04579ec/tabby-core/src/components/splitTab.component.ts) · [sshProfileSettings.component.pug](https://github.com/Eugeny/tabby/blob/dc72f059410a5dd51bfd9ca40242abc9d04579ec/tabby-ssh/src/components/sshProfileSettings.component.pug) · [ssh.ts](https://github.com/Eugeny/tabby/blob/dc72f059410a5dd51bfd9ca40242abc9d04579ec/tabby-ssh/src/session/ssh.ts) | 04/05 选递归分割、方向拖放和连接选项分组，目标是 SSH HostEditorDialog/WorkspaceLayout。运行保持 SshManager。 |
| R05 | [Plugin-SSH-Terminal Terminal.tsx](https://github.com/Termix-SSH/Plugin-SSH-Terminal/blob/da41a27a28f68d019a7c826ee72cfd24dbad4ccd/src/frontend/terminal/Terminal.tsx) · [terminal-socket.ts](https://github.com/Termix-SSH/Plugin-SSH-Terminal/blob/da41a27a28f68d019a7c826ee72cfd24dbad4ccd/src/backend/terminal-socket.ts) | 05 选 xterm 工具栏、按会话输入/resize 与布局协作。SSH 拥有终端适配和 channel，公共 TerminalView 由 #19 08 维护。 05 沿用已确认的会话关闭与控制交接，终端和原连接文件租约分别释放。 |
| R06 | [Plugin-File-Manager FileManager.tsx](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/frontend/FileManager.tsx) · [NameConflictDialog.tsx](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/frontend/components/NameConflictDialog.tsx) · [session.ts](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/backend/session.ts) | 06 采用文件侧栏、覆盖/跳过/保留两者及批量范围、会话绑定，SSH FilesPanel/TransferCenter 和 FileSessions/Transfers 负责。 06 加入原目标版本确认和同名保留两者，浏览器文件通过原 FileSession 和分块回执发布。 |
| R07 | [Plugin-Tunnels TunnelForm.tsx](https://github.com/Termix-SSH/Plugin-Tunnels/blob/9e5bad65e28678a1fcb64d95515d376bf7742180/src/frontend/TunnelForm.tsx) · [ssh-primitives.ts](https://github.com/Termix-SSH/Plugin-Tunnels/blob/9e5bad65e28678a1fcb64d95515d376bf7742180/src/backend/ssh-primitives.ts) · [manager.ts](https://github.com/Termix-SSH/Plugin-Tunnels/blob/9e5bad65e28678a1fcb64d95515d376bf7742180/src/backend/manager.ts) | 07 采用模式表单、监听和目标方向、真实监听后读状态及停止回收，归 SSH ForwardingPanel、ForwardRules、ForwardRuns。 07 直接采用模式字段及监听方说明，新增回环自动分配和 Automations 断线恢复计划。 |
| R08 | [Electerm sftp-entry.jsx](https://github.com/electerm/electerm/blob/d08c116248b744b77310d874240edb18505a9bd6/src/client/components/sftp/sftp-entry.jsx) | 06 采用本地/远端文件视图的选择、刷新和目录联动。SSH FilesPanel/FileWorkspace 接宿主文件接口。 06 保留文件来源区分，浏览器文件选择器与桌面宿主路径各用各自入口。 |
| R09 | [WebSSH2 ssh-service.ts](https://github.com/billchurch/webssh2/blob/8dfb4fa5cd78d8cfaa989baaf9d13de8ba2d1393/app/services/ssh/ssh-service.ts) · [sftp-session.ts](https://github.com/billchurch/webssh2/blob/8dfb4fa5cd78d8cfaa989baaf9d13de8ba2d1393/app/services/sftp/sftp-session.ts) · [SFTP.md](https://github.com/billchurch/webssh2/blob/8dfb4fa5cd78d8cfaa989baaf9d13de8ba2d1393/DOCS/features/SFTP.md) | 06/09 采用同连接打开 SFTP、请求 deadline、错误和流式生命周期。目标为 SSH FileSessions/PublicFileSessions 及客户端分块。 06 复用有界 SFTP 读流与阶段清理，分块下载绑定首次读到的修订。 09 沿用该会话和限量块，CLI 从客户端文件描述符读写，MCP 在原会话校验偏移、摘要与回执。 |
| R10 | [Netcatty SftpSidePanel.tsx](https://github.com/binaricat/Netcatty/blob/4b05b03776f6506a86ca766062dc04f702e752f3/components/SftpSidePanel.tsx) · [startSession.cjs](https://github.com/binaricat/Netcatty/blob/4b05b03776f6506a86ca766062dc04f702e752f3/electron/bridges/sshBridge/startSession.cjs) | 05/06 采用文件侧栏宽度、会话绑定和共享连接租约行为。落到 SSH WorkspaceCanvas/FilesPanel/manager，复用 Huhu 宿主。 06 独立文件视图及上传使用连接租约，切换面板时继续定位到原文件会话。 |
| R11 | [ssh2 client.js](https://github.com/mscdex/ssh2/blob/6b10d5e721304a5ff1403c8533d641cb0ecd4607/lib/client.js) · [README.md](https://github.com/mscdex/ssh2/blob/6b10d5e721304a5ff1403c8533d641cb0ecd4607/README.md) · [SFTP.md](https://github.com/mscdex/ssh2/blob/6b10d5e721304a5ff1403c8533d641cb0ecd4607/SFTP.md) · [node-ssh index.ts](https://github.com/steelbrain/node-ssh/blob/4ebbb2752f6570df7a714dfac3e8c4d2698530b4/src/index.ts) | 02/04/06/07 选 password/KBI、shell/exec、forwardOut/forwardIn、SFTP 流和取消边界。04 在 `manager.ts` 以 `authHandler` 选择协议提供的密码或交互认证，主机指纹核对后才请求缺失口令，每轮挑战单独绑定尝试、跳点和有效期。依赖按锁定的 ssh2 v1.17.0 与本地补丁运行。 07 按 forwardIn 回执取得已分配的实际远端端口，以该端口 unforwardIn，保留服务器实际网卡范围未知。 |
| R12 | [xterm 6.0.0 typings/xterm.d.ts](https://github.com/xtermjs/xterm.js/blob/f447274f430fd22513f6adbf9862d19524471c04/typings/xterm.d.ts) · [流控指南](https://xtermjs.org/docs/guides/flowcontrol/) · [安全集成指南](https://xtermjs.org/docs/guides/security/) · [ssh2-sftp-client index.js](https://github.com/theophilusx/ssh2-sftp-client/blob/5b3df8d58d340cf765cfe901ff7dccf9584387ee/src/index.js) · [README.md](https://github.com/theophilusx/ssh2-sftp-client/blob/5b3df8d58d340cf765cfe901ff7dccf9584387ee/README.md) | 05 从 xterm write 消费回调接 ACK、水位和有界队列，SSH 拥有 stream epoch 与 channel，#19 08 维护公共 TerminalView。06 采用 fastGet/fastPut 的服务器能力核对，归 SSH SFTP 与传输发布/恢复。 05 在 xterm write 回调确认消费，SSH 终端桥按代次与字节累计确认，按 512 / 128 KiB 水位控制当前 Shell 的输出。 |

### #20 08 SSH 配置管理授权

网关 `SshHostGrants` 沿用 Huhu 授权原型的两类权限、主体总览、到期日和撤销确认。主机使用范围沿用既有策略组，管理范围单独绑定已认证主体，两组共用 M3 的策略 CAS。表格和到期日分别复用 U01 的 `DataTable` 与 U02 的 `CalendarDateField`。[授权原型固定提交](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/prototype/settings.js)

### U02 共享日期组件

[React Spectrum 固定提交 740c6c5c](https://github.com/adobe/react-spectrum/tree/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc)，Apache-2.0。锁定 React Aria Components 1.22.1 和 `@internationalized/date` 3.12.4。

| 固定源文件 | Huhu 落点 |
| --- | --- |
| [DatePicker](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/src/DatePicker.tsx) · [DateField](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/src/DateField.tsx) · [Calendar](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/src/Calendar.tsx) · [区间示例](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/starters/tailwind/src/RangeCalendar.tsx) | [DateFields](../../packages/ui/src/components/DateFields.tsx) 通过锁定组件复用本地化分段、焦点恢复、键盘日历及双月区间，接入 Huhu 的样式变量、原生对话框容器和调用方快捷项。 |
| [时区转换](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/%40internationalized/date/src/conversion.ts) | [date-values](../../packages/ui/src/components/date-values.ts) 对照较早和较晚两个转换结果，识别重叠或缺口，并把选定结果写回 `HostDateField`。 |

F10 的 [React Aria 3.53.1 补丁](../../patches/react-aria@3.53.1.patch) 将逐属性取消接入已锁定的发行包。过渡期间监听 DOM 移除，主动释放已经脱离页面的节点及其取消监听器。最后一项过渡清理时释放观察器和等待中的回调。 [React Aria 固定参考源码](https://github.com/adobe/react-spectrum/blob/aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2/packages/react-aria/src/utils/runAfterTransition.ts)

### U01 共享布局与标签栏

- 页面骨架、卡片和标签栏采用 Huhu 已确认的原型。React 版本扩展现有包内原语，两个工作区共用关闭菜单、风险确认和溢出计算。 [原型脚本](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/.agents/dev/changes/2026-11-30-workbench-ux-repair/prototype/kit/primitives.js) · [原型样式](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/.agents/dev/changes/2026-11-30-workbench-ux-repair/prototype/kit/primitives.css)
- 表格延用 TanStack 列宽与虚拟化，对话框沿用原生模态和焦点归还，标签方向键使用现有 Radix Roving Focus。检查了 React Spectrum 的标签与菜单入口，采用项目现有依赖。 [Huhu DataTable](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/packages/ui/src/components/DataTable.tsx) · [Huhu Dialog](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/packages/ui/src/components/Dialog.tsx) · [React Spectrum Tabs](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/src/Tabs.tsx)

### U03 知识库属性、标签与系统回收站

| 固定来源 | Huhu 落点 |
| --- | --- |
| [Open Knowledge 属性面板](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/components/PropertyPanel.tsx) · [阅读属性面板](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/components/ReadonlyPropertyPanel.tsx) · [正文标签](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/editor/extensions/tag-view.ts) | 复用已引入的属性面板和 YAML 编辑会话，在 [RichMarkdownEditor](../../packages/editor/src/rich/RichMarkdownEditor.tsx) 接入正文顶部和受管属性只读状态。Huhu 编辑器取消正文标签提升、渲染与建议，[Vault 索引](../../packages/vault/src/index/vault-index.ts) 读取 YAML。 |
| [Electron 44.9.1 shell.trashItem](https://github.com/electron/electron/blob/v44.9.1/docs/api/shell.md#shelltrashitempath) | [桌面主进程](../../apps/desktop/src/main/engine-supervisor.ts) 在校验 Vault 路径及文件修订后调系统回收站，供桌面和获邀 Web 共用。 |
| [trash 10.1.1 固定提交](https://github.com/sindresorhus/trash/tree/fb87a87ac4648ee6a4b5b70f0591676b3a3cc3a5) · [npm 发布包](https://registry.npmjs.org/trash/-/trash-10.1.1.tgz) | MIT。独立 Engine 调用发布包的单路径接口，关闭 glob。运行时依赖与完整性固定在根锁文件。 |
### #18 Knowledge Wiki（M0）

上游 Markdown 提示词、cell 12 的字符串值及默认常量冻结在 Notes 的 [wiki/prompts/](../../plugins/notes/src/engine/wiki/prompts/)，提交 `bb6b5831`。保留上游 MIT 声明。表中的 TypeScript 是后续实施落点，验证列指向负责验收行为的票据。

| 编号 | 固定来源 | 冻结物与 TypeScript 落点 | 适配与验证 |
| --- | --- | --- | --- |
| R16-a | [notebook cell 12 `WIKI_SCHEMA`][r16-notebook] | `wiki/prompts/wiki_schema.md` → `plugins/notes/src/engine/wiki/schema.ts` | 保留索引、类别、Current picture 和逐事实来源。将交易示例换成项目语料，标题与稳定 ID 分开。M9a 核对目录、页面和证据锚点。 |
| R16-b | [notebook cell 12 `EXTRACTOR_SYSTEM`][r16-notebook] | `wiki/prompts/extractor_system.md` → `plugins/notes/src/engine/wiki/extractor.ts` | 完整读取改由输入 manifest 核对，输出带原文锚点及修订的结构化提案到 staging。M9a 验证批次失败及原句定位。 |
| R16-c | [notebook cell 12 `RESOLVER_SYSTEM`、`RESOLVE_LIMIT`、`ALLOW_WEB_RESEARCH`][r16-notebook] | `wiki/prompts/resolver_system.md`、`wiki/prompts/cell12-defaults.json` → `plugins/notes/src/engine/wiki/resolver.ts` | 冻结文本按上游默认值插入预算 10、关闭网络。适配为获准的 Wiki 和原文读取，分开缺材料、未解决和被阻断。M9a 核对有界读取与缺口。 |
| R16-d | [`analyzer_system.md`](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/prompts/analyzer_system.md) | `wiki/prompts/analyzer_system.md` → `plugins/notes/src/engine/wiki/analyzer.ts` | 保留 Verify → Enrich → Organize。移除交易专用分类，保留矛盾、跨批支持、工具观察与原文证据。M7b/M9a 核对同源去重与反证。 |
| R16-e | [`organizer_system.md`](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/prompts/organizer_system.md) | `wiki/prompts/organizer_system.md` → `plugins/notes/src/engine/wiki/organizer.ts` | 保留最后独占整理，Huhu 单 writer 校验 CAS 并发布，保全人工区块和历史值。M9a 验证生成区改写与人工冲突。 |
| R16-f | [`lead_system.md`](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/prompts/lead_system.md) · [notebook cell 18 `build_request`][r16-notebook] | `wiki/prompts/lead_system.md`、cell 12 的 `wiki/prompts/store_instructions.md` → `plugins/notes/src/engine/wiki/compile.ts` | 把阶段依赖、覆盖和失败语义接入 Automations，移除云端 Agent 运行时和共享文件直写。M7a/M9a 验证重试、取消、失败不发布和 partial。 |
| R16-g | [notebook cell 16 `STEERING` / cell 30 `ANALYST_SYSTEM`][r16-notebook] | `plugins/notes/src/engine/knowledge/guide.ts` | 移植只读问答流程，先导航、再读结论及引用。Huhu 扩展来源、时序、覆盖和回原文。M9a/M10 验证 stale 回退与引用消费。 |
| R16-h | [`utilities.py` `wiki_lint`、`check_run`、`check_build`][r16-utils] | `plugins/notes/src/engine/wiki/lint.ts`、`plugins/notes/src/engine/wiki/validate-build.ts` | 将结构、链接、索引和运行记录核对移植为纯函数，加入修订、输入覆盖、人工块和授权检查。M9a/M9b 以失败、跳过和锚点不符夹具验收。 |
| R16-i | [`utilities.py` `normalize_any`、`batch_documents`、`sweep_stubs`、`copy_store`][r16-utils] | `plugins/notes/src/engine/knowledge/normalize-source.ts`、`plugins/notes/src/engine/wiki/staging.ts` | 复用 Huhu 路径和解析入口，保留来源头、覆盖和锚点，以代次清单固定副本和预期 hash。M1/M9a/M9b 验证未知格式、局部覆盖和中断。 |

R12 Linux 探针从固定源码编译扩展，使用 Electron 自带 `node:sqlite` 在 utilityProcess 加载并执行许可子集内的余弦 KNN。发布纳入和其他平台归 M6/M11。[sqlite-vec@04d28bd2](https://github.com/asg017/sqlite-vec/tree/04d28bd21773981e2d266bbf6aa4efbd011eb4f6) · [运行入口](../../apps/desktop/test/probes/run-knowledge-vector-linux.sh)

[r16-notebook]: https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/distill_documents_into_knowledge_wiki.ipynb
[r16-utils]: https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/utilities.py

### U04 紧凑任务列表

行首勾选、弹性标题、仅为已有元数据渲染标签、悬停或聚焦才显示次要按钮，参照 Super Productivity 的任务行和用户确认的 Huhu 原型。Huhu 的任务视图沿用共享勾选、弹层和表单原语。待撤销的完成预览保留在原组，窗口到期后通过现有版本保护的状态能力写入。 [固定任务行](https://github.com/johannesjo/super-productivity/blob/718aed4ce834705deb990a51e70785a87f2f3d76/src/app/features/tasks/task/task.component.html) · [固定任务行样式](https://github.com/johannesjo/super-productivity/blob/718aed4ce834705deb990a51e70785a87f2f3d76/src/app/features/tasks/task/task.component.scss) · [确认原型](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/.agents/dev/changes/2026-11-30-workbench-ux-repair/prototype/app/mod-tasks.js)

### U07 自动化与提醒表单

自动化规则沿用 Huhu 现有动作、cron 转换、Engine 预览和写入能力。按确认原型把规则、任务提醒和收件箱整理提醒接到同一共享表单骨架。定时摘要取拟保存的表达式与时区，待处理的保存或修订冲突继续沿用原意图。 [确认原型](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/.agents/dev/changes/2026-11-30-workbench-ux-repair/prototype/app/mod-automations.js) · [原规则编辑器](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/plugins/automations/src/ui/RuleEditor.tsx) · [原 cron 预设](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/plugins/automations/src/ui/cron-presets.ts)

### #18 统一读取与手动记忆（M4）

| 固定来源 | Huhu 适配与验证 |
| --- | --- |
| [Hermes 有界威胁规则](https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/threat_patterns.py) | 采用有限宽度的注入、隐形字符和凭据检测，在 [memory.ts](../../plugins/notes/src/engine/knowledge/memory.ts) 共享保存、召回与核心读取边界。M5 接续摄入规则。 |
| [Huhu 原型记住与审核](https://github.com/NAMEWTA/huhu/tree/9779354c80abc791e6908f9213cff149252d6a40/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/prototype) | 知识库在保留左侧文件树和编辑器会话的前提下接入记忆视图，复用 U01 表格/对话框与 U02 日期控件。入口见 [KnowledgeMemory.tsx](../../plugins/notes/src/ui/KnowledgeMemory.tsx)，验收见 [unified-recall.spec.ts](../../tests/e2e/knowledge/unified-recall.spec.ts)。 |

### #18 历史证据与异步准入（M5）

| 固定来源 | Huhu 适配与验证 |
| --- | --- |
| [Hermes session_search_tool.py](https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/session_search_tool.py) | 采用发现、滚动、会话内搜索、锚点读取和浏览的查询形态及有界返回。Notes 使用 #19 05 的 NativeHistoryReader 和按来源绑定的游标，在 [sessions.ts](../../plugins/notes/src/engine/knowledge/sessions.ts) 直接返回获准原句。 |
| [Hermes threat_patterns.py](https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/threat_patterns.py) | 在 [evidence-filter.ts](../../plugins/notes/src/engine/knowledge/evidence-filter.ts) 复用有限范围的检测方法，将凭据、注入和召回回声分开处理。来源精确授权、原句核验和候选写入复用 Notes 登记与原子发布。 |

### #18 知识计划与模型调用（M7a）

| 固定来源 | Huhu 适配与验证 |
| --- | --- |
| [Huhu 邮件模型传输](https://github.com/NAMEWTA/huhu/blob/d7ff3ea4a46e63ce12952f77db2aedd50349e2fd/plugins/mail/src/engine/ai-transport.ts) | 公共 [model-transport.ts](../../packages/kernel/src/model-transport.ts) 保留回环 HTTP、专用 HTTPS 凭据、拒绝重定向和流式响应上限。邮件与 Notes 使用同一入口。知识端的 [model.ts](../../plugins/notes/src/engine/knowledge/model.ts) 分别约束生成、嵌入、阶段预算、结束原因和结果 schema。 |
| [Huhu 周期计划](https://github.com/NAMEWTA/huhu/blob/d7ff3ea4a46e63ce12952f77db2aedd50349e2fd/plugins/automations/src/engine/periodic-plans.ts) | 沿用来源端口、配置 CAS、发生日志和资源取消。知识阶段用同一计划添加手动发生。模型只暂存候选，M7b/M9a 接续整理接纳与 Wiki 正式发布。 |

### #18 持续整理（M7b）

| 固定来源 | Huhu 适配与验证 |
| --- | --- |
| [Codex phase2.rs](https://github.com/openai/codex/blob/dfd76bb740dbe54d1e8015245d9758ba5debfad5/codex-rs/memories/write/src/phase2.rs) · [WeKnora memory_extraction.go](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/repository/memory_extraction.go) | 移植租约持有者校验、过期重领和失败保留断点的做法。复用 Automations 发生与 Notes writer，把预算预留、已处理状态和派生写入绑定到同一租约。 |
| [Letta reflection-v2.md](https://github.com/letta-ai/letta-code/blob/1483609d948e1de7de0f38e56113d6452e7d20ca/src/agent/subagents/builtin/reflection-v2.md) · [OpenClaw dreaming-consolidation.ts](https://github.com/openclaw/openclaw/blob/e26ccfebf07ccf00406cb675273f364febb7ef2a/extensions/memory-core/src/dreaming-consolidation.ts) | 反思先核对错误及纠正，再考虑新事实与程序经验。以结构化模型回答核对受权的逐字证据，将替换竞争留给审核。 |
| [OpenHanako revision-store.ts](https://github.com/liliMozi/openhanako/blob/9a6cabf8c513db5edc6cf8179a538c9075885c6e/lib/memory/dream/revision-store.ts) | 沿用应用前检查基线哈希的做法。Notes 的核心索引和记忆改动共同发布，冲突时记录原因并保留人工文件。 |

### #18 混合检索（M6）

| 固定来源 | Huhu 适配与验证 |
| --- | --- |
| [QMD store.ts](https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/src/store.ts#L5440) · [RRF](https://github.com/tobi/qmd/blob/8be0c42395c02ff73bce6d6c2e67d7905b0a771c/src/store.ts#L6048) | 采用候选行 ID 进入 KNN 和按名次融合。Huhu 先核验当前治理、作用域与原文修订，再将许可行绑定到 FTS 和 KNN。 |
| [sqlite-vec](https://github.com/asg017/sqlite-vec/tree/04d28bd21773981e2d266bbf6aa4efbd011eb4f6) · [发布构件](https://github.com/asg017/sqlite-vec/releases/tag/v0.1.10-alpha.4) | 固定三平台构件和 SHA-256，打包复制到 ASAR 外。向量按模型配置代次隔离。扩展不可用时在许可子集内用有界精确余弦。 |
| [WeKnora 的 OpenCC 字典副本](https://github.com/Tencent/WeKnora/tree/a33076802b6932168a515c6e3ee0332d7b55e7e4/internal/textconv/data) | 使用 `TSPhrases` 与 `TSCharacters` 的首选值，长词优先。字典沿用 [Apache-2.0 声明](https://github.com/Tencent/WeKnora/blob/a33076802b6932168a515c6e3ee0332d7b55e7e4/licenses/OpenCC-Apache-2.0.txt)。仅在词法比较中归一化，原文片段与引用保留原字形。 |

### #18 时序、遗忘与恢复（M8）

| 固定来源 | Huhu 适配与验证 |
| --- | --- |
| [Huhu M0 受管历史探针](https://github.com/NAMEWTA/huhu/blob/7ccc2c7a4f7b5524438c622732a34581d9e570ea/plugins/versioning/test/knowledge-history-probe.test.ts) | [managed-history.ts](../../plugins/versioning/src/engine/managed-history.ts) 以稳定实体 ID 归档。[shadow-cleanup.ts](../../plugins/versioning/src/engine/shadow-cleanup.ts) 沿用隔离 index 重写受影响的旧影子历史、更新 HEAD 与回收不可达对象。 |
| [Huhu U03 系统删除](https://github.com/NAMEWTA/huhu/blob/ba00b91244f352a0746e088bf1948703bffee959/packages/vault/src/system-deletion.ts) | 保留系统回收站通道。[forget.ts](../../plugins/notes/src/engine/knowledge/forget.ts) 以原子墓碑控制后续读取，配合 [Linux Playwright spec](../../tests/e2e/knowledge/memory-lifecycle.spec.ts) 验证外部还原。 |

### #18 首条 Wiki 闭环（M9a）

| 固定来源 | Huhu 适配与验证 |
| --- | --- |
| [Knowledge Wiki notebook，cell 12/16/18/30][r16-notebook] · [Analyzer](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/prompts/analyzer_system.md) · [Organizer](https://github.com/anthropics/claude-quickstarts/blob/4a4224bdf0e9cfb3332167b69c90457403813625/managed-agents/knowledge-wiki/prompts/organizer_system.md) | M0 保留原文，M9a 的 [适配提示](../../plugins/notes/src/engine/wiki/prompts/huhu.ts) 和 [pipeline.ts](../../plugins/notes/src/engine/wiki/pipeline.ts) 将角色限制为结构化分析与提取。Huhu 核对逐字来源、范围与修订，Organizer 整理后经 [compiler.ts](../../plugins/notes/src/engine/wiki/compiler.ts) 统一发布。Resolver 沿用最多 10 个问题与外网关闭的默认值。 |
| [Knowledge Wiki utilities.py][r16-utils] | [store.ts](../../plugins/notes/src/engine/wiki/store.ts) 和 [read.ts](../../plugins/notes/src/engine/wiki/read.ts) 保留 schema、分类索引、覆盖检查和紧凑使用指南的组织方法，使用 Huhu 的版本、授权和原子发布。 |
| [Wiki 已确认原型](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/prototype/wiki.js) · [U03 阅读属性面板](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/components/ReadonlyPropertyPanel.tsx) | [KnowledgeWiki.tsx](../../plugins/notes/src/ui/KnowledgeWiki.tsx) 复用 U01 表格、现有 Markdown 阅读器和 Notes 文档会话。在来源侧栏通过 U03 只读属性面板显示准确修订的属性。 |

### #18 Wiki 规模与维护（M9b）

| 固定来源 | Huhu 适配与验证 |
| --- | --- |
| [WeKnora Wiki 批次与 finalize](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/wiki_ingest_batch.go#L742) | [compiler.ts](../../plugins/notes/src/engine/wiki/compiler.ts) 按来源修订暂存可重试批次。用已核页的事实、来源关系和集合条件挑选重审主题，完整后经同一个 writer 批量生成导航和切换发布。 |
| [WeKnora 页版本与恢复](https://github.com/Tencent/WeKnora/blob/c3786353b79b0541ebd5c37b40b6fbd905053ef6/internal/application/service/wiki_page.go#L420) | [restore.ts](../../plugins/notes/src/engine/wiki/restore.ts) 保留当前人工区，重新核对来源、原句和墓碑，把历史生成区发布为新修订。 |
| [Knowledge Wiki utilities.py][r16-utils] | 有界提取保留精确来源与失败原因。沿用 20,000 字节页面提示，把待答问题、来源分歧与链接失效接入现有检查面板。 |
| [Huhu 现有 Git 同步](https://github.com/NAMEWTA/huhu/blob/b2e932d679817ccf7bbd3aa2fffa129268e95293/plugins/versioning/src/engine/sync.ts) | 沿用独立索引、候选树和入站合并校验。新增知识用途检查覆盖实际待推树、尚未到达目标远端的祖先、拉取和冲突合并。 |

## #18 M10 技能审核与客户端

- 技能目录和文件名、描述及可选元数据按上游规范校验。Notes 复用现有 Markdown 前置元数据处理。[Agent Skills 规范](https://github.com/agentskills/agentskills/blob/83021e2be457a9b6679148719c1f6074f0ad975e/docs/specification.mdx)

- 审核与来源边界参照 Hermes Agent。Huhu 以固定内容 hash 和来源许可决定受审版本是否可用。[Hermes Agent provenance](https://github.com/NousResearch/hermes-agent/blob/bc66a6e86bb67ceea3eaa6f613784c38813a4fa3/tools/skill_provenance.py)

### #19 08 终端画布与生命周期

| 固定来源 | Huhu 落点 |
| --- | --- |
| [herdr-app 标签](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/tabs/main.js) · [分栏](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/pane/main.js) | 转译按 Space 组织标签与 pane 焦点、分栏和最大化。标签使用 U01 生产 `TabStrip`，确认的 Huhu 原型补充四向及中心落点。 |
| [herdr-app 窗口生命周期](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/window.rs) · [确认 mod](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/confirm/main.js) · [HC OpenRPC](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/hc.openrpc.json) | 复用终端身份、分组关闭、`terminal.keep` / `terminal.kill`、布局 CAS。Huhu 在确认前后核对当前作用域、控制权和依随父进程结束的子终端。 |
| [Orca 分隔条与取消](https://github.com/stablyai/orca/blob/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a/src/renderer/src/components/pane-resize/PaneSplitResizeHandle.tsx) · [保留的 pane](https://github.com/stablyai/orca/blob/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a/src/renderer/src/components/tab-group/retained-pane/RetainedPaneHost.tsx) | 转译指针取消和按稳定 pane ID 保留附着视图。关闭的或缓存淘汰的视图释放 attach，由原会话身份恢复。 |

## #18 M11 选文记忆与来源反查

- 复用 R-24 的批注选区验证及重定位。记忆记录保存绑定准确修订的原句、位置与有界上下文。遗忘时将选文纳入已有抑制流程。[Huhu 批注锚点](https://github.com/NAMEWTA/huhu/blob/6f598fe1787b423052d09d033e37784f0981299f/plugins/notes/src/engine/comments/anchor.ts) · [open-knowledge 参考快照](https://github.com/inkeep/open-knowledge/blob/097499f376a521a4c991fefae153a5086817c51b/packages/server/src/comments/anchor.ts)
- 复用 R-47 的 ProseMirror 文本索引与锚点查找，接入富文本和源码装饰。来源侧栏用现有 `knowledge.search` 按原件反查，沿用权限、墓碑与分页。[Huhu 编辑器锚点定位](https://github.com/NAMEWTA/huhu/blob/6f598fe1787b423052d09d033e37784f0981299f/packages/editor/src/vendor/open-knowledge/app/src/comments/anchor-search.ts) · [open-knowledge 参考快照](https://github.com/inkeep/open-knowledge/blob/097499f376a521a4c991fefae153a5086817c51b/packages/app/src/comments/anchor-search.ts)
