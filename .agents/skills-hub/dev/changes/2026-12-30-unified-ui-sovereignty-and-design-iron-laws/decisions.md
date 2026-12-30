# 架构、设计与治理关键决定台账（D01–D17）

本台账记录本 Change 中所有具有真实取舍的架构、阶段解耦、样式、标准化 Oxlint、原子门禁切换、构建、安全与文档决定。按 Huhu 根 `AGENTS.md` 与用户 2026-12-30 明确授权，所有决定均采用**零兼容、直接替换**策略，不保留旧入口、旧包壳、兼容别名、双写或过渡开关。

---

### D01 · 全部前端 UI 收回 `packages/ui/`，并解散 `packages/workbench/` 与 `packages/workbench-app/`

- **决定**：
  1. 11 个内置插件的 `plugins/<id>/src/ui/` 全部收回至 `packages/ui/src/features/<id>/`（视图层）与 `packages/client-runtime/src/domains/<id>/`（纯逻辑层）；`plugins/<id>/` 彻底净化为无 React / 无 UI / 无 CSS 的纯后端与共享契约包（仅保留 `huhu-plugin.json`、`src/engine/`、`src/shared/`、`test/` 及后端/主进程在用的非 UI 导出 `@huhu/plugin-mail/desktop-attachments` 与 `@huhu/plugin-tasks/home-widget`）。
  2. 原 `packages/workbench/` 与 `packages/workbench-app/` 的外壳与系统视图收回至 `packages/ui/src/shell/` 与 `packages/ui/src/app/`；非渲染逻辑迁入 `packages/client-runtime/`；React Query、会话桥与宿主 DOM 适配器收敛至 `packages/ui/src/bindings/`；`AutomationPlanFields` 迁归 `packages/ui/src/features/automations/` 并经 `bindings/CrossDomainViewSlots` 注入。
  3. 切换完成后**彻底删除** `packages/workbench/`、`packages/workbench-app/`、全部 11 个 `plugins/*/src/ui/`、全部 10 份 `plugins/*/tsconfig.ui.json`、`BuiltinPluginMeta.cssPrefix` 及旧 `packages/ui/src/` 全部退役组件、入口、样式表与旧根测试。
- **反制约束**：`packages/ui/` 内部单向依赖由 `oxlint.config.ts` 与跨文件图检查 `scripts/check-import-graph.mjs` 双重守护。

### D02 · 新建无 React / 无 DOM 的 `packages/client-runtime/`（可注入端口 + 纯子路径闭包 + 分离编译根）

- **决定**：
  1. 新建 `packages/client-runtime/` 承载全部非渲染客户端逻辑，显式定义全部宿主无关的**可注入端口契约**：`HttpTransportPort`、`WebSocketTransportPort`、`AbortSignalLike`、`UploadBlobPort`、`ClockPort`、`StoragePort`（local/session + 版本淘汰）、`HistoryLocationPort`、`DownloadIntentPort`、`FocusReturnRegistryPort`（可撤销不透明令牌 ID，禁止存 `HTMLElement`）。
  2. 状态使用 `zustand/vanilla`；缓存与查询键依赖 **`@tanstack/query-core@5.101.2`**，与 `packages/editor/package.json:83` 固定线及新 `packages/ui`（`@tanstack/react-query@5.101.2`）严格一致（解决 R3 B1：旧 `packages/workbench` 的 `^5.107.1` 在未删除前仍留存锁文件中，故票 01 仅验目标新子图 `client-runtime` + `editor` [+ 票 04 `ui`] 共享单一 `5.101.2` 版本，**待票 12 删除 `packages/workbench` 后验证全锁文件唯一单一 `query-core` / `react-query` 版本**，不手删锁文件也不篡改尚未退役的旧包）；`TabLayout` 纯数据模型并入 `@huhu/client-runtime/navigation`；Vault 时区保留**唯一权威入口** `@huhu/contracts/vault-time`。
  3. **编译闭包与运行装载诚实口径（解决 R2 RB02 / R3 B1）**：
     - `@huhu/client-runtime` 仅导入 `@huhu/contracts` 的**环境无关纯 DTO/算法子路径**（严禁导入会带入 `AbortSignal`/`URL`/`URLSearchParams`/`crypto`/`TextEncoder` 或 Node API 的总根或后端子路径）；
     - 生产编译配置 `packages/client-runtime/tsconfig.json` 继承 `tsconfig.base.json`（含 `noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`、`noImplicitOverride`），`include` 覆盖 `src/`、`lib: ["ES2023", "ES2024.Promise"]`、`types: []`（配合 DOM/Node 全局与经 contracts 总入口带入平台类型的负测）；Node 测试使用独立 `tsconfig.test.json`（接入 `check-workspace-type-roots.mjs` 与 `typecheck` 覆盖核验）；
     - 因 `tsconfig.base.json` 设 `noEmit: true` 且仓内工作区包直接导出带 `.js` 相对后缀的 `.ts` 源码，验收明确分为两项独立报告：① 仓库 TS 加载器（`tsx` / Vitest `environment: "node"`，零 jsdom）源码运行测试；② **显式临时目录编译输出**（`tsc -p packages/client-runtime/tsconfig.json --noEmit false --outDir <tmp>` 解析纯子路径及其 `.js`/JSON 值边，再用无浏览器的原生 `node` 进程实际 `import()` 验值导出，**不把 `noEmit` 或 Vitest 解析冒充原生直载**）；
     - `package.json` 严禁 `"."` 根导出，且**绝不预填虚设空入口**——票 01 只导出真实基础子路径，各域子路径由 05/07–11 实现完成后由 Lead 串行登记并实测调用。

