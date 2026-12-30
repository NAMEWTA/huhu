# Huhu 前端 UI 统一主权、架构铁律与产品设计治理（行为规格）

## 问题

Huhu 当前的前端视图与样式分散在 11 个内置插件包（`plugins/*/src/ui/`：615 个生产 TS/TSX [206 TS + 409 TSX，121,316 LF]、63 个 CSS [11,588 LF]、148 个 UI/Orca 测试 [内含 13 件后端值混合与 3 件仅引 engine 类型] 另加 10 个直接引用旧 `workbench` 客户端的引擎测试 = 158 件受影响插件测试，另有 2 件受 shared 重命名影响）、`packages/workbench/`（123 TS/TSX [21,426 LF]、49 CSS [4,103 LF]、44 测试）、`packages/workbench-app/`（15 TS/TSX [1,696 LF]、18 测试）与 `packages/ui/`（127 TS/TSX [16,832 LF]、154 非生成 CSS [含生成表 155]、51 测试目录文件）共 14 个前端相关包中（波及 `editor`/`contracts`/`desktop`/`web`/`engine` 共 19 个既有包）。全仓同时存在 51 个手工 `style-parts`、50 个手工编号 CSS URL 槽、124 处普通固有 HTML 原生 `title=`（及组件透传与 Shadow DOM `row.title`）、37 处静态内联对象样式、30 处裸 `new ResizeObserver`、15 处散落暗色/Apple 选择器、85 条插件 UI→engine 类型边、`packages/editor` ↔ `@huhu/ui` 包环、`ok-scope-plugin.mjs` 生成的表外 `properties.huhu-ok` 层与 59 个待迁移超限文件。分散的包边界、脆弱的 CSS 胶水与缺乏无 DOM 客户端运行时层，持续制造跨模块视觉割裂、布局漂移、多入口遗漏与跨端逻辑分叉。

## 目标体验

- **对最终用户**：全部 11 个业务模块与系统页面呈现完全一致的设计语言、控件手感、可控 Tooltip（Safe 秘密明文严禁进入任意提示浮层）、BiDi 排版、五态诚实回执与三档响应式布局（`Expanded >= 1080` / `Medium 720–1079` / `Compact < 720 CSS px`）；跨越窗口断点、四套主题明暗、三档密度与减少动效下状态与草稿不丢失、零视觉割裂、全部既有业务能力、跨断线草稿保护与多阶段离场守卫 100% 保留。
- **对开发者与 AI Agent**：全仓只有唯一的前端 UI 主权包 `packages/ui/`（13 直接目录单向无环）与无 React/DOM 客户端运行时 `packages/client-runtime/`；11 个 `plugins/<id>/` 彻底净化为纯后端 + 共享契约包；`packages/editor/` 零反向依赖 `@huhu/ui`；标准化工作区插件包 `packages/oxlint-plugin-huhu/`（23 条 `huhu/*` 规则）+ 强类型 `oxlint.config.ts` + `check-import-graph.mjs` + 共享多跳层解析的 `check-css-governance.mjs` / `check-ok-class-collisions.mjs` + `check-surface-parity.mjs`（含真实 CI PR 正文校验）机械拦截全部铁律；`AGENTS.md` 守住全局红线，`.agents/skills/huhu-frontend-iron-laws/` 提供按需操作手册。

## 来源与约束

