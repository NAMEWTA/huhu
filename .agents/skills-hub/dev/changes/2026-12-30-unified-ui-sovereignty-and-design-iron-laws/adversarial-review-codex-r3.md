# 前端 UI 统一主权与设计铁律 · R3 终审关闭核验

**NO-GO。最早的阻塞出现在票 01。** 既有 editor 固定 React Query 5.101.2，workbench 要求 ^5.107.1。票 01 只能改新包和锁文件，却要求此时全仓仅有一个 query-core 版本。按原写权无法同时满足两份清单和验收条件。后续还有域依赖缺写者、编辑器测试断链、票 12 全图检查撞上票 13 才删除的旧负测，以及构建前要求校验产出 HTML 的问题。

| R2 原级别 | Closed | Partial | Open | 总计 |
| --- | ---: | ---: | ---: | ---: |
| Blocker | 2 | 4 | 0 | 6 |
| Major | 3 | 3 | 0 | 6 |
| Minor | 2 | 1 | 0 | 3 |
| 合计 | **7** | **8** | **0** | **15** |

R1 上轮遗留的 17 项中，6 项 Closed、11 项 Partial、0 项 Open。按本轮独立修订动作归为 **5 项 Blocker、4 项 Major、1 项 Minor**。下文用 B1–B5、M1–M4、N1 标识 R3 发现，旧问题沿用原编号。三组数从不同角度描述同一批证据，不能相加。B1–B5 或 M1–M4 仍有一项未消除即不具备 GO 条件。

## 核验对象和范围

- 2026-12-30，Windows，`D:\Document\code\huhu`，`integrate/workbench-completion-20261226` @ `baee356006626117fbca933002e81aacd39973e3`。先查 `git status --short --branch`，分支领先 72 个提交。评的是当前工作区的 23 份修订稿。已有删除项及未跟踪文件不作清理。`temp/sources/t3code` 对应 `a0f0224f053bc1bab4e0479a58e897f01dbd134f`。本机 Node v24.21.0、Oxlint 1.93.0。
- 23 份稿件的核验指纹为 `14FFD07447DB58AB225CE18C48CD67E642C72A587FBA4AA1B1E527C90387F255`。各文件按原始字节取 SHA-256，以 Change 相对路径（正斜杠）、单空格、小写十六进制摘要、LF 逐行拼接，按整行升序排列后对 UTF-8 字节再取 SHA-256。另核 [R1](adversarial-review-codex-r1.md) 与 [R2](adversarial-review-codex-r2.md) 历史原件，R2 摘要为 `F521E7CC33A38F28CFF04B177B806398CE9A6F97438F2B424CDF2D8D59BA1CAF`。
- 根文档索引　[R](README.md) · [F](brief.md) · [D](decisions.md) · [A](architecture.md) · [I](design-and-product-iron-laws.md) · [L](lint-and-governance-blueprint.md) · [S](spec.md) · [P](plan.md)
- 票据索引　[01](tasks/01-client-runtime-foundation.md) · [02](tasks/02-lint-and-static-gates-engine.md) · [03](tasks/03-ui-primitives-sovereignty-and-slots.md) · [04](tasks/04-layered-layout-bindings-and-multiwindow.md) · [05](tasks/05-editor-decycle-and-shared-pierre-surfaces.md) · [06](tasks/06-shell-chrome-and-system-surfaces.md) · [07](tasks/07-reclaim-notes-and-editor-surfaces.md) · [08](tasks/08-reclaim-tasks-and-automations.md)  
  [09](tasks/09-reclaim-homecli-and-ssh.md) · [10](tasks/10-reclaim-ledger-mail-and-safe.md) · [11](tasks/11-reclaim-versioning-mcp-and-tools.md) · [12](tasks/12-host-entries-delete-legacy-and-build-wiring.md) · [13](tasks/13-multi-surface-parity-and-effect-audit-zero-debt.md) · [14](tasks/14-docs-skills-and-agents-md-overhaul.md) · [15](tasks/15-integrated-verification-visual-and-e2e-acceptance.md)
- `P:62–82` 等表示上述文件的 1 起始行号。仓库路径从根目录起算，U、W、WA、E 分别指 `packages/ui/src`、`packages/workbench/src`、`packages/workbench-app/src`、`packages/editor/src`。表中 R1、R2 行号仅用来定位原问题。
- 通过 Git 文件清单、PowerShell 只读核对、Python 内存统计和 TypeScript 语法树解析导入边，检查现有源码、测试断言、包清单、锁文件、工作流、安装版 Schema 与本地上游固定版本。Closed 表示方案已有明确可执行的动作与验收。Partial 表示修订有效但仍有具体冲突或覆盖缺口。Open 表示原问题未获实质处理。尚待实施本身不扣分。
- 本轮未执行安装、构建、Lint、类型检查、单测、E2E、视觉采样、打包或 CI。下文的失败路径为静态推演，所有候选通过条件均待实施期取证。未另开检出或派生 Agent。

## 一、R2 全部 15 项逐条复核