### D03 · `packages/ui/src/foundation/` 与 `packages/ui/src/bindings/`（三寿命模型 + 消除内部循环）

- **决定**：
  1. 在 `themes/`/`static/`/`fonts/` 之上设立 **`foundation/`**，持有无布局依赖的 `PrimitiveProps`、`OwnerWindowContext`/`usePortalContainer`、`observeResize`、`PaneContext` 只读钩子、`useStableCallback`、`lazy-chunk-loader` 及受控的 `react-dom` 出口（`flushSync`/`createPortal`）。由此 `primitives/` 绝不反向导入 `layout/`。
  2. 在 `layout/` 之上设立 **`bindings/`**（`shell/` 与 `features/` 共同可读、不反向依赖二者），集中持有 `@tanstack/react-query`、`dom-adapters`、`appearance-controller`（含字体注册与首绘后最小 DOM 写入）、`host-capabilities`、`CrossDomainViewSlots` 与**三寿命会话桥模型（解决 R2 RB05）**：
     - **`VaultScope`（跨断线存活）**：挂载于 `EngineProvider` 之外，随资料库生命周期存活，承接 `bindTaskQuickDraftVault` 等断线期间必须保留未决草稿保护的绑定；
     - **`SessionScope`（引擎会话期）**：承接 `DocumentSessionConnection`、`LedgerDeletionConnection`、`MailNotificationConnection`；
     - **`WritableGenerationScope`（桌面+就绪+可写+活跃+代次匹配）**：承接 `TaskQuickDraftConnection`，另设 **1 个桌面独占注入槽**，仅由 `packages/ui/src/app/desktop.tsx` 懒导入注入 `features/ssh/desktop-windows/SshStartup`（共享 `shell/builtin-registry.ts` 只收句柄，绝不引用桌面模块）。
  3. 精细划分 `@tanstack/*` 归属：`@tanstack/query-core@5.101.2` 归 `client-runtime/`、`@tanstack/react-query@5.101.2` 归 `ui/bindings/`（与保留的 `packages/editor` 共享同一版本线，单 Query 运行时）、`@tanstack/react-table` 与 `@tanstack/react-virtual` 归 `ui/primitives/`（`surfaces/pierre/` 的 `CommitGraphTable` 消费 `primitives/` 虚拟化原语，不直引 `@tanstack/react-virtual`）。

### D04 · 消除 `packages/editor` ↔ `@huhu/ui` 包环（含 3 份编辑器测试）、收口 `vendor.ok-properties` 与迁移 Orca PDF

