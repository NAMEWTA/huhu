# Task 01 · Tasks 工作台与关系图审查修复

- 状态 `done`
- 工作区 `feat/wave-tasks`，基线 `60b12154`，提交 `afd5118b2d826fc74f64822aa300e9f2f274d72c`
- 提交覆盖 Tasks 的 UI、共享轨道计算、定向单测与 `tests/e2e/workflows/tasks-layout.spec.ts`。提交后工作树干净。

## nx04 · 7 项

| 项 | 修复与回归证据 |
|---|---|
| 1 | 行内标题进入编辑即固定 `version` 和 `editHash`。冲突保持输入和错误反馈，Esc 后可看到最新标题。`tasks-module.test.tsx` 覆盖编辑期间外部改名。 |
| 2 | 快速添加按页面保留文本、手选归属、意图键和错误。对应回执只清理其提交的文本。`task-quick-add.test.tsx` 覆盖切页、未确认写入重试和迟到回执。 |
| 3 | 完成及重开等 `tasks.list` 的权威投影。写入失败去掉预览并锁定任务，重读成功才开放新版本，重读失败可重试读取。`task-status-changes.test.tsx` 和 `tasks-module.test.tsx` 覆盖写回、版本冲突、前置解锁和评论后使用新版本。 |
| 4 | `useCrossfadePaneActive` 在模块失活时立即提交五秒内的完成预览，与计时及退出共享同一次写入。失败进入工作台反馈并保留回 Tasks 时可见的消息。`task-status-changes.test.tsx` 覆盖离场及快返。 |
| 5 | 筛选和详细新建使用受控离场。详细草稿保存字段及正文，通过取消、Esc 或遮罩关闭后可恢复，创建成功清空。`tasks-module.test.tsx` 覆盖三条退出路径和无修改时的快速草稿同步。 |
| 6 | 窄屏导航搜索 Esc、Enter 返焦到当前页标题。详情关闭跳过折叠行，选可见邻项或标题。`tasks-module.test.tsx` 覆盖三条返焦路径。 |
| 7 | 删除结果先保留原行快照与邻接位置。列表先移除后，成功回执仍触发共享收缩及返焦。取消、永久删除拒收阶段及写入失败保持原行，关闭确认后释放记录。`tasks-module.test.tsx` 覆盖事件和回执乱序及各失败路径。 |

## nx05 · 10 项

| 项 | 修复与回归证据 |
|---|---|
| 1 | 点边及键盘删除入口冻结两个端点和 `expectedGraphVersion`。失败重读，提示重新确认。`task-graph-view.test.tsx` 覆盖两入口在外部刷新后的冲突。 |
| 2 | 键盘面板选择随当前节点及可见候选变化清空，提交重新验证候选。`task-graph-view.test.tsx` 覆盖切节点和隐藏已完成。 |
| 3 | 每次布局独占 Worker，新布局和离场图各自取消。AbortSignal 结算旧布局。`task-graph-layout.test.ts` 同时开启两个 Worker，取消第一个后验证第二个成功。 |
| 4 | Worker 的 `error`、`messageerror` 和 10 秒超时触发同线程回退，只对仍有效的请求执行。`task-graph-layout.test.ts` 从 Worker 的事件目标派发错误并检验正常返回、终止和超时。 |
| 5 | 资源错误提供工作台重载以重建 Vite 和浏览器的模块加载状态，组件错误局部重挂，布局错误重新排版。工作台重载会重新初始化本页的内存草稿。`task-folder-views.test.tsx` 和 `task-graph-view.test.tsx` 覆盖三类反馈。 |
| 6 | 迭代计算图层，保留含环数据的显式边。`task-graph-scene.test.ts` 覆盖环和两万节点链，`task-graph-layout.test.ts` 验证含环节点及两条边仍可排版。 |
| 7 | 只在文件夹视图构建边索引，轨道线及图节点读取 DTO `readiness`。`task-folder-views.test.tsx` 和 `task-graph-view.test.tsx` 覆盖恢复中的任务。 |
| 8 | 二次点击同节点显示自环原因并保留前置。Esc 只由活跃图处理，原生展开下拉和输入路径保留优先权。`task-graph-view.test.tsx` 覆盖自环、下拉和离场画布。 |
| 9 | 文件夹页头与分段控制保持挂载，列表及关系图仅切换内容。宽屏关详情聚焦原图节点。`tasks-module.test.tsx` 断言页头节点身份、分段焦点和关详情返焦。 |
| 10 | `useMotionPolicy` 控制平移时长和节点、边高亮过渡。删边确认受控离场。`task-graph-view.test.tsx` 覆盖零时长及保留关闭中的对话框。 |

