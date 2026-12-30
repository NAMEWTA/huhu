# 标准化 Oxlint 门禁体系、图/CSS/表面校验与文档治理蓝图

本蓝图参考 `pingdotgg/t3code` 的 **`oxlint-plugin-t3code/` + 强类型 Lint 配置** 范式，精准适配 Huhu 当前已核验工具链（`oxlint 1.93.0`、`Node v24.21.0`、`stylelint 16.26.1`、`postcss 8.5.32`、`typescript 5.9.3`），建立**四层互补机械门禁**（单文件 AST Oxlint + 跨文件图检查 + 共享多跳层解析 PostCSS/Stylelint + 动作级多表面与 CI PR 对账）以及 Theo 的分层文档体系。

---

## 第一部分：标准化 Oxlint 体系（`packages/oxlint-plugin-huhu/` + `oxlint.config.ts`）

### 1.1 工作区插件包 `packages/oxlint-plugin-huhu/`（对标 `oxlint-plugin-t3code/`）

按标准 TypeScript 工作区包建设 **`packages/oxlint-plugin-huhu/`**（`@huhu/oxlint-plugin-huhu`，由既有 `pnpm-workspace.yaml` 与 `vitest.workspace.ts` 发现；仅作开发与测试期工具，绝不进入任何产品运行时依赖或发行包）：

```text
packages/oxlint-plugin-huhu/
├── package.json                  # private, type: "module", typecheck: "tsc --noEmit -p tsconfig.json"（严格匹配 check-workspace-type-roots.mjs）, 经 node scripts/sync-version.mjs --check 核验版本号一致性
├── tsconfig.json                 # extends ../../tsconfig.base.json; include ["src","test"]; strict + noUncheckedIndexedAccess + exactOptionalPropertyTypes + noImplicitOverride + erasableSyntaxOnly: true + allowImportingTsExtensions: true（显式 .ts 后缀 + import type，供 Node 24 原生直跑）
├── src/
│   ├── index.ts                  # default export { meta: { name: "huhu" }, rules: { "<short-name>": ... } }（短键名，绝不重复拼 huhu/）
│   ├── rule-types.ts             # 零额外依赖的强类型 defineRule / definePlugin 封装
│   ├── config.ts                 # 导出 createOxlintConfig()（被根 oxlint.config.ts 与 scripts/check-lint-rules.mjs 共同消费）
│   └── rules/                    # ★ 严格 1 规则 = 1 实现 .ts (<= 400 LF，由包内自测直接断言) + 1 共置测试 .test.ts
│       ├── use-herdr-core.ts & .test.ts
│       ├── no-private-periodic-timer.ts & .test.ts
│       ├── no-direct-notification-fallback.ts & .test.ts
│       ├── no-ui-dependency.ts & .test.ts
│       ├── no-native-date-input.ts & .test.ts
│       ├── no-primitive-restyle.ts & .test.ts
│       ├── no-raw-control.ts & .test.ts
│       ├── no-primitive-class-leak.ts & .test.ts
│       ├── no-static-inline-style.ts & .test.ts
│       ├── no-primitive-library-leak.ts & .test.ts
│       ├── no-svg-visual-paint.ts & .test.ts
│       ├── no-native-title-tooltip.ts & .test.ts
│       ├── no-layout-leak-in-features.ts & .test.ts
│       ├── no-ambiguous-detail-navigation.ts & .test.ts
│       ├── no-raw-resize-observer.ts & .test.ts
│       ├── no-bare-body-portal.ts & .test.ts
│       ├── no-unreasoned-state-sync.ts & .test.ts
│       ├── no-hookless-use-function.ts & .test.ts
│       ├── require-suppression-reason.ts & .test.ts
│       ├── no-sparkles-icon.ts & .test.ts
│       ├── no-prose-em-dash.ts & .test.ts
│       ├── max-settings-description-length.ts & .test.ts
│       └── require-bidi-on-truncate.ts & .test.ts
└── test/
    ├── rule-tester.ts            # 绑定 oxlint/plugins-dev RuleTester 到 Vitest describe/it（传真实 .tsx filename）
    ├── sandbox-harness.ts        # 批处理真实 CLI 夹具（process.execPath + 绝对 oxlint bin + --threads 1 --format json，规范 Windows 路径/URL）
    ├── sandbox-config.test.ts    # Vitest 发现的沙箱测试（实测 overrides/禁用指令/denyWarnings/Windows 跨盘/空格/中文/大小写路径与 400 LF 自检）
    └── rule-inventory.test.ts    # 校验 index.ts 注册 23 规则、无重复短名、每规则有共置 .test.ts
```

