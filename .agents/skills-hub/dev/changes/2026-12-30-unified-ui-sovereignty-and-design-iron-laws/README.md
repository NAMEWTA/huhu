# Huhu 前端 UI 统一主权、架构铁律与产品设计治理

> **状态：R4 终审对齐中（未实施）。** 已历经三轮独立 Codex (`gpt-6.3-astra`, `max`) 对抗性审查（[R1 报告](adversarial-review-codex-r1.md)、[R2 报告](adversarial-review-codex-r2.md)、[R3 报告](adversarial-review-codex-r3.md)），并已逐项收口 R3 全部 5 项 Blocker（B1–B5）、4 项 Major（M1–M4）与 1 项 Minor（N1）。尚未修改任何产品源码、Lint 配置、SKILL 或项目文档。
>
> **代码基线**：Huhu `integrate/workbench-completion-20261226` @ `baee356006626117fbca933002e81aacd39973e3`（2026-12-30）
> **上游参考基线**：`pingdotgg/t3code` @ `a0f0224f053bc1bab4e0479a58e897f01dbd134f`（本地检出于 `temp/sources/t3code`）

## 核心目标

把 Huhu 当前分散在 **11 个内置插件（615 个生产 TS/TSX [206 TS + 409 TSX，121,316 LF]、63 个 CSS [11,588 LF]）**、**`packages/workbench`（123 个 TS/TSX [21,426 LF]、49 个 CSS [4,103 LF]）** 与 **`packages/workbench-app`（15 个 TS/TSX [1,696 LF]）** 中的全部前端界面与样式，以**零兼容、直接替换**方式完整收回至 **`packages/ui/`** 统一管控；把全部非渲染客户端逻辑沉淀为无 React / 无 DOM 的 **`packages/client-runtime/`**；参考 T3 Code 的多入口闭环、跨端零欠账、六条前端架构铁律、七条产品设计铁律、标准化工作区 Oxlint 插件包（**`packages/oxlint-plugin-huhu/` + `oxlint.config.ts`**）以及 Theo 的 `AGENTS.md` / `SKILL.md` 分层治理模型，形成可直接落地且阶段清晰、零循环、零过渡开关的完整重构 Change。

## 阅读顺序

| 文档 | 内容与职责 |
| --- | --- |
| [需求简报 brief.md](brief.md) | 痛点根因、精确量化现状盘点（含 158 件受影响插件测试 [+2 shared 测试]、4 editor 测试与 12 桌面测试/夹具总账）、T3 Code 上游事实 vs Huhu 适配对照、在途 Change 交接矩阵 |
| [架构与取舍决定 decisions.md](decisions.md) | D01–D17 全部架构、阶段包图与按票串行第三方依赖锁、终态无环与全锁单版本解耦、9 层 CSS（含 `vendor.ok-properties`）、标准化 Oxlint、原子门禁切换、构建与文档取舍 |
| [目标架构蓝图 architecture.md](architecture.md) | 包依赖 DAG、`packages/ui/` 全部 13 个直接目录（含 `styles/` 与 `vendor/` 出边）的单向层级与精确引擎独占表（含 `echarts-for-react/esm/core.js`）、`packages/client-runtime/` 可注入端口与双编译根、9 层 CSS 与三投影产出校验 |
| [前端架构与产品设计铁律 design-and-product-iron-laws.md](design-and-product-iron-laws.md) | 多入口闭环、跨端零欠账、6 条前端架构铁律、7 条产品设计铁律（含 Safe 明文隔离、多阶段离场守卫、统一 160 权重口径与实机反证） |
| [Lint 门禁与文档 SKILL 治理蓝图 lint-and-governance-blueprint.md](lint-and-governance-blueprint.md) | 标准化 `packages/oxlint-plugin-huhu/`（23 条 `huhu/*` 规则 + `RuleTester` + 批处理沙箱）+ `oxlint.config.ts` + `check-import-graph.mjs` + `check-css-governance.mjs` + `check-surface-parity.mjs`（源码校验）+ 30 旧/3 新脚本+1 共享库+14 项终态根 Node 测试总账 + Theo 文档治理 |
| [行为规格 spec.md](spec.md) | 正式行为契约、S1–S10 场景、AC01–AC18 验收清单、文件级冻结同版采样器与双基线、现状证据 |
| [实施计划 plan.md](plan.md) | 15 张无环切片票的依赖 DAG（含 `12 → 13 → 14 → 15` 原子收口顺序）、完整规格覆盖矩阵（S1–S10 / AC01–AC18）、Lead 串行依赖锁与共享写者边界、实时资源准入与串行验收 |
| [实施票据 tasks/](tasks/) | `01`–`15` 独立可认领切片票 |
| [对抗审查记录 R1](adversarial-review-codex-r1.md) / [R2](adversarial-review-codex-r2.md) / [R3](adversarial-review-codex-r3.md) | Codex `gpt-6.3-astra (max)` 三轮独立对抗性审查历史原件 |