| R2 项与原文行 | 状态 | 修订证据和剩余边界 |
| --- | --- | --- |
| RB01 · 59–65 | Partial | D:24,103–108、A:9、01:39–45、05:11–12,25,31、12:23–26 已取消空域导出，05 的 editor 换边和 12 的最终全图分开。03:37 仍提前锁 04，07–11 只能登记 runtime 出口，缺 UI 引擎安装与插件共享入口的阶段解析安排。见 B2。 |
| RB02 · 67–74 | Partial | D:22–24、A:81–105、01:27–35,44–47、04:25–28 补上纯契约、传输、双编译根及加载器与产物的区别。01:12,44 的锁文件硬条件无可行写权。见 B1。 |
| RB03 · 76–80 | Partial | D:85、02:11–12,39、13:18–26,32–40 把生产配置、旧脚本和 14 处抑制交给同一写者。12:8,17,35,40、L:119–125、14:8,21 仍使全仓检查和部分消费者先于替代物生效。见 B4、B5、M2。 |
| RB04 · 82–102 | Partial | 01:30、05:11,31、07–11 各第 8 行、12:36、15:28 增补了传输工厂、域测试、10 件客户端测试和旧 UI 对账。漏了 3 件 editor 测试，插件混合分类仍不全，独立集成项目缺写入路径和早期发现入口。见 B3、M1。 |
| RB05 · 104–113 | Closed | D:30–33,65、04:29–34,40、06:28–31、08:22–23、09:24–26,33–34、12:24–25,33 已明确三种生命周期、四桥三槽、桌面独注、Web 文件 hash 和条件导入反证。详见第四节。 |
| RB06 · 115–129 | Closed | D:54–56、A:187–196、02:29–33、03:31–34、05:26–30、12:28–34、S:58–60,103 已给出生成层、旧层头、双索引、五层多跳与成品归属检查。产出校验何时运行另见 B5。 |
| RM01 · 133–148 | Closed | L:46–49,81,125–130、02:22–26,37–39、13:21–26,40 要求真实 default 与工厂等价、完整运行依赖沙箱、相同输入 23 次独立差集、禁用与警告分测、破坏 override 同败。相应风险源见 `scripts/check-lint-rules.mjs:17,294–296,320–322,350–366`。 |
| RM02 · 150–156 | Closed | L:11–21,68,76,85–103,119–125、02:13,22–28,37–38、05:6,24、12:35、13:12–13,33–35 已落实严格根、共置规则行限、旧后端边界、editor 自有代码与按干跑分派的修复权。`scripts/check-workspace-type-roots.mjs:17–23,39–52,86–111` 与 `tsconfig.json:9,23–28` 支持所列接法。版本脚本的记账另见 N1。 |
| RM03 · 158–162 | Partial | 03:6,26–29、04:27、05:7,29–31、07:6、08:6 已划清 FileTree、虚拟化、剪贴板、模型和插槽。A:141–166 的精确表仍缺实际 ECharts 子路径、样式和只读快照的校验边界。见 M3。 |
| RM04 · 164–172 | Closed | D:56、03:7,31–33,43、04:27–28,40、12:27–30、15:32 交代了纯求值、首帧阻塞写入、运行期适配器、字体构建和三级回退。原实现 `U/appearance-rules.ts:73–85`、`scripts/renderer-first-paint.ts:13–22` 的职责已分开。旧首绘测试漏列归 M1。 |
| RM05 · 174–180 | Partial | P:13–20、D:101、06–11 各第 8 行、15:31–38 已把采样前置并补齐 R2 点名的 E2E。12:18 仍指示修改冻结文件，15:25–32 未生产独立 Web 图。见 M4。 |
| RM06 · 182–188 | Partial | D:89,97、P:79–82、13:27–31、14:18–24、15:29–30 已落实真实 PR 正文、handlerId、样例后置与独立随包验证。12:35 先接尚未创建的脚本，13:5 与 14:8,21 拆开删除脚本和导入它的测试，最终清单也不自洽。见 B4、M2。 |
| RN01 · 192 | Partial | L:145–149、12:18,32,35 纠正了脚本数、引擎文件后缀、OK 测试原地更新及盘点口径。F:40,56、S:111、P:128 的桌面数和终态根测试数仍有反例。见 M1、M2、N1。 |
| RN02 · 193 | Closed | R:30,82,92、F:54,68、A:13,63–75,112–136、03:35–37、12:7,17 区分 contracts 纯子图与 Node 出口、13 个直接目录和旧键去向，Compiler 指 D11，03 迁负测、13 复核。核完 `packages/ui/package.json:6–76` 的 70 键。矩阵可执行性归 RM03。 |
| RN03 · 194 | Closed | D:84,93、I:90、L:73–77,106、02:25–26,37 同步 24 个安装版 Schema 键、三条裸键触发、todo/fixme anywhere 与 160/161 权重边界。组合附标、全角标点、emoji 字素簇和动态 ReactNode 已明定。 |

## 二、按执行先后核实阻塞及修订方案

### B1 · 票 01 不能只改锁文件就把两套 Query 依赖变成一套

- **失败输入**　保留 `packages/editor/package.json:83` 的精确版本 `5.101.2` 和 `packages/workbench/package.json:38` 的 `^5.107.1`，按 01:12 只写新包、contracts、插件共享出口与锁文件。`pnpm-lock.yaml:677–679,1206–1208,4940–4951,12626–12638` 显示两套 react-query 各自依赖同号 query-core。二者的可选版本没有交集。`pnpm-workspace.yaml:19` 起未给该包统一覆盖，票 01 也没有这两个清单的写权。新增 runtime 即使精确锁定一个版本也不能消去另一个。
- **后果**　若保持现有 importer，01:44 的“仅含单一版本”失败。手删一个 snapshot 会破坏现有依赖的解析或冻结安装。05 才能改 editor，12 才退役 workbench，均晚于 01。D:34 所述前端归属还须区分保留的编辑器依赖。
- **修订**　优先在 01 授予 Lead 对两个实际 importer 的最小必要版本调整权，选定一个双方验证过的版本，同步核对 editor、旧工作台、新 runtime 与随后 04 的 QueryClient 实例和锁。若保留 editor 固定版本且旧包不能改，明确 01 只验新目标子图，12 删除旧 importer 后才验全锁唯一。选定一种并同步 A:85、P:28,91,114、01:12,44、S:38,98。不得用手工裁锁、别名或双运行入口。
- **装载验收**　`tsconfig.base.json:5–15` 继承 `noEmit: true`。01:44 两次 noEmit 可以验证生产和测试类型，不能产生 01:45 要检查的 ESM。验收中单列临时编译输出步骤，显式启用 emit、解析纯子路径及其 `.js` 和 JSON 值边，在无浏览器的 Node 进程实际导入。与 tsx/Vitest 的源码验证分别记结果。保留注入 window、document、process 必败，以及经 contracts 总入口带入平台类型的负测。

### B2 · 03 提前声明、07–11 缺少真实依赖与解析安排

**构造一条路径即可触发。** 10:6 允许在 04 后独立开始。10:8 只准 Lead 登记 runtime 域导出，10:20–21,30–31 却必须在新位置解析并测通 Ledger 与 Mail 表面。`packages/ui/package.json:82–112` 没有 echarts、echarts-for-react、Tiptap 或 parse5。本机只读核对 UI 祖先的 node_modules，无法找到这几项，旧插件目录下有对应链接。把文件移到 U 后不能从兄弟工作区继承其安装。03:37 只许登记 03/04 的真实消费，05:25 只补 editor，12:5,26 才补插件，不能替 10 解此依赖。即使本机偶有提升也无法证明新包契约成立。

| 消费票 | 真实调用与原依赖 | 未写清的交付 |
| --- | --- | --- |
| 03、04、06 | `packages/workbench/package.json:38–42` 引用 React Query、react-grid-layout。A:148,150 指定 bindings 和 shell/system/home 独占 | P:30,93 与 D:107 要求当票真实消费，03:37 却预锁 04 以及 06 才用的 grid。04:11、06:8 没有清单写者 |
| 07 | `plugins/notes/src/ui/viewers/PdfView.tsx:6–8` 与 `plugins/notes/package.json:30` 的 pdfjs-dist 及 worker | 07:8,24,30–31 要在新目录验 PDF 及 51 项测试 |
| 08 | `plugins/tasks/src/ui/TaskGraphView.tsx:32`、`task-graph.css:2` 与 `plugins/tasks/package.json:30–32` | 08:8,25,31–32 要验 XYFlow、ELK、worker 与 CSS 的唯一落点 |
| 10 | `plugins/ledger/package.json:23–24`、`plugins/mail/package.json:22–28`、`plugins/mail/src/ui/MailComposer.tsx:13–14` | 两个表面都需 UI 直接依赖。保留后端仍消费的依赖，逐个核对用途 |