### 1.2 强类型根配置 `oxlint.config.ts`（票 13 一次性替换 `oxlint.json`，零过渡开关）

经核实 `O/dist/js_config.js:35–65`、`O/dist/lint.js:15825–15850` 与 `Node v24.21.0`，`oxlint 1.93.0` 原生支持 `defineConfig` 与 `.ts` `jsPlugins`（并纳入根 `tsconfig.json` 与 `knip.json`）：

```ts
import { defineConfig } from "oxlint";
import { createOxlintConfig } from "./packages/oxlint-plugin-huhu/src/config.ts";

export default defineConfig(createOxlintConfig());
```

- **T3 Code “要么 `error`，要么注释理由 `off`” 原则**：
  - `options: { reportUnusedDisableDirectives: "error", denyWarnings: true }`
  - `categories: { correctness: "error", suspicious: "error", perf: "error" }`
  - `plugins: ["eslint", "typescript", "oxc", "react", "unicorn", "jsx-a11y"]`（显式 `plugins` 覆盖默认集，票 02 先对全仓干跑评估，确属刻意模式的规则显式记 `"off"` 并写注释，确认的真缺陷列出有名修复清单由票 05/13 分别认领）
  - `jsPlugins: [{ name: "huhu", specifier: "./packages/oxlint-plugin-huhu/src/index.ts" }]`
  - **保留旧 `oxlint.json` 全部后端防护**：全仓禁 `@huhu/*/src/**` 深路径、跨插件相对 `src/`、`plugins/*/src/shared/**` 反引 `engine`/`kernel` 与 UI；Orca 忽略列表仅限哈希锁定的 13 件原件（随迁移更新为 `packages/ui/src/vendor/orca/pdf/**`）。
  - **Type-Aware 边界**：保持关闭 `typeAware`（不引入未安装的 `oxlint-tsgolint`），类型检查继续由 `pnpm typecheck` 负责。

### 1.3 内置 Oxlint 规则升级清单（全部采用 `oxlint 1.93.0` Schema 精确键名 · 解决 R2 RN03）

| 规则键（与 `O/configuration_schema.json` 一致） | 作用范围 | 必须保留、限定与验证要点 |
| --- | --- | --- |
| `typescript/no-explicit-any`、`typescript/no-extraneous-class`、`oxc/no-accumulating-spread`、`unicorn/no-useless-spread`、`no-unneeded-ternary`、`no-new`、`no-warning-comments`（保留 `["todo","fixme"]` `anywhere`） | 全仓（先干跑分类有意 `"off"` 与有名真缺陷） | 验证这 3 条无前缀核心规则在 `oxlint.config.ts` 中真实触发，保留既有 `correctness` 与注释参数 |
| `react/rules-of-hooks`、`react/exhaustive-deps`、`react/no-array-index-key`、`react/no-unstable-nested-components`、`react/static-components`、`react/purity`、`react/refs`、`react/immutability`、`react/set-state-in-effect`、`react/set-state-in-render` | 自有渲染源码：`packages/ui/src/**`、`apps/desktop/src/renderer/**`、`apps/web/src/**`、`packages/editor/src/{host,rich,reading}/**`（排除 `vendor/` 与测试） | 对照 `safe/PersonalSecretFields.tsx`，绝不为消诊断推迟秘密遮蔽；区分嵌套组件、effect 理由与同步 `setState` |
| `jsx-a11y/alt-text`、`jsx-a11y/aria-props`、`jsx-a11y/aria-role`、`jsx-a11y/aria-unsupported-elements`、`jsx-a11y/iframe-has-title`、`jsx-a11y/heading-has-content`、`jsx-a11y/aria-activedescendant-has-tabindex` | 同上自有渲染源码 | 保留 `HtmlPreview.tsx` `iframe title`；Tooltip 不可代替名称或校验错误 |

