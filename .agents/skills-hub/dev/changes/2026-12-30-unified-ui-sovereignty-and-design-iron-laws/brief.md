# 需求简报：Huhu 前端 UI 统一主权、架构铁律与产品设计治理

## 1. 背景与用户原始意图

Huhu 当前采用“内置插件（11 个 `plugins/<id>/`）”模式组织后端能力与前端模块。该模式在引擎侧（能力注册、生命周期、默认启停、权限隔离）实现了良好的高内聚；但所有内置插件均由同一作者维护，将 **React 视图与 CSS 样式分散在 11 个插件包以及 `packages/workbench`、`packages/workbench-app`、`packages/ui` 共 14 个前端相关包中**（直接波及 `editor`、`contracts`、`desktop`、`web`、`engine` 合计 **19 个既有工作区包**），持续制造视觉与交互割裂：

- 2026-12-07 的 `architecture_2026-12-07-core-ui-plugin-contract`（UI08）曾试图在**保留 `plugins/*/src/ui/`** 的前提下，仅用静态作者检查脚本（`scripts/check-ui-authors.mjs`）阻挡样式越界；但实践表明，只要业务页面、样式表和客户端状态继续分散在 14 个包里，设计与实现就天然存在两套语境、重复的布局判断、膨胀的样式胶水与跨端分叉风险。
- 2026-12-30 用户明确决策并补充要求：
  1. **前端 UI 全部收回**：将全部前端界面代码与样式统一收回至 `D:\Document\code\huhu\packages\ui`，由单一设计系统与前端主权层统一管控，消除审美与视觉割裂。
  2. **深度参考 GitHub T3 Code**：基于 `pingdotgg/t3code`（核对提交 `a0f0224f053bc1bab4e0479a58e897f01dbd134f`）的前端架构、多入口闭环与跨端对齐实践以及 Theo 的 `AGENTS.md` / `SKILL.md` 分层治理模型，形成适用于 Huhu 的完整铁律（包含架构铁律与产品设计铁律）。
  3. **标准化 Oxlint 约束体系**：参考学习 T3 Code 的 `oxlint-plugin-t3code/` 与 `vite.config.ts` Lint 配置，基于 Huhu 当前 `oxlint 1.93.0` + `Node v24` 建立规范化的工作区 Oxlint 插件包（`packages/oxlint-plugin-huhu/`）与强类型根配置（`oxlint.config.ts`），配合跨文件导入图检查、Stylelint/PostCSS 门禁与多表面对账脚本机械拦截。
  4. **重构式改变、零兼容**：相关的文档、代码、SKILL、项目规则约束与 Lint 门禁均可做彻底重构，**无需任何旧接口、兼容别名、双写或过渡开关**。
  5. **先立完整 Change 并经独立对抗性审查**：本轮不实施产品代码，先写出完整 Change，经 `tools-herdr-core` 派发 Codex `gpt-6.3-astra` (`max`) 多轮对抗性审查与修订对齐至 GO。

## 2. 当前代码库量化审计（2026-12-30 @ `baee3560`）

以下生产文件数据按 Git 跟踪/未跟踪清单（`git ls-files -co --exclude-standard`）与字节级 LF 统计，过滤 `vendor/`、`generated` 与测试文件（注：`scripts/check-source-size.mjs` 运行时对 `src/` 下已跟踪文件按 TSX 450 / TS 500 / CSS 400 LF 校验且**不自动排除** `src/` 内的共置测试文件；下表为生产源码盘点，完整核对原件见 [R1 附录二、三](adversarial-review-codex-r1.md) 与 [R2 第五节](adversarial-review-codex-r2.md)）：

### 2.1 前端代码、样式、测试与超限文件分布

