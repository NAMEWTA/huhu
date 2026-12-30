# 目标前端架构蓝图

本蓝图将**终态工作区包依赖 DAG**、**`packages/ui/` 全部 13 个直接目录单向分层与精确引擎独占表**、**五层单责布局与三寿命会话模型**及**9 层 CSS 架构（含 `vendor.ok-properties` 与多跳取类）**逐一明确，确保零包环、零层间死锁、零桌面代码渗入 Web 产物。

---

## 1. 工作区包依赖 DAG（终态 · 100% 无环）

> **阶段图 vs 终态图边界（[D17](decisions.md#d17--诚实的跨仓整合边界按消费票串行锁依赖独立-testsintegration-与票-12-全图闭合解决-r3-b2m1)）**：票 01–11 实施期间，旧 `plugins/*/package.json` 尚未删除对 `@huhu/ui` 的依赖；因此 Lead 仅按各票实际消费串行登记对应第三方依赖（票 03 仅 03 本票项、04 接 `react-query@5.101.2`、05 换 `editor` 边、06 接 `react-grid-layout`、07 接 `pdfjs-dist`、08 接 `xyflow`+`elkjs`、10 接 `echarts`/`echarts-for-react`/`tiptap`/`parse5`），阶段检查只核已交付目标子图与 `editor ↛ ui`。**直到票 12 在同一批变更中删除 11 插件旧 UI 依赖并接齐 `ui` 与 `client-runtime` 对插件 `./shared`/`./manifest` 的真实依赖，全仓进入下方终态无环图并执行全图、全锁单版本 `query-core` 与冻结安装校验。**

```mermaid
flowchart TB
  contracts["@huhu/contracts\n(前端可达纯子路径零 DOM/Node: DesktopHost / vault-time / 纯 DTO\n后端专用子路径: renderer-assets / execution-receipt-engine 等仅 Node 消费)"]

  subgraph Tooling["静态治理包（仅 Lint/测试期加载，零产品运行时引用）"]
    oxlintPkg["@huhu/oxlint-plugin-huhu\n(packages/oxlint-plugin-huhu · 23 条 huhu/* 规则)"]
  end

  subgraph Backend["Node / 引擎侧（严禁导入 React / @huhu/ui 渲染入口 / client-runtime）"]
    vault["@huhu/vault"]
    kernel["@huhu/kernel"]
    plugins["@huhu/plugin-<11>\n(仅 src/engine + src/shared + huhu-plugin.json\n含 mail/desktop-attachments 运行时值 & tasks/home-widget)"]
    editorMain["@huhu/editor (./link-preview-main)"]
    engine["apps/engine + apps/server + apps/cli"]
    desktopMain["apps/desktop/main & preload"]
  end

  subgraph EditorBase["独立富文本基座（零 @huhu/ui 反向依赖）"]
    editorUi["@huhu/editor\n(./rich, ./reading, ./comments-panel, ./compact-reference,\n./document-provider-lifetime, ./editor-find-shortcut, ./locale-preload, ./ok-explorer)"]
  end

  subgraph Frontend["前端主权侧（严禁导入 Node / @huhu/vault* / @huhu/kernel / plugin-*/engine）"]
    clientRuntime["@huhu/client-runtime\n(无 React · 无 DOM · 严禁根 barrel · 单一版本 query-core + zustand/vanilla)"]
    ui["@huhu/ui\n(单一前端 UI 主权包 · 13 直接目录)"]
    desktopRenderer["apps/desktop/src/renderer"]
    webApp["apps/web/src"]
  end

  subgraph Mobile["移动端（C5 规划 · 仅消费契约与跨语言样本）"]
    android["apps/android (Kotlin)"]
  end

  contracts --> vault --> kernel --> plugins --> engine
  contracts --> desktopMain
  editorMain --> desktopMain
  plugins -. "仅 mail/desktop-attachments" .-> desktopMain
  ui -. "仅 @huhu/ui/theme-catalog 与\n@huhu/ui/static/window-error-page" .-> desktopMain

  contracts -. "仅前端纯子路径" .-> clientRuntime
  contracts -. "仅前端纯子路径" .-> ui
  plugins -. "仅 ./shared 与 ./manifest" .-> clientRuntime
  plugins -. "仅 ./shared 与 ./manifest" .-> ui
  clientRuntime --> ui
  editorUi -. "受控渲染子路径\n(由 ui/surfaces/editor-chrome 注入宿主控件)" .-> ui
  ui --> desktopRenderer
  ui --> webApp
  clientRuntime --> desktopRenderer
  clientRuntime --> webApp
  contracts -. "协议与跨语言样本" .-> android
  clientRuntime -. "纯状态对账样本" .-> android
```

### `packages/ui/package.json` 旧出口逐键保留 / 替换 / 删除清册（解决 R2 RN02）

| 旧键 | 处理动作 | 目标归属或删除原因 |
| --- | --- | --- |
| `./theme-catalog` | **保留**（指向 `src/themes/index.ts`） | 桌面主进程纯数据主题消费（零 React/DOM） |
| `./noto-fonts` | **保留并更新**（指向 `src/fonts/workbench-fonts.ts`） | 字体注册与回退入口（由 `bindings/` 与 `scripts/workbench-noto-fonts.ts` 消费） |
| `.`、`./controls`、`./deferred`（原 `U/components/deferred-ui.tsx`）、`./data-table`、`./step-flow`、`./swipe-categories`、`./swipe-row`、`./date-controls`、`./month-calendar`、`./status-tree`、`./image-transition` | **删除旧键，替换为 `./primitives`** | 统一收口于原语主权公开出口（`src/primitives/index.ts`），零兼容别名 |
| `./resize-handle`、`./master-detail` | **删除旧键，替换为 `./layout`** | 收口于布局层公开出口（`src/layout/index.ts`） |
| `./terminal`、`./review`、`./commit-graph-view`、`./file-tree` | **删除旧键，替换为 `./surfaces/*` 内部受控路径** | 收口于 `src/surfaces/{xterm,pierre}/`，不再暴露零散外部入口 |
| `./diff-model` | **删除，迁至 `@huhu/client-runtime/domains/versioning/review-diff-model`** | 纯差异模型归无 DOM 运行时 |
| `./view-styles`、`./review-loader`、`./styles.css`、全部 47 个 `./style-parts/workbench-*.css` | **彻底删除** | 替换为 `./styles/core.css` + `foundation/lazy-chunk-loader` + Vite 原生分块 CSS |
| 旧源 `U/theme.ts`、`U/appearance-rules.ts` | **重构替换** | 纯求值归 `src/themes/appearance-rules.ts`，运行期 DOM controller 归 `src/bindings/appearance-controller.ts` |
| 新增公开子路径 | **显式新增** | `./app/desktop`、`./app/web`、`./static/window-error-page`、`./styles/core.css`（及包内受控子路径 `./primitives`、`./layout`、`./bindings`） |

---

## 2. `packages/client-runtime/` 结构、编译根与可注入端口契约

原则：**无 React、无 DOM 全局、无 CSS、无根导出 `"."`、无虚设空入口**。
- **双编译根（解决 R2 RB02）**：
  - `packages/client-runtime/tsconfig.json`：继承 `tsconfig.base.json`（开启 `strict`、`noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`、`noImplicitOverride`），`include: ["src"]`，`lib: ["ES2023", "ES2024.Promise"]`，`types: []`；`typecheck` 命令为 `tsc --noEmit -p tsconfig.json && tsc --noEmit -p tsconfig.test.json`（与 `check-workspace-type-roots.mjs` 同步，生产源负测证明 `window`/`document`/`HTMLElement`/`process` 必报错）；
  - `packages/client-runtime/tsconfig.test.json`：继承主配置并放行 Node/Vitest 测试类型，仅覆盖 `test/`。
- **前端纯契约闭包**：只导入 `@huhu/contracts` 中经票 01 净化的环境无关纯子路径（禁止导入会牵出 `AbortSignal`/`URL`/`URLSearchParams`/`crypto`/`TextEncoder` 或 Node API 的根入口或后端子路径）；锁定 **`@tanstack/query-core@5.101.2`**（与 `packages/editor` 与新 `@huhu/ui` 严格同版本，票 01 验新目标子图单版本，票 12 删 `packages/workbench` 后验全锁文件唯一单版本）；无浏览器校验分两项独立报告：① 仓库 TS 加载器（`tsx`/Vitest `node` 环境，零 jsdom）；② 显式临时目录 `tsc --noEmit false --outDir <tmp>` 编译产出纯 ESM 后用原生 `node` 实际 `import()` 验值与 JSON 边。

```text
packages/client-runtime/
├── package.json                  # 仅显式真实子路径 exports（严禁 "." 与空占位）；依赖 @huhu/contracts, @tanstack/query-core@5.101.2, zustand, diff, date-fns, @date-fns/tz, node-diff3, @noble/hashes（票 12 按真实消费补齐所需 @huhu/plugin-* ./shared/manifest 依赖）
├── tsconfig.json                 # 生产源：include ["src"], lib ["ES2023","ES2024.Promise"], types []
├── tsconfig.test.json            # 测试源：include ["test"], 允许 Node/Vitest 类型
├── src/
│   ├── ports/                    # HttpTransportPort, WebSocketTransportPort, AbortSignalLike, UploadBlobPort, ClockPort, StoragePort, HistoryLocationPort, DownloadIntentPort, FocusReturnRegistryPort
│   ├── engine-client/            # EngineClient (消费端口), query-keys & QueryCore 缓存模型, ENTITY_CAPS, WS subscribe-first/代次/重连状态机, transfer-intents
│   ├── host/                     # HostCapabilities, HostAdapter 契约
│   ├── capabilities/             # AgentProviderCapabilities, ModuleCapabilities, PrincipalPermissionFlags
│   ├── navigation/               # createUiStore (zustand/vanilla), TabLayout 纯模型, RoutePreset, activeInspector 逻辑状态, OpenRequest, AutomationNav
│   ├── lifecycle/                # exit-participants (多阶段排空/取消/所有权模型), flushers, draft-store (按库与会话隔离), plugin-order
│   ├── contributions/            # PureContributionRegistry (IconKey), BuiltinIntentFence, HomeWidgetCatalog (含不可用保留及原因)
│   ├── commands/                 # CommandRegistry (区分插件命名空间/系统/动态命令), PaletteModel, StatusCommands
│   ├── shortcuts/                # SHORTCUTS 权威表 (稳定 id, keys, scope, when, priority, handlerId), displayKeys, 冲突检测
│   ├── resources/                # candidates.ts
│   ├── text/                     # direction.ts (完整移植 T3Code textDirection/Bidi), path-format.ts（vault-time 唯一入口在 @huhu/contracts/vault-time）
│   └── domains/                  # 11 域纯逻辑（由 05 及 07–11 交付真实代码后逐项登记导出）
└── test/                         # 纯 Node Vitest 单测（零 jsdom）+ test/domains/<id>/ + 跨语言对账样本
```

---

## 3. `packages/ui/src/` 全部 13 个直接目录单向分层与精确独占表

`packages/ui/src/` 共含 **13 个直接子目录**（含 10 个代码逻辑层目录 + `styles/` + `fonts/` + `vendor/`），每个目录在 `check-import-graph.mjs` 与 `check-css-governance.mjs` 中均有唯一归属：

```text
packages/ui/src/
├── themes/          # 1. Theme = Data（纯数据 + Zod 校验 + 纯 appearance-rules 求值，零 React/DOM）
├── static/          # 2. 无 React 静态资产（window-error-page.ts，安全转义 + CSP）
├── fonts/           # 3. 字体元数据、noto-manifest、noto-fallback.css、JetBrains Mono 归属与 FontFace 注册原语
├── styles/          # 4. 全局 CSS 底座（layers.css, core.css, themes.generated.css, tokens.css, base.css, vendor-overrides.css）
├── foundation/      # 5. 无布局依赖基座（PrimitiveProps, OwnerWindowContext, observeResize, PaneContext 读口, useStableCallback, lazy-chunk-loader, 受控 react-dom 出口）
├── primitives/      # 6. 原语主权层（全套基础控件、Slot 组合、SharedTooltip、VirtualRowGroups/虚拟化原语、BiDi/EmptyDash）
├── layout/          # 7. 五层单责布局层（720/1080 容器宽度档位、WorkspaceShell、InspectorHost、MasterDetailPane、PageLayout、Stack/Inline/Grid、PaneContextProvider）
├── bindings/        # 8. React/Query/DOM/外观/字体/焦点适配器 + HostCapabilities + 三寿命 SessionBridgeRegistry + CrossDomainViewSlots
├── surfaces/        # 9. 受控专业绘制与编辑适配登记区（8 个子目录各自独占登记引擎）
│   ├── editor-chrome/   # Huhu 查找条/语言提示/批注与属性面板外壳（实现 @huhu/editor 插槽，由 Notes/Tasks 组装注入）
│   ├── pierre/          # FileTree (清 Shadow row.title), FileTreeSurface, ReviewDiff, CommitGraph, CommitGraphTable, DirectoryFileTree, ChangeFileTree
│   ├── echarts/         # LedgerChart, LedgerCanvas
│   ├── xterm/           # TerminalView (保 attachWhenHidden/claim-handoff), MobileTerminalControls
│   ├── xyflow/          # TaskGraphCanvas + ELK worker
│   ├── pdf/             # PdfViewerSurface (唯一从业务侧消费 packages/ui/src/vendor/orca/pdf)
│   ├── mail-editor/     # MailRichComposerSurface (Tiptap + parse5)
│   └── agent-brands/    # 第三方 Agent 品牌 SVG（4 件）+ 2 份 LICENSE
├── shell/           # 10. 工作台外壳、系统页（home 独占 react-grid-layout）、desktop/ 独占区、web/ 登录页、builtin-registry.ts
├── features/        # 11. 11 个收回业务模块（features/ssh/desktop-windows/ 为桌面独占子目录）
├── app/             # 12. 宿主装配入口（desktop.tsx 独注 SshStartup 与 desktop-windows；web.tsx 零桌面边）
└── vendor/          # 13. orca/pdf/（13 件只读上游重放，13/13 SHA-256 锁定，仅 surfaces/pdf/ 可消费）
```

### 3.1 内部单向依赖矩阵（覆盖全部 13 直接目录含 `styles/` 与 `vendor/` · 解决 R3 M3）

| 源目录 | 允许导入的内部层 | 允许导入的外部/工作区包（精确子路径） | 严格禁止 |
| --- | --- | --- | --- |
| `themes/`、`static/` | 无（仅同层） | `zod`, `culori`, `@huhu/contracts` 纯子路径 | `react`, `react-dom`, DOM 全局, 其余一切内部目录 |
| `fonts/` | `styles/`（仅 `noto-fallback.css` 归 `@layer base`） | `@fontsource-variable/jetbrains-mono`, `@fontsource-variable/noto-sans-sc` | `react`, `primitives/`, `layout/`, `shell/`, `features/` |
| `styles/` | 仅底座内部 CSS 导入图（`layers`/`core`/`tokens`/`base`/`themes.generated`/`vendor-overrides`） | 无 JS/TS 依赖 | 导入任何业务/特征 CSS 或引入非白名单不分层样式（详见 §5.2） |
| `vendor/` | 仅 `packages/ui/src/vendor/orca/pdf/` 13 件锁定快照内部相邻文件出边（禁止改写快照源码） | 仅 13 件快照原始只读出边（`pdfjs-dist`、`react`）；受 `orca-replay.json` 13/13 SHA-256 锁定，业务入边**仅限 `surfaces/pdf/`** | 篡改任一字节、邻接新增未登记业务文件、从 `surfaces/pdf/` 之外引入 `vendor/orca/pdf/`、整棵 `vendor/` 无条件免检 |
| `foundation/` | `themes/` | `react`, `react-dom`（唯一受控 `flushSync`/`createPortal` 出口）, `@huhu/client-runtime/ports` | `primitives/`, `layout/`, `bindings/`, `surfaces/`, `shell/`, `features/`, `app/`, 插件包 |
| `primitives/` | `themes/`, `foundation/` | `react`, `lucide-react`, `@radix-ui/*`, `react-aria-components`, `sonner`, `@tanstack/react-table`, `@tanstack/react-virtual`, `@internationalized/date`, `@huhu/client-runtime/text/*`, `@huhu/contracts/vault-time` | `react-dom`（走 `foundation/`）, `layout/`, `bindings/`, `surfaces/`, `shell/`, `features/`, `app/`, 插件包, `@tanstack/react-query`, `@pierre/*`, 其余绘图引擎 |
| `layout/` | `themes/`, `foundation/`, `primitives/` | `react`, `@huhu/client-runtime/{navigation,host,ports}` | `bindings/`, `surfaces/`, `shell/`, `features/`, `app/`, `@radix-ui/*`, `sonner`, 绘图引擎 |
| `bindings/` | `themes/`, `fonts/`, `foundation/`, `primitives/`, `layout/` | `react`, `@tanstack/react-query`, `@huhu/client-runtime/*`, `@huhu/contracts` 纯子路径 | `surfaces/`, `shell/`, `features/`, `app/`, 绘图引擎 |
| `surfaces/<E>/` | `themes/`, `foundation/`, `primitives/`, `layout/`, `bindings/`（仅 `surfaces/pdf/` 可消费 `packages/ui/src/vendor/orca/pdf/*`） | `react`, `@huhu/client-runtime/*`, 仅下表 §3.2 登记的单一引擎库与精确子路径 | 其他引擎库、`surfaces/<E2>/`、`shell/`、`features/`、`app/`、`@tanstack/react-virtual`（用 `primitives/` 虚拟化原语） |
| `shell/` | `themes/`, `fonts/`, `foundation/`, `primitives/`, `layout/`, `bindings/` | `react`, `@huhu/client-runtime/*`, `@huhu/contracts` 纯子路径, `react-grid-layout`（仅 `shell/system/home/`）, **仅 `builtin-registry.ts` 按登记枚举动态懒导入共享 `features/<id>/{index,widgets,settings,runtime,slots}`** | 静态导入任意 `features/*`、任何边（含条件动态 import）触达 `features/ssh/desktop-windows/`、`@radix-ui/*`、`sonner`、重绘图库 |
| `features/<A>/` | `themes/`, `foundation/`, `primitives/`, `layout/`, `bindings/`, `surfaces/*` | `react`, `@huhu/client-runtime/*`, `@huhu/contracts` 纯子路径, `@huhu/plugin-<A>/{shared,manifest}`, `@huhu/editor/{rich,reading,comments-panel,compact-reference,document-provider-lifetime,editor-find-shortcut,locale-preload,ok-explorer}`（仅 `notes`/`tasks`） | `features/<B>/*`（含深层相对与包出口绕行）、`shell/`、`app/`、`@radix-ui/*`、`sonner`、直引任意重绘图/编辑库、`window.huhuHost`、`matchMedia`/`innerWidth`/`useNarrowNavigation`、`new ResizeObserver`、`@huhu/vault*`、`@huhu/kernel`、`@huhu/plugin-*/engine` |
| `app/web.tsx` | `styles/core.css`, `bindings/`, `shell/WorkbenchApp`, `shell/web/*` | `react`, `react-dom/client`, `@huhu/client-runtime/*` | `shell/desktop/**`、`features/ssh/desktop-windows/**`、`app/desktop.tsx`（含动态与条件分支边） |
| `app/desktop.tsx` | `styles/core.css`, `bindings/`, `shell/WorkbenchApp`, `shell/desktop/*`, 懒注入 `features/ssh/desktop-windows/*` | `react`, `react-dom/client`, `@huhu/client-runtime/*` | 静态拉入 11 业务模块整包 |

### 3.2 `surfaces/<E>/` 引擎独占登记表（`check-import-graph.mjs` 与 `huhu/no-primitive-library-leak` 同源消费）

| 表面子目录 | 唯一允许导入的专有依赖 / 精确子路径 / 资产 |
| --- | --- |
| `surfaces/editor-chrome/` | `@huhu/editor` 插槽契约类型（实现 Huhu 查找条/语言提示/批注壳，由 `features/{notes,tasks}/` 组装注入给 `@huhu/editor`；editor 禁反引 UI） |
| `surfaces/pierre/` | `@pierre/trees`, `@pierre/trees/react`（消费 `domains/versioning/{review-diff-model,commit-graph-model}`、`primitives/` 虚拟化与 `bindings/` 剪贴板；禁直引 `@tanstack/react-virtual`） |
| `surfaces/echarts/` | `echarts/core`, `echarts/charts`, `echarts/components`, `echarts/renderers` 等 `echarts/*` 按需子路径、**`echarts-for-react/esm/core.js`**（严禁为过门禁换回会拉入完整 `echarts` 的根入口 `echarts-for-react`！） |
| `surfaces/xterm/` | `@xterm/xterm`, `@xterm/addon-fit`, `@xterm/xterm/css/xterm.css`（样式受 §5.1 `@import ... layer(vendor)` 限定） |
| `surfaces/xyflow/` | `@xyflow/react`, `@xyflow/react/dist/base.css`（受 §5.1 `@import ... layer(vendor)` 限定）, `elkjs/lib/elk-api.js`, `elkjs/lib/elk-worker.min.js?url`（含 `elkjs/*` worker URL） |
| `surfaces/pdf/` | `pdfjs-dist`, `pdfjs-dist/web/pdf_viewer.mjs`, `pdfjs-dist/web/pdf_viewer.css`（受 §5.1 `@import ... layer(vendor)` 限定）, `pdfjs-dist/build/pdf.worker.min.mjs?url`, `packages/ui/src/vendor/orca/pdf/*`（文件内相对路径为 `../../vendor/orca/pdf/*`，全仓唯一合法业务入边） |
| `surfaces/mail-editor/` | `@tiptap/react`, `@tiptap/starter-kit`, `parse5` |
| `surfaces/agent-brands/` | 仅 4 件已登记第三方 Agent 品牌 SVG + 2 份 LICENSE 署名文件（同步登记于 `check-ui-colors.mjs`，相邻普通图形与同名文件不继承豁免） |

---

## 4. 五层单责布局与三寿命会话协作流

```mermaid
flowchart TD
  L1["1. Route & State 层 (@huhu/client-runtime/navigation)\n唯一持有逻辑状态：RoutePreset / 选中项 / activeInspector ID\n零宽度、零平台、零 DOM 假设"]
  L2["2. Workspace Shell 层 (@huhu/ui/layout/WorkspaceShell + InspectorHost)\n唯一计算容器宽度档位：Expanded(>=1080) / Medium(720–1079) / Compact(<720)\n决定 Rail/Sidebar 折叠与 Inspector 画为右侧 Column 还是 SlideDrawer/Sheet"]
  L3["3. Bindings 三寿命层 (@huhu/ui/bindings)\nVaultScope(跨断线存活: TaskQuickDraft 绑定) → SessionScope(3 共享连接)\n→ WritableGenerationScope(可写代次连接 + 桌面独占 SshStartup 注入槽)"]
  L4["4. Feature & Primitives 层 (@huhu/ui/{features,primitives,foundation})\n按角色摆放内容，读 PaneContext/HostCapabilities；全弹层走 usePortalContainer()；全测量走 observeResize()"]
  L5["5. Host Adapter 层 (apps/desktop, apps/web, 规划 apps/android)\n极薄入口仅做引导、HostCapabilities 注入、桌面独占桥注入与挂载"]

  L1 --> L2 --> L3 --> L4 --> L5
```

---

## 5. 9 层 CSS 架构、多跳取类防漏报与加载恢复

### 5.1 全局唯一权威层序（9 层 · 无表外顶层）
```css
@layer theme, tokens, base, vendor, primitives, layout, surfaces, shell, features;
```
- 写入 `packages/ui/src/styles/layers.css`、`apps/desktop/src/renderer/desktop.html` 与 `apps/web/web.html` 的首个有效 `<style>` 声明（保持 `charset` 与 `CSP` 在前，且早于任何可能建层的样式；校验同时覆盖源码模板与产出 HTML / 加载图）。
- **全部自有第三方/编辑器样式明确入 `vendor.*` 子层（解决 R2 RB06）**：
  - `packages/editor/build/ok-scope-plugin.mjs` 将原表外 `properties.huhu-ok` 改为 **`vendor.ok-properties`**（位于 `@layer vendor` 内，保留上游属性默认覆盖语义）；
  - `packages/editor/src/ok/{ok-globals,ok-codemirror}.css` → `vendor.ok-*`；`packages/editor/src/rich/{token-map,codemirror-tokens}.css` 与 `reading/compact-view.css` → `vendor.ok-host`（剥离旧层头，Huhu 外壳样式迁至 `surfaces/editor-chrome/`）；`packages/editor/src/math/katex.css` → `vendor.katex`；`packages/ui/src/fonts/noto-fallback.css` → `@layer base`（清除旧层头）；
  - `xterm` / `xyflow` / `pdf` 第三方基础表显式 `@import ... layer(vendor)`；`react-grid-layout` 仅在 `shell/system/home/` 显式归层。
- **共享多跳有效层解析器**：`scripts/check-css-governance.mjs` 与 `scripts/check-ok-class-collisions.mjs` 共用同一解析器，支持规范绝对路径、引号与 `url()`、多跳传递 `@import ... layer(...)`、嵌套层、子层、循环去重与 TS+TSX 类索引；5 个自有层（`primitives`/`layout`/`surfaces`/`shell`/`features`）逐一验证直接、子层、单跳与多跳传递同名类均触发 A 失败，并核验产出包确含预期来源层。

### 5.2 9 层权限表

| CSS 层 | 唯一文件归属 | 允许前缀 | 允许声明 | 严格禁止 |
| --- | --- | --- | --- | --- |
| `theme` | `packages/ui/src/styles/themes.generated.css` | `[data-theme][data-mode]` | 生成器输出语义变量（含 9 暗色 + 6 Apple 差异变量）与 `color-scheme` | 手改、非 Token 规则 |
| `tokens` | `packages/ui/src/styles/tokens.css` | `:root`, `[data-density]`, `[data-motion]` | 间距（`--space-1..6`, `--space-8`）、7 普通字阶+`--fs-mono`/`--fs-editor`、3 密度、圆角、z-index、动效、粗指针 | 业务类名、硬编码视觉主题色 |
| `base` | `packages/ui/src/styles/base.css`, `fonts/noto-fallback.css` | 元素、字体回退与全局伪类 | 最小重置、受控内环/安全留白焦点、选区、`@property`、字体回退 | 组件/业务规则、无保护正值 `outline-offset` |
| `vendor` | `packages/editor/src/{ok,math,rich,reading}/*`、`@import ... layer(vendor)` | 上游与 `.ok-root`（含 `vendor.ok-properties`） | 上游 CSS 与 `.ok-root` 映射 | 越出受控容器、在 9 层外建新顶层 |
| `primitives` | `packages/ui/src/primitives/*/*.css` | `hu-*`, `is-*` | 原语完整视觉外观、变体、状态、合成动效；根类互不相交 | 任何业务词/插件 ID、散落暗色/主题分支、重复选择器 |
| `layout` | `packages/ui/src/layout/*.css` | `hu-layout-*`, `hu-pane-*`, `is-*` | 网格、分栏、抽屉、容器查询、滚动槽（`scrollbar-gutter: stable both-edges`） | 覆写原语视觉属性 |
| `surfaces` | `packages/ui/src/surfaces/*/*.css` | `surf-<engine>-*`, `is-*` | 专业画布外框与编辑器宿主外壳 | 借用其他引擎样式、散落暗色分支 |
| `shell` | `packages/ui/src/shell/**/*.css` | `shell-*`, `is-*` | 外壳框架、标题栏拖动区（不覆写铃铛/行尾控件）、功能栏、状态栏、通知岛 | 覆写原语内部样式、业务特例、散落暗色/Apple 分支 |
| `features` | `packages/ui/src/features/<id>/*.layout.css` | `feat-<id>-*`, `is-*` | **仅结构布局白名单**：`display`、`grid-*`、`flex-*`、`gap`、`align-*`、`justify-*`、`place-*`、`overflow*`、`min/max-inline/block-size`、`container*`、`@container`、`padding`（仅 `--space-*`；`width`/`position`/拖拽尺寸由布局组件承接） | **严禁一切视觉与动效**：颜色、背景、边框、阴影、字体、透明度、滤镜、动画/过渡/`@keyframes`、私设颜色别名、覆写 `.hu-*`、暗色/主题选择器、跨特性复用 `feat-<other>-` |
| 不分层白名单 | 仅 `packages/ui/src/styles/vendor-overrides.css` | 第三方运行时 DOM | 仅运行时注入无层第三方样式（`[data-sonner-*]`、`.huhu-toast`） | 任何自有选择器 |

### 5.3 双入口精准前缀投影、构建终点产出 HTML 校验与并发失败恢复
- **`scripts/renderer-projection.mjs`**：支持精确文件（`packages/ui/src/app/desktop.tsx`）与末尾斜杠目录前缀（`packages/ui/src/shell/desktop/`、`packages/ui/src/features/ssh/desktop-windows/`），从 Web 根遍历全部静态/动态（含条件分支内 `import()`）与转导边；**并在每次构建终点（根 `pnpm build` 及独立 `pnpm --filter @huhu/web run build`）使用与 `check-surface-parity.mjs` 共用的纯解析器强制核验当次产出的实际 HTML 首个有效 9 层声明与加载图**（解决 R3 B5，不让 `pnpm lint` 在构建前读取尚未生成的产出 HTML）。
- **`foundation/lazy-chunk-loader.ts`**：完整对照原 `view-styles.ts:24–43,72–101` 与 `codemirror-view.ts:1–14`，覆盖冷/热启动、同一共享 CSS 请求并发失败、取消后迟到与切页后重试恢复，绝不因一次动态 `import()` 成功误判已恢复。
