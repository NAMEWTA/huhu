# 09　从外部创建，在打开着的待办页继续处理的验收报告

**验收草稿，待 Lead 审定。** 以下结果来自实施阶段或既有 Linux 定向运行。 [实施票与判据](../tasks/09-external-entry.md) · [行为规格](../spec.md) · [原型确认](../prototype-review.md)

## 实施提交

`6a5e6ebd` 实施外部入口与刷新，经 `b355660a` 合入。`8f4f7684` 合入新工作台，`8330e11d` 对齐外部旅程和关联脚本。`5646c22c` 修复按任务 ID 打开，`90ef435e` 修复收件箱转 Agent 任务准入。 [t25v/report05.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report05.md) · [t26q/report01.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26q/report01.md)

## 覆盖的判据 → 证据

- **受信来源与同 ID 状态。** CLI 单测覆盖 `tasks create/status/list`。HTTP 用例读回受信 MCP 来源，普通入口返回 human。Pass 4 的 CLI 到派发旅程在工作台按同一 ID 读回来源、执行回执和人工完成。CLI 完成后 UI 重开由下方安装包脚本覆盖。 [cli.test.ts:424 便捷命令：tasks create/status/list、plugins list、capabilities list、inbox capture](../../../../../../../../apps/cli/test/cli.test.ts#L424) · [CLI 单测 17/17](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-nexttodo/nx09/apps_cli_test_cli.test.ts.log) · [task-journey.spec.ts:1935 CLI 创建到派发回执与人工完成](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts#L1935) · [Pass 4 CLI 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/nx10.log) · [persistence-http.test.ts:238 HTTP MCP 普通待办和依赖管理沿原意图重试，拒绝伪造来源、回执及执行目标](../../../../../../../../plugins/tasks/test/persistence-http.test.ts#L238)
- **意图重放与拒绝的副作用。** HTTP 入口测试复用持久键创建和改边，核对重启后原任务和原写入。伪造来源、回执及执行目标按各自边界拒绝。CLI 测试核对授权调用和独立 MCP 会话的意图账本身份。 [persistence-http.test.ts:238 HTTP MCP 普通待办和依赖管理沿原意图重试，拒绝伪造来源、回执及执行目标](../../../../../../../../plugins/tasks/test/persistence-http.test.ts#L238) · [cli.test.ts:114 受权 CLI 和独立 MCP 会话 复用持久意图，同 Vault 不同身份不能读同一次调用](../../../../../../../../apps/cli/test/cli.test.ts#L114) · [HTTP 测试 71/71](/home/wta/projects/huhu/temp/dev/t26p-task02-persistence-http.log)
- **收件箱、规则模板和重连。** 测试覆盖 Inbox 转换后回填中断，重启找回同任务，规则模板按 occurrence 只发布一次。事件流重连即使没有补发，也以原查询身份重读列表、图版本和回执。Pass 4 的 W-A 通过，观察从 Inbox 转入后同一任务详情可读到受控派发。 [service.test.ts:79 转换落盘后回填中断，重启和缓存失效后核实原任务](../../../../../../../../plugins/inbox/test/service.test.ts#L79) · [service.test.ts:101 规则模板重交同一发生只创建一项任务并发布一次创建事件](../../../../../../../../plugins/tasks/test/service.test.ts#L101) · [engine-reconnect.test.tsx:12 事件流重连无需收到重放事件，即可用原查询身份重读列表、依赖图版本和回执](../../../../../../../../packages/workbench/test/engine-reconnect.test.tsx#L12) · [重连单测日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-nexttodo/nx09/packages_workbench_test_engine-reconnect.test.tsx.log) · [acceptance.spec.ts:1528 工作流 W-A：收件箱想法进入 Agent 任务后，自动化在任务详情留下同一笔受控派遣](../../../../../../../../tests/e2e/workflows/acceptance.spec.ts#L1528) · [Pass 4 W-A 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/acc-wa.log)

「CLI 与 MCP 创建的待办即时进入 Tasks」在 Linux 基线记录为 1 skipped。脚本需由隔离的候选安装包包装器启用，覆盖桌面与受邀 Web、CLI 完成后工作台重开、MCP 撤权、离线改边和分类、无补发重连及保留编辑草稿。 [external-task-web.spec.ts:20 CLI 与 MCP 创建的待办即时进入 Tasks](../../../../../../../../tests/e2e/workflows/external-task-web.spec.ts#L20) · [安装包场景跳过日志](/home/wta/projects/huhu/temp/dev/stage1-e2e/external-task-web.log)

## 行为与副作用

CLI 或 HTTP MCP 的普通创建保存稳定任务 ID 和受信来源。持久意图与传输请求 ID 独立，重复提交回读原结果。Inbox 和规则模板沿用原转换及发生身份。工作台重连刷新权威查询，详情和草稿继续按原任务 ID 定位。

## 未验证/待最终候选复验

待最终候选用安装包包装器实跑桌面与受邀 Web 的完整联验。该用例当前通过 `small` 查询导航计数，左栏实际用 `span.tasks-count`，运行前需核对定位。确认 CLI 创建和重开、外部权限拒绝、断线改分类或边后回读及草稿保留。全量单测、全量 E2E、打包及实机并排视觉验收均待最终候选。 [external-task-web.spec.ts:127 计数定位](../../../../../../../../tests/e2e/workflows/external-task-web.spec.ts#L127) · [TasksNav.tsx:18 当前计数标记](../../../../../../../../plugins/tasks/src/ui/TasksNav.tsx#L18)

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票在缺口清单中没有剩余项。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