| 目录归属 | 生产 TS + TSX | 生产 TS/TSX LF | 生产 CSS 数 / LF | 超限文件数 | 插件 UI/Orca 测试（+ 客户端消费者） | 现状问题 |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| `plugins/automations/src/ui/` | 12 + 21 (33) | 4,784 | 1 / 345 | 1 | 9 | 与引擎同包；混合 `scan.test.ts`（`PlanDirectory.tsx` 468） |
| `plugins/homecli/src/ui/` | 23 + 53 (76) | 16,907 | 8 / 2,106 | 9 | 8 | 8 TSX + `homecli.css` (702) 超限、4 品牌 SVG + 2 LICENSE、15 engine 类型边、混合 `workbench-tools.test.ts` |
| `plugins/ledger/src/ui/` | 6 + 43 (49) | 10,843 | 3 / 830 | 5 | 7 | 缺 `./shared` 导出、直接引 ECharts |
| `plugins/mail/src/ui/` | 15 + 33 (48) | 9,539 | 5 / 1,013 | 3 | 9 | 25 engine 类型边、缺 `./shared`、Tiptap/parse5、混合 `sync-engine.test.ts` & `pane-save.test.tsx` |
| `plugins/mcp/src/ui/` | 3 + 9 (12) | 3,250 | 1 / 201 | 2 | 5 | 缺 `./shared`、`McpSourcesPanel` 835 / `ToolPolicyCatalog` 696、混合 `mcp-sources-panel.test.ts` |
| `plugins/notes/src/ui/` | 60 + 78 (138) | 24,206 | 16 / 2,322 | 8 | 51（含 5 Orca PDF） | `vendor/orca/pdf/` 13 件、`shared/wiki*.ts` 跨引 `@huhu/vault`、`DocumentSession.ts` 809、5 个后端值混合测试（含 `explorer-pagination-identity`） |
| `plugins/safe/src/ui/` | 6 + 9 (15) | 3,709 | 1 / 377 | 2 | 1（+1 客户端测试） | 缺 `./shared`、`PersonalWorkspace` 923 / `EntryEditor` 643、`personal.engine.test.ts` 引旧 client |
| `plugins/ssh/src/ui/` | 26 + 86 (112) | 24,803 | 12 / 2,205 | 11 | 30（+8 客户端测试） | 10 TSX + `ssh.css` (481) 超限、22 engine 类型边、桌面 4 窗混排、8 件 engine 测试引旧 client、2 个后端值混合测试（`shortcuts` + `web-journey.engine`） |
| `plugins/tasks/src/ui/` | 39 + 49 (88) | 16,053 | 12 / 1,639 | 7 | 23 | 9 engine 类型边、`shared/references.ts` 转导 workbench、`xyflow`/`elkjs`、混合 `task-drafts-engine`/`task-graph-scene` |
| `plugins/tools/src/ui/` | 3 + 4 (7) | 855 | 1 / 77 | 0 | 1 | 缺 `./shared`（单文件 `src/shared.ts` 须迁为目录）、4 engine 类型边 |
| `plugins/versioning/src/ui/` | 13 + 24 (37) | 6,367 | 3 / 473 | 0 | 4（+1 客户端测试） | 7 engine 类型边、`useFileHistory`/`useGitPage` 调 `useNarrowNavigation`、`remote-auth.engine.test.ts` 引旧 client |
| **11 个插件 UI 合计** | **206 + 409 (615)** | **121,316** | **63 / 11,588** | **48** | **148 UI/Orca + 10 旧客户端 = 158**（另含 2 个 shared 重命名测试） | **67 文件/85 engine 类型边 + 258 文件/428 相对 shared 边 + 6 相对 manifest 导入；148 内含 13 件后端值混合测试 + 3 件仅引 engine 类型 UI 测试** |
| `packages/workbench/src/` | 49 + 74 (123) | 21,426 | 49 / 4,103 | 5 | 44（`test/` 43 + `SshHostGrants.test.tsx`） | 混合纯运行时与外壳 UI；4 个 `shell/style-parts/*.css`；`AutomationPlanFields.tsx` (638) 属自动化域 |
| `packages/workbench-app/src/` | 10 + 5 (15) | 1,696 | 0 / 0 | 0 | 18 | 维护 **50 个不同 CSS URL 槽**（`feature-skin.ts` 30 槽编号至 102、`access-skin.tsx` 9 槽编号至 110、`workspace-skin.ts` 11 槽） |
| `packages/ui/src/` | 58 + 69 (127) | 16,832 | 154 / 8,271（含生成表 155） | 6 | 51（46 `.test` + 1 `.type-tests.tsx` + 4 辅助） | `styles/index.css`（83 LF / 78 imports）、88 `styles/components/*.css`、47 `style-parts/*.css`、14 `*-entry.css` |
| **待迁移超限文件总计** | — | — | — | **59** | — | **精确分配：03(5) + 06(4) + 07(8) + 08(9) + 09(21) + 10(10) + 11(2) = 59** |
| `packages/editor/src/`（保留） | 50 + 20 (70) | 5,717 | 7 / 5,946 | 1（单列） | 4（反向引 UI 测试） | 反向依赖 `@huhu/ui`（5 条产品边 + 3 份测试 + `comments-panel-ownership`）；`ok-scope-plugin.mjs` 生成表外 `properties.huhu-ok` 层；`RichMarkdownEditor.tsx` 774 LF 留原路径不得增长 |
| `apps/desktop/src/renderer/` + `apps/web/src/` | 4 + 3 (7) | 1,098 | 1 / 113 | 0 | **12**（桌面 10 测试 + 2 夹具）+ 1（Web fixture） | 宿主入口含登录/错误/加载壳；桌面测试另有 12 文件（含 `renderer-first-paint.test.ts`）引用旧样式与契约 |