**共享边还需独立处理。** R:64–65、A:51–52,89,151 允许 runtime 与 UI 读插件纯出口。01:21,33–34 要改 6 个相对 manifest 和 428 条共享边的去向。以 `plugins/notes/src/ui/{contributions.tsx:11,KnowledgeWiki.tsx:20}` 为例，清单和 wiki 值都要解析。`plugins/notes/src/shared/index.ts:1–2` 只导出模板和首页卡片。若直接在 07 给 UI 加插件依赖，`plugins/notes/package.json:24` 仍指向 UI，重新成环。若坚持 12 才接真实包，07 验收缺目标解析环境。只给检查器传目录不能让 Vitest 解析裸包。A:51 的 runtime 依赖也未列入 A:89 或 12:13–18 的清单写权。

**最小修订**

1. P:91–102 将包清单、锁和工作区链接列为 Lead 按真实消费票串行写入的资源。03 仅登记已使用项，04 接 React Query，06 接 grid，07、08、10 随表面加入第三方依赖。05 保持同批撤 editor 反边并加 UI 正边。并发域不能各自写同一清单。
2. 明确纯 DTO、解析和常量究竟经 contracts 还是经已有插件 `./shared` 发表，逐符号核对真实值及 JSON。给阶段验证独立的目标依赖清单和实际源码解析环境，只验已交付子图，覆盖转导及动态边。不得改成生产别名、跨包相对深引、空 index 或提前加 UI→旧插件。12 同批撤旧边、按真实消费补齐 UI 及必要的 runtime 清单、锁和链接，验全部入口以及完整包图。
3. `plugins/tasks/src/shared/index.ts:3`、`references.ts:2` 的旧转导直接撤掉。候选搜索断言从 `plugins/tasks/test/ui-shared.test.ts:4` 拆入 runtime，避免简单改成 shared→client-runtime，与 A:19,51 逆向。`plugins/tools/src/shared.ts:34–37` 的 `URL` 使用须留在允许的环境或走端口，不能仅改目录后让无 DOM 编译穿过它。01:12 的“所有调用方”与 P:91 的白名单要含 `plugins/tools/test/deepseek.test.ts:7`、`src/engine/{credentials.ts:10,descriptors.ts:3,index.ts:5,uploads.ts:2}` 及 `src/ui/{index.tsx:6,requests.ts:3,results.tsx:6,use-tool-credential.ts:5}` 的 `shared.js` 引用。可在该批移除旧 UI 调用，须明确时点，不能留同名转发文件。

### B3 · 票 05 清了 5 条产品边，另有 3 份编辑器测试需要处理

05:5,11–15,25,35–37 要移除 `packages/editor/package.json:71` 的 UI 依赖，测试写权仅给 `comments-panel-ownership.test.ts`。以下三件均未出现在 23 份分工中。即使暂时能解析依赖，12 删除根出口后仍会失败。

| 相对 `packages/editor/test/` | 仍在使用的能力 | 原验证入口 |
| --- | --- | --- |
| `document-modal-focus.test.tsx:2,73–84,117` | Dialog、MotionProvider，关闭前同步选区和原资源菜单身份 | `tsconfig.host.json:26`、`build/typecheck-projects.test.mjs:97–113` 强验文件存在、编译根归属和真实菜单导入 |
| `ok-blob-motion.dom.test.tsx:3,31–36,65–70,100–104,119–124` | MotionProvider，减动效、隐藏、卸载时停帧和取消定时器 | `tsconfig.json:3,10–51` 的普通根、`vitest.config.ts:8–16` |
| `page-list-indexes.test.tsx:16,23–25,319,343–344` | 根包值、`vi.mock`、动态类型导入，创建失败的反馈次数、消息与换库隔离 | `tsconfig.host.json:16`、`build/typecheck-projects.test.mjs:31` |

**修订**　05 获得三份测试写权，用 editor 宿主槽、反馈端口与动效注入测编辑器自身，将必须使用真实 Huhu 控件的交互断言放在 `packages/ui/test/surfaces/editor-chrome/`。若迁走整文件，同票核对 `packages/editor/tsconfig{,.host}.json`、`build/typecheck-projects.test.mjs` 与发现清单，不能仅删测试或改 devDependency 造回边。另把 `comments-panel-ownership.test.ts:10,17,45` 中指向 Notes 的核对分为 05 自有槽与 07/12 最终接线，避免 05 直接读取未来实现。验收覆盖生产、测试、mock、类型和读源码路径，撤掉新槽接线应使对应断言失败。

### B4 · 票 12 的全仓门禁会命中明确保留到 13 的文件

1. 02:31、L:119–125 要求无参全仓扫描，其中第 6 项在 Oxlint 禁用范围之外审计 `@ts-expect-error` 理由。12:40 指定 `scripts/check-import-graph.mjs` 全仓通过。03:13、12:8、13:19 却规定旧 `packages/ui/test/author-button.type-tests.tsx` 到 13 才删。其第 1–3 行引已被 12 撤下的根、controls 和 swipe-row，第 6–88 行实际有 **24** 条不含 `--` 的指令。即使不解析测试导入，独立注释审计也会命中。排除该文件会违反不可自我屏蔽的全仓约定。
2. 12:17 删除 W 和重复基线后，`package.json:8` 仍调用 `scripts/check-css-duplicates.mjs:29–39,81,97`，其中 `readFileSync` 读取已经消失的 `packages/workbench/src/shell/shell.css`。12:35 还把 PR 工作流指向 13:7,27–31 才创建的脚本。若 12 只是未发布中间树，不必要求整套旧 lint 通过，但 P:35–37 和 12:8 的“绝不制造断裂”与实际消费时点必须一致。
3. **修订**　03 完成新负测并验证放宽签名后，12 伴随删旧出口一并移除旧负测，13 只复核。将旧检查的最后消费者、PR 作业启用、旧脚本及其依赖测试统一放入同一个切换批次。若坚持 13 才清理旧负测，则明确 12 仅验包图、出口和投影，完整无参审计在切换完成后一次强制执行。不得通过白名单、跳过测试或新旧参数分流消掉反例。保留 12 对 `scripts/check-plugin-manifests.mjs:6,520–550,626` 的去旧前缀和真加载改造。

### B5 · 票 13 根 lint 和候选 CI 在构建前消费构建产物