- **决定**：
  1. **票 05 彻底消除 `packages/editor → @huhu/ui` 全部 5 条产品边与 3 份编辑器测试反引**（`document-modal-focus.test.tsx`、`ok-blob-motion.dom.test.tsx`、`page-list-indexes.test.tsx`，同步维护 `comments-panel-ownership.test.ts` 与 `packages/editor/{tsconfig.json,tsconfig.host.json,build/typecheck-projects.test.mjs}`，绝不改 `devDependencies` 造回边），将 Huhu 查找条、语言提示、属性/批注外壳移至 `packages/ui/src/surfaces/editor-chrome/` 由消费域（Notes/Tasks）按插槽注入；Lead 在票 05 同批移除 `packages/editor/package.json` 的 `@huhu/ui` 并给 `packages/ui/package.json` 增加 `@huhu/editor` 依赖与刷新锁文件。
  2. **解决 R2 RB06（编辑器生成层与旧层头）**：由票 05 统一接管 `packages/editor/build/ok-scope-plugin.mjs`（将生成层名 `properties.huhu-ok` 迁入有序子层 **`vendor.ok-properties`**，不产生第 10 个未登记顶层）与 `packages/editor/src/{editor,math/katex,reading/compact-view,rich/codemirror-tokens,rich/token-map}.css`（清理旧层头，将 Huhu 外壳样式迁至 `surfaces/editor-chrome/`，保留受控 `.ok-root` 映射在 `vendor.*`）；不修改 `packages/editor/src/vendor/open-knowledge/` 上游源码。
  3. 原 `plugins/notes/src/vendor/orca/pdf/` 的 13 件只读重放文件原样迁至 `packages/ui/src/vendor/orca/pdf/`，13/13 SHA-256 逐字节一致，同步更新 `scripts/ok-patches.mjs`（新根 + 4 适配映射）、`.github/workflows/ci.yml:254`、`scripts/pdfjs-viewer-assets.ts`、`scripts/ok-closure.mjs`、`.oxfmtrc.json`、`oxlint.config.ts` 与 `knip.json`。
  4. 桌面主进程/Preload 纯类型迁至 `@huhu/contracts/desktop-host`；`window-chrome.ts` 消费纯数据 `@huhu/ui/theme-catalog`；`window-error-page.ts` 消费无 React 静态资产 `@huhu/ui/static/window-error-page`；构建元信息强制验收主进程/preload 零 React/`react-dom`/JSX runtime/渲染子路径引用（含间接导入负测）。

### D05 · 插件 UI→Engine 85 条类型边前置清零、Tools 共享目录化与保留非 UI 运行时值

- **决定**：
  1. 票 01 逐符号提取 7 插件 67 文件 / 85 条 UI→engine 类型边至 `@huhu/contracts` 纯子路径或各插件纯 `src/shared/`，engine 同步消费同一定义；为 5 个插件补齐 `./shared` 导出（并将单文件 `plugins/tools/src/shared.ts` 一次性转为 `plugins/tools/src/shared/index.ts` 目录以统一全部 `plugins/*/src/shared/**` 门禁匹配）。
  2. 同批切断 `plugins/tasks/src/shared/{index,references}.ts` 对 `@huhu/workbench/resources` 的转导，及 `plugins/notes/src/shared/{wiki,wiki-generated}.ts` 与 `notes/ui` 对 `@huhu/vault/*` 的传递边。
  3. **显式按值保留非 UI 运行时子路径**：`@huhu/plugin-mail/desktop-attachments`（导出运行时函数 `selectedFileFingerprint`，由桌面主进程与引擎共同消费）与 `@huhu/plugin-tasks/home-widget`（由 `apps/engine/src/builtin-engine-registry.ts:49` 消费）。

### D06 · 9 层 Token 驱动 CSS、多跳取类防漏报与首绘/字体接口闭环

