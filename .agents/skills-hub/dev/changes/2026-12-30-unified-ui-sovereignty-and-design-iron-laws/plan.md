# Huhu 前端 UI 统一主权、架构铁律与产品设计治理实施计划

- **目标**：按 [spec.md](spec.md) 与 [decisions.md](decisions.md)（D01–D17），以零兼容、无过渡开关方式完成全仓前端 UI 收回至 `packages/ui/`、无 React/DOM `packages/client-runtime/` 建立、标准化 `packages/oxlint-plugin-huhu/` + `oxlint.config.ts` 原子门禁切换及 Theo 分层文档/技能重构，并通过单一候选串行终验。
- **共享上下文**：
  - 行为规格：[spec.md](spec.md) · 决策台账：[decisions.md](decisions.md)（D01–D17） · 架构蓝图：[architecture.md](architecture.md)
  - 架构与产品铁律：[design-and-product-iron-laws.md](design-and-product-iron-laws.md) · 标准化 Oxlint 与治理：[lint-and-governance-blueprint.md](lint-and-governance-blueprint.md)
  - 历史对抗审查：[R1 报告](adversarial-review-codex-r1.md) · [R2 报告](adversarial-review-codex-r2.md) · [R3 报告](adversarial-review-codex-r3.md)
- **接续点**：当前处于 Change R4 终审对齐阶段（未授权实施）。获得实施授权后，Lead 先完成**文件级冻结同版采样器与基线检查点**，随后按 15 票无环 DAG（21 条严格递增有向边，含 `12 → 13 → 14 → 15` 原子收口链路）推进。实施进展记录于各 `tasks/<NN>-*.md` 与同名 `evidences/<NN>-<slug>.md`（规划期不预建占位报告；全 Change 完成后汇总根 `evidence.md`）。
- **交付点**：本地整合分支完成全部 15 张票据并通过 [15](tasks/15-integrated-verification-visual-and-e2e-acceptance.md) 单一候选串行验收（提交、推送、PR 或发布另按授权执行）。

---

## 迁移前文件级同版采样器冻结与基线检查点（票 01 改动产品码前由 Lead 独占执行 · 解决 R3 M4）

1. **候选分支与在途 Change 核对**：核查 `HEAD` 是否已合入 [brief.md](brief.md) §4 列出的 C0–C5 或代理记账新改动；若已有新增/删除文件、能力或跨插件消费边（如 C1 先合导致 09 消费 08 的 ELK 适配），当场同步调整票据边与测试分母。
2. **文件级冻结同版采样器（含预登记新旧两套目录扫描根配置），再采旧构建基线**：
   - Lead 在票 01 之前一次性补齐并冻结 `scripts/visual.mjs`、`tests/visual/{visual,widths,a09-matrix}.spec.ts`、共享视觉采样代码、性能采样脚本及**预登记的 `old` / `candidate` 两套 CSS/目录扫描根配置**，记录上述全部文件的路径与 SHA-256 摘要（**后续票 12 仅选择预登记的 `candidate` 扫描根配置，严禁修改冻结采样逻辑文件**）；
   - 采样器覆盖 `719/720`、`900`、`1079/1080`、`390/320`、四主题明暗、三密度、减少动效、字号放大，以 `宿主 + 实际容器宽度 + 主题 + 模式 + 密度 + 动效 + 字号 + 场景` 配对（登记构建 SHA 与构建日志为来源字段），分离像素对照、计算样式、操作回读与仅候选新增场景；
   - 在**保留的迁移前旧构建**上用该同一版采样器采集：
     - 冻结性能基线（登录、首页、普通笔记、首开 Wiki/PDF/任务图、反复切换；分离冷启动/后台同步/首次与重复；记录成功/失败数、JS/CSS/worker 请求与字节、延迟分布、切换后 heap/DOM/监听器趋势及判退预算）；
     - 命名视觉基线：`pnpm visual:baseline ui-sovereignty-r1 --no-build --themes claude,apple,notion,vercel`（保留旧构建、SHA 与构建日志）及独立 `--a09` 基线（传真实 `VISUAL_DESKTOP_APP`/`VISUAL_BUILD_SHA`/`VISUAL_BUILD_LOG`）。

---

## 诚实的跨仓整合边界（按消费票串行锁依赖 · 原子门禁切换 · 源码/产出分离）