### 1.4 统一 `huhu/*` 规则全表（23 条 · 唯一权威诊断 ID 登记表，零 `huhu-ui/*` 别名）

> **关键约束**：每条规则正常 `context.report` 目标节点（交 Oxlint 消费禁用指令，保证 `reportUnusedDisableDirectives: "error"` 准确）；除明确标明排除测试外，明确区分**自有源码 / 测试 / 不可改上游快照**三类边界；`huhu/require-suppression-reason` 另配 §2.2 中的**不可自我屏蔽独立注释审计**（拦截 `// oxlint-disable-file huhu/require-suppression-reason` 等无理由自屏蔽）。

| # | 唯一诊断 ID | 作用范围 | 检测边界、反例与合规放行 |
| --- | --- | --- | --- |
| 1 | `huhu/use-herdr-core` | `plugins/homecli/src/engine/**` | 拒绝 PTY 分配器、退役环境变量、`terminal.run` 私有 helper；正常 Core 请求放行（交付文件巡检继续由 `check-homecli-terminal-boundary.mjs` 覆盖） |
| 2 | `huhu/no-private-periodic-timer` | `plugins/*/src/{engine,shared}/**` | 拦 `setInterval` 与回调自排队；放行单次 `setTimeout`；引擎有界重试保留真实理由（票 13 同批迁 14 处旧 ID） |
| 3 | `huhu/no-direct-notification-fallback` | `plugins/*/src/{engine,shared}/**` | 识别绕过递送检查点的通知调用；普通内部回调与统一端口放行 |
| 4 | `huhu/no-ui-dependency` | `plugins/*/src/{engine,shared}/**`、`packages/client-runtime/src/**`、`apps/desktop/src/{main,preload}/**` | 拦 `require()`、静态/动态 `import`、模板常量、转导与 `import("@huhu/ui...")` 类型导入（仅桌面主进程放行 `@huhu/ui/theme-catalog` 与 `@huhu/ui/static/*`）；传递闭包由 `check-import-graph.mjs` 复验 |
| 5 | `huhu/no-native-date-input` | `apps/*/src/**`、`packages/*/src/**`、`plugins/*/src/**` | 拦 `date`/`time`/`datetime-local`/`month`/`week`（含可解常量/展开）；放行 `text`/`hidden`，动态不可求值 `type` 仅限唯一输入适配器 |
| 6 | `huhu/no-primitive-restyle` | `packages/ui/src/{layout,bindings,surfaces,shell,features,app}/**`、`apps/{desktop/src/renderer,web/src}/**` | 追踪来自 `@huhu/ui/primitives` 与相对导入原语（含重命名、命名空间、包内转导、对象 Slot）组件上的 `className`/`style`/`iconClassName`/`iconSize` 及条件/可解 const 展开；同名本地组件不误报；不可解 spread 由 `PrimitiveProps` TS 负测兜底 |
| 7 | `huhu/no-raw-control` | 同上 | 拦原生 `<button>`、`<input>`（`hidden` 除外）、`<select>`、`<textarea>`、`<dialog>`、`<menu>`、带交互点击/`role` 的 `<div>`/`<span>`/`<li>`、裸 `<details><summary>`（含专业表面旁侧工具栏）；文件选择/可编辑区/画布命中层限具体低层实现；`PlanDirectoryList` 改半选原语保关联 `label` |
| 8 | `huhu/no-primitive-class-leak` | 同上 | 按 class token 检 `className`、`cn()`、条件对象与模板常量，按 CSS 生产者区分原语内部 `.hu-*`（禁止）与合法布局 `hu-layout-*`/`hu-pane-*`（布局层产出允许），并保留旧页面/卡片类禁令；普通文案点号不误报 |
| 9 | `huhu/no-static-inline-style` | `packages/ui/src/**`、`apps/{desktop/src/renderer,web/src}/**`、`packages/editor/src/{host,rich,reading}/**`（排除测试与 `vendor/`） | 拦 JSX `style={{ ... }}`（解开 `as`/`satisfies`/展开/别名）与命令式 `el.style.*`/`setProperty`/`setAttribute("style",...)` 中的一切静态值与视觉/动效属性；动态几何与受控外观控制器（`bindings/appearance-controller.ts` 与首绘阻塞脚本对根元素字体大小/侧栏宽度写入）逐项绑定合法所有者、单位与来源，变量名本身不放行任意颜色 |
| 10 | `huhu/no-primitive-library-leak` | `packages/ui/src/{layout,bindings,surfaces,shell,features,app}/**`、`apps/**` | 拦 `@radix-ui/*`、`react-aria-components`、`sonner`、`@floating-ui/*`、`@tanstack/react-{table,virtual}`、`echarts`/`echarts/*`/`echarts-for-react`/`echarts-for-react/*`（含 `echarts-for-react/esm/core.js`）、`@xterm/*`、`@xyflow/react`、`elkjs`/`elkjs/*`、`@pierre/trees`/`@pierre/trees/*`、`pdfjs-dist`/`pdfjs-dist/*`、`@tiptap/*`、`parse5`；每个重引擎仅放行 [architecture.md](architecture.md) §3.2 登记的唯一目录与精确子路径（转导与近似包名由 `check-import-graph.mjs` 同源复验） |
| 11 | `huhu/no-svg-visual-paint` | `packages/ui/src/{layout,bindings,surfaces,shell,features,app}/**`、`apps/**` | 拦 `<svg>`/`<path>` 等硬编码颜色、可解条件与外部引用；放行 `currentColor`/`none`/`transparent`/受控本地 paint 引用；品牌 SVG 仅限 `surfaces/agent-brands/` 登记的 4 件资产 |
| 12 | `huhu/no-native-title-tooltip` | `packages/ui/src/**`、`apps/{desktop/src/renderer,web/src}/**` | 拦普通固有 HTML 元素 `title`（含 spread 透传与命令式 `.title =`），豁免 `embed`/`frame`/`iframe`/`math`/`object`；放行组件语义标题 prop；另以 DOM 测试验收最终无普通原生 `title` |
| 13 | `huhu/no-layout-leak-in-features` | `packages/ui/src/features/**` | 拦 `matchMedia`、`innerWidth`、`outerWidth`、`clientWidth`、`useNarrowNavigation`、`navigator.userAgent`、直接/解构/别名访问 `window.huhuHost`；CSS `@media` 宽度断点另由 `check-css-governance.mjs` 拦 |
| 14 | `huhu/no-ambiguous-detail-navigation` | `packages/ui/src/{shell,features}/**` | 禁止向详情/检视器/抽屉路由调用语义模糊的通用 `navigate(...)`，强制使用显式 `selectItem` / `showInspector` / `openSheet` / `openPopout` |
| 15 | `huhu/no-raw-resize-observer` | `packages/ui/src/**`（仅豁免 `foundation/observeResize.ts`）、`apps/{desktop/src/renderer,web/src}/**` | 拦 `new ResizeObserver` 及 `window`/`self`/`globalThis`/`ownerWindow` 构造与解构，排除本地同名类遮蔽误报 |
| 16 | `huhu/no-bare-body-portal` | `packages/ui/src/**`（仅豁免 `foundation/OwnerWindowContext.tsx`）、`apps/**` | 拦 `createPortal` / `ReactDOM.createPortal` 指向 `document.body`、`documentElement`、`ownerDocument.body`；允许 `usePortalContainer()` |
| 17 | `huhu/no-unreasoned-state-sync` | `packages/ui/src/**`、`apps/{desktop/src/renderer,web/src}/**`、`packages/editor/src/{host,rich,reading}/**`（排除测试与 `vendor/`） | 对非测试的 `useEffect`/`useLayoutEffect`/`useInsertionEffect`（含别名与 `React.*`）一律报错，引导消除或加 `-- <同步对象与原因>` 禁用注释交由 Oxlint 消费 |
| 18 | `huhu/no-hookless-use-function` | 同上 | 拦函数实现名以 `use[A-Z]` 开头但体内不调用任何 Hook（接受 React 19 `use()` 与成员 Hook，排除嵌套回调与类型签名/声明） |
| 19 | `huhu/require-suppression-reason` | 全仓 | 拦所有未写明非空 `-- <原因>` 的 `oxlint-disable*`、`eslint-disable*`、`@ts-expect-error`、`@ts-ignore`、`@ts-nocheck`（行/块注释，拒空分隔符）；另由独立注释审计阻断无理由自我屏蔽 |
| 20 | `huhu/no-sparkles-icon` | `packages/ui/src/**`、`apps/**` | 拦来自 `lucide-react`（含原名、别名、命名空间、再导出）含 `Sparkle` 字样的图标；普通数据字符串不误报 |
| 21 | `huhu/no-prose-em-dash` | `packages/ui/src/{primitives,layout,shell,features}/**`（排除 `primitives/Feedback/EmptyDash.tsx` 与测试） | 仅检查受控 JSX 文本、已声明文案字段与翻译目录中的 `—` 及裸空值 `"—"`；不触碰协议/日志/正则/用户输入与测试数据 |
| 22 | `huhu/max-settings-description-length` | `packages/ui/src/**` | 静态检查 `SettingsRow` / `SettingsGroup.Row`（含别名）纯文本/可求值 `description` 视觉权重 `<= 160`（连续 ASCII 空白折 1、CJK/全角标点=2、组合附标=0、扩展字素簇 emoji=2、其余 ASCII=1；显式验 160 通过与 161 失败）；`ReactNode` 另走实机窄屏/缩放验 |
| 23 | `huhu/require-bidi-on-truncate` | `packages/ui/src/{shell,features}/**` | 检查有类型路径/分支/命令语义槽与可枚举截断配方是否遗漏 `<PathText>` / `<BidiText>` / `<MiddleTruncate>` 或显式 `dir`；普通段落放行；混排标点、计算样式与读屏另测 |