- 用户 2026-12-30 明确要求（全部 UI 收回 `packages/ui/`、全面参考 T3 Code 建立前端架构与产品设计铁律、参考 T3 Code 建立标准化 Oxlint 约束体系、文档/SKILL/规则零兼容重构、先写完整 Change 并经 Codex `gpt-6.3-astra` `max` 对抗性审查对齐至 GO）。
- 根 [AGENTS.md](../../../../../AGENTS.md) 零兼容原则、本机资源硬上限（最多 4 worktree / 7 会话 / 1 串行验证）与测试职责边界。
- 代码与参考基线：Huhu `integrate/workbench-completion-20261226` @ `baee356006626117fbca933002e81aacd39973e3`；`pingdotgg/t3code` @ `a0f0224f053bc1bab4e0479a58e897f01dbd134f`。
- 完整取舍见 [decisions.md](decisions.md)（D01–D17）、目标架构见 [architecture.md](architecture.md)、架构与产品铁律见 [design-and-product-iron-laws.md](design-and-product-iron-laws.md)、标准化 Oxlint 与治理见 [lint-and-governance-blueprint.md](lint-and-governance-blueprint.md)。
- 历史回归经验承继：保留 `.agents/skills-hub/dev/notes/errors/{css-layering-and-refactor-pitfalls,electron-e2e-and-ui-pitfalls}.md` 全部有效防回归约束。

## 影响关系

- **必须保留的行为不变量**：
  - 11 个内置插件的业务语义、Vault 文件格式、SQLite/JSON 持久化、默认启用与手动启停（停用保留已保存首页卡片布局与原因/恢复入口）、工具开放（含 `plugins/tools` `exposable: false`）与主体授权四维分离；
  - 三寿命会话模型：`VaultScope` 跨断线存活（`bindTaskQuickDraftVault` 保护 A 库待写→断线→provider 卸载→切 B）、`SessionScope`（`DocumentSessionConnection`、`LedgerDeletionConnection`、`MailNotificationConnection`）、`WritableGenerationScope`（`TaskQuickDraftConnection` + 仅由 `app/desktop.tsx` 注入的 `SshStartup`）及跨域按需视图（`PlanScheduleControls`、`TaskRunDetails`、`AutomationPlanFields`）；
  - Mail 双排空离场守卫与 `useMailPaneWidths` 晚到重试、Tasks 提交前草稿刷新与 5s 撤销、Notes 批注单击删除（无假撤销）与 `useDocumentSession` 单会话注册、Safe 按需明文遮蔽与 Web 剪贴板比对清理；
  - 桌面 SSH 4 独立窗与 Web 共享文件 `fileSessionId` hash 会话、`TerminalView` 的 `attachWhenHidden` / 单写者 `claim-handoff` 时序、OK 富文本 `.ok-root`（含 `vendor.ok-properties`）零碰撞、字体三级回退（Noto FontFace → CSS → 非阻塞系统字体）、并发 CSS 失败重试恢复、单图双入口隔离与同版采样器冻结基线预算；
  - 非 UI 后端/主进程共享子路径：`@huhu/plugin-mail/desktop-attachments`（运行时值 `selectedFileFingerprint`）与 `@huhu/plugin-tasks/home-widget`。
- **彻底替换与删除（零兼容）**：删除 `packages/workbench/`、`packages/workbench-app/`、11 个 `plugins/*/src/ui/`、10 份 `plugins/*/tsconfig.ui.json`、旧 `packages/ui/src/` 退役组件/入口/51 `style-parts`/50 样式槽/旧根测试、`BuiltinPluginMeta.cssPrefix`、6 个旧 `scripts/lint-*.mjs`、6 个旧 `scripts/check-{ui-authors,css-*}.mjs` + `ui-author-policy.mjs`、`workbench-access-preloads.ts`、`css-ownership-exceptions.json`、`css-duplicates-baseline.json`、`oxlint.json`（票 13 一次性替换为 `oxlint.config.ts`）。
- **直接消费者同步切换**：19 个既有包 + 2 个新建包（`@huhu/client-runtime`、`@huhu/oxlint-plugin-huhu`）、30 个既有生产脚本 + 3 个新增脚本 + 1 共享库、根 `package.json`（显式 Node 测试清单由原 13 项于票 13 切为终态 14 项，CI 单跑 1 项 `check-ordinary-e2e-workflow.test.mjs`）、`oxlint.config.ts`、`.stylelintrc.json`、`knip.json`、`vitest.workspace.ts`（含 `tests/integration`）、`tsconfig.json`、`.github/workflows/ci.yml`、`.oxfmtrc.json`、全部 158 插件测试 / 2 shared 测试 / 44 workbench / 18 workbench-app / 51 UI / 4 editor 测试 / 12 桌面测试与夹具 / 1 Web fixture / E2E / 视觉采样与全部文档/技能。