本重构横跨 19 个既有包、新建 2 个包、615 插件 UI 文件、30 既有+3 新增生产脚本+1 共享库、158 插件受影响测试（+2 shared 测试）、44+18+51 前端测试、4 editor 去环测试、12 桌面测试/夹具与 1 Web fixture。严禁兼容转发壳、临时双入口、过渡开关或提前添加 `ui → 旧插件` 成环：
- **阶段 A（纯契约/集成项目登记、标准化门禁包、按票串行锁第三方依赖与编辑器去环，票 01–05）**：
  - **票 01**：Lead 登记独立跨包集成项目 **`tests/integration/`**（同步 `vitest.workspace.ts`、`tests/integration/tsconfig.json` 与 `check-workspace-type-roots.mjs`）、仅公布 `@huhu/client-runtime` 真实基础出口（无空占位）、对齐目标子图 `@tanstack/query-core@5.101.2`（与 `packages/editor` 一致；旧 `packages/workbench` `^5.107.1` 留待票 12 删旧包后收口为全锁单版本）、纳入 02 预交 devDependencies 并串行锁文件；
  - **票 02**：只建 `packages/oxlint-plugin-huhu/`、共享 `scripts/lib/css-layer-graph.mjs` 与新独立脚本，**不改**现有生产 `oxlint.json` 与 `scripts/check-lint-rules.mjs`；
  - **按消费票串行锁第三方依赖（Lead 独占写 `packages/ui/package.json`、`packages/client-runtime/package.json` 与 `pnpm-lock.yaml`，并发业务票绝不同时写同一清单）**：票 03 仅锁 03 真实消费项（含 `react-dom`）；票 04 接 `@tanstack/react-query@5.101.2`；票 05 同批撤 `packages/editor → @huhu/ui`（含 5 条产品边 + 3 份编辑器测试）并增 `ui → editor`、`client-runtime` 的 `diff@9.0.0` 及 2 个 versioning 纯模型；票 06 接 `react-grid-layout@2.3.0`；票 07 接 `pdfjs-dist@6.3.289`（`ui`）与 `node-diff3@^3.2.1`（`client-runtime`）；票 08 接 `@xyflow/react@12.12.0`+`elkjs@0.12.1` 及 `date-fns`/`@date-fns/tz`；票 09 接 `@noble/hashes@2.4.0`（`client-runtime`）；票 10 接 `echarts@5.6.0`/`echarts-for-react@3.0.6`/`@tiptap/*`/`parse5@8.1.1`（保留后端仍用依赖）。
- **阶段 B（外壳与 11 域收回，票 06–11）**：07–11 消费插件 `./shared` 与 `./manifest` 在阶段期由独立阶段目标解析环境验证已交付子图（绝不改生产别名或提前造 `ui → 旧插件` 环）；每域均获得本域 `packages/client-runtime/test/domains/<id>/`、`tests/integration/<domain>/` 与旧插件测试拆分/删除写权；同步拆解全部 59 个超限文件。
- **阶段 C（产品与全图闭合 → 原子门禁切换 → 终态文档/样例收口，票 12 → 13 → 14）**：
  - **票 12（产品、全图与构建闭合）**：Lead 在同一批变更中删除全部 11 插件旧 UI 依赖/目录与 `workbench`/`workbench-app`/旧 `ui` 退役文件及旧根测试（含旧 `author-button.type-tests.tsx`），接齐 `packages/ui` 与 `packages/client-runtime` 对插件 `./shared`/`./manifest` 的真实依赖与冻结锁文件，签发**终态 100% 全仓无环 + 全锁单版本 `query-core`**；完成双端入口（`app/desktop.tsx` 独注 `SshStartup`）、共享多跳 `check-ok-class-collisions`、`renderer-projection`（附构建终点产出 HTML 层校验）、`renderer-first-paint`、`workbench-noto-fonts`、全部 **12** 个桌面测试/夹具与仅选择冻结采样器 `candidate` 扫描根配置（票 12 属未发布中间整合点，不强跑已被删路径影响的旧 `check-css-duplicates`）；
  - **票 13（原子门禁切换与全仓零债清零）**：单一写者一次创建 `oxlint.config.ts`、删除 `oxlint.json` + 6 旧 Lint + 6 旧检查/策略脚本、退出旧 3 份测试（`check-css-layers`/`ui-author-vendor`/`ui-author-fixtures` + `fixtures/ui-author.mjs`）并落地最小可运行 `scripts/doc-examples.test.mjs`、一次切换根 `package.json` 终态 `lint` 与 **14 项**显式 Node `test` 清单、更新 `scripts/check-lint-rules.mjs`（23 次独立单规则撤回反证 + 不可自我屏蔽审计）、落地 `check-surface-parity.mjs`（源码 HTML + `--pr-body` + `handlerId`）并接入 `ci.yml` PR 作业、迁 14 处引擎抑制并全仓无参执行 `check-import-graph.mjs` 与 `pnpm lint`；
  - **票 14（终态文档、SKILL、样例扩充与在途交接）**：在票 13 终态门禁就绪后重写 `AGENTS.md`、建 `.agents/skills/huhu-frontend-iron-laws/`、重写 `skills/{README.md,huhu-dev/**}`、用终态文档扩充验证 `scripts/doc-examples.test.mjs`、验证 PR 模板正反例、更新 `notes/` 并交付 C0–C5 交接清册。
