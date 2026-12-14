# Task 01 完成报告

已在 `feat/wave-tasks` 提交 `d3b5f0a3db78c7acc02e61a20c0d2e8ec86b4294`。起点为 `c8098fe5`，包含派发单指定的 `2e5576cb` 后端契约。提交覆盖 nx06-UI、nx08、时钟偏快回归、定向单测和两条 E2E。工作树干净。

## nx06-UI

- 左树和文件夹页共用分类菜单。新建子夹、改名和外观沿用现有 14 种预设色、自定义色及 40 种图标。移动时排除自身与后代，拒绝目标同父重名。复制走 `tasks.folders.copy`，完成后刷新树和列表并用居中回执显示新根 ID。界面直接显示 Engine 返回的桌面 `workspace-write` 权限原因，复制流程无派发调用。
- 分类删除先读 `tasks.folders.deletePreview`，显示分类、待办和跨界关系数。确认才提交预览的树版本、关系图版本以及逐项 ID 和版本。分类与批量删除共用居中回执，逐条显示已移除、回收拒收、版本冲突和尚待处理结果。回收拒收使用单独的永久删除确认。刷新后从 `tasks.deletions.list` 显示待恢复操作并通过 `tasks.deletions.resume` 继续原 operationId。待核实操作及受保护任务有相应提示。
- 文件夹和已完成页的批量模式以勾选接管任务行，全选按当前展开组的可选行计算。文件夹支持按可见顺序串联、完成、重开、移动到任意分类（含根）和删除。已完成页提供重开和删除。批量写入带逐项版本和意图键，串联和删除也提交列表的关系图版本。提前完成先列出等待原因，取消时无写入。成环回执显示路径，版本冲突显示影响项并刷新权威列表。
- 树内同级重排和文件夹内手工顺序复用 `@huhu/ui` 的 `SortableList`、内部 `useSortable` 和 `SortableControls`。触屏长按阈值为 280ms，Esc 和 pointercancel 取消拖动。把分类手柄拖到目标分类名上可跨父移动，同一操作也能通过居中的移动菜单完成。文件夹默认按依赖顺序显示轨道，点击「手工排序」可查看和调整持久化顺序。整数顺序键有空位时改写单项，键重合或相邻时通过现有 `tasks.update` 逐项提交重排。该契约下多项顺序键改写会逐项生效，部分失败时显示已调整项并重读列表。

## nx08

- 月历从周一开始，支持翻月、回到今天和选日。自身截止保留 `YYYY-MM-DD`，完成时刻投影到全局时区。继承截止不入格，同日截止及完成共用一行并带两个标记，跨日出现在各自日期。快速添加和详细新建都预填选中的截止日，选日列表中的任务打开同一详情。
- 任务详情通过 Automations 创建多条独立提醒。保留同次创建的意图键及计划意图 ID，响应丢失后可核对原计划。提醒区按任务来源读取计划，支持分页，复用计划控件按 `planId` 和 `revision` 改期、暂停、恢复和删除，中心入口定位原计划。能力缺失、受限或只读有就地反馈，任务阅读与勾选独立于提醒能力。Tasks 前端未发现旧任务内 `reminders` 字段的读写。

## 时钟偏快回归

浏览器比 Engine 快时，同一 `startAt` 快照仍可能带「最早可做时间未到」。复查以 Engine 的这条等待原因作为条件，首查后从 1 秒开始退避，单次间隔上限 15 秒，复查窗口 60 秒。Engine 去掉该原因后停止按该开始时刻复查，单纯等待前置也不会触发此轮询。工作台按当地午夜刷新日期，页面重新可见时补算。测试复现了首轮刷新仍等待、后续没有事件却能解锁的路径，并验证窗口结束后停止复查。

## 验证

定向 Vitest 在共享锁 `/home/wta/projects/huhu/temp/dev/verify.lock` 下逐文件串行执行，共 57 个通过。所有单测日志在 [t269-verification](/home/wta/projects/huhu/temp/dev/t269-verification)。

| 文件 | 通过 |
| --- | ---: |
| `plugins/tasks/test/task-today.test.tsx` | 5 |
| `plugins/tasks/test/ui-shared.test.ts` | 10 |
| `plugins/tasks/test/tasks-module.test.tsx` | 18 |
| `plugins/tasks/test/task-folder-views.test.tsx` | 7 |
| `plugins/tasks/test/task-rows.test.tsx` | 9 |
| `plugins/tasks/test/task-quick-add.test.tsx` | 6 |
| `plugins/tasks/test/task-reminder-plans.test.tsx` | 2 |