L:113–115,136–139 将 `check-surface-parity.mjs` 放进 lint，要求同时读取两份源码、产出 HTML 和 layers.css。13:30,39 与 15:18–26 要求先 lint 再 build。现行 `.github/workflows/ci.yml:61–69,94–101` 在安装和检查后才构建，`scripts/check-ordinary-e2e-workflow.test.mjs:90–103` 还固定这一顺序。取干净检出，首次 lint 时没有该候选产出的 HTML。若缺失即跳过则没有覆盖，读取上轮产物又可能把旧 SHA 判成新 SHA。

**修订**　把源码 HTML、layers.css、注册表与快捷键核对留给 lint。把实际产出 HTML 和加载图检查放入 12 有权修改的构建或投影终点，双入口和独立 Web 各在当次构建后强制执行，可共享同一纯解析器。PR 正文直接用事件文件的文本，不能要求已有桌面构建。15 记录各产物来源、SHA 和首个有效层声明，新增“空输出目录可做源码检查、产出缺失或顺序被改时构建失败、旧产物不能顶替”三类反证。保持既有 CI 串行约束。

## 三、重大遗漏与计数修正

### M1 · 158 件的检索结果成立，混合断言、集成项目和桌面分母需要修订

按 `plugins/*/test/**/*.test.*` 逐文件去重。命中 `src/ui/`、`@huhu/workbench` 或 `@huhu/ui` 得 143，补 `/vendor/orca/` 得 148，再补 `packages/workbench/` 新增 10 件，合计 158。相同文件里同时有客户端和 UI 引用只计一次。此集合不含仅受 shared 重命名影响的 `tools/test/deepseek.test.ts` 和 `tasks/test/ui-shared.test.ts`。应在清单上另列这些变更，避免把 158 当成整个 Change 的测试总数。

| 票与证据 | UI／Orca | 额外旧客户端 | 现稿交给各域的混合项，路径相对各插件 test/ |
| --- | ---: | ---: | --- |
| 07:8,13,26,31 | Notes 51 | 0 | `domain-exposure.engine.test.ts:22–30`、`attach.test.ts:4–14,65–86`、`document-events.engine.test.ts:7–8`、`document-session.test.ts:1–13` 共 4 件 |
| 08:8,15,27,32 | Tasks 23、Automations 9 | 0 | `automations/scan.test.ts:5–7`、`tasks/task-drafts-engine.test.ts:7–16,28`、`tasks/task-graph-scene.test.ts:7–12,38,303–304` 共 3 件 |
| 09:8,14,29,34 | HomeCLI 8、SSH 30 | SSH 8 | `homecli/workbench-tools.test.ts:7–10,60`、`ssh/shortcuts.test.ts:6–26,182–193` 共 2 件 |
| 10:4,8,26,31 | Ledger 7、Mail 9、Safe 1 | Safe 1 | `mail/sync-engine.test.ts:5–13,449–458` 运行后端，`mail/pane-save.test.tsx:25–28` 只引 engine 类型 |
| 11:8,13,24,29 | Versioning 4、MCP 5、Tools 1 | Versioning 1 | `mcp/mcp-sources-panel.test.ts:6–9,441` 共 1 件 |
| 合计 | **148** | **10** | 4 + 3 + 2 + 2 + 1 = 12，其中 11 件有后端值边，1 件只有类型边 |

额外 10 件逐名相符。SSH 为 `candidate-perf.engine:16`、`file-bookmarks.engine:9`、`file-properties.engine:8`、`forwarding.engine:13`、`host-auth.engine:16`、`monitor.engine:12`、`preferences.engine:9`、`scp-download:9`，另有 Safe 的 `personal.engine:12` 和 Versioning 的 `remote-auth.engine:14`，后缀均为 `.test.ts`。01:30 的测试传输工厂可复用，须继续验证真实引擎、错误类型、授权与下载清理。

**对 148 件再按后端导入和实际断言分类。** 与引擎实现、boot、引擎夹具、vault 或 kernel 发生直接值交互的至少 13 件，另有 3 件只引 engine 类型。以下四件为上述 12 件之外的反例，仍在 148 内。即便将“混合”严格限定为运行期，也有 13 件。

| 遗漏文件 | 实际证据和必须保留的结果 |
| --- | --- |
| `plugins/ssh/test/web-journey.engine.test.ts:17–24,47,234–239,268–296` | 同时 boot、构造旧 EngineClient、调用 UI 的 browserDownloads。保留分块写入、完整字节、取消及通道关闭差值，在 09 分配跨包集成写权 |
| `plugins/notes/test/explorer-pagination-identity.test.ts:2,14–17,76–120,206–233` | 用真实 listDir 和临时文件树驱动 UI 列表，核游标序列、目录替换、截断和缓存身份。在 07 保留真实后端加前端适配的集成反例 |
| `plugins/mail/test/account-dialog.test.tsx:2,8–10` | 与 pane-save 同样是 engine 类型加真实 UI。10 改用共享 MailAccount，迁 UI 测试，不平添后端场景 |
| `plugins/tasks/test/dispatch-panel.test.tsx:2,8–9` | 08 改用共享 TaskDispatchView、TaskRunSummary，保留面板与草稿行为 |

**落点与删除权。** D:108、12:36、15:28 要独立集成项目。`vitest.workspace.ts:3` 当前只有 packages、plugins、apps 与 tests/perf。07–11 的第 8 行均无独立集成项目路径，12:18 才写 workspace。12:17 只明确删除插件 src/ui 和 Notes 快照，没有交接未点名的旧 `plugins/*/test/` 文件。P:101 还漏了 11:8 的 `packages/ui/test/features/{versioning,mcp,tools}/`。建议在 01 或首个消费票前由 Lead 登记 `tests/integration/`、环境、发现/类型根和所属分域，再给 07–11 各自目标、原测试删除或拆分权。保留真实启动与持久化断言，禁止靠插件生产包反加 UI。12 对 158 及额外受影响项逐个记录旧断言、新路径、运行环境、发现入口、删除理由，15 比对实际执行数。

**桌面至少 12 件。** 12:36 所列 9 个 `.test.ts` 与 2 个 `.mjs` 夹具均存在。第 12 件 `apps/desktop/test/renderer-first-paint.test.ts:4–5,21–53` 从即将删除的 `@huhu/ui` 根导入 normalizeAppearance、applyAppearance、resolveMotionPreference，且真实比较首帧与运行规则。12:14 已授权整个桌面 test 目录，应在 12:36,42 与 F:40、P:102,128、S:111、15:28 显式增列，改接新求值及运行期应用接口。`window-chrome.test.ts:2` 读保留的 themes/index，未据此再加一件。`apps/web/test/fixtures/a15-controls/main.tsx` 单列。

