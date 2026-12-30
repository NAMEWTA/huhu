# vendor 补丁登记

规则：每个与上游不同的文件都登记一行（路径用反引号，`node scripts/ok-patches.mjs --check` 逐一比对，不一致即失败）。S2a 基线（S2c 起改动 +1）：**改动 5 / 删除 4 / 新增 26（server-bridge 11 个上游文件的复制 + 9 个替身；app 的 CSS / 声明 / 目录 7 个）**，远低于阈值 150（decisions OP-D02）。

## 改动（上游文件被改写或替换）

- `app/src/editor/block-ux/keyboard-nav.ts`：原生 Dialog 内的编辑器用关闭请求转发候选菜单未处理的 Escape。独立文档保留块选择与退出键。

- P-S2a-02 `app/src/editor/DocumentContext.tsx`：上游 1868 行（标签 / 分屏 / 协作连接 / 会话恢复）→ 再导出 Huhu 宿主版 `packages/editor/src/host/document-context.tsx`（只保留 vendor 组件实际读取的 17 个成员）。
- P-S2a-03 `app/src/lib/config-provider.tsx`：上游 346 行（经协作配置文档同步）→ 只保留 `useConfigContext` 再导出；提供者见 `host/config-provider.tsx`。
- P-S2a-04 `app/src/lib/activate-locale.ts`、`app/src/lib/i18n.ts`、`app/src/lib/dev-pseudo-locale.ts`：只发布 en / zh-Hans（OP-D06），目录由 `@lingui/vite-plugin` 直接编译 `.po`；其余 locale 回退 en；pseudo 伪本地化不发布。

- P-S2c-01 `app/src/editor/editor-cache.ts`：`mountTiptapEditor` 的缓存闸门对 `compact-` 前缀的 docName 一律拒绝缓存（紧凑变体同时挂载几十个实例；不改会让超过 MAX_CACHE 的在屏实例被 LRU 驱逐销毁）。H06：LRU 驱逐只释放 Tiptap / CodeMirror 视图与撤销资源，provider 与 Y.Doc 由宿主池释放。

## S4 评论（P-S4-xx）

- 批注输入浮层随可见区域限制高度，保留提交按钮访问。

- P-S4-01 `core/src/schemas/api/comments.ts`、P-S4-02 `app/src/comments/types.ts`：Huhu 批注携带所属范围与编辑版本。
- P-S4-03 `app/src/comments/store.ts`、`app/src/comments/comments-client.ts`：提交批注编辑时带上开始编辑的版本，写入失败保留编辑内容。
- P-S4-04 `app/src/comments/CommentListPanel.tsx`：不渲染 AI 派发发送栏。
- P-S4-05 `app/src/comments/ThreadCard.tsx`：Huhu 显示可编辑的选区或属性批注。直接删除线程，写入失败保留内容。

- P-S4-06 `app/src/comments/store.ts`：`setCommentsReadOnly` / `useCommentsReadOnly`（宿主只读时隐藏写操作入口，批注仍可查看 / 定位）。
- P-S4-07 `app/src/locales/en/messages.po`、`app/src/locales/zh-Hans/messages.po`：新增上面补丁用到的 9 条消息（`zh-Hans` 译文）。
- P-S4-08 上游 app 非 dom 测试迁入（22 个，原样复制自上游 app 的 comments 目录，与被测源码同目录；`test:vendor` 经 `vitest.vendor.config.ts` 的 Lingui 宏管线与 `test/vendor-setup.ts`（激活 en）运行）：（逐文件清单见 evidence/tests-manifest.json，与上游 SHA-256 逐一相同）、、、、、、、、、、、、、、、、、、、、、。
- P-S4-09 `app/src/comments/CommentMarginRail.tsx`：宿主中将评论边缘按钮挂到编辑器的 `.ok-root`。窄屏详情浮层遮住右侧留白时使用左侧留白，保留上游的引用定位与线程打开行为。
- P-S4-10 `app/src/comments/CommentSelectionAffordance.tsx`、`app/src/comments/anchor-decorations.tsx`：发起时冻结会话 revision 和编辑器文档，在取消、脱离视图或卸载时清理临时标记，回执只在同一活动视图触发导航。
- P-S4-11 `app/src/comments/CommentBubbleButton.tsx`、`app/src/comments/PropertyCommentButton.tsx`：只读时收起选区与属性写入口；`app/src/comments/ThreadCard.tsx` 收起重新选址及删除确认。
- P-S4-12 `app/src/comments/comments-client.ts`、`app/src/comments/store.ts`：创建/重定位请求携带会话身份和 revision，文档详情切换后抑制迟到的自动揭示。
- P-S4-13 `app/src/comments/anchor-search.ts`、`app/src/comments/anchor-search.test.ts`、`app/src/comments/types.ts`：Huhu 线程在缓冲编辑期间也拒绝同分候选和上下文不足的同文，覆盖显示、边缘按钮和定位。

## 删除

- P-S2a-01 `app/src/editor/provider-pool.ts`（2121 行，Hocuspocus 连接池）、`app/src/editor/branch-invalidation.ts`、`app/src/lib/auth-token.ts`、`app/src/lib/server-info-refresh.ts`：协作 / 服务器专属；由 `host/hocuspocus-provider.ts`（LocalDocProvider）取代。

## 新增（非 closure 的上游文件或 Huhu 替身）

- P-S2a-05 上游资源拷贝：`app/src/globals.css`、app/src/cmd-f.css、app/src/color-themes.generated.css（保留来源文件，Huhu 样式构建不导入）、`app/src/env.d.ts`、app/src/fontsource.d.ts、`app/src/locales/en/messages.po`、`app/src/locales/zh-Hans/messages.po`。
- P-S2a-srv 上游 server 文件原样复制：`server-bridge/server-observers.ts`、`server-bridge/map-driven-splice.ts`、`server-bridge/bridge-watchdog.ts`、`server-bridge/bridge-quiescence.ts`、`server-bridge/pre-drain-discriminator.ts`、`server-bridge/bridge-intake.ts`、`server-bridge/bridge-loss-detector.ts`、`server-bridge/doc-extensions.ts`、`server-bridge/md-manager.ts`。
- P-S2a-srv 上游 server 文件裁剪 / 替身（Huhu 本地宿主不需要 OTel、日志、影子仓库、AI 会话）：`server-bridge/agent-activity.ts`（只留 `walkYTextItems` 与类型）、`server-bridge/cc1-broadcast.ts`（只留 `isSystemDoc` / `isConfigDoc`）、`server-bridge/metrics.ts`、`server-bridge/logger.ts`、`server-bridge/telemetry.ts`、`server-bridge/shadow-repo.ts`、`server-bridge/loss-capture.ts`、`server-bridge/frontmatter-telemetry.ts`、`server-bridge/server-workload-telemetry.ts`、`server-bridge/agent-sessions.ts`（均为同名同签名的空实现 / 类型）。

## HTML 代码块预览

- `app/src/editor/extensions/preview-iframe-header.ts`：通过显式构建依赖提供浏览器内页；Electron 接入专用预览协议，内页只允许内联脚本和嵌入资源。转发沙箱 iframe 的鼠标进入和离开。
- `app/src/editor/extensions/CodeBlockView.tsx`：用当前预览 iframe 的指针消息显示浮动工具栏，保持重开后可点击预览开关。
- `app/src/editor/extensions/preview-frame.html`：迁入并适配上游 public 内页，只接收可信父窗口发送的预览正文。
- `app/src/editor/extensions/preview-frame-policy.ts`：Electron 协议响应和 iframe 正文共享的安全策略。
- `app/src/editor/extensions/code-block-preview-csp.test.ts`：校验请求、子框架和表单限制。

## 构建期替换（不改 vendor 文件，tsconfig.vendor.json paths + `build/aliases.mjs` 同源）

- `@hocuspocus/provider` → `host/hocuspocus-provider.ts`（LocalDocProvider；`HocuspocusProvider` 为其别名）
- `@hocuspocus/server`（仅类型）→ `host/hocuspocus-server.ts`
- `@inkeep/open-knowledge-core`（根入口）→ `host/core-barrel.ts`（`scripts/ok-barrel-gen.mjs` 生成的精确子集）

## 依赖补丁（pnpm patchedDependencies，原样复制自上游 `patches/`）

`@handlewithcare/remark-prosemirror@0.1.5`、`@lingui/core@6.5.0`、`@pierre/trees@1.0.0-beta.4`、`@radix-ui/react-tooltip@1.2.8`、`@tiptap/extension-drag-handle@3.22.3`、`@tiptap/y-tiptap@3.0.3`、`cmdk@1.1.1`、`react-medium-image-zoom@5.4.3`、`y-indexeddb@9.0.12`。未登记：`@hocuspocus/provider`（不引入）、`y-prosemirror`（Huhu 不安装）、`react-resizable-panels`、`@pierre/diffs`（未进入闭包）。另有 `pnpm-workspace.yaml` 的 `overrides: mdast-util-mdx-jsx: 3.2.0`（模块增强要求单一实例）。

## S5（文件树 / 右键菜单 / 隐藏）补丁

- P-S5-01 / B07 `app/src/components/FileTree.tsx`、`app/src/lib/host-hidden.ts` 逐树接收 `onHide`，打开菜单时固定写入回调。授权变化后旧菜单禁用隐藏，重开后可用。文件和目录的相对路径交给宿主，保留非 Markdown 文件。由宿主在显示规则写入后反馈结果。
- B09 `app/src/components/FileTree.tsx`、`app/src/components/FileTargetMenuItems.tsx` 在桌面定位菜单显示锚点名称。多选时明确仅定位本项，长名称保留完整提示。定位仍按锚点重新校验，复制仍按原选区快照。
- P-S5-02 `app/src/components/FileTree.tsx`：Q2 不提供“Open with AI”子菜单。删除未消费的代理交接参数、派遣钩子和窗口聚焦时的安装探测，保留工作区路径、文件分享、复制和系统定位。批注仍由原发送入口独立构造代理指令。删除仅由文件树引入的 `app/src/components/handoff/useInstalledAgents.ts`、`app/src/lib/handoff/install-detect.ts`，并移除 `app/src/components/file-tree-refresh.dom.test.tsx` 内对应的模拟模块。
- P-S5-03 `app/src/components/FileTree.tsx`：恢复“作为模板导入”，由 `/api/template/import` 在源文件同级的 `模板/` 中创建副本并保留源文件。“从模板新建”选中项目后复用新建对话框，确认名称后直接写入最终路径。
- P-S5-04 `app/src/components/FileTargetMenuItems.tsx`、`app/src/components/FileTree.tsx` 通过当前文件树的 `menuItems` 属性接收宿主的“移动到…”“星标”“保存版本…”。已打开的菜单随当前树的收藏状态更新。菜单在打开时保存宿主的有效性判断，同路径重绘不为失效动作重新授权。受限行不追加项。`app/src/lib/host-hidden.ts` 仅为本次菜单保存隐藏操作。
- 新增（非上游）：`app/src/lib/host-hidden.ts`；宿主侧 `host/routes/files.ts`、`host/explorer.tsx`、`host/ok-explorer.d.ts`、`harness/tree.{html,tsx}`。
- P-S5-05 `app/src/components/ui/alert-dialog.tsx`、`app/src/components/ui/dialog.tsx`、`app/src/components/ui/dropdown-menu.tsx`、`app/src/components/ui/popover.tsx`、`app/src/components/ui/select.tsx`、`app/src/components/ui/tooltip.tsx`、`app/src/lib/ok-portal.ts`（新增）：文件树在原生抽屉内使用自己的 `DropdownMenuContainer`，主菜单及子菜单留在可交互区域。其余 Radix Portal 默认挂到 `#ok-portal-root.ok-root`（design §12“所有 OK 渲染的根与 portal 容器都挂 .ok-root”）；否则 body 上的浮层没有作用域化的 Tailwind 工具类，菜单宽度为 0。
  - B09 窄屏文件树位于原生对话框内时，由宿主通过 DropdownMenuContainer 传入本树的 .ok-root，避免主菜单和子菜单挂在浏览器已禁用的框外。普通树和其他编辑器继续使用公共浮层容器。

- P-S5-06 `app/src/components/FileTree.tsx`：树空白处打开根目录操作，使用已有内联创建及模板流程。文件和目录共享同一个受限原因，并保护多选、输入法组字及拖放目标。普通非 Markdown 文件经宿主复制能力创建副本。菜单、快捷键与外部菜单命令的删除只交给宿主确认，移除树内永久删除、移入废纸篓与事后清理。宿主仅提供保留原文的模板导入。目录命名时拒绝外部文件拖入和复制，失焦不写入。首个目录命名时也随树挂载拖入监听。候选名避开标签筛除的文件，失败按当前标签恢复。
- P-S5-07 `core/src/schemas/api/document-read.ts`、`app/src/components/file-tree-utils.ts`：目录列举保留受保护类别、符号链接、链接失效和祖先链接循环标记。文件树在显示隐藏文件时保留宿主授权的根 `.agents/skills/` 技能包内的受控文件和目录，排除链接和嵌套点路径，沿用其他项目技能及 `.ok` 的显示规则。
- P-S5-08 `app/src/components/file-tree-operations.ts`：复制普通文件后用原资产条目更新树。
- P-S5-09 `app/src/components/file-tree-icon-sprite.ts`、`app/src/components/file-tree-extension-badge.ts`：由共享图标表生成树的 sprite、扩展名类别和文件夹图形，保留 OK 的扩展名角标。受限标识使用本地锁图形。
- P-HC09-01 `app/src/components/FileTree.tsx`、`app/src/components/file-tree-icon-sprite.ts`、`app/src/components/file-tree-extension-badge.ts`：笔记树改用 `@huhu/ui` 的 `FileTreeSurface`、`fileTreeDensity`、`fileTreeIcons`、`fileTreeRowCSS` 与 `applyFileTreeFolderIcon`，与 Home CLI、SSH 和变更树共用同一行样式、密度、图标和文件夹图形（homecli-persistent-spaces hc09 A10）。本地只保留链接、Agent 与受限装饰图形。