## 验证

- 共享锁串行逐文件运行 16 个相关 Vitest 文件，共 147 项通过。
- 28 个改动文件通过 `oxfmt --check`，改动的 TypeScript 通过 `oxlint -c oxlint.json`，两份改动 CSS 通过 `stylelint`。
- 颜色、层、类名、归属与重复声明五项 CSS 门控通过。`git diff --check` 和提交差异检查无告警。
- `pnpm --filter @huhu/plugin-tasks typecheck` 基线与提交候选均报告 105 条既有 `vendor/cordis`、`vendor/cosmokit` 错误。诊断逐条一致，新增 0 条。
- E2E 语法检查通过。`P03 键盘完成与只读行` 切到已完成页打开原任务。`分类轨道与关系图共用依赖` 限定活跃层，以键盘选择和提交，并对首屏、图入口及 vendor 产物、Worker URL 和错误分别断言。
- 日志与类型基线保存在 [t26j 验证日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-polish-t26j)。本任务无遗留验证进程。

## 未运行的验证

- Playwright E2E 依任务要求只更新。Lead 可在同一候选运行 `pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g 'P03 键盘完成与只读行|分类轨道与关系图共用依赖'`。
- 全仓单测、全仓类型检查与 lint、构建、打包、`knip` 及实机截图。

### Modern Web Guidance

- 执行 `search` 和 `retrieve`。检索焦点恢复、对话框离场、减少动效、Worker 错误及动态加载恢复。
- `accessibility` 使用已选任务及可见邻项恢复焦点。依据 “returns to the element that originally triggered the dialog box”。
- `animate-to-from-top-layer` 复用共享 Dialog，让原生顶层和遮罩保持到退出动画结束。依据 “stays in the top layer for the duration of the animation”。
- `motion` 在减少动效时直接落到平移和高亮终态。依据 “make sure the element still ends in its final state”。
- `js` 分别结算生命周期取消、脚本错误和超时。以 AbortSignal、Promise 和可清理定时器适配现有 TypeScript lib 和 Web 目标。依据 “if distinguishing user cancellation from a deadline matters”。
- `conditional-async-dependencies` 保留按需加载的同线程 ELK，只在 Worker 不可用或失败时引入。依据 “encapsulates feature detection and the dynamic import inside a single dependency module”。
- 桌面固定 Electron 44.9.1 使用 Chromium 152.0.7977.167。Web 对 `select:open` 做能力检测，缺少选择器支持时由浏览器处理原生下拉。Worker 和 Vite 故障处理参照平台文档。 [Electron 44.9.1](https://releases.electronjs.org/release/v44.9.1) · [CSS `:open`](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Selectors/:open) · [HTML Worker 标准](https://html.spec.whatwg.org/multipage/workers.html) · [Vite 加载失败处理](https://vite.dev/guide/build.html#load-error-handling)

## Lead 验收

- 2026-12-02 18:13 Lead 核对：`afd5118b` 已落在 `feat/wave-tasks`，16 份单测 147/147 全通过、0 新增类型错误、全部格式/CSS/lint 门控全绿。立即续派 `t26j/task02.md` 清零 `t26f/report01.md`（`nx06-UI` + `nx08` 10 项），并并行派发只读复审 `60b12154..afd5118b`。
