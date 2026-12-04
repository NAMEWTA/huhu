# Task 05 · nx05 分类轨道与按需关系图审查

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端 — `t261`（`codex-review-p1b`）
- 派发单与回执 — `t261/task05.md`、`t261/report05.md`
- 审查范围 — `.agents/dev/worktree/wave-tasks` 的 `cee8bc12d8c6c66047e38e834cc1d822bcb6cefe..c33f644190aaea38faf884a3c8ed920a708b4238`，含 `e7bd9199` 与 `c33f6441`。代码行号取自目标提交，标记为依赖源码的行号取自该工作区的固定版本依赖。
- 执行结果 — `done`。发现 **4 项 P1、6 项 P2**，未发现 P0。建议先修复关系写入和 Worker 生命周期问题，再进入候选验收。
- 审查依据 — S3/S4/S7、动效一致性、批次 B8 和已确认的 v2。重算九个原型文件，指纹与 v2 的 `022fdffd2baf0d07a1817063aa99077914c6a9d1db04e93ef019894ea4886c02` 一致。派发单中的 `05-folder-graph.md` 在固定提交和主检出均缺失，使用同一 Change 的 05 原票与同名验收记录。现有验收记录仍标为「未验证」。[规格](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md) · [设计](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/design.md) · [批次 B8](../../../../dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b8) · [原型确认](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype-review.md) · [原票](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/05-relations-view.md) · [同名验收记录](../../../../dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/05-relations-view.md)

## 规格轴 · 必须修复

1. **P1 · S3/S7 · 删边确认取了刷新后的图版本，过期确认可以删除当前边。** 点 「A→B」 打开确认，另一窗口改图，例如替换这条边并增加别的关系，等当前窗口刷新到新图，再确认。弹窗状态只保存两个 ID，提交重新从当前 board 读取 `graphVersion`，Engine 因而接受新版本中的删除，即使图已偏离打开确认时的版本。应把端点和预览图版本一起固定，遇到冲突后刷新并由用户重新确认。点线和 GraphKeys 共用此缺口。详情面板直接提交时使用它当时持有的版本。见 `plugins/tasks/src/ui/TaskGraphView.tsx:67`、`:155`、`:162`、`:291`，`plugins/tasks/src/ui/dependency-edit.ts:17`，`plugins/tasks/src/engine/service.ts:337`。

2. **P1 · S3/S4 · GraphKeys 会带着上一个节点的选择给新节点写边。** 给 A 选择候选 X，尚未点添加，先切选 B。GraphKeys 实例没有按节点重置，`before` 和 `after` 仍有旧值，添加回调却用当前的 B。更隐蔽的路径是 X 已完成，隐藏完成项后 X 已离开下拉选项，按钮仍因旧值非空而可用，X 还在全图索引中，因此可实际写入。应让选择归属节点和当前候选集合，提交时验证选择仍是合法选项。见 `plugins/tasks/src/ui/TaskGraphView.tsx:142`、`:291`、`:347`、`:358`、`:377`、`:405`。

3. **P1 · B8 · 两张图同时转场时，离开的图会终止新图在用的 Worker。** 图 A → 图 B 使用不同视图 key，交叉渐变会留住 A，同时挂载 B。排版模块只保存一份 `engine` 与 `inWorker`，所以 B 可以向 A 已创建的 Worker 发请求。若排版尚未返回，A 在离场结束时卸载并终止同一 Worker。ELK 0.12.1 的 `terminateWorker` 仅终止原生 Worker，未结算等待中的布局 promise。稳定后的 B 可以一直无节点。现有 `current` 守卫能阻止已离场结果写回本组件，Worker 所有权和取消仍需按实际使用者隔离。旧请求的失败处理也应只释放它自己取得的实例。见 `plugins/tasks/src/ui/TasksModule.tsx:174`、`:336`、`:357`、`:426`，`packages/ui/src/components/CrossfadeSwitch.tsx:126`，`plugins/tasks/src/ui/TaskGraphView.tsx:80`、`:105`，`plugins/tasks/src/ui/graph-layout.ts:22`、`:45`、`:81`，依赖 `elkjs/lib/elk-api.js:116`、`:139`、`:174`。