## S3（编辑行为对等与性能 F09）补丁

- P-S3-01（宿主，非 vendor 文件）大文档源码优先打开：`host/hocuspocus-provider.ts`（`lazyRich` / `ensureRich()` / `settleNow()`）、`host/provider-pool.ts`、`rich/RichMarkdownEditor.tsx`。源码模式只装载 `Y.Text('source')`；解析 + `Y.XmlFragment` + 桥观察者延后到切换富文本时。1 MiB 文档打开：5.4 s → 约 0.45 s。
- P-S3-02 `server-bridge/server-observers.ts`：桥结算自适应推迟——上一次结算超过 12 ms 时把后续结算合并到停顿之后（150–1500 ms，最长连续推迟 3 s）；小文档仍同步，与上游一致。返回的 dispose 函数新增 `settleNow()`；所有读取 `Y.Text` 的出口（flush / 切源码 / 卸载）先结算。原因：上游这套桥跑在服务端进程，本地模式在渲染进程主线程，5000 段文档每次按键同步整篇序列化约 1 s。
- P-S3-03 `app/src/editor/extensions/chunk-wrapper-decoration.ts`、`app/src/globals.css`：不再给每个顶层块建 `Decoration.node`（5000 段 = 5000 个装饰，约 90 ms/键）；`content-visibility:auto` 改由 CSS 子选择器 `.ProseMirror > :where(:not(...))` 匹配，装饰只留给 `jsxComponent`（跳过）与选区所在块（`data-ok-selection-block`）。5000 段输入延迟 p95 ≈ 80 ms → ≈ 13 ms。
- P-S3-06 `app/src/editor/extensions/chunk-wrapper-decoration.ts`、`app/src/globals.css`：`content-visibility:auto` 只在顶层块数 ≥ 300（`OK_CV_MIN_BLOCKS`）时启用（`.ProseMirror[data-ok-cv]`，由插件 `view()` 同步属性）。原因：CV 的 80 px 估高与真实高度不同，渲染更新里发生布局偏移，主线程繁忙时鼠标拖选 / 上下行光标落到别的段落（8 块短文档，CPU 满载下拖选异常 2/8，关闭 CV 后 0/8）。短文档本来不需要 CV；大文档性能路径（P-S3-03）不变。
- P-S3-04 `core/src/frontmatter/yaml-codec.ts`、`core/src/bridge/frontmatter-region.ts`：带前导零的数字样文本（`007`）按文本读写并原样保留（上游 `yaml` core schema 读成整数 7，改别的键时被悄悄改写）；显式加引号的 `"007"` 保持引号。spec C02。
- P-S3-05（宿主）`host/explorer.tsx`：OK 对超过 512 KiB 的文档给出 `large-file` 导航目标（不进编辑器）；Huhu 把它当普通文件打开，由 `plugins/notes/src/ui/viewers/dispatch.ts` 决定上限（Markdown 笔记 16 MiB，其它文本 1 MiB）。

- P-T-01 `core/src/y-prosemirror-patch.test.ts`（测试适配）：Huhu 不安装独立 `y-prosemirror`（`@tiptap/y-tiptap` 自带同源实现，补丁登记在 pnpm-workspace.yaml）：`REPO_ROOT` 改为向上找 `pnpm-workspace.yaml`；`import.meta.resolve` 换成 `createRequire(...).resolve`（vite-node 没有它）；去掉 `y-prosemirror` 的 4 个断言与补丁文件存在性检查，只校验 `@tiptap/y-tiptap` 的两份 bundle 与补丁文件、依赖树不变量（`reachedPackages` 只要求 `y-tiptap`）；依赖树扫描改为异步、16 路有限并发读取，超时放宽到 300 秒（全量 vendor 套件并行时，同步逐包扫描会阻塞 Vitest worker 的 RPC 心跳）。
- P-D-01 依赖对齐（无源文件改动）：编辑器行为以上游 pnpm-lock.yaml 解析的版本为基线。`pnpm-workspace.yaml` 的 `overrides` 把 tiptap 全系、`@tiptap/pm`、ProseMirror 全系、`mdast-util-gfm-*`、`mdast-util-find-and-replace`、`hast-util-*`、`hastscript`、`lib0`、`linkifyjs`、`unist-util-visit-parents`、`vfile-location` 钉到上游版本（`micromark-factory-space` 钉 2.0.1 会让 `micromark-core-commonmark` 缺 `factorySpaceMinMax`，故不钉）；`katex` 从 0.16.22 升到上游的 0.16.47（旧预览已删除，无其它消费者）。发现方式：上游 `list.test.ts` 在 `mdast-util-gfm-task-list-item@2.0.1` 下把任务项序列化成 `- [ ] [ ] x`。
- P-D-02 `pdfjs-dist` 统一为 6.3.289（`plugins/notes` 的 PDF 查看器已用，带 ORCA 局部渲染补丁 `patches/pdfjs-dist@6.3.289.patch`），上游 6.2.108 仅被 app/src/editor/components/Pdf.tsx（PDF 嵌入块）使用；`tsconfig.vendor.json` typecheck 通过。`ok-align-deps.mjs` 的 KEEP 集合跳过该依赖。

## 宿主路由补完（审计回归修复）

- P-S3-07 `app/src/editor/validation-audit-client.ts`、`app/src/editor/lint-config-client.ts`、`app/src/lib/host-features.ts`（新增）：服务端 lint / audit 在 Huhu 不可用（Q2），宿主（`OkRoot`）调用 `setHostLintAvailable(features.lint)`，vendor 的 `fetchAudit` / `fetchLintConfig` 在不可用时直接返回 `null`，不再发出 `/api/audit`、`/api/lint/config` 请求再吃 404。上游默认可用，行为不变。
- 宿主侧（非 vendor 文件）`host/host-fetch.ts`：最低优先级兜底路由 `GET /api/pages` → `{pages: []}`、`GET /api/documents` → `{documents: []}`。详情栏批注页的 `OkRoot` 只带评论路由，其 `PageListProvider` 比编辑面更早请求 `/api/pages` 时曾得到 404 与 `[PageListContext] Failed to load pages`；有数据的宿主路由仍然优先。回归用例 `tests/e2e/knowledge/host-routes.spec.ts`（旧行为下失败，修复后通过）。
- P-S3-08（宿主，非 vendor 文件）`rich/RichMarkdownEditor.tsx`：编辑器 DOM 上 `keydown`（捕获）带 Ctrl/Meta 时先 `view.domObserver.flush()`，让 ProseMirror 把待处理的 DOM 选区读进 state。原因：浏览器的 `selectionchange` 是异步事件，紧贴着选区变化之后的 Mod-i / Mod-b 先到达，命令作用在旧的（折叠）选区上，只留下一个存储标记，表现为“首次按键被忽略”。探针（无等待）：未修时 24 次按键里约 12 次选区折叠且无标记，修后 23/24 生效；剩下 1 次是 Shift+Home 自身没有扩展 DOM 选区（与快捷键无关，根因未定位）。人手速度下 selectionchange 早已到达，该 flush 是 no-op。

## H03 知识库界面本地化

- `app/src/editor/registry/block-labels.ts`、`app/src/editor/registry/resolve-descriptor-placeholder.ts`、`app/src/editor/extensions/JsxComponentView.tsx`、`app/src/editor/components/PropPanel.tsx`：共用已登记的块标题、属性名称和占位消息；只翻译展示，保留 JSX 标识和属性键。
- `app/src/lib/activate-locale.ts`：允许同窗口内不指定语言的紧凑渲染继承已请求的知识库语言，防止覆盖已打开编辑器的 Lingui 目录。
- `app/src/editor/components/Accordion.tsx`、`app/src/editor/components/Tabs.tsx`、`app/src/editor/utils/validate-css-length.ts`、`app/src/editor/utils/validate-media-url.ts`：翻译内置块默认标题以及属性提示和错误。
- `app/src/editor/components/ColorPickerInput.tsx`、`app/src/editor/components/IconPickerInput.tsx`、`app/src/editor/components/componentMap.tsx`：翻译输入示例与折叠块默认标题。
- `core/src/extensions/footnote-definition.ts`、`app/src/editor/extensions/shared.ts`：由客户端注入脚注返回链接的读屏名称。
- `app/src/editor/extensions/internal-link.ts`、`app/src/editor/components/ResizeHandles.tsx`：翻译链接和预览缩放手柄的读屏名称。

- `app/src/editor/bubble-menu/InlineFormatButtons.tsx`：用 Lingui 的格式名称同时标记读屏按钮与气泡提示。
- `app/src/editor/slash-command/SlashCommandMenu.tsx`、`app/src/editor/slash-command/component-items.tsx`、`app/src/editor/slash-command/embed-starter-items.tsx`：翻译分组、内置块和预览模板名称，原英文名称保留在搜索别名中。
- `app/src/components/FileTree.tsx`：沿用文件树 Shadow DOM 的观察器，应用 Lingui 的文件操作按钮读屏名称。
- `app/src/locales/en/messages.po`、`app/src/locales/zh-Hans/messages.po`：增加对应的菜单分组、组件、文件操作选项与通知区名称。

## Issue #2 本地编辑验收补证

- `app/src/components/ui/input-group.tsx`：查找替换栏依赖的输入组，原样复制。
- `app/src/editor/components/use-app-color-mode.ts`：读取并订阅 Huhu 已解析外观，保留 OK 根类名与系统模式回退。
- `app/src/editor/components/use-app-color-mode.dom.test.tsx`：Huhu 模式覆盖与挂载后切换回归。
- `core/src/markdown/html-to-mdast.ts`：对可能超限的多字节 HTML 用 UTF-8 字节数执行上限。
- `app/src/editor/extensions/wiki-link-suggestion.ts`：同一文档的快速标题查询共用在途请求，等待返回后用各自查询词过滤。
- `app/src/editor/find-replace/FindReplaceBar.tsx`：复用 OK 查找替换栏，组合输入期间放行由输入法占用的按键。
- `app/src/editor/find-replace/FindReplaceController.tsx`：复用 OK 查找替换控制器，卸载时移除缓存编辑器中的匹配装饰。先匹配查找相关快捷键，再检查编辑面是否可见并尊重挂载在编辑器外的浮层，普通输入跳过这些 DOM 查询。

- `app/src/editor/components/Embed.tsx`、`app/src/editor/components/PreviewBlockedNotice.tsx`、`core/src/registry/built-ins.ts`：外部 Embed 按 Q3 在创建 iframe 前停止，复用预览阻止提示的呈现样式，并显示源 URL。

- `app/src/editor/bubble-menu/FileBubbleButtons.tsx`：本地下载经宿主读取笔记相对路径的附件字节，通知失败，并支持按键激活。切换选择、卸载或新的下载请求会使旧结果失效。

- `app/src/editor/components/CodePreviewEditModal.tsx`：保持 CodeMirror 的挂载 ref 稳定，输入触发渲染时不销毁正在编辑的视图。

- `app/src/editor/components/PropPanel.tsx`：布尔开关在 Markdown 省略属性时反映描述符默认值。

以下文件来自上游 `44a2e0a` 的 app 测试与夹具。为保持归档测试哈希清单原样，在此登记。接入时改用宿主闭包的测试依赖路径，并对 Huhu 本地桥结算、块装饰和应用壳差异保留对应断言。

