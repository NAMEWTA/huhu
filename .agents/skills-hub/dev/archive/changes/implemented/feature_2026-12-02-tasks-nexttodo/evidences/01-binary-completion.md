# 01　把一项任务勾完，再重新打开的验收报告

**验收草稿，待 Lead 审定。** 以下结果来自实施阶段或既有 Linux 定向运行。 [实施票与判据](../tasks/01-binary-completion.md) · [行为规格](../spec.md) · [原型确认](../prototype-review.md)

## 实施提交

`a8d27ead` 实施二态和派发隔离。`b355660a` 合入后端，`8f4f7684` 合入新工作台，`8330e11d` 对齐阶段一 E2E。 [t25v/report01.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report01.md)

## 覆盖的判据 → 证据

- **完成重交、过期版本与重开。** 服务测试并行提交完成，核对相同 DTO、首次 `completedAt`、一次完成事件，以及过期重开拒绝。用完成后的版本重开清除时间，并产生一次重开事件。 [service.test.ts:144 完成并发重交只写一次，过期重开拒绝，重开清空完成时刻](../../../../../../../../plugins/tasks/test/service.test.ts#L144) · [实施单测日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-nexttodo/nx01/plugins_tasks_test_service.test.ts.log)
- **运行绑定与晚到回执。** HTTP 测试覆盖排队、未知发送、迟到回执和 Agent 执行失败。活动重开沿用绑定，空闲重开递增输入修订。 [persistence-http.test.ts:1009 排队、发送未知与迟到回执沿用原运行，完成和重开只改待办状态](../../../../../../../../plugins/tasks/test/persistence-http.test.ts#L1009) · [persistence-http.test.ts:1071 Agent 的失败回执只结束原执行，活跃重开保留绑定，空闲重开才产生新的输入修订](../../../../../../../../plugins/tasks/test/persistence-http.test.ts#L1071) · [整合前 HTTP 测试 71/71](/home/wta/projects/huhu/temp/dev/t26p-task02-persistence-http.log)
- **旧文件与旧状态入口。** 仓储测试对旧 schema 断言文件问题、普通列表排除及字节原样。实施回执记录了 Tasks、Home、观察、日志、CLI 和夹具的逐项核查。 [repository.test.ts:182 A09：schema 1 的任务文件给出明确的文件级错误，不出现在列表中，文件字节不变](../../../../../../../../packages/vault/test/repository.test.ts#L182) · [仓储测试日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-nexttodo/nx01/packages_vault_test_repository.test.ts.log) · [t25v/report01.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report01.md)

Pass 2 的「U04 任务状态写入失败恢复原行，Agent 可手动完成」通过。Pass 4 的「CLI 创建到派发回执与人工完成」通过，覆盖受控 Agent 返回后保持 open、用户勾选后进入完成历史。另有「完成与重开独立于 Agent 回执」脚本，核对活跃和空闲两种重开。 [tasks-layout.spec.ts:306 U04 任务状态写入失败恢复原行，Agent 可手动完成](../../../../../../../../tests/e2e/workflows/tasks-layout.spec.ts#L306) · [Pass 2 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass2/tasks-layout.log) · [task-journey.spec.ts:1935 CLI 创建到派发回执与人工完成](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts#L1935) · [Pass 4 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/nx10.log) · [task-journey.spec.ts:128 完成与重开独立于 Agent 回执](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts#L128)

## 行为与副作用

任务状态只在 `open` 与 `completed` 之间流转。成功流转更新任务完成字段并发布 `task.statusChanged`。派发受理、失败和结果更新各自的运行记录及评论。旧文件由 Vault 以文件问题呈现，保留原始内容。

## 未验证/待最终候选复验

当前证据缺少「完成与重开独立于 Agent 回执」的整例通过记录。待最终候选核对活动绑定、迟到失败回执、空闲重开及旧枚举各消费面。全量单测、全量 E2E、打包及实机并排视觉验收均待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 1](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-1)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