---

## 第二部分：跨文件图检查、PostCSS/Stylelint、沙箱反证与多表面门禁

### 2.1 根 `package.json` 终态 `lint` 流水线（票 13 一次性切换）
```json
"lint": "oxlint -c oxlint.config.ts . && node scripts/check-lint-rules.mjs && node scripts/check-import-graph.mjs && stylelint \"packages/ui/src/**/*.css\" \"packages/editor/src/**/*.css\" \"apps/*/src/**/*.css\" && node scripts/check-css-governance.mjs && node scripts/check-ui-colors.mjs && node scripts/check-plugin-manifests.mjs && node scripts/check-surface-parity.mjs && node scripts/check-homecli-terminal-boundary.mjs"
```

### 2.2 跨文件图检查 `scripts/check-import-graph.mjs`（含不可自我屏蔽注释审计）
统一规范路径解析，覆盖静态 `import`、`export ... from`、动态 `import()`（含条件分支内）、`require()` 与 `import type`，附 `scripts/check-import-graph.test.mjs` 正反测试（票 03–11 仅对已建成目标子图与固定反例运行，票 12 切全仓）：
1. **包级无环 + 全部反向/跨界保护**：验 `packages/editor → @huhu/ui` 值为 0；验全仓禁 `@huhu/*/src/**` 深路径、跨插件相对 `src/`、`plugins/*/src/shared/**` 反引 `engine`/`kernel` 与 UI（补足原 `oxlint.json` 后端防护！）；验 `packages/client-runtime` 闭包零 React/DOM/Node；验桌面主进程/preload 仅引 `@huhu/ui/theme-catalog` 与 `@huhu/ui/static/*`。
2. **`packages/ui/src/` 13 直接目录单向矩阵**：按 [architecture.md](architecture.md) §3.1 校验，拒 `features/<A>` 深层相对与包出口绕行触达 `features/<B>`；验 `app/web.tsx` 与 `shell/builtin-registry.ts` 全可达边（含条件分支动态 `import()`）零触达 `shell/desktop/` 与 `features/ssh/desktop-windows/`；验 `builtin-registry.ts` 动态导入仅限已登记枚举。
3. **重引擎独占隔离**：逐项核验 [architecture.md](architecture.md) §3.2 全部 8 个表面子目录（含子路径与转导）。
4. **前端净边界**：拒绝任何前端文件导入 `@huhu/vault`、`@huhu/vault/**`、`@huhu/kernel`、`@huhu/plugin-*/engine`（含类型导入）。
5. **Orca PDF 13 件完整性**：验 `packages/ui/src/vendor/orca/pdf/` 与 `orca-replay.json` 13/13 SHA-256 逐字节一致且无邻接未登记业务文件。
6. **不可自我屏蔽的禁用注释审计 + 跨文件策略**：在 Oxlint 禁用作用域之外独立扫描全仓 `oxlint-disable*`/`eslint-disable*`/`@ts-expect-error`/`@ts-ignore`/`@ts-nocheck`，拦截无理由整文件禁用、无理由禁用 `huhu/require-suppression-reason` 自身与无理由块注释；并承继原 `check-ui-authors.mjs` 跨文件私有变量/绘图色/工具栏策略。