- `app/src/components/ui/alert-dialog.dom.test.tsx`
- `app/src/components/ui/calendar.dom.test.tsx`
- `app/src/components/ui/command.dom.test.tsx`
- `app/src/components/ui/dialog.dom.test.tsx`
- `app/src/components/ui/dropdown-menu.dom.test.tsx`
- `app/src/components/ui/empty.dom.test.tsx`
- `app/src/components/ui/loading-image.dom.test.tsx`
- `app/src/components/ui/pane-card.dom.test.tsx`
- `app/src/components/ui/panel.dom.test.tsx`
- `app/src/components/ui/popover.dom.test.tsx`
- `app/src/components/ui/select.dom.test.tsx`
- `app/src/components/ui/sidebar.dom.test.tsx`
- `app/src/components/ui/spinner.dom.test.tsx`
- `app/src/components/ui/toast-outside-guard.test.ts`
- `app/src/components/ui/tooltip.dom.test.tsx`
- `app/src/editor/bubble-menu/FootnoteBubbleButton.dom.test.tsx`
- `app/src/editor/bubble-menu/ImageAlignButtons.test.ts`
- `app/src/editor/bubble-menu/LinkEditPopover.dom.test.tsx`
- `app/src/editor/bubble-menu/ViewInSourceBubbleButton.dom.test.tsx`
- `app/src/editor/bubble-menu/link-edit-popover-events.test.ts`
- `app/src/editor/clipboard/clipboard-line-structure.test.ts`
- `app/src/editor/clipboard/clipboard-sanitize.test.ts`
- `app/src/editor/clipboard/clipboard-walker-fallback-palette.dom-shape.test.ts`
- `app/src/editor/clipboard/clipboard-walker-fallback-palette.test.ts`
- `app/src/editor/clipboard/clipboard-walker.test.ts`
- `app/src/editor/clipboard/codeblock-preview-clipboard.test.ts`
- `app/src/editor/clipboard/comment-clipboard-contract.test.ts`
- `app/src/editor/clipboard/copy-image.dom.test.ts`
- `app/src/editor/clipboard/detect-source.test.ts`
- `app/src/editor/clipboard/handle-drop.test.ts`
- `app/src/editor/clipboard/handle-paste.list-placement.test.ts`
- `app/src/editor/clipboard/handle-paste.mixed-payload-placement.test.ts`
- `app/src/editor/clipboard/handle-paste.test.ts`
- `app/src/editor/clipboard/instrument.test.ts`
- `app/src/editor/clipboard/is-markdown.test.ts`
- `app/src/editor/clipboard/lone-url.test.ts`
- `app/src/editor/clipboard/non-portable-descriptors.test-helper.ts`
- `app/src/editor/clipboard/non-portable-render-source-fallback.test.ts`
- `app/src/editor/clipboard/opendepth-guard.test.ts`
- `app/src/editor/clipboard/paste-failure-toast.test.ts`
- `app/src/editor/clipboard/serialize.container-descriptor-boundary.test.ts`
- `app/src/editor/clipboard/serialize.inline-image-range.test.ts`
- `app/src/editor/clipboard/serialize.test.ts`
- `app/src/editor/clipboard/shift-tracker.test.ts`
- `app/src/editor/clipboard/source-clipboard-recovery.test.ts`
- `app/src/editor/clipboard/source-clipboard.test.ts`
- `app/src/editor/clipboard/wysiwyg-stop-rule.test.ts`
- `app/src/editor/components/Accordion.test.tsx`
- `app/src/editor/components/Callout.test.tsx`
- `app/src/editor/components/CodePreviewEditModal.dom.test.tsx`
- `app/src/editor/components/ColorPickerInput.test.ts`
- `app/src/editor/components/File.test.tsx`
- `app/src/editor/components/Image.dom.test.tsx`
- `app/src/editor/components/Math.test.tsx`
- `app/src/editor/components/Mermaid.dom.test.tsx`
- `app/src/editor/components/Mermaid.test.tsx`
- `app/src/editor/components/MirrorSource.dom.test.tsx`
- `app/src/editor/components/PreviewBlockedNotice.dom.test.tsx`
- `app/src/editor/components/PropPanel.dom.test.tsx`
- `app/src/editor/components/PropPanel.mirror.dom.test.tsx`
- `app/src/editor/components/PropPanel.test.tsx`
- `app/src/editor/components/SrcAutocomplete.dom.test.tsx`
- `app/src/editor/components/Tab.test.tsx`
- `app/src/editor/components/Tabs.dom.test.tsx`
- `app/src/editor/components/Video.dom.test.tsx` 保留原有分类、参数、标题及交互断言，在对应的外部播放器渲染后读取其控件。
- `app/src/editor/components/image-target-existence.test.ts`
- `app/src/editor/components/live-doc-pool.dom.test.tsx`
- `app/src/editor/components/mirror-source-names.test.ts`
- `app/src/editor/components/pdf-layout.test.ts`
- `app/src/editor/components/snapshot-url-pool.dom.test.ts`
- `app/src/editor/components/use-mirror-source.dom.test.tsx`
- `app/src/editor/components/use-mirror-source.test.ts`
- `app/src/editor/editor-rig.test-helper.ts`
- `app/src/editor/extensions/JsxInlineView.dom.test.tsx`
- `app/src/editor/extensions/RawMdxFallbackCMView.dom.test.tsx`
- `app/src/editor/extensions/RawMdxFallbackCMView.test.ts`
- `app/src/editor/extensions/autonomous-fragment-edit.test.ts`
- `app/src/editor/extensions/bare-html-image-decoration.test.tsx`
- `app/src/editor/extensions/bridge-id-plugin.test.ts`
- `app/src/editor/extensions/cell-insertion-gate.test.ts`
- `app/src/editor/extensions/chunk-wrapper-decoration.test.ts`
- `app/src/editor/extensions/code-block-preview-csp.test.ts`
- `app/src/editor/extensions/drag-handle.dom.test.ts`
- `app/src/editor/extensions/mark-identity-decoration.test.ts`
- `app/src/editor/extensions/mark-identity.test.ts`
- `app/src/editor/extensions/mark-interaction-bridge.test.tsx`
- `app/src/editor/extensions/nested-cm-extensions.test.ts`
- `app/src/editor/extensions/raw-mdx-fallback.test.ts`
- `app/src/editor/extensions/raw-mdx-nested-copy-version-pin.test.ts`
- `app/src/editor/extensions/selection-state-plugin.test.ts`
- `app/src/editor/extensions/shared.dom.test.tsx`
- `app/src/editor/extensions/slash-command-atomicity.dom.test.tsx`
- `app/src/editor/extensions/source-dirty-flip.dom.test.tsx`
- `app/src/editor/extensions/source-dirty-fold-atomicity.dom.test.tsx`
- `app/src/editor/extensions/source-dirty-observer.autonomous-swap.test.ts`
- `app/src/editor/extensions/source-dirty-observer.origin-guard.test.ts`
- `app/src/editor/extensions/source-dirty-observer.test-helper.ts`
- `app/src/editor/extensions/source-dirty-serialize.test.ts`
- `app/src/editor/extensions/suggestion-atomicity.dom.test.tsx`
- `app/src/editor/extensions/suggestion-floating-ui.dom.test.ts`
- `app/src/editor/extensions/suggestion-ime-triggers.dom.test.tsx`
- `app/src/editor/extensions/tab-focus-trap.test.ts`
- `app/src/editor/extensions/table-row-enter.test.ts`
- `app/src/editor/extensions/trailing-affordance.dom.test.ts`
- `app/src/editor/extensions/wiki-link-suggestion.test.ts`
- `app/src/editor/extensions/wiki-link.doc-activation.test.ts`
- `app/src/editor/extensions/wiki-link.external-open.test.ts`
- `app/src/editor/find-replace/literal-matcher.test.ts`
- `app/src/editor/find-replace/tiptap-find-replace-extension.test.ts`
- `app/src/editor/image-upload/pickInsertShape.test.ts`
- `app/src/editor/image-upload/shortestImageRef.test.ts`
- `app/src/editor/link-path-suggestions.dom.test.tsx`
- `app/src/editor/link-path-suggestions.test.ts`
- `app/src/editor/plugins/asset-context-menu.test.ts` 覆盖本地图片的临时地址、原始路径中的百分号与外部图片。
- `app/src/editor/slash-command/SlashCommandMenu.dom.test.tsx`
- `app/src/editor/source-undo-mode-flip.dom.test.ts`
- `app/src/editor/source-undo-mode-flip.test.ts`
- `app/src/editor/table-controls/table-axis-selection.test.ts`
- `app/src/editor/table-controls/useTableDragReorder.test.ts`
- `app/src/editor/undo-isolation.test.ts`
- `app/src/editor/walk-currency.test-helper.ts`
- `app/src/test-utils/lingui-mock.ts`
- `app/src/test-utils/served-binding.test-helper.ts`
- `app/src/test-utils/visual-contract.ts`
- `app/tests/lingui-macro-shim.tsx`
- `app/src/editor/components/lucide-icon-allowlist.test.ts`
- `app/src/editor/extensions/preview-iframe-csp-violation.test.ts`
- `app/src/editor/extensions/preview-iframe-theme.test.ts`
- `app/src/editor/extensions/preview-live-tokens.test.ts`
- `app/src/editor/extensions/CodeBlockView.dom.test.tsx` 按共享预览内页 URL 和隔离 CSP 校验正文，继续断言无 `srcdoc`。用编辑器视图的所属文档打开按需加载的源码弹窗，等它挂载后核对 HTML 语言。

## 编辑器宿主浮层

- `app/src/components/emoji-picker.tsx`：按编辑器语言加载离线表情名称和分类，中文数据保留英文搜索别名。依赖是现有 Frimousse 0.3.0，数据钉在其上游开发包版本 emojibase-data 16.0.2。
- Frimousse 直接取同源 JSON，桌面与浏览器验证入口由 `packages/editor/build/offline-emoji.mjs` 提供固定离线数据，中文继续保留英文搜索别名。
- `app/src/editor/components/image-target-existence.ts` 将桌面笔记索引之外的图片交给已有 Vault 媒体协议判定，避免将存在的相对路径图片标记为丢失。
- `app/src/editor/components/EmojiInsertPopover.tsx`：允许按编辑区限制事件归属，Radix 关闭时沿用选中或取消分支各自的焦点行为；真实打开表情弹层时才请求共享选择器实现，文档销毁或归属变更立即撤销，迟到模块不得选中或抢回焦点。
- `app/src/editor/components/EmojiInsertPopover.dom.test.tsx`：原样迁入上游组件测试。

### Task05 本地编辑器右键与模板导入

- `app/src/editor/plugins/asset-context-menu.ts`：识别 File 组件的本地文件目标（包括 .txt）及已带扩展名的双链。通过临时地址显示本地图片时，菜单使用已解析的资料库路径。
- `app/src/components/FileTargetMenuItems.tsx`：宿主可把模板导入显示为仅保留原文件的单项操作。 B09 允许无可信本地根的宿主省略完整路径项，原通用菜单保留。
- `app/src/components/FileTargetMenuItems.dom.test.tsx`：迁入菜单行为测试。
- `app/src/components/PropertyDisclosure.dom.test.tsx`：迁入属性折叠测试。

### Task05 固定上游 DOM 测试核对

- `app/src/comments/comment-chips.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/comments/property-anchor-click.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/comments/property-row-rect.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/comments/reveal-comment.dom.test.ts`：原样迁入固定上游 DOM 用例。
- `app/src/components/AddPropertyNameField.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/components/CopyButton.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/components/FileTreeFilteredToZeroNotice.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/components/PropertyInlineLinks.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/components/PropertyWidgets.dom.test.tsx`：验证 YAML 标签显示为普通文本标签，属性输入沿用原编辑路径。
- `app/src/components/TrashFailureModal.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/components/UserText.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/components/editor/SelectionAnnouncer.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/components/file-tree-extension-badge.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/components/file-tree-rename-chip.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/components/properties-collapsed-store.dom.test.tsx`：为 Node/jsdom 测试注入隔离 Storage，保留持久化断言。
- `app/src/components/use-file-tree-listing.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/editor/EditorContent.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/editor/SourceEditor.dom.test.tsx`：移除 OK 专属 Ask AI 与 Problems 组，保留源码行为。
- `app/src/editor/anchor-target.dom.test.ts`：原样迁入固定上游 DOM 用例。
- `app/src/editor/document-scrollports.dom.test.ts`：原样迁入固定上游 DOM 用例。
- `app/src/editor/extensions/ImageInlineZoomView.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/editor/extensions/ImageReferenceView.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/editor/extensions/InternalLinkPropPanel.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/editor/extensions/WikiLinkEmbedImageView.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/editor/extensions/WikiLinkPropPanel.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/editor/interaction-layer.dom.test.ts`：原样迁入固定上游 DOM 用例。
- `app/src/editor/link-preview/InternalDocPreviewCard.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/editor/link-preview/use-internal-doc-preview.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/editor/selection/place-caret.dom.test.ts`：原样迁入固定上游 DOM 用例。
- `app/src/editor/slash-command/apply-item.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/editor/utils/editor-visible-region.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/editor/wiki-link-suggestion/WikiLinkSuggestionMenu.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/lib/editor-toolbar-overlap.dom.test.ts`：原样迁入固定上游 DOM 用例。
- `app/src/lib/ime-composition.dom.test.tsx`：原样迁入固定上游 DOM 用例。
- `app/src/lib/overlay-layers.dom.test.tsx`：原样迁入固定上游 DOM 用例。

## F09 实时预览输入快路径

重放以 `vendor-replay.json` 和 `vendor-replay.patch.gz` 为准。下面各项按登记的文件应用补丁，本地新增文件由补丁直接创建。

- P-F09-01 `app/src/editor/extensions/top-level-paragraph-insert.ts`：新增共享事务守卫，只接受一个闭合切片中的无标记文本插入，且位置在顶层段落内。历史和远端同步事务沿用完整计算。
- P-F09-02 `app/src/editor/extensions/bare-html-image-decoration.tsx`：旧装饰为空时，检查插入所在段落的 HTML 和插入点的字面文本上下文。其余文档变更沿用原图片扫描和渲染。
- P-F09-03 `app/src/editor/extensions/bridge-id-plugin.ts`：旧位置索引为空且事务无法新增 JSX 时保留已有插件状态，省去遍历 Yjs 映射与正文。
- P-F09-04 `app/src/editor/extensions/mark-identity.ts`：旧标记 ID 表为空且仅插入无标记文本时保留插件状态，沿用原有注册与注销回调。
- P-F09-05 `app/src/editor/extensions/code-block-lowlight-plugin.ts`：在普通段落插字且选区未涉及高亮块时映射已有装饰，保留可能改变高亮的事务的完整检查。
- P-F09-06 `app/src/editor/extensions/heading-anchors.ts`：将标题装饰存入插件状态，普通顶层段落插字只映射位置，可能改变标题或结构时重新分配 slug。
- P-F09-07 `app/src/editor/TiptapEditor.tsx`：本地扩展 Tiptap Placeholder，只有严格处于非空顶层文本块内部的单光标能直接返回空装饰。其他情况调用上游插件。 大纲导航同步事件来自纯协议，不静态载入大纲面板。
- P-F09-08 `app/src/editor/caret-label-layer.ts`：首次注册协作光标标签前跳过编辑 DOM 的扫描，标签层仍在原时机创建和放置。
- P-F09-09 `app/src/editor/extensions/paragraph-fast-path.test.ts`：新增装饰和 ID 等价性测试，覆盖输入守卫、占位提示及协作标签回退。

## H02 样式作用域