- **阶段 D（单一候选集中终验，票 15）**：Lead 回收全部 worker 后在同一候选串行执行全套验收、根 build + 独立 Web build 三份构建投影、同版采样器视觉/性能双基线对比、CI 单跑工作流测试与独立随包打包核验。

---

## 15 票无环依赖 DAG（21 条严格递增有向边）

```mermaid
flowchart TD
  T01["01 client-runtime + 纯契约 + 集成测试项目"]
  T02["02 标准化 Oxlint 包 + 图/CSS 引擎"]
  T03["03 foundation + primitives + themes + fonts"]
  T04["04 layout 五层布局 + bindings 三寿命绑定"]
  T05["05 editor 去环(含3测试) + ok-properties + Pierre"]
  T06["06 shell 外壳与系统视图收回"]
  T07["07 收回 Notes + Orca PDF"]
  T08["08 收回 Tasks + Automations"]
  T09["09 收回 HomeCLI + SSH"]
  T10["10 收回 Ledger + Mail + Safe"]
  T11["11 收回 Versioning + MCP + Tools"]
  T12["12 宿主切换 + 删旧 + 全图闭合 + 构建接线"]
  T13["13 原子门禁切换 + 多入口闭环 + 全仓零债"]
  T14["14 文档 + SKILL + 终态样例校验 + 交接"]
  T15["15 单一候选全量验收 + 三投影 + 视觉/性能 + 随包"]

  T01 --> T03
  T02 --> T03
  T01 --> T04
  T03 --> T04
  T04 --> T05
  T04 --> T06
  T05 --> T07
  T05 --> T08
  T05 --> T09
  T04 --> T10
  T05 --> T11
  T06 --> T12
  T07 --> T12
  T08 --> T12
  T09 --> T12
  T10 --> T12
  T11 --> T12
  T12 --> T13
  T13 --> T14
  T13 --> T15
  T14 --> T15
```

> **注**：DAG 仅表达源码交付依赖，**不暗示重负载测试或构建可并行运行**；全机始终一次只运行 1 项重负载任务。

### 票据总表与唯一写者边界（含 59 个超限文件、第三方依赖串行锁与全部测试分配）