**其他测试口径。** W 为 test/ 43 件加 `W/gateway/SshHostGrants.test.tsx`，WA 为 18 件。`packages/ui/test/` 为 46 个测试、1 个类型负测及 4 个辅助文件，共 51 件。`theme.test.ts:6–15,270–271,336–367` 同时覆盖树样式与 controller，03 保留主题断言，04/05 接走其余断言。06:32、12:17,36 按用例对账，不能把辅助文件当作已运行用例。S:111 的“11 插件引擎测试”应明确为 11 个插件各自的测试集合。

### M2 · 票 13 已删除实现，票 14 才移除直接依赖的测试，终态 13 项算不出来

`package.json:11` 是当前 12 个 scripts 测试和 1 个编辑器构建测试。L:149 正确标明这是**原清单**。按 14:8,21、15:28 继续推导，结果与 S:111、P:128 不同。

| 操作 | 文件名，除特别标明外均在 scripts/ 下，统一省略 `.test.mjs` | 存量 |
| --- | --- | ---: |
| 原地更新 5 项 | renderer-projection、ok-css-build、check-ok-class-collisions、check-type-project-coverage、typecheck-supplemental | 5 |
| 保留 5 项 | check-candidate-report、check-candidate-report-dashboard、check-homecli-terminal-boundary、ux-motion-wheel、`packages/editor/build/typecheck-projects` | 10 |
| 旧 3 项退出 | check-css-layers、ui-author-fixtures、ui-author-vendor，已从原 13 项扣除 | 10 |
| 新 4 项进入 | check-css-governance、check-import-graph、check-surface-parity、doc-examples | 14 |
| 按 15:28 再加入 | check-ordinary-e2e-workflow，当前由 `.github/workflows/ci.yml:61` 与 e2e-shards 单独运行 | **15** |

`scripts/ui-author-fixtures.test.mjs:20–21,153–162,181`、`ui-author-vendor.test.mjs:8`、`check-css-layers.test.mjs:9,118,225,258` 依赖 13:19 已删除的配置或模块。即便 13 只运行定向测试，根 test 在该边界仍确定断链。`scripts/ok-css-build.test.mjs:14` 也有旧导入，12:18,32 的原地改造须确认它已移除。

**修订**　保留 13→14 的内容依赖。13 完成配置和脚本后由 14 写样例、验模板，旧测试和旧生产依赖连同根 lint/test 在同一交付批次由 Lead 一次收口，避免中间树被当作独立可执行版本。也可将替代测试及其所需最小样例交同一写者，14 再用终态文档复核。若保留 15:28 就明列 15 项，若按现有 CI 单跑工作流测试则根清单为 14 项，15 另列 CI 证据。对旧三份测试的有效断言逐项核销，缺任一必要入口应能被发现。

### M3 · 13 个直接目录与 8 个表面计数正确，精确白名单仍有反例

A:112–136 实列 themes、static、fonts、styles、foundation、primitives、layout、bindings、surfaces、shell、features、app、vendor。A:143–153 给出 11 个直接目录的行或合并行，styles 和 vendor 的**出边**没有同等明确的判定行。只看 L:121–124 的“按第 3.1 节校验”不足以判定只读快照内部依赖。样式归属见 A:198–211，Orca 豁免和完整性见 L:68,124，建议在矩阵直接交叉引用并明确边界。

| A:159–166 登记 | 对照与需验的反例 |
| --- | --- |
| editor-chrome | 05:23 为 editor 定义槽，由 Notes/Tasks 装配。保留契约类型边，editor 反引 UI 和跨表面直引均应失败 |
| pierre | `U/components/FileTreeSurface.tsx:1–6`、`FileTree.tsx:193,275`、`CommitGraphTable.tsx:12–14,117–122,168` 归 05。允许 trees 和 trees/react，拒绝直引 react-virtual，改用 03 通用原语 |
| echarts | `plugins/ledger/src/ui/LedgerCanvas.tsx:1–9` 和 `LedgerChart.tsx:2–3` 的真实值和类型边为 `echarts-for-react/esm/core.js`。A:161 仅列 `echarts-for-react`，另列的 `echarts/*` 不匹配这个包。L:94 的枚举也一样 |
| xterm | `U/components/TerminalView.tsx:2–3` 用 addon-fit 和 xterm，`U/styles/components/terminal.css:3` 另有 `@xterm/xterm/css/xterm.css`，由 A:195 的 vendor 样式规则限定 |
| xyflow | `plugins/tasks/src/ui/graph-layout.ts:4–5` 含 API 和 worker URL，`task-graph.css:2` 另有样式子路径。08:25 允许表面消费，08:31 的“零直引”须只限 features 和纯域 |
| pdf | 仅 surfaces/pdf 可以从业务侧进入 `U/vendor/orca/pdf`。A:130,164 的 `../vendor/orca/pdf` 若从 `surfaces/pdf/` 下文件解析会落在 `surfaces/vendor`，应使用规范根路径或按文件层级算相对路径 |
| mail-editor | `plugins/mail/src/ui/MailComposer.tsx:13–14`、`MailComposerFields.tsx:5`、`mail-html.tsx:3` 的 Tiptap 与 parse5 归同一表面，特性侧直引应失败 |
| agent-brands | 09:15,27–29、13:19 将 4 SVG 和 2 份 LICENSE 限在登记目录。相邻普通图形与同名文件不应继承豁免 |

**可复查的行为差异。** `plugins/ledger/node_modules/echarts-for-react/package.json:5–7` 将根指向 esm/index.js 或 lib/index.js，前者第 2、9–10 行和后者第 4、11–12 行加载完整 echarts。为过门禁换根会改变按需依赖，不能预先假定体积不变。另有 `plugins/notes/src/vendor/orca/pdf/{pdf-document-loader.ts:2–4,pdf-viewer-session.ts:2–6,use-pdf-viewer-find-shortcut.ts:1}` 内部的 pdfjs、React 和相邻文件边。该目录 13 件原件必须保 SHA，不能改写成从表面反引，也不能把整个 vendor 树免检。

**修订**　把 `echarts-for-react/esm/core.js` 明列为唯一表面的受控子路径。按源码、样式和 worker 分别测试正例、兄弟目录导入、深层重导及近似包名。styles 只允许声明的底座和 CSS 导入图，vendor 按 13 件精确集合及其原始出边验，业务入边只认 surfaces/pdf。用相同规范化结果驱动 L:94、L:121–124 和 02/08/10 的正反例。

### M4 · 采样器应冻结到文件级，票 15 缺独立 Web 构建