- P-H02-01 `app/src/editor/bubble-menu/BubbleMenuBar.tsx`、`app/src/editor/link-path-suggestions.tsx`、`app/src/editor/extensions/suggestion-floating-ui.ts`、`app/src/editor/extensions/markdown-lint-decorations.ts`、`app/src/editor/extensions/list-item-drag.ts`、`app/src/editor/components/Image.tsx`、`app/src/editor/extensions/ImageInlineZoomView.tsx`、`app/src/editor/extensions/ImageReferenceView.tsx`：气泡菜单、路径建议、编辑器候选、检查提示、拖拽预览和图片缩放对话框在原本的位置标记 `.ok-root`。这些浮层由组件或第三方包直接挂到 body，需要自己的作用域以使用 OK 工具类与变量。
- U1 `app/src/editor/link-path-suggestions.tsx`、`app/src/editor/extensions/suggestion-floating-ui.ts`：路径建议和编辑器候选沿用各自 `.ok-root`，由触发项定位宿主浮层容器。在原生 Dialog 中使用同一容器作为碰撞边界。

- P-H02-02 `app/src/globals.css` 与 P-H02-01 的八个浮层文件：深色变体和图片遮罩接受宿主 `data-mode="dark"`，保留独立预览的 `.dark`；图片缩放库样式由宿主 CSS 生成器按 OK 作用域导入。浮层追加 `editor-ok-portal` 标记，供宿主映射其 UI 字体，拖拽预览继续沿用正文计算样式。

- P-H02-03 `app/src/lib/ok-portal.ts`、`app/src/editor/bubble-menu/BubbleMenuBar.tsx`：共享 Radix 浮层容器标记为宿主浮层，气泡使用专用类映射宿主的浮层圆角与阴影。快捷键标签的字体映射在宿主 token-map 中通过既有部件标识应用。

## WP5 编辑器核心

OP-D04 将 OK 请求改用模块内入口。B05 共用文档撤销管理器，并为斜杠执行单独划定撤销边界。OP-D18 在紧凑编辑器过滤文档级命令与批注。Q3 复用 OK 的限时限量抓取及 HTML 元数据提取。