- **决定**：
  1. 锁定 9 层级联：`@layer theme, tokens, base, vendor, primitives, layout, surfaces, shell, features;`（同步写入 `layers.css` 与两份 HTML 首个有效 `<style>` 声明，保持 `charset`/`CSP` 在前且早于任何可能建层的样式，并同时核对产出 HTML 与加载图）。
  2. **解决 R2 RB06（多跳取类与构建层校验）**：`scripts/check-css-governance.mjs` 与 `scripts/check-ok-class-collisions.mjs` 共享同一份 CSS 导入解析与有效层遍历器（支持规范绝对路径、引号与 `url()`、多跳传递 `@import ... layer(...)`、嵌套层、子层、循环去重，并复用 TS+TSX 类索引）；`vendor.ok-properties` 同步更新 A/B/C 校验并验证构建产物确含预期来源层（防漏层后其余层让 `foundOk` 误过）。
  3. **解决 R2 RM04（纯主题 ↔ 首绘脚本 ↔ 字体回退）**：`themes/appearance-rules.ts` 只导出纯计算函数；`packages/ui/src/fonts/`（由票 03 显式接管，含 `noto-fallback.css`、`workbench-fonts.ts` 与 JetBrains Mono 归属）提供字体元数据；`bindings/appearance-controller.ts` 负责运行期最小 DOM 应用与字体注册；`scripts/renderer-first-paint.ts` 在票 12 将同一纯求值与首帧最小读写编入无 React 阻塞脚本（保留 CSP、存储不可用、系统偏好、启动前后同值测试），同步更新 `scripts/workbench-noto-fonts.ts` 与 `scripts/workbench-theme-css.mjs`（验 Noto 正常、FontFace 失败退 CSS、两路径均失败不阻塞系统字体）。
  4. 吸收全部 **9 处 `[data-mode="dark"]`** 与 **6 处 `[data-theme="apple"]`**（含 `titlebar-search:45` 否定选择器，完整保留 `@supports`/`forced-colors`/减少透明度/焦点/展开与非 Apple 回退）进入 `themes.generated.css`；删除 51 `style-parts`、50 样式槽、旧 `styles/index.css`、88 旧 `components/*.css`、14 `*-entry.css`、`workbench-access-preloads.ts`、`css-ownership-exceptions.json`、`css-duplicates-baseline.json`。

### D07 · 原语主权（TS 禁非法 Props + Oxlint 禁裸控件 + PostCSS 锁样式）与 Slot 组合范式

- **决定**：TS `PrimitiveProps`（`className?: never; style?: never;`）阻断向原语传非法样式属性；`packages/ui/test/primitives/primitive-props.type-tests.tsx` 由**票 03** 完整承接原 24 处断言（含 `variant`/`aria`/根出口/专用入口及全部 `-- ` 理由），并采用可证明放宽的签名变体做负测（验证只撤限制必触发未使用的 `@ts-expect-error`，不靠无关多余属性误判）；Oxlint（`huhu/no-primitive-restyle`、`huhu/no-raw-control`、`huhu/no-primitive-class-leak`）阻断原语外裸控件与内部类泄漏（按生产者区分 `hu-layout-*`/`hu-pane-*` 与原语内部类）。复合原语统一采用 Slot 对象组合与 Rule of Two。

### D08 · 五层单责布局、多窗安全与 SSH 桌面独占注入

- **决定**：逻辑路由/选择/检视器开闭归 `@huhu/client-runtime/navigation`；容器宽度（`720 / 1080 CSS px`）到 `Expanded`/`Medium`/`Compact` 及 Column↔Sheet 的映射仅归 `packages/ui/src/layout/`，跨档复用同一内容节点。`foundation/observeResize.ts` 完整实现 T3 Code 语义（全仓 30 处裸 `ResizeObserver` 清零）。SSH 先拆共享视图（保 Web `fileSessionId` hash 会话与失效拒绝）与桌面 4 独立窗 + `SshStartup`（置 `features/ssh/desktop-windows/`，仅由 `app/desktop.tsx` 懒注入），保 `TerminalView` 隐藏连接/拿到 control 才输入/失败交还/掉线不重领/单写者时序；`renderer-projection.mjs` 支持精确文件与末尾斜杠目录前缀，并从 Web 根遍历所有边（含条件分支内动态 `import()`）。

### D09 · 全面禁用原生 `title` 提示框，升级 `Tooltip` / `SharedTooltip` 与 Safe 明文隔离