### 2.2 对照 T3 Code 与 Huhu 铁律检出的存量违规与技术债（AST 精确口径）

| 检查维度 | 精确复算值 | 口径说明与典型反例位置 |
| --- | --- | --- |
| 原生 `title` 提示框 | JSX `title=` 共 **789 处 / 321 文件**（普通固有 HTML **124 处 / 80 文件**、合法 `iframe` **1 处**、组件 prop **664 处**）+ Shadow DOM 命令式 `row.title`（`FileTree.tsx:185–196`） | 组件 prop 含 `Dialog`(213)/`EmptyState`(102)/`SettingsRow`(87)/`Button`(46)，部分透传到底层原生 `title`；仅 `notes/viewers/HtmlPreview.tsx:183–187` 的 `iframe` 保留 `title` |
| JSX 内联 `style={{ ... }}` | 文本 **69 处 / 42 文件**（直接对象字面量 56 / 31，含静态字面量 37 / 18 [其中 editor 6]）+ 类型断言与命令式 DOM 写入 | 如 `notes/viewers/FileViewer.tsx:91,105`、`mail/MailModuleMailbox.tsx:394`、`U/appearance-rules.ts:69–70` |
| 裸 `new ResizeObserver(...)` | **30 处 / 27 文件** | 插件 15（含 `homecli/workspace-inspector-layout.ts:54`）、UI 11、workbench 4；统一收敛至 `foundation/observeResize.ts` |
| 宽度/媒体查询泄漏 | 关键词文本 **43 处 / 22 文件**（插件 16、UI 18、workbench 9） | 区分业务宽度断点（全清零）与合法媒体偏好（色板/动效/DPR/强制颜色）；`createPortal` 直接调用 1 处（`notes/KnowledgeControls.tsx:132–160`） |
| `use*Effect` 直接调用 | **803 处 / 333 文件**（含保留 `editor` 42 处） | 须按目标范围消除非外部同步调用并为合法外部同步补充 `-- <原因>` |
| 双向排版 `dir=` | JSX 属性仅 **5 处 / 4 文件**（文本 9，另 4 处位于插件后端） | 补齐词频 `textDirection()`、`<PathText>`、`<BidiText>`、`<IsolatedText>`、`<MiddleTruncate>` 与物理输入留白校验 |
| 散落主题/暗色选择器 | **9 处 `[data-mode="dark"]`** + **6 处 `[data-theme="apple"]`**（合计 **15 处**） | `review.css`（8 暗色）、`window-title-bar.css`（1 暗色 + 1 Apple）、`button-base`/`panel-card`/`titlebar-search`（含否定选择器）/`module-rail`（5 Apple） |
| 历史 CSS 豁免与基线 | `css-duplicates-baseline.json` 登记 **0 条**（`duplicates: {}`）；`css-ownership-exceptions.json` **29 条**；`css-class-exceptions.json` **10 组** | 彻底删除前两份文件，缩窄第 3 份为按包/路径/生成者限定的 6 组真第三方类 |
| 既有引擎抑制 & 类型负测格式 | 插件 engine 现有 **14 条** `huhu-scheduling/*` 抑制注释（8 插件 12 文件）；`author-button.type-tests.tsx` 含 **24 处** 无 `-- ` 分隔符的 `@ts-expect-error` | 票 03 迁移 24 处类型负测（保留全部 variant/aria/根/子入口断言），票 12 随删旧出口同删旧 `author-button.type-tests.tsx`，票 13 迁移 14 处引擎抑制 ID 并复核 |
| 插件 UI 跨边界依赖与后端测试 | **67 文件 / 85 条**相对 `../engine/*` 类型边；**5 个插件**缺 `./shared`；**10 份** `tsconfig.ui.json`；**10 件**引擎测试引旧 `workbench` 客户端；148 内含 **13 件**后端值混合测试 + **3 件**仅引 engine 类型 UI 测试 | 票 01 提取契约、补 `./shared`、`tools/src/shared.ts` 目录化并登记 `tests/integration/`；票 07–12 全账拆分与迁移全部 158 插件测试（另列 `tools/test/deepseek.test.ts` 与 `tasks/test/ui-shared.test.ts`） |
| 桌面主进程耦合与脚本分母 | 4 处 `@huhu/workbench` 类型导入（5 个类型名）+ 1 处深路径 `themes/index.js` + `window-error-page.ts`；**30 个既有生产脚本 + 3 个新增脚本 + 1 个共享库**；根 `package.json:11` 原显式 **13** 项 → 终态 **14** 项（另 CI 单跑 1 项 `check-ordinary-e2e-workflow.test.mjs`） | 详见 [architecture.md](architecture.md) §1 与 [lint-and-governance-blueprint.md](lint-and-governance-blueprint.md) §2.6 |