### 2.3 `scripts/check-lint-rules.mjs` 升级规范（解决 R2 RM01）
1. **生产配置等价性校验**：在仓库上下文同时加载真实 `oxlint.config.ts` 默认导出与 `createOxlintConfig()` 工厂结果，核对标准化后生效配置完全一致；随后在临时目录使用由该配置生成的纯配置与保持相对结构的 `packages/oxlint-plugin-huhu/src/**` 完整闭包运行（**避免把含裸包 `import "oxlint"` 的 `oxlint.config.ts` 直接孤立复制到无 `node_modules` 祖先的 `%TEMP%`**），同时在仓库上下文对真实 `oxlint.config.ts` 跑等价代表路径验证！
2. **23 次独立单规则撤回反证**（不分组、不累积）：从同一完整基线分别独立撤回 23 条 `huhu/*` 规则各一次，核对相同输入集合的多诊断差集精确等于预期规则诊断；将“纯规则反证”与“带理由/无理由/失效指令及 `denyWarnings` CLI 测试”拆开验证（解决删除带合法禁用指令的规则时触发未使用禁用报错的问题）。
3. **跨平台调用纪律**：统一用 `process.execPath` + 绝对 `oxlint` bin + 参数数组 + `--threads 1 --format json` + 固定 `cwd`，将诊断路径按真实工作目录相对化并归一正斜杠，不把插件加载失败误作规则命中。