- **决定**：`huhu/no-native-title-tooltip` 全局拦截普通固有元素 `title`（仅放行 `embed`/`frame`/`iframe`/`math`/`object`），连同组件透传与 `surfaces/pierre/FileTree` Shadow DOM `row.title` 一起清零，统一升级至按窗口/弹层域共享锚点与计时器的 Radix `Tooltip` / `SharedTooltip`。Safe 秘密原值、主密码、恢复值严禁进入任意 Tooltip、`title`、ARIA 描述、日志或截图；切项/覆盖层/返回/锁库/复制失败/晚到响应验证主树与 portal 零残值；Web 剪贴板仅在内容仍匹配时清理。

### D10 · 防御性双向排版（BiDi）与有类型语义截断槽

- **决定**：完整移植 `t3code@a0f0224f` `textDirection` 算法至 `@huhu/client-runtime/text/direction`；`<PathText dir="ltr">` 专用于技术路径/文件名/分支/命令/主机/能力 ID（验 RTL 文件名/扩展名/混排/无字母/复制无控制符），`<BidiText>` 用于人写/Agent 文本，`<IsolatedText>`（`<bdi>`）隔离复合行，`<MiddleTruncate>` 保留头尾，`<EmptyDash>` 渲染空值；输入图标留白强制物理 `padding-left`/`padding-right`；`huhu/require-bidi-on-truncate` 基于有类型语义槽与可枚举截断配方检测，配实机混排与读屏验收。

### D11 · 暂不启用 Babel React Compiler；以 Oxlint React 规则 + `useStableCallback` 替代

- **决定**：保持 Vite 8 / Rolldown / Oxc 极速构建（Babel 仅限 `packages/editor` Lingui 宏），不引入 `babel-plugin-react-compiler` 与 `no-manual-memo`，不从上游编译器推导本地缓存收益。以 Oxlint React 正确性/纯度规则 + `huhu/no-unreasoned-state-sync` + `huhu/no-hookless-use-function` + `foundation/useStableCallback`（仅用于组件逃逸边界，异步任务须在调用时捕获目标 ID）保障正确性与内存安全。

### D12 · 标准化 `packages/oxlint-plugin-huhu/`、`oxlint.config.ts` 与原子门禁切换

- **决定（响应用户标准化要求并收口 R2 RB03/RM01/RM02/RN03）**：
  1. 新建标准工作区包 **`packages/oxlint-plugin-huhu/`**（`tsconfig.json` 继承根 base，启用 `strict`、`noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`、`noImplicitOverride`、`erasableSyntaxOnly: true` 与 **`allowImportingTsExtensions: true`**，显式 `.ts` 后缀 + `import type`，`typecheck` 命令严格匹配 `check-workspace-type-roots.mjs`；不进入任何产品运行依赖或发行包）。
  2. `src/index.ts` 默认导出 `{ meta: { name: "huhu" }, rules: { "<short-name>": ... } }`（23 条规则短键不重复拼 `huhu/`）；严格 1 规则 = 1 `src/rules/<name>.ts`（`<= 400 LF`，包内自测直接校验行限）+ 1 共置 `src/rules/<name>.test.ts`（`oxlint/plugins-dev` `RuleTester` 传真实 `.tsx` filename 绑定 Vitest），另设 Vitest 发现的 `test/sandbox-config.test.ts` 消费 `test/sandbox-harness.ts`（以 `process.execPath` + 绝对 `oxlint` bin + `--threads 1 --format json` 实测 Windows 跨盘/空格/中文/大小写路径）。
  3. 根 `oxlint.config.ts` 复用 `packages/oxlint-plugin-huhu/src/config.ts` 的 `createOxlintConfig()`：启用 `categories: { correctness: "error", suspicious: "error", perf: "error" }`、`options: { reportUnusedDisableDirectives: "error", denyWarnings: true }`、6 内置插件（精确使用 `oxlint 1.93.0` Schema 键：`no-new`、`no-unneeded-ternary`、`no-warning-comments` [保留 `["todo","fixme"]` `anywhere`] 及 21 个带前缀规则），并完整保留旧 `oxlint.json` 对全仓深路径、跨插件相对 `src/`、`shared` 反引 `engine`/`kernel` 的防护。
  4. **单点原子切换（零过渡开关，解决 R2 RB03 / R3 B4 / M2）**：票 02 不改现有生产 `oxlint.json` 与 `scripts/check-lint-rules.mjs`；票 12 随删旧 `@huhu/ui` 出口一并移除旧 `packages/ui/test/author-button.type-tests.tsx`（仅做包图/出口/投影定向核验，不强跑已被删旧路径依赖的旧 `check-css-duplicates`）；**票 13 作为唯一门禁切换写者**一次完成创建 `oxlint.config.ts`、删 `oxlint.json`、删 6 旧 Lint + 6 旧检查/策略脚本（迁出 `generatedOkStyles`）、退役旧 3 份测试（`check-css-layers`/`ui-author-vendor`/`ui-author-fixtures` + `fixtures/ui-author.mjs`）并落地最小可运行 `scripts/doc-examples.test.mjs`、一次切死根 `package.json` 终态 `lint` 与 **14 项**显式 Node `test` 清单、更新 `scripts/check-lint-rules.mjs`（仓库等价 + **23 次独立单规则撤回反证** + 独立禁用/`denyWarnings` CLI + 不可自我屏蔽审计）、接入 `.github/workflows/ci.yml` PR 正文作业、迁移 14 处引擎抑制 ID 并全仓无参执行 `check-import-graph.mjs` 与 `pnpm lint`（票 14 再以终态文档复核扩展 `doc-examples.test.mjs`）。