## 场景与行为契约

### S1 · 全仓包边界净化、终态包级无环与单一前端主权
- 条件：完成票 12 宿主切换与删旧及票 13 门禁原子切换后执行全图与编译检验。
- 结果：
  - `plugins/*/src/ui/`、10 份 `plugins/*/tsconfig.ui.json`、`plugins/**/*.css`、`oxlint.json` 计数均为 0；11 插件 `package.json` 零 React/UI 依赖（保留 `@huhu/plugin-mail/desktop-attachments` 值导出与 `@huhu/plugin-tasks/home-widget`）；85 条原 UI→engine 类型边收敛为 `contracts` 纯子路径或各插件纯 `src/shared/`（含 `tools/src/shared/` 目录化）且 engine 同步消费。
  - `packages/workbench/` 与 `packages/workbench-app/` 已删除；`packages/editor/` 对 `@huhu/ui` 的值/类型/样式边为 **0**；终态全工作区包图 100% 无环且冻结安装可复现。
  - `packages/client-runtime/` 生产 `tsconfig.json`（`include ["src"]`, `lib: ["ES2023","ES2024.Promise"]`, `types: []`）0 错误且仅消费环境无关 `@huhu/contracts` 纯子路径与目标子图单一版本 `@tanstack/query-core@5.101.2`（票 12 删 `packages/workbench` 后验全锁单版本）、无根导出、无空占位，分别经仓库 TS 加载器（`tsx`/Vitest `node`）及显式临时目录 `tsc --noEmit false` 编译产出纯 ESM 后原生 `node` 实际 `import()` 双重验证；桌面 main/preload 构建元信息零 React/`react-dom`/JSX runtime/渲染子路径引用（含间接导入负测）。
  - `packages/ui/src/vendor/orca/pdf/` 13/13 文件 SHA-256 与 `orca-replay.json` 一致，篡改 1 字节或邻接新增未登记文件均失败。

### S2 · 原语主权、Slot 组合、可控 Tooltip 与 Safe 明文隔离
- 条件：在任意系统页或 11 业务模块渲染基础控件、复合组件与悬浮提示。
- 结果：
  - 基础控件全出 `packages/ui/src/primitives/`，TS `PrimitiveProps` 阻断非法 `className`/`style`（由票 03 `primitive-props.type-tests.tsx` 含 24+ 处 `-- ` 理由断言与可证明放宽的签名负测经 `tsc` 守护），Oxlint `huhu/no-raw-control` / `huhu/no-primitive-restyle` / `huhu/no-primitive-class-leak` 阻断裸控件与内部类泄漏（按生产者区分 `hu-layout-*`/`hu-pane-*`）；原语支持可组合 `ref`/`aria-*`/`data-*`/事件契约。
  - 普通固有 HTML 原生 `title=`（124 处）、组件透传与 `surfaces/pierre/FileTree` Shadow DOM 命令式 `row.title` 全部清零（保留合法 `iframe` 如 `HtmlPreview.tsx`），统一由按窗口与弹层域共享的 Radix `Tooltip`/`SharedTooltip` 承接，不抢焦点、不覆写 `aria-describedby`。
  - **Safe 安全红线**：秘密原值、主密码、恢复值绝不进入 Tooltip、`title`、ARIA 描述、日志或截图；切项/覆盖层/回退/锁库/复制失败/晚到响应后主树与 portal 零残值；Web 剪贴板清理前先核验当前内容仍匹配。