### 2.4 共享多跳层解析 PostCSS 门禁 `scripts/check-css-governance.mjs` + `.stylelintrc.json`
- **`.stylelintrc.json`**：开启 `reportDescriptionlessDisables: true`、`reportNeedlessDisables: true`、`reportInvalidScopeDisables: true` 并附正反单测。
- **共享多跳层解析模块**（`scripts/lib/css-layer-graph.mjs`，同时服务 `check-css-governance.mjs`、`check-ok-class-collisions.mjs` 与 `check-surface-parity.mjs` / `renderer-projection.mjs` 的 HTML 首层纯解析）：按规范绝对路径与有效层上下文遍历，完整支持引号与 `url()` `@import ... layer(...)`、多跳传递导入、嵌套层、子层（含 `vendor.ok-properties`）、同文件跨层上下文复用与循环去重，并共享 TS+TSX 类使用双索引；将“样式族”定义为固定实际加载集合（防止仅拆文件名绕过重复检查），逐项执行 10 项 CSS 门禁（详见 [R1:192–209](adversarial-review-codex-r1.md) [旧票号 11/14 对应现行 12/15] 与 [R2 RB06](adversarial-review-codex-r2.md)）。

### 2.5 多表面一致性与 CI PR 正文门禁 `scripts/check-surface-parity.mjs`（源码校验 · 不依赖构建产物）
1. 复用 `check-plugin-manifests.mjs` 真注册表加载器（继续真实加载双方注册表，绝不只比硬编码数量），核对 11 模块、6 设置页、6 卡片、10 插件命名空间命令、690 能力声明（另计 3 `fileKinds`）与零 `plugins/*/src/ui`、`tsconfig.ui.json`。
2. 核对 `@huhu/client-runtime/shortcuts` 稳定 `id`/`scope`/`when`/`priority`/`handlerId` 与处理器映射无冲突/无悬空、与设置页同源；核对**源码 HTML**（`desktop.html`、`web.html`）与 `layers.css` 首个有效 9 层声明一致（空 `out/` 目录可独立通过；**构建产出 HTML 与加载图校验改由 `scripts/renderer-projection.mjs` 于每次构建终点强制执行**，解决 R3 B5）。
3. `--pr-body <file>` 模式由票 13 接入 `.github/workflows/ci.yml` PR 任务从真实 PR 事件读取正文并执行（**正文为空亦必须运行并失败**），缺行、未填模板或无理由豁免直接失败（保留 `check-ordinary-e2e-workflow.test.mjs:93–102` 串行约束）；非 PR 场景诚实报告本地模式。