### D13 · 动作级多入口闭环、四维授权与源码/产出分离校验（解决 R3 B5）

- **决定**：按业务动作建表，插件命名空间子集精准对账 11 份清单（11 模块、6 设置页、6 卡片、10 插件命令、690 能力声明，另计 3 `fileKinds`，不把能力声明数当已验处理器数）；`SHORTCUTS` 补稳定 `id`/`scope`/`when`/`priority`/`handlerId` 并与处理器映射实校验；`check-plugin-manifests.mjs` 继续真实加载双方注册表；停用插件保留卡片布局、原因与恢复入口；`plugins/tools` 维持 `exposable: false`。
- **源码 vs 构建产物严格分离（解决 R3 B5）**：`pnpm lint` 中的 `check-surface-parity.mjs` 只检**源码 HTML**、`layers.css`、注册表、快捷键与 PR 事件正文（空 `out/` 目录可独立运行）；**实际产出 HTML 与加载图核验**放在构建终点（`scripts/renderer-projection.mjs`，由 `pnpm build` 及 `pnpm --filter @huhu/web run build` 分别于当次构建后强制执行，复用同一纯解析器），并验证空输出可过源码检、产物缺失或顺序被改必败、旧产物不能顶替。`.github/workflows/ci.yml` PR 任务在票 13 接入读取真实 PR 正文（空正文也必跑）调用 `--pr-body`（保留 `check-ordinary-e2e-workflow.test.mjs` 串行约束）。

### D14 · 七条产品设计铁律与真实业务不变量校准

- **决定**：`huhu/max-settings-description-length` 统一计量规则（连续 ASCII 空白折叠为 1、CJK/全角标点=2、组合字符=0、扩展字素簇 emoji=2、ASCII=1，显式测 160 通过与 161 失败，动态 `ReactNode` 走窄屏/缩放实测）；Tasks 保 5s 撤销+版本回读+提前完成确认，Notes 批注保单击删除无假撤销，高损删除经 `ConfirmDialog` 取消零写入；保留 Mail（composer 前后双排空 + 所有者/取消复核 + `useMailPaneWidths` 晚到重试）、Tasks（提交前刷最新草稿 + 合成/冲突/权限/身份变化阻断）与 Notes（`useDocumentSession` 单会话注册）完整多阶段离场守卫；字阶与间距以 `tokens.css` 真实 Token 为准。

### D15 · Theo 分层文档治理、随包技能交付链与 `13 → 14` 顺序收口

