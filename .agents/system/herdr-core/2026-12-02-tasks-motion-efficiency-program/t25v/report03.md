# nx03　任务前置、可做清单和有效截止

| 任务身份 | 核对结果 |
| --- | --- |
| 执行状态 | `done` |
| 共享根 | `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program` |
| 派发地址 | `t25v`（`codex-nx-core`） |
| 派发单 | `t25v/task03.md` |
| 回执 | `t25v/report03.md` |
| 工作目录 | `/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks` |
| 分支 | `feat/wave-tasks` |
| 前置提交 | `fa856d6018f81eab2e8bb3a25cb6b06882660556` |
| 最终提交 | `e0602f56af0f4e495153cc5ef80ab4b2b16ec2c3` |
| 工作树 | 干净 |

## 数据与行为

- schema 3 保存 `prerequisiteIds: string[]`（空数组默认，去重后保存稳定 ID）和 `startAt: string | null`（带偏移的 ISO 8601，写盘使用 UTC）。`tasks.create` 接受直接前置和开始时间，`tasks.update` 接受开始时间。边经过专用关系能力修改。正文中的 Markdown 双链保留原有引用语义。Agent 的 `availableAt` 继续独立调度。
- Task DTO 实时返回 `dependentIds`、`readiness`（`ready | waiting | completed | broken`）、`waitingReasons`、`dependencyProblems`、`effectiveDue`、`effectiveDueSourceId`、`unlocksCount`、`chainProgress`、`nextGroup` 与 `graphVersion`。缺失、损坏与成环前置关闭可做及扫描资格，保留可定位的原因。开始时间到达时按 instant 判断。重开重算未完成后续，已完成后续沿用原完成记录。
- 全图先计算资格和有效截止，再做分类、标签及其他过滤。有效截止沿未完成后续传递，完成的中间点截断传递。自身同日优先，多个后续同日按稳定 ID 取源。只有完成当前任务立即可做的直接后续才计入解锁。关联进度按最长前置深度与最长后续高度计算。
- `tasks.list` category 只接受 `all`（默认）、`next`、`today`、`completed`。`next` 仅返回当前可做项，按有效截止、分类树顺序、任务顺序及 ID 排序，`nextGroup` 为 `overdue | today | week | later | none`。七天组为明天至今天加七天，含第七天。`today` 按自身截止日，`completed` 按实际完成时间倒序。按工作台全局时区取当地日界。
- Add、remove、任务创建以及影响图校验的任务写入复用同 Vault 队列。锁顺序为 Vault 图、适用的分类锁、任务锁。关系校验使用当前 Vault 中的实体，在条件提交前复核图版本。图版本由当前节点、直接边、归属、开始时间及文件可用性计算。不同 Vault 的写入各自执行。只读 Vault 拒绝写入。HTTP 和同 Vault 双服务测试均只允许一笔并发互连提交，三节点环和自环错误带闭合路径。
- `tasks.setStatus` 先处理已达目标的幂等重交，再核对任务文件版本。存在等待原因时，人工提前完成须传 `confirmEarlyCompletion: true`。确认只完成目标。工作台及首页小组件提供确认，工作台确认后继续使用已有的 5 秒撤销。边和开始时间的修改不递增 `inputRevision`，不改变 `inputHash`，并通过任务变更事件刷新任务和扫描预览。
- 版本历史覆盖时保留当前直接边及开始时刻，从历史重新恢复一个不存在的任务文件时清空历史前置。当前单任务删除有后续时要求先移除边，维持 T2。按系统删除结果自动清边的复合操作由 nx06 接续。手工编辑或外部导入若引入损坏关系，查询暴露问题，扫描停止接纳受影响的任务。
- CLI 支持 `--category next`、创建时的 `--prerequisite` 和 `--start-at`、状态写入的 `--confirm-early-completion`。Agent Guide 及现有 category 消费方已切换。实际 Tasks 页面增加「接下来」和「已完成」入口，详情可添加、移除前置关系并跳转其端点，列表提供有效截止和解锁数。完整新版工作区和关系视图由 nx04–05 接续。