### 2.6 受影响 `scripts/` 全量精确总账（30 个既有生产脚本 + 3 个新增 + 1 共享库 · 终态根 Node 测试 14 项 + 1 CI 单跑）

| 分类 | 精确文件清单与数量 |
| --- | --- |
| 票 13 原子删除（6 旧 Lint） | `lint-{scheduling,shared-layout,date-inputs,homecli-terminal,plugin-boundaries,ui-authors}.mjs`（**6**） |
| 票 12/13 删除（7 旧检查/策略/预加载） | 票 12 删 `workbench-access-preloads.ts`（**1**）；票 13 删 `check-{ui-authors,css-layers,css-classes,css-ownership,css-duplicates}.mjs` 与 `ui-author-policy.mjs`（迁出 `generatedOkStyles` 至 `check-ui-colors.mjs` 后删）（**6**） |
| 原地升级同步（**17** 个既有生产脚本） | 冻结检查点冻结 `visual.mjs`（**1**）；票 12/13 升级 `check-lint-rules.mjs`、`check-ok-class-collisions.mjs`、`ok-patches.mjs`、`ok-closure.mjs`、`renderer-first-paint.ts`、`renderer-projection.mjs`、`check-plugin-manifests.mjs`、`check-type-project-coverage.mjs`、`check-workspace-type-roots.mjs`、`typecheck-supplemental.mjs`、`check-ui-colors.mjs`、`workbench-theme-css.mjs`、`workbench-vite-options.ts`、`workbench-noto-fonts.ts`、`pdfjs-viewer-assets.ts`、`check-homecli-terminal-boundary.mjs`（**16**；合计既有生产脚本 `6 + 7 + 17 = 30`；注：`scripts/sync-version.mjs` 仅以 `--check` 只读核对版本，不作修改亦不计入 30） |
| 新增核心门禁脚本（**3** 个 + 1 共享库） | `check-import-graph.mjs`、`check-css-governance.mjs`、`check-surface-parity.mjs`（+ 共享 `scripts/lib/css-layer-graph.mjs`） |
| 根 `package.json:11` Node 测试清单（原 **13** 项 → 票 13 原子切为终态 **14** 项） | 原地更新 **5** 项：`renderer-projection`、`ok-css-build`（票 12 清除旧 author 导入）、`check-ok-class-collisions`、`check-type-project-coverage`、`typecheck-supplemental`；保留 **5** 项：`check-candidate-report`、`check-candidate-report-dashboard`、`check-homecli-terminal-boundary`、`ux-motion-wheel`、`packages/editor/build/typecheck-projects`；票 13 同批退出旧 **3** 项（`check-css-layers`、`ui-author-fixtures`、`ui-author-vendor` + `fixtures/ui-author.mjs`，断言已逐项核销）并接入新 **4** 项（`check-css-governance`、`check-import-graph`、`check-surface-parity`、`doc-examples`），终态合计 **`5 + 5 + 4 = 14`** 项；`scripts/check-ordinary-e2e-workflow.test.mjs` 按现有 CI（`.github/workflows/ci.yml:61`）保持单跑并在票 15 单独列证；同步 `apps/engine/test/plugin-manifests.test.mjs`（`.mjs`！）与 `apps/engine/test/write-boundaries.test.ts` |