- **决定**：根 `AGENTS.md` 为精简环境变量；`notes/context/design-system.md` 为现行规范正文；`.agents/skills/huhu-frontend-iron-laws/` 为仓库开发按需技能（不随用户库发布）；`skills/`（`skills/README.md`、`skills/huhu-dev/`，`skills/huhu-guide/` 默认只验读，仅检出过期前端路径时最小修正）为随产品安装到用户资料库的交付技能。明确 **`13 → 14` 依赖**：票 13 切死 `oxlint.config.ts`、`check-surface-parity.mjs`、最小 `doc-examples.test.mjs` 与终态 **14 项**根 Node `test` 清单；票 14 在此之上重写文档、PR 模板并用终态 `builtin-plugins.md` 扩充验证 `doc-examples.test.mjs`；票 15 由 Lead 独占核验完整随包技能打包/索引/SHA/隔离库首装再同步/离线手册证据（无产物项记未运行）。

### D16 · 文件级冻结同版取证采样器 + 三份构建投影对比（解决 R3 M4）

- **决定**：在票 01 改动任何产品源码前，Lead 先将 `scripts/visual.mjs`、三份 `tests/visual/*.spec.ts`、共享采样代码、性能脚本及**预登记的新旧两套目录扫描根配置（`old` / `candidate`）**冻结到文件路径与 SHA-256 摘要，随后在保留的旧构建上采齐迁移前基线；**票 12 仅切换选择预登记的 `candidate` 扫描根配置，严禁修改冻结采样逻辑**；票 15 在根 `pnpm build` 后按 CI 顺序串行补跑 `pnpm --filter @huhu/web run build`，对 Desktop、嵌入式 Web 与独立 Web 三份投影校验同一候选 SHA/摘要与产出 HTML 层序后，再用同一版采样器复测对比；无两份不同真实构建 SHA 时如实标明 `--a09` 双 SHA 未完成。

### D17 · 诚实的跨仓整合边界：按消费票串行锁依赖、独立 `tests/integration/` 与票 12 全图闭合（解决 R3 B2/M1）

- **决定**：
  1. 在专用整合分支按 15 票无环 DAG 推进，**严禁**任何兼容转发壳、临时双入口、过渡开关或提前添加 `ui → 旧插件` 成环。
  2. **按真实消费票由 Lead 串行锁定包清单与锁文件**：票 03 只登记 03 本票使用项；票 04 接 `@tanstack/react-query@5.101.2`；票 05 同批撤 `editor → ui` 并增 `ui → editor`、`client-runtime` 的 `diff@9.0.0` 与 2 个 versioning 纯模型；票 06 接 `react-grid-layout@2.3.0`；票 07 接 `pdfjs-dist@6.3.289`（`ui`）与 `node-diff3@^3.2.1`（`client-runtime`）；票 08 接 `@xyflow/react@12.12.0`+`elkjs@0.12.1` 及 `date-fns`/`@date-fns/tz`；票 09 接 `@noble/hashes@2.4.0`（`client-runtime`）；票 10 接 `echarts@5.6.0`+`echarts-for-react@3.0.6`+`@tiptap/*`+`parse5@8.1.1`（保留后端仍用依赖）；07–11 消费插件 `./shared` 与 `./manifest` 在阶段期采用独立阶段目标解析环境验证已交付子图（绝不改生产别名或提前造环），**票 12 在删除全部 11 插件旧 UI 依赖的同一批变更中补齐 `packages/ui` 与 `packages/client-runtime` 真实插件依赖、刷新冻结锁文件并签发全仓 100% 无环与全锁单版本 `query-core`**。
  3. **独立跨包集成项目前置登记**：票 01 由 Lead 在 `vitest.workspace.ts`、`tests/integration/tsconfig.json` 与 `check-workspace-type-roots.mjs` 登记 `tests/integration/`，07–11 各自获得本域 `tests/integration/<domain>/`、纯域测试 `client-runtime/test/domains/<id>/` 与旧插件测试拆分/删除写权，12 全账对账 158 插件测试（148+10，含 13 后端值混合 + 3 仅引类型）+ 2 shared 测试 + 44+18+51 前端测试 + 12 桌面测试/夹具 + 1 Web fixture，15 核对实际发现与执行数。
  4. `check-source-size.mjs` 阈值与 `a11Baseline` 零篡改；全仓集中验收只在票 15 回收所有 worker 后由 Lead 串行执行一次。
