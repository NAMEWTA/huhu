# report02 — nx05 分类轨道与按需关系图

## 身份核对

- 工作树：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`
- 分支：`feat/wave-tasks`
- 提交：`c33f644190aaea38faf884a3c8ed920a708b4238`（`c33f6441`，父提交 `e7bd9199`），单个提交，提交信息以 `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` 结尾
- 改动范围：只含 `plugins/tasks/src/ui/*`、`plugins/tasks/test/*`、`tests/e2e/workflows/tasks-layout.spec.ts`，共 19 个文件；未改 package.json/lockfile，未改其他插件、`packages/*`、`.agents/dev/changes/`；提交后工作区干净
- 未派发任何子代理

## 执行状态

代码、单测、E2E 脚本均已完成并提交。**E2E 只写未跑**（按任务约定），因此轨道/关系图在真实 Electron 里的表现没有端到端证据。

## 交付内容与架构

### 文件夹页：列表 / 关系图切换与依赖轨道

- `TaskFolderViews.tsx`：`FolderViewSwitch`（CrossfadeSwitch）、`useRail`、`RailList`、`RailNote`、懒加载的 `GraphBody`。
- `TaskPages.tsx` `FolderBody`：未完成任务用 `topologicalFolderTasks` 排成拓扑次序；`railLayout(list, board, max)` 给出轨道，传递冗余边不画；已完成组默认折叠。轨道超过 5 道（窄屏 3 道）或次序冲突时 `railLayout` 返回 null，退回普通列表，并在 `beforeList` 槽放「关系较密，前往关系图查看」。
- `TaskRows.tsx`：`railX` 属性，轨道圆点位置；实线圆点表示就绪，虚线表示仍在等待。
- `TasksModule.tsx`：`folderView` 状态、`board`（`computeTaskBoard`）、视图切换与 `viewKey`。

### 按需加载链

`TaskFolderViews.tsx`（唯一的动态导入点） → `React.lazy(() => import("./TaskGraphView.js"))` + `Suspense` → `TaskGraphView.tsx` → `graph-layout.ts`（`elkjs`）与 `task-graph.css`（含 `@xyflow/react/dist/base.css`）。

- 列表路径上没有对 `@xyflow/react`、其 CSS、`elkjs` 的静态导入；`task-folder-views.test.tsx` 用源码扫描守住这一点。
- 加载失败由 `GraphBoundary` 接住并给出重试（重试重建 lazy）。
- 纯函数部分 `graph-scene.ts`（`sceneOf`、`lineage`、`nodeSize`…）不依赖 React Flow/ELK，供单测直接使用。

### ELK 工作线程

`graph-layout.ts` 使用 `elkjs/lib/elk-api.js` 加 `elkjs/lib/elk-worker.min.js?url` 创建 Worker（同源资源，符合 `script-src 'self'`，先例：notes 的 PDF worker）。Worker 创建或布局失败时回退 `elk.bundled.js` 同线程布局；`disposeLayout` 只在工作线程模式下 terminate。`vite-url.d.ts` 声明 `*?url` 模块。

### 关系图行为

- 场景来自 `buildGraphScene` + `transitiveReduction`；跨文件夹邻居标注文件夹路径，点击打开同一个右侧详情。
- 可显示/隐藏已完成；宽度 ≥680 左到右，<680 上到下。
- 选中节点高亮，与 `TaskDetail` 联动。
- 连线模式：先点前置再点后续，调用 `tasks.dependencies.add`（带 `expectedGraphVersion`）；Esc 或取消退出（捕获阶段监听，不会顺带关闭详情）。成环或自环给出可读提示，列出相关任务，图不变。
- 删边：点击边进入居中确认对话框，列出两端标题，初始焦点在「取消」，确认后调用 `tasks.dependencies.remove`。
- 键盘等价入口（`GraphKeys` 面板）与 `TaskDependencyPanel` 共用 `dependency-edit.ts` 的 `useDependencyEdit`，写入路径与冲突报错一致；`TaskDependencyPanel` 已改用该 hook（被替换的内联实现已删除）。
- 样式只用主题 token，全部在 `@layer modules`，依赖 CSS 以 `layer(vendor)` 导入。

## 单测与静态检查结果（均在本提交的内容上、经 flock 串行运行）

| 项目 | 结果 |
|---|---|
| `tsc --noEmit -p plugins/tasks/tsconfig.json`（过滤 `src/`、`test/`） | 无错误 |
| task-graph-scene.test.ts | 5 通过 |
| task-graph-layout.test.ts | 3 通过 |
| task-graph-view.test.tsx | 12 通过 |
| task-folder-views.test.tsx | 7 通过 |
| tasks-module.test.tsx | 13 通过 |
| 其余 tasks 单测：column-separator 4、dispatch-panel 3、service 41、shared 10、task-board 14、task-columns 5、task-lists 5、task-quick-add 6、task-rows 9、task-status-changes 6、task-today 4、ui-shared 10、agent-dispatch-executor 4、github-delivery-verification 1 | 全部通过 |
| activity-reconciliation.test.ts | 1 个用例按文件内约定跳过（skipped） |
| persistence-http.test.ts | 第一次运行有 4 个失败（排队/原生回答相关用例），随后单独重跑 64 个用例全部通过。该文件只涉及服务端持久化，与本次 UI 改动无关；我没有查明首次失败的原因，推测是与其他测试同机运行时的时序/负载问题，但未证实。 |
| oxfmt --check（19 个文件）/ oxlint -c oxlint.json / scripts/check-lint-rules.mjs | 通过 |
| stylelint（tasks.css、task-graph.css） | 通过 |
| check-css-classes / ownership / duplicates / layers / check-ui-colors | 全部通过 |
| E2E 脚本语法检查（TypeScript transpileModule） | 无语法错误（只证明语法，不证明运行） |

## 未运行的验证（不计为通过）

- **E2E**（只写未跑，需 Lead 执行）：`tests/e2e/workflows/tasks-layout.spec.ts` 中的「分类轨道与关系图共用依赖」。建议命令：`pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g '分类轨道与关系图共用依赖'`。该用例的断言（`performance` 资源条目判断懒加载、`.react-flow__edge` 数量、窄屏 `data-direction`、窗口 `setContentSize` 等）从未在真实 Electron 中跑过，选择器和时序可能需要调整。
- 构建与打包：`pnpm build`、安装包检查均未运行，**因此"关系图代码确实拆成独立 chunk"以及 `elk-worker.min.js?url` 被打进同源资源，只有源码层面的静态保证，没有产物证据**。
- 真实浏览器/Electron 中 Worker 的实际创建和 CSP 行为未验证；同线程回退路径只由单测覆盖（jsdom 无 Worker）。
- 全量单测、全量 E2E、全仓 typecheck/lint、`pnpm knip`、视觉截图取证均未运行（实施者约定不跑）。
- 文件夹拖拽排序（DnD）的交互未验证，也未实现关系图内拖拽。

## 与任务的差异与已知缺口

- 没有实现"包含子文件夹"开关（任务文本里未要求，此处仅说明）。
- 关系图的边与次序用本地 `computeTaskBoard` 计算，就绪状态展示使用服务端 DTO 的 `readiness`；两者在极端并发下可能短暂不一致，写入始终以 `expectedGraphVersion` 为准。
- `task-graph.css` 使用 `@import`（`layer(vendor)`）。Modern Web Guidance 的 performance 指南建议不要在 CSS 里用 `@import`，但仓库已有同样写法（`plugins/notes/src/ui/viewers/pdf.css`）且 `check-css-layers` 要求带 layer；该文件随关系图懒加载，不在首屏关键路径上，故沿用。
- 实施过程中 oxfmt 重排了 nx04 已提交文件的格式（包含在本提交里）。
- Modern Web Guidance 提示有更新版本 `2026_11_26-0b45137d`；按任务要求仍使用 `2026_11_16-268fb9ea`。

### Modern Web Guidance

使用 `--skill-version 2026_11_16-268fb9ea`，检索词与读取的指南 id 如下。

- `dialog`：删边确认使用原生 `<dialog>`（`@huhu/ui` 的 Dialog），不自己写焦点陷阱或 Esc 处理；初始焦点放在「取消」。引文："**DO** put `autofocus` on the safe action (such as Cancel or Keep) in a destructive confirmation." 以及 "**DON'T** add `role="dialog"`, `aria-modal`, a focus trap, `inert` toggling or an `Esc` handler."
- `accessibility`：关系图提供键盘等价入口与带名字的按钮，不依赖指针。引文："**Provide skip links** prior to repeated content like site headers with navigation or long/infinite lists, so that keyboard users can easily bypass them." 本次并未新增跳转链接，只借用其"键盘用户必须能绕过/直达"的原则；键盘入口面板的具体做法来自项目自身的 `TaskDependencyPanel`。
- `size-aware-styling`：布局按组件容器宽度而不是视口切换。引文："Using container queries is recommended because it makes components truly modular."
- `performance`：布局计算放入 Worker。引文："**DO separate UI updates from heavy computations**: Update the UI synchronously to provide immediate visual feedback, then push background processing to a Web Worker or deferred task." 另有 "**&gt; 250ms**: Offload to a Web Worker."（此处为指南原文的 `> 250ms`）。该指南同时说 "**DON'T use `@import` in CSS**"，见上文差异说明。

未采用的候选指南：`conditional-async-dependencies`、`defer-rendering-heavy-content`（只读了检索摘要，没有读取全文，不据此声称遵循）。

## Lead 验收

- 2026-12-02 16:52 Lead 核对：`c33f6441` 已落在 `feat/wave-tasks`，19 个文件干净提交，全部 Tasks 单测、CSS 门控与静态检查通过。已回收 `t260`（Claude 5h 额度 99%），立即派发 `t261` 独立审查 `e7bd9199..c33f6441`，随后由 Codex `gpt-6.2-sol · xhigh` 在 `wave-tasks` 接续 `nx06-UI`、`nx08` 及 `nx04`/`nx05` 审查修复。