4. **P1 · B8 · Worker 脚本异步启动失败时，图会留在空画布。** Worker 资源加载失败或脚本解析失败可在构造之后派发 `error` 事件。ELK 0.12.1 仅接收 Worker 的消息，当前代码没有把 Worker 的错误事件或启动超时接到布局 promise。这使同线程回退只覆盖构造同步抛错和 ELK 协议所回的错误。真实脚本加载失败时，布局既不完成也不会进回退，界面也没有持续的初次排版等待提示。定向测试的「崩溃」实为成功收到一条带 `error` 的消息。应让启动、运行、主动销毁都结算等待者，并且只让仍有效的图实例回退。见 `plugins/tasks/src/ui/graph-layout.ts:25`、`:81`，`plugins/tasks/src/ui/TaskGraphView.tsx:85`、`:245`，`plugins/tasks/test/task-graph-layout.test.ts:30`、`:65`，依赖 `elkjs/lib/elk-api.js:122`、`:139`。[HTML Worker 的失败事件](https://html.spec.whatwg.org/multipage/workers.html#run-a-worker)

5. **P2 · B8 · 重试仅重建 React.lazy，失败的样式资源可能仍未重新获取。** 目标把写入模块、vendor 样式及图样式连在一个 Vite 动态入口。以固定 Vite 8.3.7 为例，首开 CSS 预加载失败会拒绝动态入口的 Promise，Vite 的 `seen` 仍保留该 URL，失败的样式 link 也留下。点「重新加载」只重置错误边界与 React.lazy，第二次可能显示图组件而没有图样式，或在模块求值错误时再次失败。应提供可以重新取得资源的恢复路径，区分资源加载失败、组件异常与布局失败。见 `plugins/tasks/src/ui/TaskFolderViews.tsx:69`、`:89`，`plugins/tasks/src/ui/TaskGraphView.tsx:15`，依赖 `vite@8.3.7/dist/node/chunks/node.js:26950`、`:26989`、`:27014`。[Vite 的动态样式拆分](https://vite.dev/guide/features#css-code-splitting)

6. **P2 · S3 · 次序冲突能退出轨道，关系图接到已有环却会递归到栈溢出。** 外部 Markdown 形成的环能在服务端诊断中读取。列表遇到逆序边会退回普通列表并引导去图。约减逻辑遇到有环图保留原边，而关系图的 `widest` 在把节点写入 memo 前递归前置，遇到环一直回到原节点。最后由通用错误边界显示加载失败，重试同一数据也会失败。应复用现有迭代拓扑或环检测，明确显示涉及节点并保留查看、修正显式边的入口。见 `plugins/tasks/src/shared/task-board.ts:11`、`:19`，`plugins/tasks/src/shared/task-rail.ts:29`，`plugins/tasks/src/shared/task-graph.ts:80`、`:127`，`plugins/tasks/src/ui/graph-scene.ts:41`，`plugins/tasks/src/ui/TaskGraphView.tsx:72`。

7. **P2 · S3/S7 · 关系图与轨道重算就绪，可能把恢复中或文件有问题的任务标成可做。** Engine 在投影前给恢复中的任务注入 `problem`，对外 DTO 已带权威 `readiness`。工作台却对 DTO 重跑整份 `computeTaskBoard`，其局部输入不含这个内部 `problem`，可能把同一任务算成 ready。行圆点使用 DTO，轨道线是否点亮和图节点状态则读取局部 board，因此可能一处显示等待、另一处标为可做。该全图计算还在「接下来」等非分类入口跟随列表数据执行。应按需构造边索引，图节点与轨道直接读取服务端就绪。见 `plugins/tasks/src/engine/task-dependencies.ts:71`、`:74`，`plugins/tasks/src/engine/service.ts:201`，`plugins/tasks/src/ui/TasksModule.tsx:128`，`plugins/tasks/src/ui/TaskRows.tsx:48`，`plugins/tasks/src/shared/task-rail.ts:54`，`plugins/tasks/src/ui/TaskGraphView.tsx:186`。

8. **P2 · S3/S4 · 两点连线的自环说明没有送到用户，Esc 也会跨过连线退出。** 连线时再次点同一节点，`tap` 跳过 `link` 的自环提示并清掉前置。Esc 捕获按控件类型统一排除 `select` 等输入，即使控件当前不处理这次 Esc。若焦点在 GraphKeys 已收起的选择器，冒泡可以进入工作台的详情关闭处理，连线仍开着。另一方面，离场画布的 window 捕获监听一直存活到卸载，期间可吞掉当前页面的 Esc。应让活动画布持有连线取消优先级，让真正消费 Esc 的控件优先，并在同点选择时显示原因。见 `plugins/tasks/src/ui/TaskGraphView.tsx:119`、`:142`、`:168`、`:380`，`plugins/tasks/src/ui/TasksModule.tsx:359`，`packages/ui/src/components/CrossfadeSwitch.tsx:126`。

9. **P2 · S4 / 03 · 列表切图时页头与分段控件被替换，宽态关详情时焦点也丢失图节点锚点。** 页头与分段控件一起位于按视图切换的 `PageShell` 内。按键切换视图后，旧分段控件立即 inert，新控件没有接收原焦点的路径。宽态由图节点打开详情再关闭时，返焦逻辑虽然能找到带任务 ID 的图按钮，却只查它内部的 `task-open`，最后回到页标题。应保持标题和视图切换控件为稳定节点，并让图节点成为同任务详情的合法返焦目标。见 `plugins/tasks/src/ui/TaskPages.tsx:55`、`:65`，`plugins/tasks/src/ui/TasksModule.tsx:192`、`:331`、`:357`、`:426`，`plugins/tasks/src/ui/TaskGraphView.tsx:418`。

10. **P2 · 动效一致性 · 图内平移无减少动效路径，删边确认直接卸载跳过共享离场。** 选中视野外节点触发固定 300ms 自动平移，未使用工作台的动效偏好。节点和边高亮也有固定过渡。删边弹窗只在 `unlinking` 有值时挂载，取消、确认成功或失败都直接卸载，跳过共享 Dialog 的退出与状态收尾。应采用动效偏好控制自动平移和样式过渡，让普通确认关闭经共享的受控离场。见 `plugins/tasks/src/ui/TaskGraphView.tsx:107`、`:162`、`:292`，`plugins/tasks/src/ui/task-graph.css:70`，`packages/ui/src/components/Dialog.tsx:94`、`:125`、`:130`。[工作台动效规格](../../../../dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md)

## 项目规范轴 · 已核对与规则违反

- **按需加载与 CSP。** 生产源码中，`TaskFolderViews` 对 `TaskGraphView` 只有类型引用和动态加载。React Flow、ELK API、worker URL 和图专用 CSS 都在其后。同线程分支另走动态加载。固定依赖的 worker 文件约 1.63 MB，大于 Vite 的 4096 字节默认内联上限。桌面 `huhu-app://workbench` 注册为 standard/secure，资源请求由渲染器目录处理。Web 用同源根静态资源，两端的页面策略均在缺省 `worker-src` 与 `child-src` 时使用 `script-src 'self'`。源码与打包配置支持同源资源路径，实际产物和两个宿主的 Worker 启动待验。见 `plugins/tasks/src/ui/TaskFolderViews.tsx:69`，`plugins/tasks/src/ui/TaskGraphView.tsx:4`，`plugins/tasks/src/ui/graph-layout.ts:4`，`apps/desktop/electron.vite.config.ts:42`，`apps/desktop/vite.config.ts:5`，`apps/desktop/src/main/index.ts:48`、`:323`，`apps/desktop/src/renderer/index.html:7`，`apps/desktop/src/web/index.html:8`。[CSP 指令回退](https://www.w3.org/TR/CSP3/#directive-fallback-list) · [Vite 静态资产](https://vite.dev/guide/assets)
- **样式和复用。** 图专用 CSS 用 `layer(vendor)` 引入 React Flow 基础样式，自有样式声明在 `@layer modules` 内。固定 diff 中新增自有声明未检出颜色字面量。轨道、建图、拓扑与约减调用既有共享逻辑，视图切换、完成、删边对话框复用项目组件。没有新增旧数据读取或兼容入口。具体规则违反为规格项 9 的同级过渡边界和规格项 10 的减少动效与退出路径。见 `plugins/tasks/src/ui/task-graph.css:1`，`plugins/tasks/src/ui/tasks.css:1186`，`packages/ui/src/styles/index.css:4`，`plugins/tasks/src/ui/TaskFolderViews.tsx:14`、`:32`。
- **正常业务路径。** 未完成列表先经拓扑，有前置时覆盖相反的手动顺序，无关系的任务沿手动顺序。约减只变更所画的边，显式依赖仍可在详情读取。5/3 道上限与逆序冲突返回普通列表，已完成组默认折叠。图包含紧邻跨夹节点与分类路径，按 Tasks 实际外层容器的 680px 断点换向，完成项由开关显隐。图节点打开同一详情。图和详情的提交用同一 hook，带 `expectedGraphVersion` 并在成败后通知重读。图删边弹窗静态结构显示两端并把初始焦点指向取消，版本问题见第 1 项。见 `plugins/tasks/src/ui/TaskPages.tsx:267`、`:297`，`plugins/tasks/src/shared/task-rail.ts:29`，`plugins/tasks/src/shared/task-graph.ts:113`，`plugins/tasks/src/ui/columns.ts:9`、`:110`，`plugins/tasks/src/ui/TaskGraphView.tsx:186`、`:293`，`plugins/tasks/src/ui/TaskDependencyPanel.tsx:14`，`plugins/tasks/src/ui/dependency-edit.ts:16`。
- **E2E 明显脆弱点。** 进入分类后用全页的 `task-page-title` 做严格单元素断言，200ms 中可同时命中前一页与现页。应以活动渐变层为定位根。懒加载断言由文档 Resource Timing 的 `TaskGraphView|elk-worker` 正则代理。图入口脚本命中即可通过正断言，React Flow 的依赖 chunk、独立图 CSS 或实际 Worker 创建都未被证明，资源名拆分也可导致负断言假通过。应按产物依赖关系识别资源，单独观察 Worker、URL 与错误。键盘入口当前仍通过鼠标 `.click()`，脚本未走实际键盘选点与提交。见 `tests/e2e/workflows/tasks-layout.spec.ts:109`、`:122`、`:156`，`packages/ui/src/components/CrossfadeSwitch.tsx:126`。
- **差异检查。** `git diff --check cee8bc12..c33f6441` 通过。

## 待真实浏览器验证

- 在产物 Electron 的 `huhu-app://workbench` 与独立 Web 各做冷开。记录首页与分类列表的实际网络请求、入口静态依赖、首次开图的图 chunk/CSS 与 Worker 事件。分别延迟或阻断图 CSS、模块、Worker 文件，核实重新加载、同线程回退、CSP 报告和用户反馈。
- 用慢布局覆盖图 A → 图 B、A → 列表 → A、连线中切页，以及快速改变方向和完成项开关。按图实例核对 Worker 创建、终止和仍有使用者的等待请求。确认活跃图只应用最后一次布局，离场不再捕获 Esc。正常及减少动效两种偏好都走一次。
- 用同一份数据在 679/680px 工作台容器、三栏窄中栏以及大字号核对横纵换向、5/3 道回落、分叉汇合、跨夹标注、任务滑动/删除时轨线与圆点坐标、默认折叠和详情滚动。比对 v2 的相同状态。
- 通过 `tests/e2e/workflows/tasks-layout.spec.ts:95` 的「分类轨道与关系图共用依赖」验证真实读写。补双窗口在弹出删边确认后改图的冲突、GraphKeys 选中变化或隐藏候选、鼠标同点自环、Esc 和返焦、等待/恢复状态一致性以及只读拒绝。记录服务端原边与写入次数。

## 执行范围

本次只读固定 diff、相关源码、测试断言、固定依赖源码及原型资料。未运行单测、E2E、产品浏览器、构建、lint 或类型检查。报告为唯一交付文件，未派发子 Agent。

## Lead 验收

- 2026-12-02 17:01 Lead 核对：接受 `nx05` 全部 10 项审查结论（4 P1 + 6 P2）及 `tasks-layout.spec.ts` 脆弱点提示。待 `t269` 完成 `nx06-UI`/`nx08` 并合并 `wave-motion-adopt` 的 `CrossfadeSwitch` 离场信号后，在 `wave-tasks` 一轮集中闭合 `nx04`（8 项）+ `nx05`（10 项）+ 任意 `nx06-UI`/`nx08` 审查发现。