- `app/src/components/ActivityModeContent.tsx`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/components/GraphPanel.tsx`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/components/GraphView.tsx`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/components/LinksPanel.tsx`：通过 OK 的局部请求入口访问宿主路由；链接定位只读取纯检查导航协议，不依赖问题面板实现。
- `app/src/components/OutlinePanel.tsx`：通过 OK 的局部请求入口访问宿主路由，保留原事件命名导出，实际面板与事件协议分开。
- `app/src/components/PageListContext.tsx`：通过 OK 的局部请求入口访问宿主路由。页面列表快照在首次读取时分别生成 Wiki 全路径与文件名索引，供 React 与编辑器使用。
- `app/src/components/TimelinePanel.tsx`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/components/file-tree-listing-transport.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/editor/SourceEditor.tsx`：源码与富文本使用相同的文档撤销管理器。 完整源码编辑器的真实资源入口独立引入查找面板样式，保留原搜索、焦点与撤销生命周期；大纲/检查定位同步协议不装入两个面板。
- `app/src/editor/image-upload/index.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/editor/image-upload/upload-file.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/editor/link-preview/external-link-preview.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/editor/link-preview/internal-doc-preview.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/editor/slash-command/apply-item.ts`：在命令事务前后结束当前撤销分组。
- `app/src/hooks/use-conflicts.tsx`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/hooks/use-folder-config.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/hooks/use-git-sync-status.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/lib/agent-connections.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/lib/api-config.ts`：通过 OK 的局部请求入口访问宿主路由，接收当前根绑定的请求函数。
- `app/src/lib/use-collab-url.ts`：使用当前根的请求函数，本地引用模式跳过协作发现。
- `app/src/editor/components/ExcalidrawEmbed.tsx`：接受桌面工作台中同宿主的画板地址。
- `app/src/editor/components/live-doc-pool.ts`：有本地宿主时通过 Vault 读取快照，订阅失效并取消旧请求。
- `app/src/editor/components/use-mirror-source.ts`：复用镜像解析处理本地 Markdown 快照，保留固定上游协作路径。
- `app/src/editor/components/Pdf.tsx`：本地 PDF 从 Vault 读取，按失效通知重载，撤销请求并销毁旧任务。
- `app/src/lib/copy-image.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/lib/create-page-request.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/lib/create-page.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/lib/documents-fetch.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/lib/folder-config-api.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/lib/handoff/cowork-skill-install.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/lib/handoff/dispatch.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/lib/handoff/skill-installer.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/lib/saved-themes-client.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/lib/skills-api.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/lib/use-activity-panel.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/lib/use-workspace.ts`：通过 OK 的局部请求入口访问宿主路由。
- `app/src/editor/document-history.ts`：源码与富文本使用相同的文档撤销管理器。
- `app/src/lib/ok-fetch.ts`：通过 OK 的局部请求入口访问宿主路由。
- `server-bridge/link-preview/guarded-fetch.ts`：复用固定 OK 版本的主进程外链预览模块。
- `server-bridge/link-preview/html-metadata.ts`：复用固定 OK 版本的主进程外链预览模块。
- `server-bridge/link-preview/ip-classifier.ts`：复用固定 OK 版本的主进程外链预览模块。
- P-WP6-01 `scripts/ok-css-build.mjs` 从 `app/src/globals.css` 生成宿主样式。输出去除上游颜色主题表的导入及文件树默认蓝色规则，加入局部控件重置。宿主比较使用自己的时间线和版本冲突视图，生成时核对完整规则段摘要，排除未接入的上游 RenderedDiffView 和 Pierre 规则。保留运行时由 `@visimer/dom` 加上的 `.mw-canvas`、PDF 和批注选择样式。构建插件将 base/components 分别移入 `vendor.ok-base` / `vendor.ok-components`。
  - 同样按段核对摘要，排除上游工作头像、窗口标题栏及外层透明背景、整页封面横幅的规则。保留协作光标、深色文件树变量、文件列表和弹层。图标和封面由属性行的 `PageHeaderWidgets` 展示，继续扫描其工具类。

- P-WP6-02 `app/src/editor/link-preview/internal-doc-preview.ts`：随 OK 根切换 Vault 清空内容及反链缓存，迟到的旧 Vault 请求不填入新缓存。宿主复用本地笔记读取及反链路由。

- `app/src/editor/extensions/slash-command.ts`：组合输入期间将确认键交回输入法。

- `server-bridge/observer-origin.ts`：与撤销管理器共享桥投影事务身份。
- `server-bridge/server-observers.ts`：从独立模块导入原桥投影来源。

## task02 H04

- `app/src/components/page-header-utils.ts`：图标和封面改用 Huhu 已有受保护的 Vault 媒体 URL，逐段编码。两处消费者此前使用当前宿主未提供的 `/api/asset`。
- `app/src/components/page-header-media.test.ts`：检查图标、封面 URL 编码及无效 Vault 路径。

## task02 G04

以下 29 个上游测试保留固定 Git blob，接入独立 vendor Vitest。

- `app/src/components/file-tree-merge.test.ts`
- `app/src/components/file-tree-path-helpers.test.ts`
- `app/src/components/file-tree-rename-validation.test.ts`
- `app/src/components/file-tree-reveal.test.ts`
- `app/src/components/file-tree-selection.test.ts`
- `app/src/components/file-tree-shared.test.ts`
- `app/src/components/graph-colors.test.ts`
- `app/src/components/graph-label-layout.test.ts`
- `app/src/components/graph-label-utils.test.ts`
- `app/src/components/graph-skill-filter.test.ts`
- `app/src/components/graph-view-utils.test.ts`
- `app/src/components/link-target-intent.test.ts`
- `app/src/components/property-inline-link-tokens.test.ts`
- `app/src/components/sidebar-drag-payload.test.ts`
- `app/src/components/target-navigation-intent.test.ts`
- `app/src/editor/active-editor.test.ts`
- `app/src/editor/extensions/block-mover.test.ts`
- `app/src/editor/extensions/code-block-meta.test.ts`
- `app/src/editor/extensions/jsx-node-target.test.ts`
- `app/src/editor/extensions/wiki-link-helpers.test.ts`
- `app/src/editor/link-preview/doc-excerpt.test.ts`
- `app/src/editor/selection/entry-label.test.ts`
- `app/src/editor/selection-stats.test.ts`
- `app/src/editor/source-heading-lines.test.ts`
- `app/src/editor/source-line-direction.test.ts`
- `app/src/editor/utils/editor-strings.test.ts`
- `app/src/editor/utils/severity.test.ts`
- `app/src/editor/utils/validate-css-length.test.ts`
- `app/src/editor/utils/validate-media-url.test.ts`

## task01 G04 闭包测试复核

- `app/src/components/ActivityPanelBurstRow.test.tsx`：固定上游测试原样迁入。
- `app/src/components/ActivityPanelFileRow.test.tsx`：固定上游测试原样迁入。
- `app/src/components/GraphLegend.test.tsx`：固定上游测试原样迁入。
- `app/src/components/NewItemDialog.test.ts`：固定上游测试原样迁入。
- `app/src/components/OutlinePanel.query-semantics.test.ts`：固定上游测试原样迁入。
- `app/src/components/PageListContext.test.ts`：固定上游测试原样迁入。
- `app/src/components/PropertyPanel.test.tsx` 检查日期组件的输入值与 YAML 的 ISO 日期相同。
- `app/src/components/PropertyWidgets.test.ts` 补充中文、紧凑数字、斜杠格式和无效日期。
- `app/src/components/TimelinePanel.test.ts`：固定上游测试原样迁入。
- `app/src/components/TrashFailureModal.test.ts`：固定上游测试原样迁入。
- `app/src/components/composer-draft-store.test.ts`：固定上游测试原样迁入。
- `app/src/components/editor/SelectionAnnouncer.test.ts`：固定上游测试原样迁入。
- `app/src/components/extension-picker-utils.test.ts`：固定上游测试原样迁入。
- `app/src/components/file-entry-icon.test.tsx`：固定上游测试原样迁入。
- `app/src/components/file-tree-adapter.test.ts`：补无扩展名文件和同名目录同时占位时选择下一个候选目录名。
- `app/src/components/file-tree-density.test.ts`：固定上游测试原样迁入。
- `app/src/components/file-tree-listing-transport.test.ts`：固定上游测试原样迁入。
- `app/src/components/file-tree-operations.test.ts`：固定上游测试原样迁入。
- `app/src/components/graph-theme.test.ts`：固定上游测试原样迁入。
- `app/src/components/ok-blob-logic.test.ts`：固定上游测试原样迁入。
- `app/src/components/prewarm-correlation.test.ts`：固定上游测试原样迁入。
- `app/src/components/problems-sweep.test.ts`：固定上游测试原样迁入。
- `app/src/components/properties-collapsed-store.test.ts`：固定上游测试原样迁入。
- `app/src/components/reusable-session-store.test.ts`：固定上游测试原样迁入。
- `app/src/components/scroll-restore.test.ts`：固定上游测试原样迁入。
- `app/src/components/settings/okignore-doc.test.ts`：固定上游测试原样迁入。
- `app/src/components/sidebar-hover-prewarm.test.ts`：固定上游测试原样迁入。
- `app/src/components/skills-dock-expanded-store.test.ts`：固定上游测试原样迁入。
- `app/src/editor/agent-follow-scroll.test.ts`：固定上游测试原样迁入。
- `app/src/editor/apply-lint-fix.test.ts`：固定上游测试原样迁入。
- `app/src/editor/asset-dispatch/dispatcher.test.ts`：固定上游测试原样迁入。
- `app/src/editor/asset-dispatch/registry.test.ts`：固定上游测试原样迁入。
- `app/src/editor/awareness-heartbeat.test.ts`：固定上游测试原样迁入。
- `app/src/editor/binding-staleness-guard.test.ts`：固定上游测试原样迁入。
- `app/src/editor/client-removal-reconciliation.test.ts`：固定上游测试原样迁入。
- `app/src/editor/composer-mention/composer-mention.test.ts`：固定上游测试原样迁入。
- `app/src/editor/composer-mention/composer-slash-command.test.ts`：固定上游测试原样迁入。
- `app/src/editor/edit-with-ai-selection.test.ts`：固定上游测试原样迁入。
- `app/src/editor/editor-panes.test.ts`：固定上游测试原样迁入。
- `app/src/editor/editor-tabs.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/ImageReferenceView.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/InternalLinkPropPanel.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/code-block-languages.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/code-block.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/frozen-table-headers.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/jsx-render-contract.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/link-edit-autoopen.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/link-resolution-decoration.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/list-item-drag.bubble.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/list-item-drag.collab.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/list-item-drag.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/skill-path-links.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/table-insert-commands.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/wiki-link-embed.test.ts`：固定上游测试原样迁入。
- `app/src/editor/extensions/wiki-link.resolution-cache.test.ts`：固定上游测试原样迁入。
- `app/src/editor/full-page-cm-views.test.ts`：固定上游测试原样迁入。
- `app/src/editor/image-upload/upload-failure.test.ts`：固定上游测试原样迁入。
- `app/src/editor/image-upload/upload-file.test.ts`：固定上游测试原样迁入。
- `app/src/editor/interaction-layer-host.test.ts`：固定上游测试原样迁入。
- `app/src/editor/interaction-layer.test.ts`：固定上游测试原样迁入。
- `app/src/editor/landing-controller.test.ts`：固定上游测试原样迁入。
- `app/src/editor/link-preview/external-link-preview.test.ts`：固定上游测试原样迁入。
- `app/src/editor/link-preview/internal-doc-preview.test.ts` 保留上游标签、摘要和缓存用例，等待按需读取的标签，并覆盖资料库切换。
- `app/src/editor/mode-switch-landing.test.ts`：固定上游测试原样迁入。
- `app/src/editor/mount-id-registry.test.ts`：固定上游测试原样迁入。
- `app/src/editor/observers.test.ts`：固定上游测试原样迁入。
- `app/src/editor/plugins/agent-insert-flash.test.ts`：固定上游测试原样迁入。
- `app/src/editor/plugins/landing-flash-shared.test.ts`：固定上游测试原样迁入。
- `app/src/editor/plugins/landing-flash-source.test.ts`：固定上游测试原样迁入。
- `app/src/editor/plugins/landing-flash-wysiwyg.test.ts`：固定上游测试原样迁入。
- `app/src/editor/plugins/wiki-link-source.destination.test.ts`：固定上游测试原样迁入。
- `app/src/editor/plugins/wiki-link-source.test.ts`：固定上游测试原样迁入。
- `app/src/editor/preview-tab-promotion.test.ts`：固定上游测试原样迁入。
- `app/src/editor/registry/file-icons.test.ts`：固定上游测试原样迁入。
- `app/src/editor/registry/lucide-svg.test.ts`：固定上游测试原样迁入。
- `app/src/editor/safe-navigation-url.test.ts`：固定上游测试原样迁入。
- `app/src/editor/scroll-restore-coordination.test.ts`：固定上游测试原样迁入。
- `app/src/editor/selection-context.test.ts`：固定上游测试原样迁入。
- `app/src/editor/skill-path-links-source.test.ts`：固定上游测试原样迁入。
- `app/src/editor/slash-command/items.test.ts`：固定上游测试原样迁入。
- `app/src/editor/slash-command/mirror-source-name.test.ts`：固定上游测试原样迁入。
- `app/src/editor/slash-command/skill-reference-items.test.ts`：固定上游测试原样迁入。
- `app/src/editor/source-editor-navigation.test.ts`：固定上游测试原样迁入。
- `app/src/editor/source-lint/local-target-diagnostics.test.ts`：固定上游测试原样迁入。
- `app/src/editor/source-lint/local-target-diagnostics.test.tsx`：固定上游测试原样迁入。
- `app/src/editor/source-lint/markdown-lint-source.test.ts`：固定上游测试原样迁入。
- `app/src/editor/source-polish/broken-ref-field.test.ts`：固定上游测试原样迁入。
- `app/src/editor/source-polish/view-plugin.test.ts`：固定上游测试原样迁入。
- `app/src/editor/sync-promise.test.ts`：固定上游测试原样迁入。
- `app/src/editor/typing-burst-detector.test.ts`：固定上游测试原样迁入。
- `app/src/editor/use-editor-mode.test.ts`：固定上游测试原样迁入。
- `app/src/editor/useFrontmatterDiagnostics.test.ts`：固定上游测试原样迁入。
- `app/src/editor/utils/animate-align-change.test.ts`：固定上游测试原样迁入。
- `app/src/editor/utils/sanitize-url.test.ts`：固定上游测试原样迁入。
- `app/src/hooks/use-is-embedded.test.ts`：固定上游测试原样迁入。
- `app/src/hooks/use-theme-bridge.test.ts`：固定上游测试原样迁入。
- `app/src/lib/agent-presence.test.ts`：固定上游测试原样迁入。
- `app/src/lib/api-config.test.ts`：固定上游测试原样迁入。
- `app/src/lib/bounded-park.test.ts`：固定上游测试原样迁入。
- `app/src/lib/branch-recycle-notice.test.ts`：固定上游测试原样迁入。
- `app/src/lib/cc1.test.ts`：固定上游测试原样迁入。
- `app/src/lib/channel-cli-copy.test.ts`：固定上游测试原样迁入。
- `app/src/lib/client-version.test.ts`：固定上游测试原样迁入。
- `app/src/lib/create-page-request.test.ts`：固定上游测试原样迁入。
- `app/src/lib/create-page.test.ts`：固定上游测试原样迁入。
- `app/src/lib/doc-paths.test.ts`：固定上游测试原样迁入。
- `app/src/lib/document-stats.test.ts`：固定上游测试原样迁入。
- `app/src/lib/documents-events.test.ts`：固定上游测试原样迁入。
- `app/src/lib/documents-fetch.test.ts`：固定上游测试原样迁入。
- `app/src/lib/excalidraw-scene.test.ts`：固定上游测试原样迁入。
- `app/src/lib/external-link.test.ts`：固定上游测试原样迁入。
- `app/src/lib/file-tree-menu-action-events.test.ts`：固定上游测试原样迁入。
- `app/src/lib/frontmatter-enum-constraints.test.ts`：固定上游测试原样迁入。
- `app/src/lib/frontmatter-schema-fields.okf.test.ts`：固定上游测试原样迁入。
- `app/src/lib/frontmatter-schema-fields.test.ts`：固定上游测试原样迁入。
- `app/src/lib/install-document-teardown-observer.test.ts`：固定上游测试原样迁入。
- `app/src/lib/known-skill-dirs.test.ts`：固定上游测试原样迁入。
- `app/src/lib/lru-string-cache.test.ts`：固定上游测试原样迁入。
- `app/src/lib/managed-artifact-doc-name.test.ts`：固定上游测试原样迁入。
- `app/src/lib/pane-visibility-store.test.ts`：固定上游测试原样迁入。
- `app/src/lib/parse-api-error.test.ts`：固定上游测试原样迁入。
- `app/src/lib/perf/circular-buffer.test.ts`：固定上游测试原样迁入。
- `app/src/lib/perf/cold-mount-instrumentation.test.ts`：固定上游测试原样迁入。
- `app/src/lib/perf/collector.test.ts`：固定上游测试原样迁入。
- `app/src/lib/perf/env-override.test.ts`：固定上游测试原样迁入。
- `app/src/lib/perf/hdr-histogram.test.ts`：固定上游测试原样迁入。
- `app/src/lib/perf/mark.test.ts`：固定上游测试原样迁入。
- `app/src/lib/perf/profiler-boundary.test.tsx`：固定上游测试原样迁入。
- `app/src/lib/perf/scheduler-polyfill-shim.test.ts`：固定上游测试原样迁入。
- `app/src/lib/perf/startup-marks.test.ts`：固定上游测试原样迁入。
- `app/src/lib/perf/web-vitals.test.ts`：固定上游测试原样迁入。
- `app/src/lib/project-fix-sweep-store.test.ts`：固定上游测试原样迁入。
- `app/src/lib/refresh-scheduler.test.ts`：固定上游测试原样迁入。
- `app/src/lib/relaunch-store.test.ts`：固定上游测试原样迁入。
- `app/src/lib/restart-collab-server.test.ts`：固定上游测试原样迁入。
- `app/src/lib/retrying-loader.test.ts`：固定上游测试原样迁入。
- `app/src/lib/reveal-editor.test.ts`：固定上游测试原样迁入。
- `app/src/lib/self-scheduling-poll.test.ts`：固定上游测试原样迁入。
- `app/src/lib/server-instance-store.test.ts`：固定上游测试原样迁入。
- `app/src/lib/server-version-store.test.ts`：固定上游测试原样迁入。
- `app/src/lib/show-all-stream.test.ts`：固定上游测试原样迁入。
- `app/src/lib/sidebar-partition.test.ts`：固定上游测试原样迁入。
- `app/src/lib/sidebar-pin-store.test.ts`：固定上游测试原样迁入。
- `app/src/lib/tab-session-restore-suppression.test.ts`：固定上游测试原样迁入。
- `app/src/lib/tool-list-format.test.ts`：固定上游测试原样迁入。
- `app/src/lib/use-activity-panel.test.ts`：固定上游测试原样迁入。
- `app/src/lib/use-collab-url.test.ts`：固定上游测试原样迁入。
- `app/src/lib/use-settings-route.test.ts`：固定上游测试原样迁入。
- `app/src/lib/use-workspace.test.ts`：固定上游测试原样迁入。
- `app/src/lib/validation-store.test.ts`：固定上游测试原样迁入。
- `app/src/lib/workspace-hash-writes.test.ts`：固定上游测试原样迁入。
- `app/src/lib/workspace-paths.test.ts`：固定上游测试原样迁入。

## C01–C03 / OP-D17 属性视图与 YAML

- `core/src/frontmatter/yaml-codec.ts`、`core/src/bridge/frontmatter-region.ts`：委托 Vault 的浏览器可用 YAML codec。保留 OK 的字段校验、重复键策略与删除语义，标量改值保留邻接源码。
- `core/src/extensions/frontmatter.ts`、`core/src/bridge/bind-frontmatter-doc.ts`：复用可识别 BOM 的围栏识别，从原围栏继承换行符，属性表单写入留住文档开头的 BOM。
- `app/src/components/ReadonlyPropertyPanel.tsx`：阅读属性接受宿主标题、受管键与提示，受管复杂值按文本展示。
- `app/src/components/PropertyDisplayRow.tsx`：迁入固定上游的阅读属性行组件。

## U03 YAML 标签、顶部属性与属性撤销

- `app/src/components/PropertyPanel.tsx`：按存在的 YAML 键渲染，包括宿主指定的只读属性。新增按钮接受宿主标签，无属性时显示独立的新增按钮。
- `app/src/components/PropertyPanel.test.tsx`：覆盖没有 tags 行、显式数组和标量标签、默认新增按钮名称及工作台空态。
- `app/src/components/PropertyWidgets.tsx`：属性列表的标签以文本块展示，复用只读复杂值的简要表示。文本属性按内容和宽度伸缩，输入法组合期间不提交。
- `core/src/frontmatter/tags.ts`：从 YAML 的标量或列表读取字符串标签。
- `app/src/editor/extensions/shared.ts`、`app/src/editor/extensions/suggestion-atomicity.dom.test.tsx`、`app/src/editor/slash-command/component-items.tsx`、`app/src/globals.css`：删除正文标签的编辑插件注册、建议触发、命令和样式。
- `core/src/comments/leaf-text.ts`、`core/src/extensions/shared.ts`、`core/src/extensions/marked-inline-leaf-schema.test.ts`、`core/src/schema-snapshot.json`：正文结构和批注文本投影移除旧标签节点。
- `core/src/markdown/index.ts`、`core/src/markdown/mdast-augmentation.ts`、`core/src/markdown/mdast-to-hast-handlers.ts`、`core/src/markdown/merged-walker.ts`、`core/src/markdown/pipeline.ts`、`core/src/markdown/unknown-mdast-guard.ts`：正文 Markdown 的解析、渲染与序列化按普通文本处理井号。
- `app/src/editor/components/TagView.tsx`、`app/src/editor/extensions/tag-view.ts`、`app/src/editor/extensions/tag-click-plugin.ts`、`app/src/editor/extensions/tag-suggestion.ts`、`app/src/editor/tag-suggestion/TagSuggestionMenu.tsx`、`core/src/extensions/tag.ts`、`core/src/markdown/tag-promotion.ts`、`core/src/markdown/tag-to-markdown.ts`：删除旧标签节点、点击、候选和正文往返转换。
- `core/src/bridge/form-write-origin.ts`、`core/src/bridge/index.ts`、`core/src/bridge/bind-frontmatter-doc.ts`、`app/src/editor/document-history.ts`、`app/src/editor/source-undo-mode-flip.test.ts`：属性表单事务标记加入共享文档撤销管理器，属性修改与正文可各自回退。

## H06 编辑资源释放

- P-H06-01 `app/src/editor/awareness-heartbeat.ts`：当前 awareness 解绑时停止 ticker，避免最后一个编辑器离开后 Worker 仍运行；下一次挂载按现有入口重启。

## D02 评论 Markdown 与引用

- `app/src/comments/ThreadCard.tsx`：在正文与回复共用只读 Markdown 渲染。回复框支持 Shift+Enter 换行，保留 Enter 提交。
- `app/src/comments/CommentMarkdown.tsx`：复用 OK 的 Markdown 解析依赖，按允许的元素生成 React 节点，禁止 HTML 与自动图片，链接交由现有外链策略。宿主回调限定在评论渲染范围。
- `app/src/comments/CommentMarkdown.dom.test.tsx`：验证语义节点、浏览器外链入口及内容安全边界。

## H04 批注读取及剪贴板回退

- `app/src/comments/CommentsPanel.tsx`：单篇批注读取失败时保留已加载的线程，显示错误和重试入口。未成功读取时隐藏空列表文案。
- `app/src/comments/CommentListPanel.tsx`：列表正文可显示读取状态，与已有线程同时呈现。
- `app/src/editor/clipboard/copy-image.ts`：浏览器剪贴板回退失败时经已有通知组件显示错误。
- `app/src/locales/en/messages.po`、`app/src/locales/zh-Hans/messages.po`：补齐批注读取、重试和图片复制失败文案。

## B01 复刻矩阵补证

- `app/src/components/FileTree.tsx`：Huhu 的工具栏、选择和键盘删除请求交给宿主的系统删除入口。独立编辑器保留原对话框。
- `app/src/components/AddPropertyRow.add-property-focus.dom.test.tsx`：固定上游 `44a2e0a` 测试原样迁入。
- `app/src/components/FrontmatterRow.enum.dom.test.tsx`：固定上游 `44a2e0a` 测试原样迁入。
- `app/src/components/PropertyDisplayRow.dom.test.tsx`：固定上游 `44a2e0a` 测试原样迁入。
- `app/src/components/ReadonlyPropertyPanel.dom.test.tsx`：固定上游 `44a2e0a` 测试原样迁入。
- `app/src/components/file-tree-problem-indicators.dom.test.tsx`：固定上游 `44a2e0a` 测试原样迁入。
- `app/src/components/file-tree-refresh.dom.test.tsx`：基于固定上游 `44a2e0a`，增加 B10 选中附件的回车重开与输入隔离用例。覆盖真实有焦点树行、重复按键不重复打开、修饰键、输入法、多选及非该行输入。另测新建目录仅挂临时行且卸载不写入、删除命令只交给当前宿主。
- `app/src/editor/components/ExcalidrawEmbed.dom.test.tsx`：固定上游 `44a2e0a` 测试原样迁入。
- `app/src/editor/editor-cache-visible-scroll-container.test.ts`：固定上游 `44a2e0a` 测试原样迁入。
- `app/src/editor/extensions/JsxComponentView.mirror.dom.test.tsx`：固定上游 `44a2e0a` 测试原样迁入。
- `app/src/editor/link-preview/ExternalLinkPreviewCard.dom.test.tsx`：固定上游 `44a2e0a` 测试原样迁入。
- `app/src/editor/observer-sync.test.ts`：固定上游 `44a2e0a` 测试原样迁入。
- `app/src/editor/slash-command/auto-open-flag.test.ts`：固定上游 `44a2e0a` 测试原样迁入。
- `app/src/editor/slash-command/focus-inserted-component.test.ts`：固定上游 `44a2e0a` 测试原样迁入。
- `app/src/editor/slash-command/mirror-source-insert.dom.test.tsx`：固定上游 `44a2e0a` 测试原样迁入。

## Issue #2 收尾：D04、H04 与 OP-D04

- `app/src/comments/anchor-search.ts`、`app/src/comments/anchor-decorations.tsx`、`app/src/comments/anchor-search.test.ts`：删除原段时验证幸存同文的上下文来源，在缓冲和持久化结果中均避免误高亮。
- `app/src/comments/store.ts`、`app/src/comments/comments-client.ts`、`app/src/comments/CommentsPanel.tsx`、`app/src/comments/CommentListPanel.tsx`：按 Vault 共享请求代次、加载状态和线程快照，组件使用自己的宿主请求。
- `app/src/comments/CommentSelectionAffordance.tsx`、`app/src/comments/CommentSendFooter.tsx`、`app/src/comments/PropertyCommentButton.tsx`、`app/src/comments/ThreadCard.tsx`、`app/src/comments/comment-chips.tsx`、`app/src/comments/property-anchor-click.ts`、`app/src/comments/property-anchor-click.dom.test.tsx`、`app/src/comments/use-send-queue.ts`：把批注读取和写入绑定到打开该操作的上下文。
- `app/src/lib/ok-fetch.ts`、`app/src/lib/documents-fetch.ts`、`app/src/components/PageListContext.tsx`：路由由 React 根传入，按请求函数合并读取，旧根的回执独立结算。
- `app/src/components/FileTree.tsx`、`app/src/components/file-tree-listing-transport.ts`、`app/src/components/use-file-tree-listing.ts`、`app/src/components/NewItemDialog.tsx`、`app/src/hooks/use-folder-config.ts`、`app/src/lib/folder-config-api.ts`、`app/src/lib/create-page-request.ts`、`app/src/lib/use-workspace.ts`：树列举、写操作和对话框使用各自根传入的请求。
- `app/src/editor/TiptapEditor.tsx`、`app/src/editor/extensions/wiki-link-suggestion.ts`、`app/src/editor/image-upload/index.ts`、`app/src/editor/components/PropPanel.tsx`、`app/src/components/OutlinePanel.tsx`、`app/src/components/LinksPanel.tsx`：编辑器建议、上传及详情查询使用当前编辑器和根的宿主请求。
- `app/src/editor/extensions/InternalLinkPropPanel.tsx`、`app/src/editor/extensions/WikiLinkPropPanel.tsx`、`app/src/lib/create-page.ts`、`app/src/editor/link-preview/external-link-preview.ts`、`app/src/editor/link-preview/internal-doc-preview.ts`、`app/src/editor/link-preview/use-external-link-preview.ts`、`app/src/editor/link-preview/use-internal-doc-preview.ts`：创建链接目标及读取预览时保留原请求的作用域，预览按请求函数缓存。

## 2026-11-22 组合验收：G07 同文档导航

- `app/src/editor/extensions/wiki-link.ts`：文档链接同窗口导航沿用资产分支的 `Location.hash`，在宿主带 `<base>` 时保留当前 pathname 和 query，避免片段链接解析到根页面并重载。来源仍为 R-46 / Open Knowledge `44a2e0a6acce5952da0764746e3693fded5025b4` / GPL-3.0-or-later；G07 回归检查真实点击、目标文档、HashChangeEvent 和页面 timeOrigin。

## 2026-11-23 B01 快照资源生命周期

- `app/src/editor/components/ExcalidrawEmbed.tsx`：画板暂不可达或清空时清除快照状态。原内容恢复时复用已解析场景并重新生成快照。
- `app/src/editor/EditorContent.tsx`、`app/src/editor/components/snapshot-url-pool.ts`：待挂载的 Blob URL 在已连接或由 TipTap 停放的画板中保留。文档和停放树中的图片移除或更换源时，最后一个消费者离场即释放旧 URL。停放树随 EditorContent 重接、换绑或 TipTap 视图销毁结束观察。
- `app/src/editor/EditorContent.dom.test.tsx`、`app/src/editor/components/ExcalidrawEmbed.dom.test.tsx`、`app/src/editor/components/snapshot-url-pool.dom.test.ts`：覆盖 TipTap Activity 重接、换绑和关闭、停放树换源和移除、同内容恢复、池满后挂载、待挂载画板卸载、同文档移动及内联图与灯箱共享 URL。来源和许可沿用原登记。

## U09 紧凑表单编辑器键盘导航

- `app/src/editor/extensions/shared.ts`：紧凑编辑器退出时沿宿主表单的 Tab 顺序移动，使用现有扩展作用域跳过文档编辑器的 `TabFocusTrap`。固定上游及文档模式来源沿用原登记。
- `app/src/editor/extensions/shared.dom.test.tsx`：验证两个方向的 Tab 在紧凑编辑器中交回表单，文档编辑器继续处理键盘操作。

## #21 普通 HTTP 下的笔记附图

- `app/src/editor/slash-command/component-items.tsx` 导出原有附件选择函数供编辑器工具栏复用。斜线命令与工具栏共用文件选择、上传和光标位置，验收通过 `note-attachment-file` 定位同一个原生控件。
- `app/src/editor/components/Image.tsx`、`app/src/components/ui/loading-image.tsx`：Notes Web 宿主用受权的附件读取渲染 Vault 图片，切换或卸载时取消读取并释放对象 URL。加载与错误反馈沿用原组件，错误显示原引用地址。仅在本地图片已加载时把解析后的路径交给资源菜单。
- `app/src/editor/extensions/WikiLinkEmbedImageView.tsx`、`app/src/editor/extensions/jsx-render-contract.ts`：行内和块级 Wiki 图片都按 Wiki 的字面路径读取，保留文件名中的百分号序列。

## UX12 富文本剪贴板挂载

- `app/src/editor/TiptapEditor.tsx`、`app/src/editor/clipboard/index.ts`、`app/src/editor/clipboard/wysiwyg.ts`：剪贴板初始化复用既有 Markdown 转换器。每个挂载的编辑器单独创建绑定自身视图的 HTML 序列化器。上游固定点为 Open Knowledge `44a2e0a6acce5952da0764746e3693fded5025b4`。

## UX12 紧凑编辑器的代理插入高亮

- `app/src/editor/TiptapEditor.tsx`：只为活动文档注册代理插入范围高亮插件及其监听器。紧凑表单无活动文档，挂载和卸载时省去一次 ProseMirror 插件视图重配。活动笔记沿用原插入高亮和滚动行为。

## Windows 主目录边界测试

- `core/src/git-repository.test.ts` 在 Windows 上用 USERPROFILE 让 Node 的 homedir() 指向测试临时目录，其他平台仍用 HOME。保留显式识别、自动发现边界断言并恢复原环境。

## Windows PowerShell 解析器回读

- `core/src/handoff/terminal-launch.test.ts` 在 Windows 用非分离的 PowerShell 子进程读取解析器输出，保留 Bash 的分离启动和真实解析断言。

## 文件夹递归文件数

- `app/src/components/FileTree.tsx`、`app/src/components/file-tree-extension-badge.ts` 通过现有虚拟行观察器同步宿主提供的文件数和无障碍说明。文件行继续显示扩展名，复用行时移除过期计数。

## 文件树标签筛选

- `app/src/components/FileTree.tsx` 和 `app/src/components/file-tree-adapter.ts` 接收宿主传入的可见文件路径集合。新建目录的候选名同时避开文件和目录。仅过滤虚拟树文件节点，保留目录、完整列举和操作上下文。缓存路径和签名，标签切换不重新调用文件系统。

## 工作台操作与属性编辑

- `app/src/components/FileTree.tsx` 和 `app/src/components/use-file-tree-listing.ts` 接收一次性收起和定位请求。向宿主提供当前展开目录，供暂显失败时保留实际可见计数。按宿主提供的变动目录通知重读受影响的根或已展开子树，取消过期分页，保留恢复窗口时的全量校准与四路队列上限。B08 移除 HUHU 文件视图的全部展开命令与后续列举自动展开状态；保留共用树原有 imperative API、按需读取、并发限制与收起后取消过期队列。
- `app/src/components/use-selection-mirror.ts` 在首次导航和显式定位时按需展开祖先，定位等虚拟行就绪后移入键盘焦点。`FileTree.tsx` 在列表刷新、单击、键盘或子树收起时保留手动折叠结果。
- `app/src/components/FileTree.tsx` 使用本次选择事件中的路径和同名文件的精确点击路径；B09 HUHU 宿主复制以本次菜单逻辑选区的默认树序快照为准，复验可见/受限状态，不折叠父子。虚拟行尚未重绘时，点目录不再重开上一份文档或误关窄屏抽屉。
- `app/src/components/ArrayOfObjectsWidget.tsx` 与 `app/src/components/ObjectWidget.tsx` 在折叠行展示值摘要，展开后仍使用原编辑器。
- `app/src/components/PropertyWidgets.tsx` 日期选择器从当月开始，支持手动输入、相对日期及返回原值。打开面板不写入。
- `app/src/comments/CommentSelectionAffordance.tsx` 将输入层挂到编辑器主题容器。线程仅支持正文选区和具体属性，移除无选区的整篇入口。
- P-S5-17 `app/src/components/FileTree.tsx`、`app/src/components/NewItemDialog.tsx`。文件树新建笔记与从模板新建均先确认名称，使用宿主提供的日期前缀，光标停在前缀末尾。新建目录在 Pierre 的临时行就地命名，仅对确认后的最终路径请求创建。默认名可用 Enter 确认。取消、卸载和失败均不发送删除请求。
- P-S5-18 `app/src/components/file-tree-icon-sprite.ts`、`app/src/env.d.ts`。编辑器与工作台统一使用 lucide-react 1.70.0。该版本的图标子路径只声明默认导出，补充三个图标的 `__iconData` 类型，读取 `__iconData.node` 生成链接、Agent 和受限标识，保留原有符号 ID 与样式。

- B11 `app/src/editor/extensions/wiki-link.doc-activation.test.ts`：紧凑任务链接走当前授权条目的真实节点状态和激活见证，完整编辑器保持原解析。
- B11 `app/src/lib/host-features.ts`、`app/src/editor/extensions/wiki-link.ts`、`app/src/editor/extensions/WikiLinkPropPanel.tsx`：任务紧凑文档实例持有独立授权解析，保留原始目标及精确扩展名。加载与失败不冒充缺页，重名显示获准候选，通用编辑器保持原流程。

## A14：按编辑器实际配置加载本地校验引擎

- 编辑器只从同步元数据与异步验证入口取所需能力；配置、默认值及问题计数仍可直接读取：`app/src/components/ProblemsPanel.tsx`、`app/src/components/handoff/compose-lint-fix-prompt.ts`、`app/src/editor/SourceEditor.tsx`、`app/src/editor/extensions/markdown-lint-decorations.ts`、`app/src/editor/lint-config-client.ts`、`app/src/editor/source-lint/markdown-lint-source.ts`、`app/src/editor/useDocDiagnostics.ts`、`app/src/editor/useFrontmatterDiagnostics.ts`、`app/src/editor/validation-audit-client.ts`、`app/src/lib/frontmatter-enum-constraints.ts`、`app/src/lib/frontmatter-schema-fields.ts`、`app/src/lib/validation-store.ts`。
- 校验源优先级、参数、范围、严重度与失败回报保持原语义；仅对已启用的异步后端加载实现，完整 API 的同步修复不延迟：`core/src/markdown/lint/config-schemas.ts`、`core/src/markdown/lint/editor.ts`、`core/src/markdown/lint/failure-message.ts`、`core/src/markdown/lint/frontmatter-selection.ts`、`core/src/markdown/lint/frontmatter-validate.ts`、`core/src/markdown/lint/index.ts`、`core/src/markdown/lint/okf-frontmatter/metadata.ts`、`core/src/markdown/lint/okf-frontmatter/registry.ts`、`core/src/markdown/lint/plugin-definitions.ts`、`core/src/markdown/lint/plugins.ts`、`core/src/markdown/lint/run-frontmatter.ts`、`core/src/markdown/lint/run-markdownlint.ts`、`core/src/markdown/lint/run-okf.ts`、`core/src/markdown/lint/run-selected.ts`、`core/src/markdown/lint/validation-run-sources.ts`。

## B10：选中活动附件的键盘重开

- `app/src/components/FileTree.tsx`：仅当本树内实际有焦点的文件行为唯一选中且对应活动附件时，无修饰回车才调用已有打开入口。自动重复不二次打开；输入法、对话框、拖动、禁用行和多选均不接管。

## A14：代码与 JSX 预览编辑对话框的首次打开

- `app/src/editor/extensions/CodeBlockView.tsx`、`app/src/editor/extensions/JsxComponentView.tsx`：默认预览继续原样渲染；只有实际点击编辑才请求对话框，记录触发按钮及所属文档，保留已有保存与取消逻辑。
- `app/src/editor/components/DeferredCodePreviewEditModal.tsx`：保留每个文档的单一对话框，等待时支持退出与切换；已关闭、被替代或节点已更换的请求不再显示。加载失败可取消或重试。
- `app/src/editor/components/CodePreviewEditModal.tsx`：沿用原有 CodeMirror、Radix 及草稿生命周期；由预览打开时尝试将焦点还给同一个已连接的按钮。
- `app/src/editor/components/CodePreviewEditModal.dom.test.tsx`、`app/src/editor/components/DeferredCodePreviewEditModal.dom.test.tsx`：现有编辑器测试保留，并增加实际编辑、取消、重开、保存和焦点回返，以及延迟解析、替代、卸载与重试的回归。

## B10：重新打开时保留活动附件视图

- `app/src/components/FileTree.tsx`：用户在文件树中重开已选中的活动附件时，保持附件查看器；即使该格式首次打开默认用文档编辑器，也不改写本次明确的附件目标。原有键盘条件与首次打开的文件分类均不变。

## A14：描述符占位的指针与键盘激活

- `app/src/editor/components/DescriptorPlaceholder.tsx`、`app/src/editor/extensions/JsxComponentView.tsx`：单击标签或图标、按回车或空格时均将真实占位元素交给源码编辑入口；不依赖事件对象在回调之后仍有效，保持节点拖动以及既有属性面板操作。

## B06 根技能路径复制

- `app/src/components/FileTree.tsx`：宿主可在原受限行的当次复制选区提供精确已授权路径标记；捕获及执行前只对复制重新核对，不更改普通受限理由、重命名、删除、复制副本、系统定位等操作。最终整批路径授权和剪贴板仍由宿主完成。 仅宿主已实际获准的根技能行显示准确的受控查看/复制提示，所有普通受限操作仍禁用。

## A14：按节点意图启用真实属性控件

- `app/src/editor/components/NodePropertyPanel.tsx` 是属性面板按需入口；块 JSX、行内 JSX 和行内数学在原触发器或节点选中后才启用原 `PropPanel` 与语言控件。加载期间不抢正文焦点，离开、切换、取消、失败重试及已缓存的同手势均受原节点和原编辑视图约束。
- 接入：`app/src/editor/extensions/JsxComponentView.tsx`、`app/src/editor/extensions/JsxInlineView.tsx`、`app/src/editor/extensions/MathInlineView.tsx`。保留原字段、Radix 退出与选择、原 LaTeX CodeMirror 和其他语言能力；不改变默认渲染、用户笔记或桌面/Web 的正式初用验收口径。

## A14：预览加载失败的恢复操作归属

- `app/src/editor/components/DeferredCodePreviewEditModal.tsx` 的重试与取消使用共享 `@huhu/ui/controls` Button，保留行内错误的可访问名称、原触发器焦点、非提交语义及原生模态首次打开时的加载边界。
- `app/src/editor/components/DeferredCodePreviewEditModal.dom.test.tsx` 独立遍历两个真实失败动作，核验不提交表单、原打开焦点，以及重试和取消各自的请求与保存次数。

## A14：按实际节点挂载原生编辑器，拆分富文本与源码资源入口

普通笔记不预取未使用的 Raw MDX 原生视图。遇到该节点时，文档保有可编辑的 ProseMirror 内容区，并沿用原 Yjs 历史；界面资源到达后，在不抢占输入法和焦点的前提下接入原 CodeMirror。富文本的定位、预览标签意图和图片剪贴板仍同步可用；源码编辑器继续使用原搜索、语言、原生剪贴板和定位高亮。保留键盘、重试、撤销/重做、两种语言及 FileTree 的原资产选择行为。

- `app/src/components/FileTree.tsx`
- `app/src/components/PropertyPanel.tsx`
- `app/src/editor/TiptapEditor.tsx`
- `app/src/editor/apply-lint-fix.ts`
- `app/src/editor/bubble-menu/ViewInSourceBubbleButton.tsx`
- `app/src/editor/clipboard/index.ts`
- `app/src/editor/clipboard/rich.ts`
- `app/src/editor/components/CodeMirrorPropInput.tsx`
- `app/src/editor/extensions/CodeBlockView.tsx`
- `app/src/editor/extensions/JsxComponentView.tsx`
- `app/src/editor/extensions/JsxInlineView.tsx`
- `app/src/editor/extensions/RawMdxFallbackCMView.tsx`
- `app/src/editor/extensions/RawMdxFallbackFrame.tsx`
- `app/src/editor/extensions/drag-handle.ts`
- `app/src/editor/extensions/raw-mdx-fallback.ts`
- `app/src/editor/extensions/raw-mdx-text-change.ts`
- `app/src/editor/extensions/raw-mdx-view-commands.ts`
- `app/src/editor/extensions/raw-mdx-view-owner.dom.test.tsx`：以真实按键撤销与重做，核对反向选区、容器端点、块内全选和剪切后的前后文。
- `app/src/editor/extensions/raw-mdx-view-owner.tsx`：仅在临时源编辑区持有焦点时，对齐历史命令后的原生选区。粘贴、换行和方向键读取浏览器选区，显式换算嵌套容器首尾。临时源码块持焦时，全选、删除和剪切限于本块。
- `app/src/editor/extensions/raw-mdx-view-runtime.ts`
- `app/src/editor/extensions/table-insert-controls.ts`
- `app/src/editor/extensions/trailing-affordance.ts`
- `app/src/editor/mode-switch-anchor.ts`
- `app/src/editor/mode-switch-landing.ts`
- `app/src/editor/preview-tab-intent.ts`
- `app/src/editor/preview-tab-promotion.ts`
- `app/src/locales/en/messages.po`
- `app/src/locales/zh-Hans/messages.po`

## 工作台 A14：编辑器属性面板的失败恢复

- `app/src/editor/components/NodePropertyPanel.tsx` 的错误面板使用宿主共享的紧凑按钮。重试仍由原节点触发当前请求，取消仍走原面板关闭与焦点回还；不改变加载、编辑、缓存或上游文件归属。

## 工作台 A14：编辑器按真实查询装入维基链接与提及排名

编辑器注册、普通文档、空候选及空标题沿用原顺序；出现非空查询才加载原 Open Knowledge 搜索实现，复用同一个页面/标题局部缓存。属性组件的同步 API 不变。过时的异步请求不能替换当前候选或复活关闭的菜单。

- `app/src/editor/components/DocumentAutocomplete.tsx`
- `app/src/editor/composer-mention/composer-mention.ts`
- `app/src/editor/composer-mention/mention-rank-slow.dom.test.tsx`
- `app/src/editor/extensions/use-headings.ts`
- `app/src/editor/extensions/wiki-link-cold-owner.dom.test.ts`
- `app/src/editor/extensions/wiki-link-data.ts`
- `app/src/editor/extensions/wiki-link-defaults.ts`
- `app/src/editor/extensions/wiki-link-demand-lifecycle.test.ts`
- `app/src/editor/extensions/wiki-link-items.ts`
- `app/src/editor/extensions/wiki-link-rank-demand.ts`
- `app/src/editor/extensions/wiki-link-ranking.ts`
- `app/src/editor/extensions/wiki-link-suggestion-plugin.ts`
- `app/src/editor/extensions/wiki-link-suggestion.ts`
- `app/src/editor/extensions/wiki-link.ts`
- `app/src/editor/plugins/wiki-link-completion-demand.dom.test.ts`
- `app/src/editor/plugins/wiki-link-source.ts`

## 工作台 A14：完整源码模式的专属查找样式

- `app/src/cmd-f.css`：只由实际 SourceEditor 模块引入，保留原选择器与 vendor.ok-rules 层。三处原 @apply 按实际生成的原声明改为直接引用共享主题变量，不新增局部默认值；共享全局样式由原生成器不再提前导入本表，不改变首次可编辑、搜索、取消或真实激活行为。

## 工作台 A14：表情选择器只随显式打开装入

富文本斜杠菜单和页面属性图标共用同一份按需选择器资源。同步打开事件、插入位置、离线数据及两种语种保持原样；关闭、文档销毁、失败后的重试及选择仍由各真实弹层所有者处理。

- `app/src/components/PageHeaderWidgets.tsx`
- `app/src/components/emoji-picker-demand.tsx`
- `app/src/components/emoji-picker-demand-lifecycle.dom.test.tsx`
- `app/src/components/emoji-picker-owner-demand.dom.test.tsx`
- `app/src/components/emoji-picker-page-owner-pending.dom.test.tsx`

## R26 — 显式外部代理配置对话框的需求所有权

- `app/src/components/settings/agent-connection-dialog-model.ts`：原连接视图构造、行配对和精确保存 intent 的纯模型移出 UI；保留原文件已有导出，原模型逻辑不变。
- `app/src/components/settings/AgentConnectionDialogs.tsx`：原配置与移除对话框、保存校验、共享安装冲突和焦点行为保留，只改纯模型 import/export。
- `app/src/components/handoff/ExternalHandoffGate.tsx`：初始文件树不静态载入配置 UI；只有真实用户 handoff 读取且确认未连接的 setup 状态才触发模块。加载中可取消，失败显式重试，过期请求不能重开，已知未连接不因加载失败/延迟变成 readiness bypass；复用原 OK 作用域 portal 和现有双语标签。
- `app/src/components/handoff/ExternalHandoffGate.owner.dom.test.tsx`：宿主域实际 import AST、真实 registry 连接快照、实际配置对话框和可控资源等待/失败、取消、替代、卸载、焦点和真实原保存/派遣边界。与宿主一致，用 TooltipProvider 包含真实配置界面。

## 工作台 A23：性能夹具的类型不变量

- `core/src/markdown/fixtures/perf/generate.ts`：明确权重候选末项与随机词索引的存在性不变量；保留固定种子、权重分布、随机调用次数、原循环次数与合法输入输出。

## 工作台 A14：大纲和检查定位的即时协议与可选面板分离

- `app/src/editor/navigation-event-contract.ts`：原五个常量、两种事件detail的逐字静态定义移入无运行时依赖的共同协议。保持编辑器事务即时注册、事件名及回调身份。
- `app/src/editor/source-editor-navigation.ts`：原跳转存储仅引用协议类型，保留同一TTL、Yjs锚和模式清理。
- `app/src/components/OutlinePanel.tsx`、`app/src/components/ProblemsPanel.tsx`：原面板保持实际请求、布局、操作及原导出；现从协议导入并原名重导出。
- `app/src/components/LinksPanel.tsx`、`app/src/editor/SourceEditor.tsx`、`app/src/editor/TiptapEditor.tsx`、`app/src/editor/extensions/markdown-lint-decorations.ts`：应用原真实发送/监听端直接读取协议，同一真实定位动作、滚动和选择，不将检查或大纲能力推迟、不更改其他编辑资源。

## 工作台 A14：宿主文档属性行的实际需求所有权

原同步上游入口仍直接渲染原行，Y.Text 绑定、序列、诊断、字段名称/值、排序、评论、读写权限及受管属性不变。宿主普通空正文不提前取属性行资源；已存在的属性和用户添加动作立即请求同一实际视图，失败重试/待装入取消与焦点回还是显式状态，非空文档首次可编辑/可读须等真实属性行可用。

- `app/src/components/DeferredPropertyPanel.tsx`
- `app/src/components/FrontmatterRow.tsx`
- `app/src/components/PropertyAddFooter.tsx`
- `app/src/components/PropertyPanel.tsx`
- `app/src/components/PropertyPanelController.tsx`
- `app/src/components/PropertyPanelRows.tsx`
- `app/src/components/PropertyWidgets.tsx`
- `app/src/components/ReadonlyPropertyPanel.tsx`
- `app/src/components/ReadonlyPropertyPanelController.tsx`
- `app/src/components/ReadonlyPropertyRows.tsx`
- `app/src/components/hosted-property-row-demand.dom.test.tsx`
- `app/src/components/property-rows-contract.ts`
- `app/src/components/property-value-model.ts`


## 工作台 A14：已按真实交互加载的编辑器样式所有权
- `app/src/globals.css`：完整迁出两个独立样式段；保留协作光标、agent flash、working avatar、文档与源模式规则及原 Tailwind 扫描边界。
- `app/src/components/ok-blob.css`：保留品牌图形布局，移除自定义关键帧。
- `app/src/components/OkBlob.tsx`：连接配置按需加载。通过共享动效策略控制眨眼、睡眠、点击及庆祝，装饰序列只播放一轮，降动效时移除动画并保留点击反馈。恢复动效不重播先前点击。
- `app/src/editor/components/code-input-overlays.css`：属性输入框复用焦点令牌，保留源码对话框、编辑器、源模式与正文各自的样式边界。
- `app/src/editor/components/CodeMirrorPropInput.tsx`：按需导入样式，用共享高亮响应焦点，保持原属性与输入逻辑。
- `app/src/editor/components/CodePreviewEditModal.tsx`：实际编辑源码模态已按意图动态加载，样式随同一模块到达，取消/提交/失败恢复不变。

## A14 浏览器原生点击与预先选中的属性节点

- `app/src/editor/components/NodePropertyPanel.tsx` 把同一手势的判定放到 Radix Slot 合成的冒泡回调。浏览器在捕获和冒泡间执行微任务时，预先选中节点打开的已缓存面板仍可编辑。下一次点击、点外及 Esc 继续关闭面板。

## A13 本地光标与窗口恢复

- `app/src/editor/awareness-heartbeat-runtime.ts` 在 HUHU 的本地文档中复用 y-protocols 的本地状态续期。窗口恢复可见、重新显示或获得焦点时沿用原过期检查。解绑当前文档时注销全部监听，旧文档的迟到解绑不影响新文档。
- `app/src/editor/awareness-heartbeat.worker.ts` 已删除。LocalDocProvider 没有需要向远端续期的连接。保留本地用户、模式、选区和光标，同一方案不适用于需要后台保活的远端协作。上游固定点为 Open Knowledge `44a2e0a6acce5952da0764746e3693fded5025b4`。

## A14 普通正文不预取代码高亮

- `app/src/editor/extensions/code-block.ts`：保留原语言注册表和 Gherkin，仅在需要语言装饰时初始化。
- `app/src/editor/extensions/code-block-extension.ts`：从原注册文件拆出编辑节点、视图和输入规则，按需引入语言表。
- `app/src/editor/extensions/shared.ts`：改为直接装配编辑扩展。
- `app/src/editor/extensions/code-block-lowlight-plugin.ts`：初始及新增有语言的代码块请求高亮，加载完成仅对当前文档重算装饰，销毁或已移除则不派发事务。保留段落快路径。

## 源码模式的 Wiki 链接宿主

- `app/src/editor/SourceEditor.tsx` 和 `app/src/editor/extensions/RawMdxFallbackCMView.tsx` 在 CodeMirror 上绑定当前 React 宿主的请求函数。停放、卸载时解绑，复用视图时重新绑定。
- `app/src/editor/plugins/wiki-link-source.ts` 仅在可见双链需要校验或输入触发补全时从同一宿主读取页面和文档，按需获取标题及正反向链接。普通 MDX 源码块不预载清单。补全、失效标记和跳转共用本次绑定的索引。更换宿主时中止请求，清理旧候选并更新 CodeMirror 补全函数，避免前一个宿主的未完成请求阻止新查询。上游固定点为 [Open Knowledge 44a2e0a](https://github.com/inkeep/open-knowledge/tree/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/editor)。

## 编辑与阅读模式的 Wiki 链接宿主

- `app/src/components/PageListContext.tsx` 向当前宿主提供已加载的页面清单，复用按需构建的索引。请求来源变化或加载失败后，清空旧页面、标题、元数据、临时页面和文件列表。丢弃旧请求的迟到结果。
- `app/src/editor/TiptapEditor.tsx` 和 `app/src/lib/host-features.ts` 为每个编辑器绑定自己的清单和打开回调，停放时解除绑定。
- `app/src/editor/extensions/wiki-link.ts` 中原有节点和阅读预览共用所属编辑器的清单。当前窗口内的跳转直接交给该宿主，避免其他编辑器接管。保留任务引用的独立权限判断及新标签打开操作。上游固定点为 [Open Knowledge 44a2e0a](https://github.com/inkeep/open-knowledge/tree/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src)。
- `app/src/editor/extensions/WikiLinkPropPanel.tsx` 在清单不可用时移除内部跳转和新建操作，宿主拒绝后阻止浏览器按旧锚点跳转。正常载入后保留附件入口。
- `app/src/editor/extensions/wiki-link-items.ts` 和 `app/src/editor/extensions/wiki-link-suggestion-plugin.ts` 在富文本编辑器更换请求来源时关闭旧菜单、中止查询并丢弃迟到的页面和标题。保留输入范围，继续输入后用新宿主的清单补全。
- `app/src/editor/extensions/use-headings.ts` 在编辑双链和 Markdown 链接时按宿主及目标查询标题，切换或关闭时中止旧查询。
- `app/src/editor/extensions/use-create-linked-page.ts` 供 `app/src/editor/extensions/WikiLinkPropPanel.tsx` 和 `app/src/editor/extensions/InternalLinkPropPanel.tsx` 共用。只允许仍在当前可写编辑器的创建回执修改链接、打开文档和关闭面板。读取清单时保留同一会话的未决操作，悬浮面板收起后重开仍防重。按原文档路径构造相对链接，阅读模式保留复制与跳转。创建失败由工作台提示，切离原宿主后不重放。

## A14 富文本按配置加载校验规则

固定来源为 [Open Knowledge 44a2e0a](https://github.com/inkeep/open-knowledge/tree/44a2e0a6acce5952da0764746e3693fded5025b4/packages)。

- `core/src/markdown/lint/diagnostics.ts` 提供诊断计数、属性范围判断与异步校验。选择插件的纯函数移入 `core/src/markdown/lint/run-selected.ts`，由 `core/src/markdown/lint/plugins.ts` 和 `core/src/markdown/lint/validation-run-sources.ts` 共用。`core/src/markdown/lint/editor.ts` 和 `core/src/markdown/lint/plugin-definitions.ts` 保留配置、默认值和字段选择器的同步读取。
- `app/src/editor/extensions/markdown-lint-decorations.ts`、`app/src/editor/source-lint/markdown-lint-source.ts`、`app/src/editor/useDocDiagnostics.ts`、`app/src/editor/useFrontmatterDiagnostics.ts` 和 `app/src/lib/validation-store.ts` 共用诊断入口。源码模式仍可从本地规则生成配置。
- `app/src/editor/lint-config-client.ts` 在宿主提供配置响应时加载 `app/src/editor/lint-config-data.ts`，失败后可重试。`app/src/components/PropertyPanelController.tsx` 从同一份已校验配置同步取得字段、枚举与诊断范围。切换文档和卸载时丢弃过期响应。
- `app/src/editor/lint-config-client.ts` 在调用时通过当前宿主发出修复和规则写请求，仅在返回成功后加载响应校验。宿主切换不会把已发起的写入转给其他宿主。

## A14 按笔记中的视频引用加载播放器

固定来源为 [Open Knowledge 44a2e0a 的视频组件](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/editor/components/Video.tsx)。

- `app/src/editor/components/Video.tsx` 沿用原有网址判断。本地视频与 Loom 直接渲染，命中 Vimeo 或 YouTube 时只加载相应播放器。等待期间保留尺寸，正文仍可编辑，切换来源后忽略过期结果，失败时可用键盘重试。
- `app/src/editor/components/YouTubePlayer.ts` 把 YouTube 组件与样式放在同一个按需入口。沿用工作台的样式恢复逻辑，重试时先补齐本次导入失败的样式。
- `app/src/editor/components/Video-demand.dom.test.tsx` 覆盖首次请求、加载期间输入、切换来源、键盘播放、播放器导入失败后的重试和 YouTube 样式恢复。

## A14 CodeMirror 样式与首用重试

[固定上游样式](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/globals.css) 的本地来源仍为 `app/src/globals.css`。P-WP6-01 的生成器按已核对的规则段，把 CodeMirror 专用样式写入 `packages/editor/src/ok/ok-codemirror.css`。正文留白、技能链接、文件树诊断颜色仍由 `ok-globals.css` 提供。独立验证页直接装配源码编辑器，同步引入对应样式。

- `app/src/editor/extensions/raw-mdx-view-runtime.ts` 与宿主源码入口共同等待编辑器样式。保留原始 MDX 可编辑过渡内容及原有失败重试。
- `app/src/editor/components/NodePropertyPanel.tsx` 及 `app/src/editor/components/DeferredCodePreviewEditModal.tsx` 在请求实际面板或源码对话框时加载共用的 CodeMirror 样式。沿用原有独立的输入框覆盖规则、焦点、取消及重试。
- `app/src/editor/components/CodeMirrorPropInput.tsx` 和 `app/src/editor/components/CodePreviewEditModal.tsx` 的输入框样式由两处入口共同加载。两者同时打开或首次失败后换入口，均等待同一份样式就绪后再显示编辑器。
- P-WP6-01 继续从同一份固定上游样式生成文件。核对各段摘要后，排除未装配的设置页、上游页签拖动光标、外嵌框与图谱提示专用样式。保留外链阻止提示、空白占位、侧栏提示、块拖动手柄和键盘提示。
- 工作台在生成物完成选择器隔离后，按同步引入的 `rich/token-map.css` 与层顺序，仅去掉 `vendor.ok-rules` 中已被宿主同一根选择器无条件覆盖的普通变量。暗色后代、条件声明与文件树独有值仍保留。独立验证页使用原生成物。

## 工作台 A14 批注输入与命令菜单

沿用[固定上游输入框](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/editor/ComposerMentionInput.tsx)和[命令扩展](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/editor/composer-mention/composer-slash-command.ts)。

- `app/src/comments/CommentSelectionAffordance.tsx` 与 `app/src/comments/ThreadCard.tsx` 的批注输入同步使用提及功能，保留首键、组合输入、附件处理、权限和当前编辑器绑定。
- `app/src/editor/ComposerMentionInput.tsx` 和 `app/src/editor/composer-mention/composer-mention.ts` 区分批注和可启用代理命令的输入入口。两者共用输入和序列化逻辑，始终保留命令节点，粘贴或恢复已有内容仍能读回。
- `app/src/editor/composer-mention/composer-slash-command.ts` 仅在显式传入命令配置时创建菜单扩展，保留空配置和可用命令两种状态。文档编辑器的斜杠菜单独立装配。
- `app/src/editor/composer-mention/comment-mention.dom.test.tsx` 核对批注中普通斜杠、命令节点、提及、组合输入、提交和取消。

## 属性占位符的焦点交接

- `app/src/editor/extensions/JsxComponentView.tsx` 的属性占位符复用当前节点选择。键盘和指针打开时由属性面板接收焦点，避免下一帧编辑器再次聚焦。保留节点身份检查与 Escape 回焦。

## 普通正文按需读取 YAML

沿用[固定上游的属性绑定](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/core/src/bridge/bind-frontmatter-doc.ts)和[文档预览](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/editor/link-preview/internal-doc-preview.ts)。

- `core/src/extensions/frontmatter.ts` 与 `core/src/bridge/bind-frontmatter-doc.ts` 共用围栏与 Y.Text 改动判断。宿主保留 Vault 的 BOM、换行和分隔符规则。
- `app/src/components/property-document.ts` 汇集属性绑定与读取入口。`app/src/components/PropertyPanel.tsx` 保留上游同步入口。`app/src/components/DeferredPropertyPanel.tsx` 在已有围栏、源文本新增围栏或请求添加属性时加载绑定。可见的真实行和草稿单独请求行组件，加载失败时可以分别重试。
- `app/src/components/PropertyPanelController.tsx`、`app/src/components/ReadonlyPropertyPanelController.tsx` 与 `app/src/components/property-rows-contract.ts` 在属性控件可用之前按持久化原文确定受管字段。属性展开后绑定批注定位，正文与属性继续共用同一份 Y.Text。
- `app/src/components/PropertyPanelController.tsx` 在 `app/src/components/PropertyPanelRows.tsx` 旁渲染 `app/src/components/PropertyAddFooter.tsx`，使加载占位切换为属性行时保留同一添加按钮。
- `app/src/components/hosted-property-row-demand.dom.test.tsx` 验证外部文本改动、加载中换文档、受管字段、批注定位、坏 YAML、空围栏与折叠。取消草稿时若外部新增围栏，等待首份快照再回焦添加按钮，期间用户移开焦点则放弃回焦。文档与行先后加载时也验证按钮身份和焦点。
- `app/src/editor/link-preview/internal-doc-preview.ts` 与 `app/src/editor/link-preview/use-internal-doc-preview.ts` 仅在预览文本含围栏时加载标签解析器。切换资料库或目标后不采用迟到的预览。
- `core/src/theme/base16.ts` 保留色板、对比度和序列化工具。`core/src/theme/base16-yaml.ts` 从[固定上游色板模块](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/core/src/theme/base16.ts)分出 YAML 解析和结果类型，复用原有色值校验。`core/src/theme/base16.test.ts` 从独立入口读取解析器，保留所有原断言。

## 普通正文首次显示媒体块

沿用[固定上游组件表](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/editor/components/componentMap.tsx)和[块视图](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/editor/extensions/JsxComponentView.tsx)。

- `app/src/editor/components/componentMap.tsx` 保持同步描述符和命令枚举，PDF、视频、Mermaid 和 Excalidraw 在对应节点显示时加载。图片、镜像和含可编辑子内容的块维持原入口。
- `app/src/editor/components/DeferredAtomicView.tsx` 复用原始 MDX 的加载状态。同类视图共用进行中的请求，加载失败时保留原节点，用户可重试。图表和灯箱共用一次加载。
- `app/src/editor/extensions/JsxComponentView.tsx` 通过组件表取得图表灯箱。`app/src/editor/components/board-source.ts` 从 `app/src/editor/components/ExcalidrawEmbed.tsx` 分出原有画板路径校验，`app/src/editor/components/ExcalidrawEmbed.dom.test.tsx` 从新入口验证相同协议和同源边界。
- `app/src/editor/extensions/raw-mdx-view-runtime.ts` 和 `app/src/editor/extensions/raw-mdx-view-owner.dom.test.tsx` 共用宿主提取的加载状态，保留原始 MDX 的样式等待、可编辑正文、组字和重试。
- `app/src/editor/slash-command/component-items.tsx` 的视频预览只用原海报和不可交互的原生控件，避免菜单的装饰区出现重试按钮。
- `app/src/editor/clipboard/clipboard-walker.ts` 在等待或失败的原子块中使用已有 Markdown 序列化器保留选中节点的原文，省略等待文字和重试控件。媒体的专用样式按 `app/src/globals.css` 原顺序由宿主生成，和首次打开的 PDF 或视频一起加载。
