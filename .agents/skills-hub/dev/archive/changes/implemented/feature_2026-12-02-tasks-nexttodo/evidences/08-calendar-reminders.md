# 08　按选中日建待办，再从详情管理提醒的验收报告

**验收草稿，待 Lead 审定。** 以下结果来自实施阶段或既有 Linux 定向运行。 [实施票与判据](../tasks/08-calendar-reminders.md) · [行为规格](../spec.md) · [原型确认](../prototype-review.md)

## 实施提交

`d3b5f0a3` 实施月历与多提醒。`02673811`、`bb7404e5` 修复重复创建、时区、未知意图归属及引擎到期校验，经 `8f4f7684` 合入。月历与提醒版式另有共享工作树回执。 [t269/report01.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t269/report01.md) · [t26f/report01.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26f/report01.md) · [t26p/report02.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26p/report02.md) · [t27v/report01.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27v/report01.md)

## 覆盖的判据 → 证据

- **日历投影。** 工作台测试核对跨月、UTC 与 Asia/Taipei 跨日、自身截止日期持续有效、继承截止不入月格以及同日两类标记只列一行。最新记录还验证选日折叠。 [tasks-module.test.tsx:854 月历跨月、工作台时区切换与选日预填，截止完成同日只列一行](../../../../../../../../plugins/tasks/test/tasks-module.test.tsx#L854) · [工作台单测 47/47](../../../../../../../../temp/skills-hub/dev/stage1-visual/t27v/tasks-module.log)
- **选日写入、多提醒和中心计划。** 定向测试核对选日预填、时区解释、两个提醒及计划版本。Pass 2 历史 E2E 翻到下个月第 4 日新建，读回 due。改期和暂停同一 planId、分别检查修订与另一计划，并从任务详情进入中心。 [task-reminder-plans.test.tsx:150 创建时间按全局时区解释，响应丢失用原意图核对，多条提醒共享中心的 planId 与 revision](../../../../../../../../plugins/tasks/test/task-reminder-plans.test.tsx#L150) · [提醒单测 13/13](../../../../../../../../temp/skills-hub/dev/stage1-visual/t27v/task-reminder-plans.log) · [automation-center.spec.ts:961 任务月历选日创建和统一提醒](../../../../../../../../tests/e2e/workflows/automation-center.spec.ts#L961) · [Pass 2 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass2/automation-nx08.log)
- **重交、过期和递送保护。** 引擎测试拒绝过去和刚到的时刻，到期后重交返回同一已落盘计划。详情测试覆盖未知意图仍只查原计划。引擎发送前核对同一计划版本、启用状态和目标任务状态，已递送或未知的发生限制直接启停。 [task-scan-occurrences.test.ts:658 启用提醒由引擎拒绝过去和恰好到期的时刻，已落盘原意图在到期后仍可读回](../../../../../../../../plugins/automations/test/task-scan-occurrences.test.ts#L658) · [task-reminder-plans.test.tsx:335 未知的启用提醒到时后只读取原计划，仍可接续已落盘的原意图](../../../../../../../../plugins/tasks/test/task-reminder-plans.test.tsx#L335) · [task-reminder-plans.ts:71 递送前校验](../../../../../../../../plugins/automations/src/engine/task-reminder-plans.ts#L71) · [引擎单测日志](/home/wta/projects/huhu/temp/dev/t26p-task02-task-scan-occurrences.log)

Pass 2 还通过「AU03 任务提醒：通知定位原发生及来源任务，并标为已读」。该次运行证明有效提醒到期递送及定位。它与旧月历布局的通过记录均早于当前单栏和月格样式。 [acceptance.spec.ts:1853 AU03 任务提醒：通知定位原发生及来源任务，并标为已读](../../../../../../../../tests/e2e/workflows/acceptance.spec.ts#L1853) · [Pass 2 通知日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass2/acceptance.log)

## 行为与副作用

月历保留日期型截止，按工作台时区投影完成时刻。详情调用 Automations 的一次性提醒能力，计划和发生由 Automations 持有。创建重交复用原意图，调期与暂停更新同计划的新修订。完成、删除或暂停时递送前校验会拦截，重开仍须满足原计划和发生状态。

## 未验证/待最终候选复验

当前「任务月历选日创建和统一提醒」脚本仍断言选日行内旧字形「● 截止」「✓ 完成」，新版行标签为「截止」「完成」。先核对断言，再在最终候选复跑选日、改期、暂停及真实递送。需补齐完成、删除、暂停和待核实后重开的实机矩阵，并重采月历和提醒。全量单测、全量 E2E、打包及实机并排视觉验收均待最终候选。 [automation-center.spec.ts:990 旧标记断言](../../../../../../../../tests/e2e/workflows/automation-center.spec.ts#L990) · [TaskCalendar.tsx:95 当前行标记](../../../../../../../../plugins/tasks/src/ui/TaskCalendar.tsx#L95)

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 7](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-7)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