- 改动文件的 `oxfmt --check`、`oxlint -c oxlint.json`、`stylelint`、CSS 类名、所有权、重复、层和颜色检查以及 `git diff --check` 通过。两条 E2E 脚本经 TypeScript 解析，语法诊断为零。
- `pnpm --dir plugins/tasks typecheck` 返回失败。用同一 TypeScript 编译器和 Tasks 配置比较 `c8098fe5` 与本次交付，两个版本的 105 条诊断完全相同，全部来自 `vendor/cordis` 和 `vendor/cosmokit`，新增诊断为零。[单包类型检查](/home/wta/projects/huhu/temp/dev/t269-verification/typecheck.log) · [基线比较](/home/wta/projects/huhu/temp/dev/t269-verification/type-baseline.log)

### Lead 待运行的 E2E

```sh
pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g '复制分类、批量串联和删除恢复'
pnpm e2e tests/e2e/workflows/automation-center.spec.ts -g '任务月历选日创建和统一提醒'
```

第一条使用 Electron 系统回收夹具制造部分回收与拒收，检查刷新后以同一操作完成恢复，并核对原子树、副本身份和依赖。第二条检查跨月选日写入和读回、同日单行双标、两条提醒各自修订与中心定位。E2E 仅写入和检查语法，未运行。也未运行全仓单测、全仓类型检查、构建、打包、knip 或视觉截图验收。

未新增工作树或 Agent 会话。验证进程已退出。本次提交及日志保留在当前交接位置。完成时磁盘约 141 GiB 可用，磁盘使用率 50%，inode 使用率 17%。

## Modern Web Guidance

实施前通过 `pnpx modern-web-guidance@latest search` 分别检索了 `modal confirmation dialog`、`keyboard sortable list`、`date input timezone` 和 `schedule delayed timer`，传入任务指定技能的 `--skill-version 2026_11_16-268fb9ea`。随后用 `retrieve` 取回 `dialog,drag-and-drop,dynamic-sort,capture-location-agnostic-data,coordinate-global-events,forms,accessibility,html,css,js`。从本机 Electron 44.9.1 缓存制品读取到 Chromium 152.0.7977.167。Web 使用原生表格、按钮和已有工作台日期组件，覆盖 Baseline Widely available，未引入新浏览器 API 依赖。

- **`dialog`** 我复用 Huhu 的原生模态对话框，并把危险确认的初始焦点放在取消按钮。指南原文 “put `autofocus` on the safe action”。
- **`drag-and-drop`** 我复用共享手柄和上移、下移按钮，并在跨父拖放和菜单移动中用同一分类写入。指南原文 “If items can move between containers, make those destinations available to keyboard users too.”
- **`capture-location-agnostic-data`** 我沿用 Huhu 的日历字符串保存和预填截止日，并只把真实完成时刻按全局时区投影。指南原文 “DO NOT use Plain types if you need to represent a specific moment in physical time”。
- **`coordinate-global-events`** 我复用已有排期输入组件，使用工作台 IANA 时区解释提醒输入，再提交绝对时刻。指南原文 “detect and warn users about scheduling conflicts during DST transitions”。

实现依据为 Tasks 规格 S2、S4、S6、S7，已确认原型 v2（指纹 `022fdffd…`），任务票 06、08 和 t261 的第 8 项。复用时核对了本地 NextTodo 固定版本，以及 Huhu 自己的排序、模态对话框和计划排期入口。[NextTodo 分类复制](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/domain/copy.ts) · [NextTodo 分类拖放](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/views/drag.ts)

## Lead 验收

- 2026-12-02 17:24 Lead 核对：`d3b5f0a3` 已落在 `feat/wave-tasks`，57 项单测全通过、0 新增类型错误、CSS/lint/format 与 E2E 语法全绿。回收 `t269`，立即派发独立只读 reviewer 审查 `c8098fe5..d3b5f0a3`，随后待 `t26b` 审查 `feat/wave-motion-adopt` 合并后在 `wave-tasks` 一轮集中修复 `nx04` + `nx05` + `nx06-UI`/`nx08` 全部审查项。