---

## 第三部分：Theo 分层文档、技能与随包交付链治理

> `AGENTS.md` = 全局环境变量（精简红线与触发指针）；`.agents/skills/` = 仓库开发按需行动脚本（不随用户库发布）；`notes/` = 现行持久规范与架构事实；`skills/` = 随产品安装到用户资料库的交付技能。

| 资产与消费者 | 重构动作、唯一写者与验收 |
| --- | --- |
| `AGENTS.md`（全仓库 Agent） | 票 14 精简更新 4 条全局红线与指针（保留零兼容/资源/测试/授权/复用/`zh-modern-web-guidance`），不复制规则表 |
| `.agents/skills/huhu-frontend-iron-laws/`（`SKILL.md` <= 120 行 + 6 份 `references/`）与 `dev-huhu-mode`/`dev-ui-design`（仓库开发 Agent） | 票 14 新建前端铁律按需技能并从后两者链接，23 条 `huhu/*` ID 与图/CSS 门禁全部出自唯一登记表 |
| `.agents/skills-hub/dev/notes/`（10 份 `context/*.md` + 2 份 `errors/*.md`） | 票 14 将 `design-system.md` 升格为现行规范正文，更新全部 10 `context`（11 插件）与 2 `errors`（保留历史失败证据） |
| `skills/{README.md,huhu-dev/**}` 与 `skills/huhu-guide/`（随产品安装到用户资料库） | 票 14（在票 13 固定终态 `oxlint.config.ts` 后）重写 `huhu-dev` 内置接入表与 `skills/README.md:34–41`，落地 `doc-examples.test.mjs` 验正例可解析/类型通过/新 `oxlint` 通过且反例必败；`skills/huhu-guide/` 默认只验读（仅若检出过时前端路径则纳入票 14 同步修正）；**票 15 由 Lead 独占核验** `apps/cli/scripts/bundle-skills.ts`、`apps/desktop/scripts/{before,after}-pack.cjs`、`apps/server/scripts/package.mjs`（或同 SHA CI 制品）、`packages/vault/src/bundled-skills.ts` 索引与 SHA、隔离测试库首装再同步及离线手册可读（绝不改用户真实资料库） |
| `README.md`、`docs/{workbench,mcp,upstream/ledger}.md`、`.github/pull_request_template.md` | 票 14 同步更新并以票 13 的 `check-surface-parity.mjs --pr-body` 验模板正反例 |