## 3. T3 Code 上游参考映射（严格区分上游事实与 Huhu 适配）

所有参考均直接核对 `https://github.com/pingdotgg/t3code` 提交 `a0f0224f053bc1bab4e0479a58e897f01dbd134f`：

| T3 Code 上游事实（精确源码指针） | Huhu 本地适配选择与差异说明 |
| --- | --- |
| [`AGENTS.md:39–84`](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/AGENTS.md) & [`docs/internals/01_architecture.md:19–80`](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/docs/internals/01_architecture.md)：默认原则 + 按场景查手册；强调多实例隔离、服务授权、意图持久化与副作用完成分离 | Huhu 采用 Theo 的“环境变量（`AGENTS.md`）/ 按需脚本（`SKILL.md`）”组织法；保留 Huhu 既有插件/授权契约，补齐同类型多实例隔离、请求已接受但结算晚到与翻译/错误回退验证 |
| [`docs/internals/10_web-ui.md:5–66`](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/docs/internals/10_web-ui.md)、[`ComposerBanner.tsx:45–144`](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/apps/web/src/components/chat/ComposerBanner.tsx)、[`vite.config.ts:800–836`](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/vite.config.ts)：上游 `shadcn/no-restyle` 允许 `layout` 类，Slot 可传 `className`，导出 `Surface`/`Root`/`Content`/`Actions`/`Scroll` | **Huhu 本地加严**：全原语 TS+Lint 禁止 `className`/`style`，布局全部归父级 `Stack`/`Inline`/`Grid` 或 `.layout.css`；补齐可组合 `ref`、`aria-*`、`data-*` 与事件契约，统一导出 `Banner.*`/`Card.*`/`Dialog.*`/`SettingsGroup.*`/`Inspector.*`/`Row.*`/`EmptyState.*` |
| [`shared-tooltip.tsx:35–625`](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/apps/web/src/components/ui/shared-tooltip.tsx)：基于 Base UI 每 Provider 共享浮层且可退回普通组件 | **Huhu 适配**：沿用 `@radix-ui/react-tooltip` 实现每窗口/弹层域共享锚点与计时器的 `SharedTooltip`（不宣称绝对零实例开销）；严禁将 Safe 明文密码/密钥传入任意 Tooltip |
| [`observeResize.ts:19–108`](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/apps/web/src/lib/observeResize.ts)：按所属 Window 池化观察者、按订阅批处理、同目标新订阅仅向等待者重放同尺寸、批内退订立即失效、异常隔离、最后释放、`flushSync` | **完整移植核心语义**至 `packages/ui/src/foundation/observeResize.ts`，并保留终端 `fit` 与画布重排防回环保护 |
| [`useStableCallback.ts:3–18`](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/apps/web/src/hooks/useStableCallback.ts)：仅用于逃出组件的边界，commit 期刷新；上游另开启 React Compiler + `no-manual-memo` | Huhu 暂不启 React Compiler（[D11](decisions.md#d11--暂不启用-babel-react-compiler以-oxlint-react-规则--usestablecallback-替代)，不从上游编译器推导本地自动缓存收益）；`useStableCallback` 落地于 `foundation/`，并要求异步流程在发起时捕获目标标识，防切库/切任务后向新对象提交 |
| [`textDirection.ts:9–111`](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/packages/shared/src/textDirection.ts)：句级+词频多数表决、平局回退全文与首词、纯数字无方向、Markdown 排除代码、`textDirectionIsolate` 配 `POP_DIRECTIONAL_ISOLATE`；上游窄栏独立文件名用 `auto` | 移植核心算法至 `@huhu/client-runtime/text/direction`；**Huhu 本地选择**：路径与技术文件名统一 `<PathText dir="ltr">`，并以 RTL 文件名/扩展名/混排/无字母/复制不含控制符样例专项验证 |
| [`11_mobile-layout.md:13–73`](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/docs/internals/11_mobile-layout.md)：移动端 600/720 pt 与 Nitro 控件 | **Huhu 桌面+Web 适配**：工作区根容器可用宽度 `720 / 1080 CSS px` 三档（`Expanded` / `Medium` / `Compact`），主窗、独立窗、分栏与缩放分别实测 |
| [`16_performance-regressions.md:83–109`](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/docs/internals/16_performance-regressions.md) & [`18_client-parity.md:5–39`](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/docs/internals/18_client-parity.md)：前后可比性能基线与全端同 PR 对齐 | 迁移前先用**同版增强取证工具**冻结性能与视觉基线；当前交付实测覆盖 Desktop 与 Web，如实登记 Android（C5）规划中 |
| [`oxlint-plugin-t3code/`](https://github.com/pingdotgg/t3code/tree/a0f0224f053bc1bab4e0479a58e897f01dbd134f/oxlint-plugin-t3code) & [`vite.config.ts:395–900`](https://github.com/pingdotgg/t3code/blob/a0f0224f053bc1bab4e0479a58e897f01dbd134f/vite.config.ts)：独立 TypeScript 插件包、1 规则 1 文件 + 配套测试、`categories: correctness/suspicious/perf` 全 `error` 或显式注释 `off` | **全面对标升级**：新建 `packages/oxlint-plugin-huhu/`（23 条规则 + `oxlint/plugins-dev` `RuleTester` + 批处理沙箱）与根 `oxlint.config.ts`；将跨文件与 CSS 规则合理分配至 `check-import-graph.mjs` 与 `check-css-governance.mjs` |

## 4. 与在途 Change 的现行状态与交接矩阵

经核对现行变更文档，当前仓库存在两组在途方案（且已有部分真实交付，绝不能只在出现第 12 个插件时才重排）：
- [`2026-12-28-accounting-firm-books`](../2026-12-28-accounting-firm-books/README.md)：票 01–08 仍为原型，**票 09（`Tools` 插件）已接入基线并经定向验证**，票 10（外部消费者）暂缓；其 `design.md:10` 仍指向旧 Ledger UI。本 Change 票 11 收回现有 `Tools` 界面时，严守其无跨插件调用、无额外 CLI/MCP/HTTP 开放边界，不拿未来账套充当当前业务数据。
- [`2026-12-27-huhu-next-architecture-program`](../2026-12-27-huhu-next-architecture-program/README.md)：共 **43 票、50 条直接依赖、8 层**（含原有 C0 的 11 票），与本 Change 存在共享写者。

**强制协调机制**：Lead 在 **票 01 开工前** 与 **票 12 切换前** 各核对一次候选分支树。若本 Change 先合，由票 14 向各成员 Lead 交付精确的活动路径映射表与重定基验收清单；若某成员先合，立即按其实际增删文件/能力/依赖边（例如 C1 若合入且 09 消费 08 的 ELK 适配，当场加边或前置共享适配）与测试分母更新对应票据，严禁恢复已退役功能：

| 在途项目与依据 | 必须交接的接口与冲突点 |
| --- | --- |
| **C0** `2026-12-25-issue-2026-12-23-fixes/design.md:29` | 票 04/06/09 完整承接多行标签、标题栏、二级导航与 SSH 树修复，保留全部原实机反馈验收 |
| **C1** `2026-12-27-homecli-unified-ai-herdr-substrate/design.md:79` | 票 08/09 共享 `surfaces/xyflow/` 的 ELK 布局适配能力（若 C1 先合则在核树时当场加边或前置）；任务图与 Agent 图各持独立选择与过期请求判定；终端身份归唯一所有者 |
| **C2** `2026-12-27-dual-surface-agent-gateway-and-cli-skills/spec.md:34` | 票 06/14 同步网关页与随包技能入口，以当时实际交付的随包机制为准，不提前删现有同步也不恢复已退役同步 |
| **C3** `2026-12-27-standalone-long-term-memory-plugin/spec.md:33` | C3 将清理旧 Knowledge/Wiki 等 46 项能力。C3 先合则重算票 07 范围、懒分块与回归用例；本 Change 先合则交付新删除路径与 `features/memory` / `domains/memory` 落点 |
| **C4** `2026-12-27-tasks-omni-inbox-issue-console-refactor/spec.md:35` | 通知深链从旧 `workbench.tsx` 迁至新 `packages/ui/src/shell/` 与 `bindings/` 装配，票 06/08 保留同一动作、回执与离场守卫 |
| **C5** `2026-12-27-e2e-relay-remote-access-and-thin-client-foundation/design.md:5,9` | 旧注册表与 `cssPrefix` 将删除；票 12/13 与 C5 交接按需启用、设备能力位及跨语言对账样本归属（Kotlin 仅读取 JSON/契约样本，严禁直接 import TS 包） |