| 票据 | 核心交付、超限数与测试分工 | 直接依赖 | 唯一写入边界（Lead 串行队列写共享包清单/锁文件） |
| --- | --- | --- | --- |
| [01](tasks/01-client-runtime-foundation.md) | 无 React/DOM `@huhu/client-runtime`（真实基础出口、双 tsconfig、目标子图对齐 `5.101.2` `query-core`、临时 emit 原生 Node 装载、测试传输工厂）、登记 `tests/integration/`、纯 `@huhu/contracts` 子路径（含 `desktop-host`）、85 条 UI→engine 类型边提取、5 插件 `./shared`（`tools` 目录化并同步全部调用方）、切 `notes/shared/wiki*` 与 `tasks/shared/references`（拆 `ui-shared.test.ts` 至 runtime） | 无（先过冻结检查点） | `packages/client-runtime/{package.json,tsconfig*.json,src/[!d]**,test/[!d]**}`、`tests/integration/{tsconfig.json,README.md}`、`vitest.workspace.ts`、`packages/contracts/{package.json,src/{desktop-host.ts,纯子路径}}`（不含 `builtin-plugin-meta.ts`）、`plugins/*/src/{shared,engine}/**`（仅 DTO/纯解析抽取）与 `plugins/tools/{src/ui/**,test/deepseek.test.ts}`（仅改 `shared` 路径）、`plugins/*/package.json`（仅增 `./shared`）、`plugins/tasks/test/ui-shared.test.ts`、Lead 锁根锁文件（含 02 devDeps） |
| [02](tasks/02-lint-and-static-gates-engine.md) | 工作区包 `packages/oxlint-plugin-huhu/`（23 规则 + `allowImportingTsExtensions` + 共置 `RuleTester` + `sandbox-config.test.ts` + `rule-inventory.test.ts` + `config.ts`）、共享 `scripts/lib/css-layer-graph.mjs`、`scripts/check-{import-graph,css-governance}.{mjs,test.mjs}`、`.stylelintrc.json`、文档样例契约（不改生产 `oxlint.json` 与 `check-lint-rules.mjs`） | 无 | `packages/oxlint-plugin-huhu/**`、`scripts/lib/css-layer-graph.mjs`、`scripts/check-{import-graph,css-governance}.{mjs,test.mjs}`、`.stylelintrc.json` |
| [03](tasks/03-ui-primitives-sovereignty-and-slots.md) | `foundation/` + `primitives/`（通用 Tooltip/焦点/虚拟化/BiDi，不含 `FileTreeSurface`）+ `themes/`（纯求值 + 15 暗色/Apple 入 `themes.generated.css`）+ `static/window-error-page.ts` + `fonts/`（含 `noto-fallback.css` + JetBrains Mono）+ `styles/{layers,core,tokens,base,vendor-overrides}.css` + `test/primitives/primitive-props.type-tests.tsx`（全 24+ 断言与签名放宽负测）；拆 **5** 件超限；**仅锁 03 真实消费依赖** | [01](tasks/01-client-runtime-foundation.md)、[02](tasks/02-lint-and-static-gates-engine.md) | `packages/ui/src/{foundation,primitives,themes,static,fonts}/**`、`packages/ui/src/styles/{layers,core,tokens,base,vendor-overrides,themes.generated}.css`、`packages/ui/scripts/gen-themes.ts`、`packages/ui/test/{primitives/**,helpers/{render-ui,fake-animate}.ts,theme.test.ts,workbench-noto-fonts.test.ts}`、Lead 仅锁 03 真实依赖（含 `react-dom`）与导出 |
| [04](tasks/04-layered-layout-bindings-and-multiwindow.md) | `layout/`（720/1080 档位、`WorkspaceShell`、`InspectorHost`、`MasterDetailPane`、`PageLayout`、`PaneContextProvider`）+ `bindings/`（React Query `5.101.2`、DOM/外观/字体/剪贴板/焦点适配器、`HostCapabilities`、三寿命 `VaultScope`/`SessionScope`/`WritableGenerationScope` 与 4 共享桥+1 桌面注入槽、`CrossDomainViewSlots`） | [01](tasks/01-client-runtime-foundation.md)、[03](tasks/03-ui-primitives-sovereignty-and-slots.md) | `packages/ui/src/{layout,bindings}/**`、`packages/ui/test/{layout,bindings}/**`、Lead 串行增 `@tanstack/react-query@5.101.2` 至 `packages/ui/package.json` 与锁文件 |
| [05](tasks/05-editor-decycle-and-shared-pierre-surfaces.md) | 消除 `packages/editor → @huhu/ui` 5 产品边 + **3 份编辑器测试反引**（`document-modal-focus`/`ok-blob-motion.dom`/`page-list-indexes`，同步 `tsconfig{,.host}.json`、`typecheck-projects.test.mjs` 与 `comments-panel-ownership` 拆分），Lead 同步去反边并增 `ui → editor` 刷新锁；迁 `ok-scope-plugin.mjs` 至 `vendor.ok-properties` 并清旧层头（守 `RichMarkdownEditor.tsx` ≤ 774）；交付 `surfaces/editor-chrome/` + 完整 `surfaces/pierre/`（含 `FileTree` 清 Shadow `row.title`）与 2 个真实纯模型导出 | [04](tasks/04-layered-layout-bindings-and-multiwindow.md) | `packages/editor/{package.json,tsconfig*.json,src/**,build/{ok-scope-plugin.mjs,typecheck-projects.test.mjs},test/{document-modal-focus.test.tsx,ok-blob-motion.dom.test.tsx,page-list-indexes.test.tsx,comments-panel-ownership.test.ts}}`、`packages/ui/src/surfaces/{editor-chrome,pierre}/**`、`packages/ui/test/surfaces/{editor-chrome,pierre}/**`、`packages/client-runtime/{src,test}/domains/versioning/{review-diff-model,commit-graph-model}*`、Lead 锁清单与锁文件 |
| [06](tasks/06-shell-chrome-and-system-surfaces.md) | 收回 `workbench` + `workbench-app` 外壳与系统页至 `shell/` 与 `app/`（Lead 串行接 `react-grid-layout@2.3.0`），承接 `VaultScope` 草稿域、4 共享桥+1 桌面注入句柄、S01 断线切库演算、拆 **4** 件超限、迁 44+18 前端测试；同步 10 个外壳 E2E | [04](tasks/04-layered-layout-bindings-and-multiwindow.md) | `packages/ui/src/{shell,app}/**`、`packages/ui/test/shell/**`、10 个外壳 E2E spec、Lead 串行增 `react-grid-layout@2.3.0` 至 `packages/ui/package.json` 与锁文件 |
| [07](tasks/07-reclaim-notes-and-editor-surfaces.md) | 收回 Notes + Orca PDF（13 件保 SHA-256；Lead 串行接 `pdfjs-dist@6.3.289` 与 `node-diff3@^3.2.1`）、`DocumentSessionConnection`、拆 **8** 件超限、迁 51 测试并拆分全部 **5** 个 Notes 后端值混合测试（含 `explorer-pagination-identity` 入 `tests/integration/notes/`）；同步 7 个 Notes E2E | [05](tasks/05-editor-decycle-and-shared-pierre-surfaces.md) | `packages/ui/src/{features/notes,surfaces/pdf,vendor/orca/pdf}/**`、`packages/client-runtime/{src,test}/domains/notes/**`、`packages/ui/test/{features/notes/**,notes-feature-ownership.test.ts}`、`tests/integration/notes/**`、原 `plugins/notes/test/**`（拆分/迁出清理）、7 个 Notes E2E、Lead 串行锁 `pdfjs-dist`/`node-diff3` 与 `./domains/notes` |
| [08](tasks/08-reclaim-tasks-and-automations.md) | 收回 Tasks + Automations + `AutomationPlanFields`（Lead 串行接 `@xyflow/react@12.12.0`+`elkjs@0.12.1` 及 `date-fns`/`@date-fns/tz`）、按 `VaultScope`+`WritableGenerationScope` 拆分快速草稿绑定与连接、接 `CrossDomainViewSlots`、拆 **9** 件超限、拆 **3** 个后端值混合测试 + 改 `dispatch-panel.test.tsx` 共享类型；同步 3 个 E2E | [05](tasks/05-editor-decycle-and-shared-pierre-surfaces.md) | `packages/ui/src/{features/{tasks,automations},surfaces/xyflow}/**`、`packages/client-runtime/{src,test}/domains/{tasks,automations}/**`、`packages/ui/test/features/{tasks,automations}/**`、`tests/integration/{tasks,automations}/**`、原 `plugins/{tasks,automations}/test/**`（拆分/迁出清理）、3 个 E2E、Lead 串行锁 `xyflow`/`elkjs`/`date-fns` 与域导出 |
| [09](tasks/09-reclaim-homecli-and-ssh.md) | 收回 HomeCLI + SSH + `TerminalView`（保交接时序）+ `surfaces/agent-brands/`（Lead 串行接 `@noble/hashes@2.4.0` 至 `client-runtime`）、拆 SSH 共享视图（Web `fileSessionId`）与桌面 4 窗+`SshStartup`（桌面独注）、拆 **21** 件超限、迁 **8** 件 SSH 旧客户端测试 + 拆 **3** 个后端值混合测试（`homecli/workbench-tools`、`ssh/shortcuts`、`ssh/web-journey.engine` 入 `tests/integration/ssh/`）；同步 4 个 E2E | [05](tasks/05-editor-decycle-and-shared-pierre-surfaces.md) | `packages/ui/src/{features/{homecli,ssh},surfaces/{xterm,agent-brands}}/**`、`packages/client-runtime/{src,test}/domains/{homecli,ssh}/**`、`packages/ui/test/features/{homecli,ssh}/**`、`tests/integration/{homecli,ssh}/**`、原 `plugins/{homecli,ssh}/test/**`（改接/拆分/迁出清理）、4 个 E2E、Lead 串行锁 `@noble/hashes` 与域导出 |
| [10](tasks/10-reclaim-ledger-mail-and-safe.md) | 收回 Ledger + Mail + Safe、`surfaces/{echarts,mail-editor}/`（Lead 串行接 `echarts`/`echarts-for-react`/`@tiptap/*`/`parse5`）、保 `@huhu/plugin-mail/desktop-attachments` 值导出、Safe 明文零进 Tooltip、拆 **10** 件超限、迁 **1** 件 Safe 客户端测试 + 拆 `mail/sync-engine` 与改 `pane-save`/`account-dialog` 共享类型；同步 2 个 E2E | [04](tasks/04-layered-layout-bindings-and-multiwindow.md) | `packages/ui/src/{features/{ledger,mail,safe},surfaces/{echarts,mail-editor}}/**`、`packages/client-runtime/{src,test}/domains/{ledger,mail,safe}/**`、`packages/ui/test/features/{ledger,mail,safe}/**`、`tests/integration/{ledger,mail,safe}/**`、原 `plugins/{ledger,mail,safe}/test/**`（改接/拆分/迁出清理）、2 个 E2E、Lead 串行锁表面依赖与域导出 |
| [11](tasks/11-reclaim-versioning-mcp-and-tools.md) | 收回 Versioning + MCP + Tools（消费 05 的 `surfaces/pierre/` 与真实模型导出）、拆 **2** 件超限、迁 **1** 件 Versioning 客户端测试 + 拆 `mcp-sources-panel`；同步 `git-credentials-package` E2E | [05](tasks/05-editor-decycle-and-shared-pierre-surfaces.md) | `packages/ui/src/features/{versioning,mcp,tools}/**`、`packages/client-runtime/{src,test}/domains/{versioning,mcp,tools}/**`（排除 05 的 2 模型）、`packages/ui/test/features/{versioning,mcp,tools}/**`、`tests/integration/{versioning,mcp,tools}/**`、原 `plugins/{versioning,mcp,tools}/test/**`（改接/拆分/迁出清理）、1 个 E2E、Lead 串行锁域导出 |
| [12](tasks/12-host-entries-delete-legacy-and-build-wiring.md) | Lead 独占产品闭合：同批删 11 插件旧 UI 依赖/目录并接齐 `ui` 与 `client-runtime` 终态依赖（**签发全仓无环 + 全锁单版本 `query-core`**）、切双端入口（`app/desktop.tsx` 独注 `SshStartup`）与 `builtin-registry.ts`、删 `workbench`/`workbench-app`/旧 `ui` 文件与旧根测试（**含旧 `author-button.type-tests.tsx`**）、改 `builtin-plugin-meta.ts`、迁全部 **12** 个 `apps/desktop/test/*`（含 `renderer-first-paint.test.ts`）+ 1 Web fixture、更新 `check-ok-class-collisions`（共享多跳）、`renderer-projection`（附构建终点产出 HTML 层校验）、`renderer-first-paint`、`workbench-noto-fonts`、`ok-patches`、`ok-css-build.test.mjs`（清旧导入）、`check-plugin-manifests`、`plugin-manifests.test.mjs`、`ci.yml` Orca 目录（PR 作业归 13）、`knip.json` 产品项、选择冻结采样器 `candidate` 扫描根配置（不改冻结采样逻辑）与公共 2 个 E2E 辅助/2 个 E2E spec | [06](tasks/06-shell-chrome-and-system-surfaces.md)–[11](tasks/11-reclaim-versioning-mcp-and-tools.md) | Lead 排他写产品/宿主/构建/清单/删旧包与全部测试对账（不含旧 Lint/检查删除、`oxlint.json` 切换与 `ci.yml` PR 作业，统一交 13 原子完成） |
| [13](tasks/13-multi-surface-parity-and-effect-audit-zero-debt.md) | **原子门禁切换与全仓零债清零**：建 `oxlint.config.ts`、删 `oxlint.json` + 6 旧 Lint + 6 旧检查/策略脚本、退出旧 3 份测试（`check-css-layers`/`ui-author-vendor`/`ui-author-fixtures` + `fixtures/ui-author.mjs`）并落地最小可运行 `scripts/doc-examples.test.mjs`、一次切死根 `package.json` 终态 `lint` 与 **14 项**显式 Node `test` 清单、更新 `knip.json` 工具包与 `oxlint.config.ts` 项、升级 `scripts/check-lint-rules.mjs`（23 次独立撤回反证 + 不可自我屏蔽审计）、落地 `check-surface-parity.{mjs,test.mjs}`（源码 HTML + `--pr-body` + `handlerId`）并接入 `ci.yml` PR 作业、迁 14 处引擎抑制与有名干跑修复、全仓无参执行 `check-import-graph.mjs` 与清零残留债务 | [12](tasks/12-host-entries-delete-legacy-and-build-wiring.md) | `oxlint.config.ts`、删 `oxlint.json`/旧 Lint/旧检查/旧 3 测试、根 `package.json`（终态 `lint` + 14 项 `test`）、`knip.json`（工具包与 `oxlint.config.ts` 项）、`.github/workflows/ci.yml`（PR 作业）、`scripts/{check-lint-rules,check-surface-parity,check-ui-colors,doc-examples}.{mjs,test.mjs}`、14 处引擎抑制与有名修复清单、前端残留清零 |
| [14](tasks/14-docs-skills-and-agents-md-overhaul.md) | 在 13 终态门禁就绪后：重写 `AGENTS.md`、建 `.agents/skills/huhu-frontend-iron-laws/`、重写 `skills/{README.md,huhu-dev/**}`、以终态文档复核扩展 `scripts/doc-examples.test.mjs`、校验 `.github/pull_request_template.md` 正反例、同步 10 `context` + 2 `errors`、`README.md`、`docs/` 与 C0–C5 交接清册 | [13](tasks/13-multi-surface-parity-and-effect-audit-zero-debt.md) | `AGENTS.md`、`.agents/skills/**`、`skills/{README.md,huhu-dev/**}`（`huhu-guide` 仅检出过期路径时更新）、`scripts/doc-examples.test.mjs`（扩充终态样例）、`.agents/skills-hub/dev/notes/**`、`README.md`、`docs/**`、`.github/pull_request_template.md` |
| [15](tasks/15-integrated-verification-visual-and-e2e-acceptance.md) | Lead 回收所有 worker 后在单一候选串行执行全套验收、根 build + 独立 Web build 三份构建投影与产出 HTML 层核验、全量单测 + CI 单跑 `check-ordinary-e2e-workflow.test.mjs`、冻结同版采样器双基线视觉（常规+独立 `--a09` 双 SHA）与性能对比、独立随包打包/摘要/同步核验，写同名 `evidences/15-*.md` 与根 `evidence.md` | [13](tasks/13-multi-surface-parity-and-effect-audit-zero-debt.md)、[14](tasks/14-docs-skills-and-agents-md-overhaul.md) | 验收执行与 `evidences/` / 根 `evidence.md` |