- **采样器**　D:101、P:16–20、S:113,122 和 15:34–38 的同版顺序、双真实 SHA、缺样本单列与性能分组正确。`tests/visual/widths.spec.ts:19,26–44,77` 旧列表缺 719/720/1079/1080，根目录含 W 并直接 readdirSync。`visual.spec.ts:50–73` 对交互态限主题，`a09-matrix.spec.ts:32–43,182–199,222,276–295` 分宿主、字号和 SHA。12:18 又将扩展扫描写入已冻结的 widths.spec.ts。若实改文件，两次工具版本不同。若代码不改且仍走旧目录，删 W 后目录读取失败。
- **修订**　把 `scripts/visual.mjs:14–18,28–58`、三个 visual spec、用到的共享采样代码和性能脚本的实际路径、文件摘要及新旧扫描根配置都交 Lead 在冻结点确定。12 只选择预登记的候选根配置，禁止修改同版采样逻辑。登记构建 SHA 和日志作为来源字段，以宿主、实际容器宽度、主题、模式、密度、动效、字号和场景配对。旧版没有的场景单列。像素、样式、操作回读和性能各给结论，禁止用候选重录旧基准。
- **干净候选反例**　`package.json:14` 调 desktop build 加 OK 检查。`apps/desktop/package.json:13`、`apps/desktop/electron.vite.config.ts:13–14,78–95` 生产 dual 图。独立 Web 图由 `apps/web/package.json:8` 与 `apps/web/vite.config.ts:10–26` 另建。`tests/e2e/workflows/{feature-widgets-css.spec.ts:251–265,notes-knowledge-view-first-use.spec.ts:304–318,notes-math-style-first-use.spec.ts:204–215,notes-raw-mdx-first-use.spec.ts:21–37}` 明读 `apps/web/out/renderer-graph/renderer-graph.json` 或 `out/standalone`。缺文件直接失败，残留图会混入别的构建。
- **修订**　15:25–32 在根 build 后按 `.github/workflows/ci.yml:99–101` 串行补 `pnpm --filter @huhu/web run build`。`scripts/check-ordinary-e2e-workflow.test.mjs:30–32,134–139` 已防漏这一步。三份投影分别校验同一候选来源与摘要，再运行 E2E。普通 Windows 合成 IME、Linux 原生 IME、packaged 和移交 CI 按 15:33 分开记录。

### N1 · 生产脚本与交叉引用

- L:145–148 的 6 个旧 lint、7 个检查/策略/预加载和 17 个原地升级文件，按名称去重共 30 个既有脚本。3 个新入口为 check-import-graph、check-css-governance、check-surface-parity，另有 1 个复用库 `scripts/lib/css-layer-graph.mjs`。F:56 引 `2.5`，总账实际在 L 第 2.6 节。L:134 标为 R1/R2 的链接只指 R1，十项边界实际可定位 R1:192–209，旧票号须按本轮 12/15 解释。
- 02:9、L:15 与 12:18 另提 `scripts/sync-version.mjs`，它不在 30 项内，02:11 也不含写权。现有第 18–38 行已枚举受 Git 跟踪的工作区清单。若只需核对版本，明确 `--check` 并从“升级脚本”移出。若确需改动，由 12 写，分母变为 31。相反，L:147 计入的 `visual.mjs` 要在冻结点写清归属。
- AC 行均存在，但 P:125 的 AC12 验证列只写 12/15，01:44、02:37、03:42 已有定向验收。P:128 把 AC15 实现笼统写成 01–14，P:129 的 AC16 范围含 12，12:3 却未列 AC16。另如 05:3 列 AC11，P:124 覆盖 05，而 S:107 的 59 件不含 editor。建议区分“拆 59 件”“守住 774 LF”与“配合验收”，用票头逐项回连。

## 四、独立复算与通过的设计边界

### 21 条显式依赖

分别从 P:62–82 的 Mermaid、P:91–105 第三列和票内“直接依赖”抽取，展开 06–11，去掉链接地址中的重复编号。三组各 21 条，边集合对称差均为 0，全部从小号指向大号，无重复、无自环。每行的每个前驱都代表一条独立边。

| 票 | 直接前驱 | 图行 | 总表行 | 票内行 | 本次核对 |
| --- | --- | --- | --- | --- | --- |
| 01 | 无 | 无 | 91 | 10 | 先冻结基线，另有 B1 |
| 02 | 无 | 无 | 92 | 9 | devDependencies 需在 Lead 锁定前交付，此为协作时点 |
| 03 | 01、02 | 62–63 | 93 | 9–11 | 仅用基础纯出口与新工具 |
| 04 | 01、03 | 64–65 | 94 | 7–9 | layout 提供 PaneContext 值，原语只读 |
| 05 | 04 | 66 | 95 | 8–9 | 05 去反边后再加正边，两个真实模型归 05 |
| 06 | 04 | 67 | 96 | 5–6 | 测试不读未来注册表，桌面句柄在 12 接齐 |
| 07 | 05 | 68 | 97 | 5–6 | Notes 装配编辑器与 Pierre |
| 08 | 05 | 69 | 98 | 5–6 | Tasks 消费 compact，三视图走 04 的槽 |
| 09 | 05 | 70 | 99 | 5–6 | 树视图依赖 Pierre，C1 若改变 ELK 边再核树 |
| 10 | 04 | 71 | 100 | 5–6 | 独立装配，缺依赖写者见 B2 |
| 11 | 05 | 72 | 101 | 5–6 | 两模型及其测试不得重复覆盖 |
| 12 | 06、07、08、09、10、11 | 73–78 | 102 | 9–10 | 六票交齐后统一切产品与冻结安装 |
| 13 | 12 | 79 | 103 | 9–10 | 配置、规则、驱动和抑制同批 |
| 14 | 13 | 80 | 104 | 5–6 | 使用终态配置和真实 PR 校验器 |
| 15 | 13、14 | 81–82 | 105 | 5–8 | 两条都保留，另有迁移前采样输入 |

21 条只证明显式交付关系对齐。不能推导安装后所有包无环、定向测试可执行或审批允许并行重负载。F:76–89、P:15,138–144 规定的核树与现场准入仍需单独执行。

### 规则、抑制和门禁