### S3 · 五层单责布局、检视器自适应、多窗安全与 SSH 桌面独占注入
- 条件：在 `Expanded (>=1080)`、`Medium (720–1079)`、`Compact (<720 CSS px，含 719/720、1079/1080、900、390/320)` 缩放主窗/分栏，并测试 Web SSH 文件链接与桌面独立 SSH 4 窗。
- 结果：
  - 逻辑路由、选中与检视器开闭归 `@huhu/client-runtime/navigation`；容器宽度到档位与 Column↔Sheet 映射仅归 `packages/ui/src/layout/`；跨越 720/1080 复用同一内容节点，草稿/选区/滚动/焦点连续不重建。
  - `features/**` 零业务宽度断点与直接 `window.huhuHost`；除 `foundation/observeResize.ts` 外零裸 `new ResizeObserver`（保留池化/批处理/等待者重放/批内退订/异常隔离/`flushSync`/防回环）；除 `foundation/OwnerWindowContext.tsx` 外零裸 `createPortal(..., document.body)`（`KnowledgeControls.tsx` 继续隔离双表单）。
  - SSH 共享视图保留 Web 正确 `fileSessionId` hash 会话与错误库/失效 session 拒绝，不调用原生开窗；桌面 4 独立窗与 `SshStartup` 置于 `features/ssh/desktop-windows/` 并**仅由 `app/desktop.tsx` 懒注入**（`shell/builtin-registry.ts` 与 `app/web.tsx` 全可达边零触达）；`TerminalView` 保持等待零输入、掉线不重领、失败回原窗、隐藏不压 `2×1`、单写者，子窗弹层/测量/焦点归子窗。

### S4 · 9 层 CSS（含 `vendor.ok-properties`）、共享多跳取类、首绘/字体回退与并发重试
- 条件：运行 `pnpm lint`、`pnpm build`（含 `pnpm check:ok-css`）、冷/热首绘与字体降级及弱网并发 CSS 失败重试 E2E。
- 结果：
  - 源码 HTML 与 `layers.css` 首个有效声明在 `pnpm lint`（空 `out/` 目录可运行）中校验一致；实际产出 HTML 与加载图在每次构建终点（根 `pnpm build` 及独立 `pnpm --filter @huhu/web run build`）由 `renderer-projection.mjs` 强制核验，三份构建投影共享同一候选 SHA 与 9 层声明 `@layer theme, tokens, base, vendor, primitives, layout, surfaces, shell, features;`（`charset`/`CSP` 在前，无第 10 顶层；`ok-scope-plugin.mjs` 将上游属性归入 `vendor.ok-properties`，编辑器与字体旧层头全部清理）。
  - `check-css-governance.mjs` 与 `check-ok-class-collisions.mjs` 共享多跳有效层解析器与 TS+TSX 类索引；5 个自有层逐一经直接/子层/单跳/多跳传递注入均触发 A 失败，产出包确含预期来源层，最终 A=0/B=0/C=0；15 处暗色/Apple 选择器入生成主题并保 `@supports`/`forced-colors`/减少透明度/聚焦/非 Apple 回退。
  - 首绘阻塞脚本消费纯 `themes/appearance-rules.ts` 保持 CSP/无缓存/系统偏好/启后同值；字体覆盖 Noto 正常、FontFace 失败退 CSS、两路径均失败不阻塞系统字体（保 `workbench-noto-fonts.test.ts` 与 `noto-font-registration.spec.ts`）；并发共享 CSS 请求失败、取消后迟到与切页重试全通（6 项 CSS 重试/首用 E2E）。

### S5 · 愚钝 UI、三寿命会话桥、跨域视图槽与断线草稿保护
- 条件：桌面/Web 只读与可写会话、停用插件、A 库待写期间断线再切 B 库、并发晚到通知。
- 结果：
  - 非渲染逻辑在 `packages/client-runtime/` 通过无浏览器 Node 测试；React Query/DOM/外观/字体/三寿命会话桥与跨域视图槽在 `packages/ui/src/bindings/` 统一提供。
  - `VaultScope` 承接 `bindTaskQuickDraftVault` 跨断线存活（A 库待写→断线→provider 卸载→切 B 仍阻断或按协议结算）；重连只认匹配库/主体/代次/原键；`SessionScope` 与 `WritableGenerationScope` 按条件挂载且不静态拉入整页；`PlanScheduleControls`/`TaskRunDetails`/`AutomationPlanFields` 经 `CrossDomainViewSlots` 懒注入。
  - 断线切库晚到通知演算验证：旧消息不落新库、未知未读不显 `0`、未授权不发请求；自有前端源码 4 条纪律规则 0 错误。