## 能力与复用入口

| 入口 | 契约 |
| --- | --- |
| `tasks.dependencies.add/remove` | 输入 `{ beforeId, afterId, expectedGraphVersion }`，输出 `{ graphVersion, changed }`。相同现版本的空操作保留图版本且无磁盘写入。版本差异返回 `VERSION_CONFLICT`。能力为普通风险 write，默认关闭对外暴露，支持受权调用及持久意图。 |
| `tasks.dependencies.graph` | 空对象输入，返回当前 `{ graphVersion, edges }`。边为前置 ID、后续 ID 的二元组。 |
| `tasks.dependencies.reachable` | 输入 `{ id }`，返回 `{ graphVersion, dependents }`。每项含 `id`、`title`、`unlocksOnCompletion` 和 `reasons`，按图遍历去重并在已完成节点处停止。两个依赖读取能力均需授权后对外暴露。 |
| `TaskDependencies.snapshot(now?)` | 从同一组任务文件返回 `entities`、`graphVersion` 与全图 `board`，`withWrite` 为后续多文件写入提供 Vault 级外层锁。 |
| `taskQuery.listAll(now?)`、`taskQuery.snapshot(id)` | 现有引擎服务的权威快照入口。Automations 从全图快照读取资格并用 `taskReadinessBlocker` 生成原因，照常继续执行自身派发窗口、占用和运行配置检查。首次派发接到同一只读判定。 |

`@huhu/plugin-tasks/shared` 的精确导出如下。

| 文件 | 导出供后续票使用 |
| --- | --- |
| `dependency-index.ts` | `indexDependencies`、`findCycle`、`wouldCreateCycle`、`topologicalIds` 及类型 `TaskGraphNode`、`DependencyIndex`、`DependencyEdge` |
| `task-board.ts` | `computeTaskBoard`、`computeReadiness`、`computeEffectiveDue`、`computeUnlocks`、`computeChainProgress`、`taskNextGroup`、`computeNextGroups`、`NEXT_GROUPS`、`compareNextTasks`、`reachableDependents` 及类型 `TaskBoardSnapshot` |
| `task-graph.ts`、`task-rail.ts` | `topologicalFolderTasks`、`buildGraphScene`、`transitiveReduction`、`edgesAmong`、`railLayout`、`plainRail` 及类型 `RailRow` |
| `categories.ts` | `todayIn`、`addCalendarDays`、`inCategory`、`categoryCount`、`isOverdue`、`TaskCategory` |

- nx04 使用 `tasks.list(next)`、`computeNextGroups` 和 `tasks.dependencies.reachable` 接五组与行尾展开。nx05 使用 `topologicalFolderTasks`、`buildGraphScene`、`railLayout` 和同一组边读写能力。展示约简保留持久化的显式边，轨道超出上限返回 `null`。
- nx06 从 `TaskDependencies.withWrite/snapshot` 接复合预检和 Vault 多文件恢复。nx07 从 `taskQuery.snapshot`、`taskReadinessBlocker`、`agentDispatchBlocker` 接发送前的当前资格，并维持原派发输入身份。nx08 用 `todayIn`、`addCalendarDays`、自身 `due` 与 `completedAt` 构造日历。nx09 可沿有权限的 `tasks.list/create/setStatus` 及 `tasks.dependencies.*` 接外部 CLI、MCP 调用。

## 上游对照

`plugins/tasks/test/fixtures/nexttodo-board.json` 逐项保留固定提交中的 11 个适用样例，包含跨夹拓扑、直接解锁、开始日期和时刻、已完成中间节点及菱形进度。上游截止带钟点的样例按 Huhu 日期契约保留日历日期，重验同日来源按 ID 的结果。另有 3 个 Huhu 用例复核午夜与五组端点、去重和轨道、损坏与成环图。[board.ts](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/domain/board.ts) · [graph.ts](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/domain/graph.ts) · [rail.ts](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/domain/rail.ts) · [dates.ts](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/domain/dates.ts) · [dag.rs](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/crates/core/src/dag.rs) · [board.json](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/fixtures/board.json)