- L:22–44 的 23 个实现名与 L:85–107 的短键按行相等、无重名。L:75–77 的 24 个内置键能在 `node_modules/oxlint/configuration_schema.json` 原样找到，含不带前缀的 no-new、no-unneeded-ternary、no-warning-comments。02:26,37 要求 CLI 真实触发，避免只从类型可赋值推断效果。
- 02 只建新包和独立脚本。13:19–26 才在仓库上下文比对真实 default 和工厂，临时树复制完整运行源码及序列化配置。先固定一份完整输出，每次从同一基线只撤一个 ID，多诊断输入只少该 ID 对应的诊断，共 23 次。另测合法理由、空理由、失效禁用、denyWarnings 和破坏一条 override。配置加载失败不能算规则命中。L:125、13:25 的独立审计必须看见整文件禁用规则自身的注释，不能受 Oxlint 的禁用结果过滤。
- 13:13 的 `huhu-scheduling/*` 逐文件行号与实仓相符。Automations 2、HomeCLI 4、Mail 1、MCP 1、Notes 1、SSH 1、Tasks 1、Versioning 3，共 8 插件、12 个文件、14 处。03:36 已分配原 24 条类型断言及签名放宽负测，删除时点见 B4。`scripts/check-ui-colors.mjs:4,24` 消费旧策略，13:5,19 已要求先迁 generatedOkStyles 和品牌限定。
- 160/161 的最小对照可用 80 个汉字及其后加一个 ASCII 字母。另测换行和连续空格折一、全角逗号计二、字母后组合附标不加权、含连接符的家庭 emoji 按一个字素簇计二。I:90 把动态描述交给窄屏、长翻译和放大字号渲染。

### 样式、源码与共享契约

- 对 Git 清单按字节计 LF，生产盘点与 `scripts/check-source-size.mjs:21–37,139–146` 的实际跟踪范围分列。插件 206 TS + 409 TSX，共 121,316 LF，63 个 CSS 共 11,588 LF。59 个超限文件逐一核对票内文件名和 LF，03/06/07/08/09/10/11 分别为 5/4/8/9/21/10/2，未见漏名或数值差异。`E/rich/RichMarkdownEditor.tsx` 单列 774 LF。F:17,34–40 与 S:107 一致。
- 对插件 UI 的静态、动态、类型及转导语法作路径归一，HomeCLI、Mail、Safe、SSH、Tasks、Tools、Versioning 分别为 14/15、18/25、3/3、15/22、7/9、4/4、6/7（文件/engine 边），共 67/85，均为类型。共享边含 Tools 单文件，共 258/428。另有 6 个相对 JSON 清单。Ledger、Mail、MCP、Safe、Tools 缺 `./shared`，10 份 tsconfig.ui.json 待删除。`plugins/notes/src/shared/wiki.ts:10` 与 `wiki-generated.ts:1` 两条 vault 边已列入 01:34。
- `packages/ui/package.json:7–76` 共 70 个旧键，含 47 个 style-parts。A:67–75 保留 theme-catalog、noto-fonts 两键，另 68 个撤销或替换。U 的 47 份加 W 的 4 份为 51 份样式文件。`WA/{feature-skin.ts:1–30,access-skin.tsx:1–12,workspace-skin.ts:2–12}` 的 URL 槽为 30 + 9 + 11 = 50，access 的同步 CSS 不多计。`U/styles/index.css:1–83` 有 78 条实际 import，第 1 行注释不计。14 份入口 CSS 与 88 份组件样式单列。
- `U/styles/components/review.css:189–206` 八处暗色加 `W/shell/window-title-bar.css:153` 为九处。另核 button-base:151、panel-card:14、titlebar-search:45,50、module-rail:51、window-title-bar:19 六处 Apple，含否定分支。03:19,33 与 05:30 接住主题变量。`E/editor.css:1–2,57,258` 和其余四份编辑器表及 `U/fonts/noto-fallback.css:1–3` 的旧头均有写者。
- `packages/editor/build/ok-scope-plugin.mjs:78–91` 的生成层交 05 变更，保留属性默认值覆盖次序。`scripts/check-ok-class-collisions.mjs:145,213,233–240,321–345,361` 和 `.test.mjs:52–90,120–141` 交 12。02:30、L:132–134 指定共用 `scripts/lib/css-layer-graph.mjs`，路径与有效层共同建键，区分同文件多上下文与循环。对 primitives、layout、surfaces、shell、features 各做直接、子层、单跳、多跳共 20 组 A 类反例。另验 B 的 TS/TSX 类使用和 C 的作用域、合法 backdrop、缺来源层必败。旧预加载插件及两端锚点在 12:28 同撤，保留 charset 和 CSP 在先。十项治理边界可回查 R1:198–209，运行效果留给 15。
- `docs/upstream/ok-parity/orca-replay.json` 与 `plugins/notes/src/vendor/orca/pdf/` 的文件名和原始字节 SHA-256 为 13/13，目录总数 13。07:24 迁后应重验，12:34 接管 `scripts/ok-patches.mjs:169–198`、构建映射与 CI，邻接文件和篡改 1 字节均须失败。

### 生命周期、真实入口及随包取证

- **断线和重连**　`WA/workbench.tsx:104–118` 在 provider 外维持库身份。`plugins/tasks/src/ui/task-drafts.ts:38–56,159–194` 和 `WA/WorkbenchSessionBindings.tsx:119–126` 区分跨断线保护与可写连接。按 04:30–34、06:28–31、08:22–23，A 库待写时断线并卸载 provider 后切 B 仍阻断或按协议结算，重连核库、主体、代次和原键。SessionScope 承接 Document、Ledger、Mail，WritableGenerationScope 只按对应域的活跃、就绪、可写及代次判定挂连接。旧通知不得在新库落地，未知未读不显示 0，未授权不发请求。PlanScheduleControls、TaskRunDetails、AutomationPlanFields 经三槽注入。
- **SSH**　`WA/desktop-workbench.tsx:10–42` 和 `plugins/ssh/src/ui/SshStartup.tsx:16–40` 要求按 SSH 自身启用状态及代次判断，每客户端一次，取消迟到读，不重发结果未知的写入。不能借用 Tasks 的可写位。`WA/workbench.tsx:82–83,128–155` 保留 Web fileSessionId。09:22–26、12:24–25,33、A:214 从 Web 根及公共注册表遍历条件动态边、精确文件与带斜杠前缀，只有桌面 app 注入启动和四窗。负测保留错误库、失效会话、隐藏连接、拿到 control 才输入、失败交还、断线不重领与双窗单写者。
- **动作级核对**　11 个清单合计 11 模块、6 设置页、6 卡片、10 插件命令、690 能力声明，另有 3 fileKinds。13:28–31、I:13–28 要继续真加载、核 handlerId 与处理器、分开启用选择、运行状态、工具开放和主体授权。不能从数量推导已验证每个处理器。空 PR、缺行、仅模板、无理由豁免均失败。非 PR 只记本地验证，Android 仍属 C5。
- **文档与发行**　14:8,14–25 区分仓库技能与随包技能，限定历史资料、真实资料库和 huhu-guide 修改范围。15:29–30 的独立验证路径对得上 `apps/cli/scripts/bundle-skills.ts:12–24,43`、`apps/desktop/scripts/{before-pack.cjs:6,after-pack.cjs:28}`、`apps/server/scripts/package.mjs:49,70`、`packages/vault/src/bundled-skills.ts:10–25,93–147`。索引、字节摘要、隔离库首装再同步和离线阅读需各有结果，同 SHA 制品缺失记未运行。单纯 doc-examples 测试不能证明随包落地。