### S6 · 防御性 BiDi 与有类型截断排版
- 条件：渲染中/英/RTL 混排、RTL 文件名/扩展名、纯数字/无字母文本与超长路径。
- 结果：`<PathText dir="ltr">` 正确保序且复制无隐藏控制符；`<BidiText>` 与 `<IsolatedText>`（`<bdi>`）正确排版；带图标输入框物理 `padding-left`/`padding-right` 零重叠。

### S7 · 动作级多入口闭环、四维授权与真实 CI PR 正文门禁
- 条件：桌面与 Web 可写/只读分别从页面、设置、命令面板、快捷键触发同一动作，并执行 `check-surface-parity.mjs` 及 CI PR 事件校验。
- 结果：
  - 持久化与再打开回读一致；启用意愿 × 实际运行 × 工具开放 × 主体授权四维交叉验证，停用保留卡片布局与恢复入口，保留 `plugins/tools` `exposable: false` 与服务/本地专属负测。
  - 插件命名空间命令与 11 清单（11 模块、6 设置页、6 卡片、10 命令、690 能力声明 + 3 `fileKinds`）真实装载对账；`SHORTCUTS` 稳定 `id`/`handlerId` 无冲突无悬空与设置页同源；CI PR 任务读取真实 PR 正文（空正文也必跑）传给 `check-surface-parity.mjs --pr-body`，缺行/模板占位/无理由豁免必败，非 PR 场景诚实报本地模式，如实标明 Android（C5）规划中。

### S8 · 七条产品设计铁律、多阶段离场守卫与 IME/焦点闭环
- 条件：审查 11 模块与系统页，实跑中文 IME、键盘导航、分级确认、五态恢复与复合离场场景。
- 结果：
  - 零 `Sparkles`、受控文案零 `—`、空值 `<EmptyDash />`、`SettingsRow` 静态描述按统一权重规则 `<= 160` 且 `SettingsGroup` `ReactNode` 窄屏/放大字号无遮挡；标题栏拖动区绝不吞铃铛与行尾控件。
  - Tasks 保 5s 撤销+版本回读+提前完成确认；Notes 批注保单击删除无假撤销；高损删除经 `ConfirmDialog` 取消零写入；`DashboardGrid` 验键盘/指针/Esc 回滚/保存失败/刷新回读；Mail/Tasks/Notes 保留多阶段离场守卫（验*拖动保存中切库→弹窗再编辑→先前失败→原页恢复→重试回读*）；验 `isComposing`/`229`/`defaultPrevented`、`Mod+K`/`Mod+T` 优先级、`F6`/分层 `Esc`/邻项回焦/主指针与辅助触屏分离。

### S9 · `check-source-size` 合规、同版采样冻结性能基线与死代码清零
- 条件：完成 59 个超限文件拆解并纳入 Git 跟踪后执行静态、构建与前后性能对比。
- 结果：`pnpm check:source-size` 0 违规（未改 `a11Baseline`）；`pnpm knip` 0 孤立/未用导出/僵尸依赖（含嵌套 `test/**/*.type-tests.tsx`、`oxlint.config.ts`、`packages/oxlint-plugin-huhu` 删注册必败负测）；`notes-feature-ownership.test.ts` 与 `renderer-entry-receipt.ts` 覆盖包内自引用/转导/CSS/动态边与构建图；对照迁移前同版采样器冻结性能基线满足判退预算，无对应样本不宣称提速。