## 已运行验证

16 个定向测试文件全部通过，共 322 个用例。每次执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`。

| 测试文件 | 通过 |
| --- | ---: |
| `plugins/tasks/test/task-board.test.ts` | 14 |
| `plugins/tasks/test/service.test.ts` | 25 |
| `plugins/tasks/test/persistence-http.test.ts` | 58 |
| `plugins/tasks/test/shared.test.ts` | 10 |
| `plugins/tasks/test/ui-shared.test.ts` | 9 |
| `plugins/tasks/test/task-completion.test.tsx` | 2 |
| `plugins/tasks/test/task-status-changes.test.tsx` | 6 |
| `plugins/tasks/test/tasks-module-time-zone.test.tsx` | 3 |
| `plugins/tasks/test/dispatch-panel.test.tsx` | 3 |
| `plugins/automations/test/service.test.ts` | 49 |
| `plugins/automations/test/task-scan-occurrences.test.ts` | 44 |
| `apps/cli/test/cli.test.ts` | 17 |
| `packages/vault/test/repository.test.ts` | 21 |
| `packages/workbench/test/engine-client.test.ts` | 40 |
| `plugins/versioning/test/history.test.ts` | 14 |
| `plugins/automations/test/scan.test.ts` | 7 |

每个包分别执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter <包名> typecheck`。

| 单包类型检查 | 结果 |
| --- | --- |
| `@huhu/contracts` | 退出 0 |
| `@huhu/plugin-tasks` | 退出 0 |
| `@huhu/plugin-automations` | 退出 0 |
| `@huhu/cli` | 退出 0 |
| `@huhu/workbench` | 退出 0 |
| `@huhu/plugin-versioning` | 退出 0 |

首次定向服务测试的错误详情断言遗漏了现有 `issues` 包装，已按真实契约修正。首次 Tasks 类型检查发现轨道布局索引缺少确定性标记，校对索引来源后修正。核对 Cordis 和 Cosmokit 的 vendor 源与主检出一致后，单包检查临时复用主检出已有的声明产物，检查结束清理临时链接。提交前运行格式检查和 `git diff --cached --check`。[验证日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-nexttodo/nx03)

## 未运行的验证

- Lead 运行 `tests/e2e/workflows/task-journey.spec.ts` 的「前置解锁、有效截止与循环拒绝」。场景从详情添加跨夹前置，查看有效截止和解锁提示、拒绝反向边，完成及重开前置后核对同一任务的可做资格。
- 实际 Electron 和 Web 走查、其余 E2E、真实 Agent 投递、全量单测、全仓类型检查、全仓 lint、knip、构建、打包和视觉截图由最终整体验收安排。

### Modern Web Guidance

- `dialog` 的规则 “put `autofocus` on the safe action (such as Cancel or Keep) in a destructive confirmation” 用在提前完成确认。沿用项目原生对话框，并把初始焦点放在「取消」。
- `capture-location-agnostic-data` 强调 calendar date 没有时区偏移。截止字段保持日期字符串，只有工作台日界和开始时刻针对 instant 与时区计算。


---
## Lead 阶段核验（2026-12-02 14:35）
- 清单决定：`task03.md` 阶段实施验收通过（`e0602f56`，16 个单测文件 322 通过、6 个单包 typecheck 退出 0、上游 11 项 board fixture 全过），待阶段一整合候选实机跑通 E2E 与截图验收后再回填 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/03-task-dependencies.md`。
- 后续安排：`nx01`–`nx03` 后端基础全部就绪；继续在同一终端 `t25v` 派发 `task04.md`（`nx07` 派发准入与发送前复核 + `nx06` 后端分类复制/跨边删除/批量写能力）。