---

## 完整规格覆盖矩阵（S1–S10 & AC01–AC18 无空行 · 与各票头精准回连）

| 规格条款 / AC | 实现归属 | 验证归属与真实入口 |
| --- | --- | --- |
| S1 / AC01（删旧包/旧 UI/10 `tsconfig.ui.json`/51 `style-parts`/50 槽/`oxlint.json`、`editor` 含 3 测试去环、保非 UI 值导出、终态全仓无环） | 01、05–13 | 05、12、13、15：`check-import-graph.mjs`、`check-plugin-manifests.mjs`、`check-css-governance.mjs`、`pnpm knip`、冻结安装 |
| S1 / AC02（无 React/DOM `client-runtime` 双 tsconfig、目标子图 `5.101.2` + 票 12 全锁单版本 `query-core`、纯 `contracts` 子路径、无根/空导出、唯一 `vault-time`） | 01、05、07–12 | 01、12、15：生产/测试 `tsc`、TS 加载器纯 Node Vitest、显式临时 `tsc --noEmit false` 编译产出原生 `node import()` |
| S1 / AC03（`ui` 13 直接目录含 `styles/`/`vendor/` 出边、8 表面精确子路径含 `echarts-for-react/esm/core.js`、后端深路径/跨插件/shared→engine、Orca 13 件防篡改） | 02、03–13 | 02、12、13、15：`oxlint.config.ts`、`scripts/check-import-graph.{mjs,test.mjs}` |
| S2 / AC04（原语主权、Slot、124 固有 `title=`/透传/`FileTree` Shadow `row.title`/静样式/30 RO/裸 Portal 清零、Safe 秘密零进 Tooltip） | 03、04、05、06–11、13 | 03、05、10、13、15：`oxlint`、`tsc` 负测、Safe portal 残值测试、Tooltip 交互测试 |
| S3 / AC05（5 层布局、720/1080 跨档复节点、`features` 零宽度/宿主泄漏、Web SSH 共享链接与桌面独注 4 窗/`SshStartup`、`TerminalView` 交接） | 03、04、06–13 | 04、09、12、15：`oxlint`、layout 单测、Web 文件 hash 测试、`window-transfer`/`terminal-ownership` E2E |
| S10 / AC06（标准化 `packages/oxlint-plugin-huhu` 23 规则 + 原子切换 `oxlint.config.ts` + 14 引擎抑制 + 23 次独立撤回反证 + 不可自我屏蔽审计） | 02、03、13 | 02、13、15：23 共置 `RuleTester`、`sandbox-config.test.ts`、`scripts/check-lint-rules.mjs` |
| S4 / AC07（9 层 CSS + `vendor.ok-properties`、`.stylelintrc.json` 无效禁用、共享多跳层解析、`check-css-governance` 10 项、15 处暗色/Apple 入主题、OK 5 层多跳碰撞 A/B/C） | 02、03、05、06–13 | 02、03、05、12、13、15：`stylelint`、`check-css-governance.{mjs,test.mjs}`、`check-ok-class-collisions.{mjs,test.mjs}`、`pnpm check:ok-css` |
| S5 / AC08（能力位驱动、4 纪律规则 0 错、三寿命 `VaultScope`/`SessionScope`/`WritableGenerationScope`、跨域视图槽、断线切库演算） | 01、02、04、06–10、13 | 02、04、06、08、13、15：`oxlint`、断线草稿保护测试、双宿主能力裁剪与 S01 断线切库演算测试 |
| S6 & S8 / AC09（去 AI 味、受控文案零 `—`、统一 160/161 权重与 `ReactNode` 实测、BiDi 原语与物理留白） | 01、02、03、07、09、11、13 | 01、03、13、15：`oxlint`、`check-css-governance.mjs`、RTL 文件名/无控制符复制单测与窄屏渲染 |
| S7 / AC10（动作级多入口闭环、四维授权、`handlerId` 映射、`check-plugin-manifests` 真加载、`check-surface-parity` 源码检验 + 票 13 接 CI PR 正文实传） | 01、06、12、13、14 | 12、13、14、15：`check-plugin-manifests.mjs`、`check-surface-parity.{mjs,test.mjs}`、CI 工作流负测与双宿主运行测试 |
| S8（7 条产品铁律：控件选型优先级、标题栏拖动区、按真实可逆性分级确认、五态+看板、多阶段离场守卫、IME/焦点优先级） | 03、06–11、13 | 06–11、13、15：各域单测 + 复合离场守卫/IME/焦点/标题栏 E2E |
| S9 / AC11（59 超限迁移文件拆解并入 Git 跟踪合规 [03/06–11]、票 05 守住保留 `RichMarkdownEditor.tsx` ≤ 774 LF 不增长、零改 `a11Baseline`） | 03、05–11 | 05、12、15：`pnpm check:source-size` |
| S9 / AC12（全仓 `typecheck` + 双/严编译根覆盖 + 24+ 断言类型负测与签名放宽反证） | 01、02、03、05、12 | 01、02、03、05、12、15：各票定向 `tsc` + 15 全仓 `pnpm typecheck`、`check-type-project-coverage.test.mjs`、`typecheck-supplemental.test.mjs` |
| S9 / AC13（死代码与僵尸依赖清零，含嵌套 `type-tests`、`oxlint.config.ts`、`packages/oxlint-plugin-huhu` 删注册负测） | 12、13 | 15：`pnpm knip` |
| S9 / AC14（根 build + 独立 Web build 三份构建投影与产出 HTML 9 层序校验、主进程零 React 负测、`renderer-projection` 含条件分支负测、首绘/字体三级回退、6 项并发 CSS 重试、冻结同版采样器性能对比） | 03、04、05、06、07、09、12 | 05、12、15：`pnpm build`、`pnpm --filter @huhu/web run build`、`renderer-projection.test.mjs`、`notes-feature-ownership.test.ts`、首绘/字体/重试 E2E、冻结性能对照 |
| S9 / AC15（158 插件受影响测试 [148 内含 13 后端值混合 + 3 仅引类型，+ 10 旧客户端] + 2 shared 测试、44+18+51 前端测试、4 editor 测试、12 桌面测试/夹具、1 Web fixture、`tests/integration/` 跨包集成、11 插件各自测试集合、终态 14 项根 Node 测试 + 1 CI 工作流测试） | 01–13（14 扩充 `doc-examples`） | 01–14 各票定向单测；15：`pnpm test` 全量绿灯 + 单跑 `check-ordinary-e2e-workflow.test.mjs` |
| S8 / AC16（Desktop & Web 双宿主 E2E，含 06–12 全部 29 个已分配 spec，诚实分平台，移交 CI 项不计入本机通过数） | 06–12 | 15：`pnpm e2e`（`workers: 1`），诚实区分 Linux `HUHU_UI09_IME` 与 `pnpm e2e:packaged` |
| S8 / AC17（文件级冻结同版增强采样器在迁移前/候选两端采集对比：`ui-sovereignty-r1` 四主题 + 独立 `--a09` 双真实 SHA，禁止改采样逻辑或刷新基准） | 冻结检查点 + 12（仅切预登记候选配置） | 15：`pnpm visual:compare`（常规 + `--a09`）与索引记录 |
| S10 / AC18（Theo 分层 `AGENTS.md` + `huhu-frontend-iron-laws` + `skills/` `doc-examples.test.mjs` + `notes/` + C0–C5 交接 + 独立随包打包/SHA/同步证据） | 02、13、14、15 | 13、14、15：旧路径零残留、零断链、`doc-examples.test.mjs`、PR 模板校验、Lead 随包打包与隔离库同步核验 |