### S10 · 标准化 Oxlint 反证、Theo 分层文档与随包技能打包交付链
- 条件：运行 `packages/oxlint-plugin-huhu` 全部测试、`scripts/check-lint-rules.mjs`、图/CSS/表面测试、文档样例测试与随包技能打包/安装同步验证。
- 结果：
  - 23 条 `huhu/*` 规则经共置 `RuleTester`、`sandbox-config.test.ts` 与 `check-lint-rules.mjs` **23 次独立单规则撤回反证** + 不可自我屏蔽注释审计 + 生产配置等价性校验全通；`.stylelintrc.json` 无效禁用检测生效。
  - 现行 `AGENTS.md`、`.agents/skills/huhu-frontend-iron-laws/`、存量仓库技能、`skills/{README.md,huhu-dev/**}`、10 `context` + 2 `errors`、`README.md`、`docs/` 与 PR 模板零断链、零过期生产路径；`doc-examples.test.mjs` 验正例解析/类型/终态 `oxlint.config.ts` 通过且反例被拦；票 15 核验真实随包 bundle 索引/SHA、桌面与服务端打包钩子（或同 SHA CI 制品）、隔离测试库首装与再同步及离线 `huhu-guide` 手册可读。

## 验收

- [ ] **AC01**：`plugins/*/src/ui/`、10 份 `plugins/*/tsconfig.ui.json`、`plugins/**/*.css`、`packages/workbench/`、`packages/workbench-app/`、旧 `packages/ui` 退役组件/入口/51 `style-parts`/50 槽/旧根测试、6 旧 Lint + 7 旧检查/策略/预加载、`oxlint.json` 均已删除；11 插件零 React/UI 依赖；`packages/editor` 零依赖 `@huhu/ui`；保留 `@huhu/plugin-mail/desktop-attachments` 值与 `@huhu/plugin-tasks/home-widget`；终态包图 100% 无环。
- [ ] **AC02**：`packages/client-runtime/` 建立完成（生产 `tsconfig.json` `include ["src"]` 无 DOM 且 `types: []` + `tsconfig.test.json`、目标子图对齐 `@tanstack/query-core@5.101.2` 且票 12 删旧后全锁单版本、仅消费环境无关 `@huhu/contracts` 纯子路径、无根导出、无空占位、唯一 `@huhu/contracts/vault-time`），分别经仓库 TS 加载器（Node 零 jsdom）与显式临时目录 `tsc --noEmit false` 编译产出原生 `node import()` 验证通过。
- [ ] **AC03**：`packages/ui/` 13 直接目录（含 `styles/` 与 `vendor/` 出边）单向无环、8 表面精确子路径独占（含 `echarts-for-react/esm/core.js`）、原 `oxlint.json` 后端深路径/跨插件/shared→engine 防护与 Orca 13 件 SHA-256/邻接防篡改均由 `oxlint.config.ts` + `scripts/check-import-graph.mjs` 守护，全部反例被阻断。
- [ ] **AC04**：普通固有 HTML 原生 `title=`（124 处）、组件透传与 `surfaces/pierre/FileTree` Shadow `row.title` 清零（保留合法 `iframe`），静态内联样式、30 处裸 `ResizeObserver`、裸 `createPortal(..., document.body)` 清零；Safe 秘密明文零进 Tooltip/ARIA/日志且切项/锁库后主树与 portal 零残值。
- [ ] **AC05**：`features/**` 零业务宽度断点与直接 `window.huhuHost`；`Expanded`/`Medium`/`Compact` 跨档与 `InspectorHost` 复用节点不丢草稿/选区/滚动/焦点；Web SSH `fileSessionId` 共享链接与桌面独占 `app/desktop.tsx` 注入的 4 窗/`SshStartup` 隔离且 `TerminalView` 交接时序全通。
- [ ] **AC06**：`packages/oxlint-plugin-huhu/`（23 规则 + 共置 `RuleTester` + `sandbox-config.test.ts` + `rule-inventory.test.ts`）与 `oxlint.config.ts`（`categories: correctness/suspicious/perf`、`reportUnusedDisableDirectives: "error"`、`denyWarnings: true`、精确 Schema 键）全仓 0 错误；`check-lint-rules.mjs` 完成生产配置等价性、**23 次独立单规则撤回反证**与不可自我屏蔽注释审计；14 处引擎抑制迁移完成。
- [ ] **AC07**：`.stylelintrc.json`（含 `reportNeedlessDisables`/`reportInvalidScopeDisables`）、共享多跳层解析器、`scripts/check-css-governance.mjs` 10 项全绿；`vendor.ok-properties` 与编辑器/字体旧层头收口完成；15 处暗色/Apple 选择器入生成主题且保聚焦/非 Apple 回退；`scripts/check-ok-class-collisions.mjs` 5 层直接/子层/单跳/多跳碰撞测试全过且构建产物确含预期层，最终 `pnpm check:ok-css` A=0/B=0/C=0。
- [ ] **AC08**：4 条纪律规则在自有前端源码 0 错误；三寿命会话桥（`VaultScope` 跨断线保护 `bindTaskQuickDraftVault`、`SessionScope`、`WritableGenerationScope`）、跨域视图槽与断线切库晚到通知演算全部通过。
- [ ] **AC09**：`huhu/no-sparkles-icon`、`huhu/no-prose-em-dash`、`huhu/max-settings-description-length`（统一权重口径 160/161 边界与 `ReactNode` 实测）、`huhu/require-bidi-on-truncate` 全仓 0 错误；BiDi 原语与物理输入留白（含 RTL 文件名/无控制符复制）全部通过。
- [ ] **AC10**：`scripts/check-plugin-manifests.mjs`（真加载双方注册表）、`scripts/check-surface-parity.mjs`（含 `handlerId` 校验与 CI PR 事件实传 `--pr-body` 正反测）、动作级双宿主闭环与四维授权交叉运行测试通过。
- [ ] **AC11**：全部 59 个超限迁移文件（`03(5)+06(4)+07(8)+08(9)+09(21)+10(10)+11(2)`）拆解并入 Git 跟踪后 `pnpm check:source-size` 0 违规（零改 `a11Baseline`；保留 `RichMarkdownEditor.tsx` 774 LF 未增长）。
- [ ] **AC12**：`pnpm typecheck`（含 `packages/client-runtime` 双编译根、`packages/oxlint-plugin-huhu` 严格编译根、`typecheck-supplemental.mjs`、`check-type-project-coverage.mjs`、`check-workspace-type-roots.mjs` 与票 03 `primitive-props.type-tests.tsx` 24+ 处断言与签名放宽负测）全仓 0 错误。
- [ ] **AC13**：`pnpm knip` 零孤立文件、零未用导出、零僵尸依赖通过（含嵌套 `type-tests`、`oxlint.config.ts`、`packages/oxlint-plugin-huhu` 删注册负测）。
- [ ] **AC14**：根 `pnpm build` 与独立 `pnpm --filter @huhu/web run build` 均通过，Desktop/嵌入式 Web/独立 Web 三份构建投影同源校验（含产出 HTML 9 层序且空输出/改序/旧产物顶替均失败），桌面 main/preload 元信息零 React（含负测），`renderer-projection.mjs` 精确文件+目录前缀从 Web 根遍历全边零触达桌面源码，首绘/字体三级回退与 6 项并发 CSS 失败重试 E2E 通过，对比冻结同版采样器性能基线满足判退预算。
- [ ] **AC15**：158 插件受影响测试（148 UI/Orca [含 13 后端值混合 + 3 仅引 engine 类型] + 10 旧客户端引擎测试）+ 2 shared 测试、44 workbench + 18 workbench-app + 51 UI 测试目录文件（区分 46 测试 / 1 类型负测 / 4 辅助）+ 4 editor 去环测试 + 12 桌面测试/夹具（含 `renderer-first-paint.test.ts`）+ 1 Web fixture + 11 个插件各自的测试集合 + `tests/integration/` 跨包集成项目 + 根终态 14 项显式 Node 测试清单在 `pnpm test` 全绿（另单独跑通 `scripts/check-ordinary-e2e-workflow.test.mjs`）。
- [ ] **AC16**：Playwright E2E 在 Desktop 与 Web 覆盖 11 模块、系统页、插件启停、四维授权、三档边界、多阶段离场守卫、分级确认、IME/焦点与 SSH 弹窗（诚实分平台记录 Windows 合成事件与 Linux `HUHU_UI09_IME` 原生 IME、`pnpm e2e` 与 `pnpm e2e:packaged`；移交 CI 未在本机实跑的项明确标未运行，**绝不计入本机通过数**）。
- [ ] **AC17**：迁移前与候选版本均用**同一版增强取证采样器**运行命名视觉对比（`ui-sovereignty-r1` 四主题明暗 × 三密度 × 719/720/900/1079/1080/390/320/字号缩放/减少动效，按键核对且禁止候选刷新基准）及独立 `--a09` 双真实构建 SHA 对比（无两份不同真实 SHA 时如实标未完成，不擅自提交伪造）。
- [ ] **AC18**：根 `AGENTS.md`、`.agents/skills/huhu-frontend-iron-laws/`、存量仓库技能、`skills/{README.md,huhu-dev/**}`（`doc-examples.test.mjs` 以终态 `oxlint.config.ts` 验过）、10 `context` + 2 `errors`、`README.md`、`docs/`、PR 模板（以终态 `check-surface-parity.mjs --pr-body` 验过）、C0–C5 交接清册全部完成，且票 15 交付独立随包技能 bundle/打包/SHA/隔离库首装再同步/离线手册核验结果（无产物项记未运行）。