## 架构变化一图总览（终态包级无环 DAG）

```mermaid
flowchart LR
  subgraph Contracts["共享契约包（前端可达子图零 React / 零 DOM / 零 Node）"]
    contracts["@huhu/contracts\n(前端纯子路径: DesktopHost / vault-time / DTO\n后端专用子路径: renderer-assets 等仅 Node 侧消费)"]
  end

  subgraph Backend["纯后端与共享定义（零 React / 零 UI / 零 CSS）"]
    plugins["plugins/11 builtins\n(engine + shared + manifest\n含 mail/desktop-attachments 运行时值\n与 tasks/home-widget)"]
    engine["apps/engine + apps/server + apps/cli"]
    editorMain["@huhu/editor\n(./link-preview-main 主进程桥)"]
  end

  subgraph EditorUI["独立富文本基座（零 @huhu/ui 反向依赖）"]
    editorUi["@huhu/editor\n(./rich, ./reading, ./comments-panel,\n./compact-reference, ./ok-explorer)"]
  end

  subgraph Frontend["统一前端主权层"]
    runtime["@huhu/client-runtime\n(无 React/DOM · 严禁根导出\n可注入端口 · query-core · 状态 · 能力位 · BiDi)"]
    ui["@huhu/ui\n(单一前端视觉与交互主权 · 13 直接目录)\nthemes/static/fonts/styles → foundation → primitives\n→ layout → bindings → surfaces → shell / features → app"]
  end

  subgraph Hosts["薄宿主入口（同 PR 对齐）"]
    desktopMain["apps/desktop/main & preload"]
    desktop["apps/desktop/renderer"]
    web["apps/web"]
    android["apps/android (C5 规划)"]
  end

  contracts --> plugins --> engine
  contracts --> desktopMain
  editorMain --> desktopMain
  plugins -. "仅 mail/desktop-attachments" .-> desktopMain
  ui -. "仅 @huhu/ui/theme-catalog 与\n@huhu/ui/static/window-error-page" .-> desktopMain

  contracts -. "仅环境无关纯子路径" .-> runtime
  contracts -. "仅环境无关纯子路径" .-> ui
  plugins -. "仅 ./shared 与 ./manifest" .-> runtime
  plugins -. "仅 ./shared 与 ./manifest" .-> ui
  runtime --> ui
  editorUi -. "受控渲染子路径\n(由 ui/surfaces/editor-chrome 注入宿主控件)" .-> ui
  ui --> desktop
  ui --> web
  runtime --> desktop
  runtime --> web
  contracts -. "跨语言协议样本" .-> android
  runtime -. "纯状态对账样本" .-> android
```

## 票据一览（15 张 · 零循环依赖 · 无过渡开关）