---

## 本机资源快照与实时开工准入分离（遵循根 `AGENTS.md`）

- **历史参考快照（仅作记录，绝不当作开工空位）**：2026-12-30 盘点时本机 Windows 空闲物理内存 34.2 GiB、C 盘可用 56.8 GiB / D 盘可用 511.5 GiB、已有 4 个 Git worktree（已达上限）。
- **每次派发或重负载验证前的强制现场准入**（Lead 实测并记录，不满足即等待或仅回收本任务有权处理的检出/会话，严禁删除归属不明的文件或终止他人任务）：
  1. 现场核对本机所有 Huhu Agent 会话与进程去重计数（含 `hc ls --all` 与非 Core 会话，总存活 ≤ 7）；
  2. `git worktree list --porcelain` 核对全部检出归属（总计 ≤ 4；只读审查不另开检出）；
  3. 逐卷核对仓库、缓存、产物与临时卷可用磁盘 ≥ 40 GiB 且使用率 ≤ 85%（NTFS 如实注明无 inode 指标）；
  4. 核对空闲物理内存：开 worker / 定向单测 ≥ 12 GiB；全仓验证 / 构建 / E2E / 安装 ≥ 20 GiB；
  5. 确认当前全机无其他运行中的重负载验证持有者。
- **验证职责与回收**：实施者只运行本票定向单测（单文件 Vitest）与轻量沙箱验证；全仓套件只在票 15 回收所有临时 worker 后由 Lead 串行跑一次；票 15 结束后按根 `AGENTS.md` 完成全部临时 worker、残留进程与额外检出核验回收。