## 实现决定

详见 [decisions.md](decisions.md)（D01–D17）、[architecture.md](architecture.md) 与 [lint-and-governance-blueprint.md](lint-and-governance-blueprint.md)。

## 验证决定

- **前置同版取证工具与基线冻结**：Lead 在票 01 改产品码前先补齐并固定视觉与性能取证采样器，在保留旧构建上采齐基线，票 15 用同一采样器复测对比。
- **职责分层**：开发期仅跑定向单测与沙箱/阶段子图校验；全仓终验仅在票 15 回收所有 worker 后由 Lead 在单一候选上串行跑一次；报告分列成功/失败/跳过/未运行/执行中及平台，未运行项不计入通过。

## 范围之外

- 不修改任何后端插件的持久化文件格式、SQLite Schema 或能力业务语义。
- 不在本 Change 实施 C0–C5 新产品功能或代理记账未交付原型（按 [brief.md](brief.md) §4 在票 01/12/14 做好核树与活动路径交接）。
- 不引入 `babel-plugin-react-compiler` 或 `oxlint-tsgolint`；不修改 `packages/editor/src/vendor/open-knowledge/` 上游源码与用户真实资料库数据。

## 现状证据

- 代码基线：`integrate/workbench-completion-20261226` @ `baee356006626117fbca933002e81aacd39973e3`（2026-12-30）。
- 完整量化清点、158 插件测试、13 后端值混合 + 3 仅引类型测试、4 editor 反引测试、12 桌面测试/夹具、30 既有+3 新增生产脚本+1 共享库、终态 14 项根 Node 测试清单、59 超限文件与 85 引擎类型边见 [brief.md](brief.md) §2、[lint-and-governance-blueprint.md](lint-and-governance-blueprint.md) §2.6、[R1 附录](adversarial-review-codex-r1.md)、[R2 第五节](adversarial-review-codex-r2.md) 与 [R3 第四、五节](adversarial-review-codex-r3.md)。
- 上游参考证据：`temp/sources/t3code` @ `a0f0224f053bc1bab4e0479a58e897f01dbd134f`。