| 编号 | 切片 | 核心交付 |
| --- | --- | --- |
| [01](tasks/01-client-runtime-foundation.md) | Client Runtime 基座、纯契约提取与集成项目登记 | 新建无 React/DOM `@huhu/client-runtime`（真实基础子路径、无空入口、分离生产/测试 tsconfig、目标子图对齐 `@tanstack/query-core@5.101.2`、显式临时 emit 原生 Node 装载）、登记 `tests/integration/` 跨包集成项目、整理 `@huhu/contracts` 前端纯子路径（含 `desktop-host`）、提取 85 条插件 UI→engine 类型边、补 5 插件 `./shared`（`tools` 目录化并同步 `deepseek.test.ts` 等全部 9 处调用方及 `URL` 环境边界）并切断 `notes/shared/wiki*` 与 `tasks/shared/references`（拆 `ui-shared.test.ts` 候选断言进 runtime） |
| [02](tasks/02-lint-and-static-gates-engine.md) | 标准化 Oxlint 插件包与图/CSS 门禁引擎 | 新建 `packages/oxlint-plugin-huhu/`（23 条 `huhu/*` 规则、`allowImportingTsExtensions` + `erasableSyntaxOnly`、共置 `RuleTester` 单测与批处理沙箱测试）+ `scripts/check-{import-graph,css-governance}.mjs`（共享多跳 CSS 层解析器，含 `styles/`/`vendor/` 出边与 `echarts-for-react/esm/core.js` 精确白名单）+ 文档样例格式契约（不改动现有生产 `oxlint.json` 与 `check-lint-rules.mjs`） |
| [03](tasks/03-ui-primitives-sovereignty-and-slots.md) | 基础层、原语主权、主题与字体底座 | 建成 `packages/ui/src/{foundation,primitives,themes,static,fonts,styles}/`（含 `observeResize`/`OwnerWindowContext`/`PaneContext` 读口、`SharedTooltip`、虚拟化与 BiDi 原语、纯 `appearance-rules` 求值、Noto/JetBrains 字体源与 `noto-fallback.css`、15 处暗色/Apple 吸收进 `themes.generated.css`、拆 **5** 件超限、拆 `theme.test.ts` 归属、迁移全部 **24 处** `-- ` 理由类型负测至 `test/primitives/primitive-props.type-tests.tsx`；仅锁 03 真实消费依赖，不提前锁 04/06） |
| [04](tasks/04-layered-layout-bindings-and-multiwindow.md) | 五层单责布局与 React 绑定层 | 建成 `packages/ui/src/layout/` 与 `packages/ui/src/bindings/`（Lead 串行接入 `@tanstack/react-query@5.101.2`、DOM/外观/字体/焦点适配器、承接 `theme.test.ts` controller 断言、明定 `VaultScope` [跨断线存活] / `SessionScope` / `WritableGenerationScope` 三寿命与 4 共享桥 + 1 桌面注入槽、`CrossDomainViewSlots`） |
| [05](tasks/05-editor-decycle-and-shared-pierre-surfaces.md) | 编辑器去环（含 3 测试）、OK 属性子层与共享 Pierre 表面 | 消除 `packages/editor → @huhu/ui` 全部 5 条产品边 + **3 份编辑器测试反引**（`document-modal-focus`/`ok-blob-motion.dom`/`page-list-indexes`，同步 `tsconfig{,.host}.json`、`typecheck-projects.test.mjs` 与 `comments-panel-ownership` 拆分，Lead 同步撤 editor 反向边并增 ui 正向边刷新锁文件），迁 `ok-scope-plugin.mjs` 至 `vendor.ok-properties` 并清理旧层头（守住 `RichMarkdownEditor.tsx` ≤ 774 LF）；交付 `surfaces/editor-chrome/` 与完整 `surfaces/pierre/`（含 `FileTree` 清除 Shadow `row.title`）及 2 个真实纯模型导出 |
| [06](tasks/06-shell-chrome-and-system-surfaces.md) | 工作台外壳与系统视图收回 | 收回 `workbench` + `workbench-app` 外壳/系统页至 `shell/` 与 `app/`（Lead 串行接入 `react-grid-layout@2.3.0`），承接 `VaultScope` 草稿域、4 共享桥 + 1 桌面注入句柄、S01 断线切库演算、拆 **4** 件超限，迁 44+18 前端测试并同步 10 个外壳 E2E |
| [07](tasks/07-reclaim-notes-and-editor-surfaces.md) | 收回 Notes 与 Orca PDF | 收回 Notes（138 TS/TSX + 16 CSS）与 Orca PDF（13 件保 SHA-256、规范根 `packages/ui/src/vendor/orca/pdf/*`；Lead 串行接入 `pdfjs-dist` 与 `node-diff3`）、`DocumentSessionConnection`、拆 **8** 件超限、迁 51 项测试并拆分全部 **5 个** Notes 后端值混合测试（含 `explorer-pagination-identity` 入 `tests/integration/notes/`）、同步 7 个 Notes E2E |
| [08](tasks/08-reclaim-tasks-and-automations.md) | 收回 Tasks 与 Automations | 收回两插件 UI + `AutomationPlanFields`（Lead 串行接入 `@xyflow/react` + `elkjs` 及校验时间依赖）、按 `VaultScope`+`WritableGenerationScope` 拆分快速草稿绑定与连接、接 `CrossDomainViewSlots`、拆 **9** 件超限、拆 **3 个**后端值混合测试 + 改 `dispatch-panel.test.tsx` 共享类型、同步 3 个 E2E |
| [09](tasks/09-reclaim-homecli-and-ssh.md) | 收回 HomeCLI 与 SSH | 收回两插件 UI + `TerminalView`（保交接时序与 `@xterm/xterm/css/xterm.css`）+ `surfaces/agent-brands/`（严格限 4 SVG + 2 LICENSE；Lead 串行接入 `@noble/hashes` 至 runtime）、拆 SSH 共享视图与桌面 4 窗 + `SshStartup`（桌面独占注入）、拆 **21** 件超限、迁 8 件 SSH 客户端测试 + 拆 **3 个**后端值混合测试（含 `ssh/web-journey.engine` 入 `tests/integration/ssh/`）与 4 个 E2E |
| [10](tasks/10-reclaim-ledger-mail-and-safe.md) | 收回 Ledger、Mail 与 Safe | 收回三插件 UI、`surfaces/{echarts,mail-editor}/`（Lead 串行接入 `echarts`/`echarts-for-react` [严格子路径 `echarts-for-react/esm/core.js`]/`@tiptap/*`/`parse5`，保留后端仍用依赖）、保 `@huhu/plugin-mail/desktop-attachments` 值导出、Safe 明文零进 Tooltip 红线、拆 **10** 件超限、迁 `safe/personal` 客户端测试 + 拆 `mail/sync-engine` 与改 `pane-save`/`account-dialog` 共享类型、同步 2 个 E2E |
| [11](tasks/11-reclaim-versioning-mcp-and-tools.md) | 收回 Versioning、MCP 与 Tools | 收回三插件 UI（消费 05 的 `surfaces/pierre/` 与真实模型导出）、拆 **2** 件超限、迁 `versioning/remote-auth` 客户端测试 + 拆 `mcp-sources-panel` 入 `tests/integration/mcp/` 与 `git-credentials-package` E2E |
| [12](tasks/12-host-entries-delete-legacy-and-build-wiring.md) | 宿主切换、删旧包、全图闭合与构建/脚本接线 | Lead 独占产品闭合：同批删除 11 插件 UI 依赖/目录并接齐 `ui` 与 `client-runtime` 最终 `shared`/`manifest` 依赖（签发终态全仓无环 + 全锁单版本 `query-core@5.101.2`）、切双端入口（`app/desktop.tsx` 独注 `SshStartup`）、删旧包与全部 `ui` 旧根文件及旧测试（**含同批删除旧 `author-button.type-tests.tsx`**）、更新全部 **12** 个 `apps/desktop/test/*`（含 `renderer-first-paint.test.ts`）+ 1 Web fixture、升级 `check-ok-class-collisions`、`renderer-projection`（附构建终点产出 HTML 9 层校验）、`renderer-first-paint`、`workbench-noto-fonts`、`ok-patches`、`ok-css-build.test.mjs`、`check-plugin-manifests`、`ci.yml` Orca 目录（PR 作业归 13）、`knip.json` 产品项与仅选择冻结采样器 `candidate` 扫描根配置（不改冻结采样逻辑） |
| [13](tasks/13-multi-surface-parity-and-effect-audit-zero-debt.md) | 原子门禁切换、多入口闭环与全仓零债清零 | 单一写者一次替换整套门禁：建 `oxlint.config.ts`、删 `oxlint.json` 及 6 旧 Lint / 6 旧检查与策略脚本、退出旧 3 份脚本测试并落地最小可运行 `scripts/doc-examples.test.mjs`、一次切换根 `package.json` 终态 `lint` 与 **14 项**显式 Node `test` 清单、更新 `knip.json` 工具包与 `oxlint.config.ts` 项、更新 `check-lint-rules.mjs`（23 次独立单规则撤回反证 + 不可自我屏蔽审计）、落地 `check-surface-parity.mjs`（源码 HTML + `--pr-body` + `handlerId`）并接入 `ci.yml` PR 作业、迁 14 处引擎抑制、复核 12 已删旧负测并全仓无参执行 `check-import-graph.mjs` 清零全部残留债务 |
| [14](tasks/14-docs-skills-and-agents-md-overhaul.md) | 文档、SKILL、随包技能与在途交接 | 依赖 13 就绪后落地 `AGENTS.md`、`.agents/skills/huhu-frontend-iron-laws/`、`skills/{README.md,huhu-dev/**}`、以终态文档扩充并复核 `scripts/doc-examples.test.mjs`（不再动根 `package.json` `test` 清单）、PR 模板（以终态 `check-surface-parity.mjs --pr-body` 验证）、10 `context` + 2 `errors` 及 C0–C5 交接清册 |
| [15](tasks/15-integrated-verification-visual-and-e2e-acceptance.md) | 整合验收、三构建投影、同版采样双基线视觉/性能、随包打包与 E2E | Lead 回收 worker 后在单一候选串行执行全套静态/类型/行数/Knip/根 build + 独立 Web build 三份投影与产出 HTML 9 层核验/全量单测（14 项根 Node + Vitest）与 CI 单跑 `check-ordinary-e2e-workflow.test.mjs`/双宿主 E2E（移交 CI 项不计入本机通过数）/冻结同版采样器双基线视觉对比（常规四主题 + 独立 `--a09` 双 SHA）/冻结性能对比与独立随包技能打包/摘要/同步核验 |