## 五、R1 上轮 17 项 Partial 逐项回归

| R1 项与行号 | R3 状态 | 改进与反例 |
| --- | --- | --- |
| B02 · 29–34 | Partial | 01:27–32,44–46、04:25–28 已拆传输、下载、焦点令牌、WS 与 Query 绑定。`pnpm-lock.yaml:12626–12638` 的唯一版本在 01 无法落实，见 B1。 |
| B03 · 35–43 | Partial | D:47–49、01:12,21,32–35 补 85 条与 5 个出口。`plugins/notes/src/shared/index.ts:1–2` 与 `plugins/tools/test/deepseek.test.ts:7` 验证了发表范围和写权缺口，见 B2。 |
| B04 · 44–49 | Partial | 05:15,22–25 与 12:15,34 已处理 E 下 5 条边以及 `packages/editor/build/{editor-catalog-keyspace.mjs:35,check-host-endpoints.mjs:29,36}`。05:11 未接 editor 测试反引，见 B3。 |
| B05 · 50–65 | Closed | 04:29–34、06:28–31、08:22–23、10:9,26、12:24–25 交代四桥、桌面句柄、三槽与断线保护，`plugins/mail/src/shared/desktop-attachments.ts:46–48` 的值及 `plugins/tasks/package.json:10` 保留。 |
| B06 · 66–76 | Closed | D:65、09:22–26,33–34、12:25,33、A:214 已覆盖 `scripts/renderer-projection.mjs:36–48,128–136` 的精确集合局限、Web 文件链接与桌面单写者。 |
| B07 · 77–89 | Partial | P:28–36、05:11–12,31、07–11 各第 8 行排除了空域和模型冲突。07/08/10 的专业依赖及跨包测试仍缺阶段供给，见 B2、M1。 |
| B08 · 90–99 | Closed | 02:30、05:26–28、12:28,32、A:191–196 移交旧锚点和 `scripts/workbench-vite-options.ts:15,34,52`，明确新 OK 层及 A/B/C 对照。实际先后问题另归 B5。 |
| B09 · 100–110 | Partial | 12:17–18,34–36 已正名 `apps/engine/test/plugin-manifests.test.mjs:184–192` 与 `write-boundaries.test.ts:20`，保留回放。另有 B3、B4、M1、M2 的测试消费者。 |
| B10 · 111–120 | Partial | 02:22–26、13:13,21–26,33–35 分开撤规则与禁用测试，14 条抑制有写者，但 12:40 先扫 13 才删的 24 条无理由负测，见 B4。 |
| M03 · 143–150 | Partial | F:34–37、S:111、12:36 已区分文件和辅助件。SSH 真实分块与 Notes 真实分页仍超出拆分清单，见 M1。 |
| M04 · 151–191 | Closed | L:63–77,85–107,118–130 与 02:25–33、05:24、13:12,21–26 接下原 `oxlint.json:21–31,60–82,117–147` 的后端限制、跨文件、编辑器和独立注释审计。新增引擎路径的精确性单列 M3。 |
| M05 · 192–210 | Closed | A:191–211、I:49–57、L:132–134 所引 R1 十项和 02:30–33,38、12:32、15:26,32–36 区分有效层、类使用、构建与实机，覆盖 `scripts/check-ok-class-collisions.mjs:207–240,321–345` 的多跳漏报。 |
| M09 · 251–262 | Closed | P:16–20、03:31–33、04:28,40、12:28–30、15:26,37–38 规定首帧同值、纯主进程与预设预算。`scripts/renderer-first-paint.ts:13–22` 的 DOM 写入已有归属。 |
| M10 · 263–272 | Partial | 06–12 的 E2E 清单及 15:31–38 已区分各平台与双 SHA。独立 Web 图和冻结脚本仍须按 M4 调整。 |
| M11 · 273–280 | Partial | L:155–163、14:8,16–24、15:29–30 已分清仓库、随包与离线消费者，`scripts/ui-author-fixtures.test.mjs:21,153–162` 的退役仍早于替换，见 M2。 |
| N01 · 298–303 | Partial | L:22–44,85–107、A:112–136 和 F:68 已修 ID、目录和 D11，F:56、P:101 及矩阵的实际子路径仍见 N1、M1、M3。 |
| N02 · 304–309 | Partial | F:36–37、S:29 已区分 50 槽、51 个文件与 19+2 包。L:147–149、P:128 仍需区分版本核对脚本及当前和最终清单，见 M2、N1。 |

本表 Blocker 为 3 Closed / 6 Partial，Major 为 3 Closed / 3 Partial，Minor 为 0 Closed / 2 Partial。无法确认“17 项均已闭环”。上轮已关闭的 10 项另做回归筛查，未发现需要独立重开的行为问题。B01 见 03:26、04:22–24，M01 见 D:69、10:23，M02 见 F:17,34–40，M06 见 F:64–72、03:26–29，M07 见 I:13–28、13:27–31，M08 见 I:93–141，M12 见 F:76–89、14:25，N03 见 P:109–131，S01 见 06:30–31、13:35，S02 见 P:135–144、15:9–12,39–41。这里核的是既有行为及分工是否退回，验收链仍受本轮问题约束。

## 六、23 份文档的链接、编号和实施准入

- 8 根文档加 15 票，共 23 份，检查到 156 处内部 Markdown 引用，文件目标均存在，票号与链接文件名前缀一致。A:9 和 F:68 两个片段按标题去标点、空格转连字符静态核对，对应 D:103 的 D17 与 D:75 的 D11。F:64–72 共 14 处上游链接，均固定到本地同一提交，所指文件、目录及给出的行号范围可定位。未用浏览器验证托管平台渲染。
- D01–D17、S1–S10、AC01–AC18、01–15 分别连续、无重复缺号。P:113–131 有 18 个 AC 行与单列的 S8 产品铁律行。I:9,20,34–76,86–141 分出两项总则、六项前端和七项产品铁律。06–12 展开显式清单得到 10、7、3、4、2、1、2 个 E2E spec，共 29 个路径均存在。12:18 另有两个公共辅助文件，冻结检查点的三个 visual spec 单列。编号齐全不能消除上文的写权与验收口径差异。
- 建议 Lead 先统一 01 版本与分阶段依赖、05 测试去环，再按一个干净检出演算 12 全仓扫描、13 切换、14 最终 Node 清单和 15 三份投影的输入顺序。以“每个读者运行前已有真实输入，每个需改文件有写者，所有原断言有可发现的接替者”复核 B1–B5 和 M1–M4。对 N1 统一表述后再做关闭核验。**当前结论仍为 NO-GO，未进入实施。**
