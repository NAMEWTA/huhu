# 07　等前置完成后再派发给 Agent 的验收报告

**验收草稿，待 Lead 审定。** 以下结果来自实施阶段或既有 Linux 定向运行。 [实施票与判据](../tasks/07-dispatch-admission.md) · [行为规格](../spec.md) · [原型确认](../prototype-review.md)

## 实施提交

`30d1eedc` 实施扫描与首次派发重查，经 `b355660a` 合入。`2e5576cb`、`804aa80b`、`850f0072` 修复生命周期与预检边界，`bb7404e5` 区分列表排序快照和权威资格读取。`90ef435e` 对齐收件箱转任务准入和受控 E2E。 [t25v/report04.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report04.md) · [t261/report01.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report01.md) · [t26p/report02.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26p/report02.md)

## 覆盖的判据 → 证据

- **预览、冻结、受理和真正发送。** 扫描测试分别在预览后重开前置、冻结后让配置失效或关闭任务，断言候选或受理被拦截。HTTP 测试在排序首步落盘后修改真实前置，核对最终准入仍读取当前数据。 [task-scan-occurrences.test.ts:1363 预览后的前置重开在冻结时跳过，冻结后的失效配置在受理时跳过](../../../../../../../../plugins/automations/test/task-scan-occurrences.test.ts#L1363) · [task-scan-occurrences.test.ts:1391 冻结候选后关闭任务会明确跳过，同输入的并发人工与扫描只留一条记录](../../../../../../../../plugins/automations/test/task-scan-occurrences.test.ts#L1391) · [persistence-http.test.ts:886 排序首步落盘但未提交时，最终准入仍按当前前置状态拦截发送](../../../../../../../../plugins/tasks/test/persistence-http.test.ts#L886) · [扫描测试 54/54](/home/wta/projects/huhu/temp/dev/t26p-task02-task-scan-occurrences.log)
- **竞争、占用与原派发身份。** 人工和扫描复用同一输入的占用。HTTP 用例覆盖排队、发送结果未知、派发过夜重放和重启后沿用原运行及尝试。 [task-scan-occurrences.test.ts:1391 冻结候选后关闭任务会明确跳过，同输入的并发人工与扫描只留一条记录](../../../../../../../../plugins/automations/test/task-scan-occurrences.test.ts#L1391) · [persistence-http.test.ts:2268 超过网关 24 小时，同 dispatchId 仍重交原记录且异载荷冲突](../../../../../../../../plugins/tasks/test/persistence-http.test.ts#L2268) · [persistence-http.test.ts:2307 领取落盘与发送写入之间及发送结果未落盘时，重开使用同一 run 和 attempt](../../../../../../../../plugins/tasks/test/persistence-http.test.ts#L2307) · [HTTP 测试 71/71](/home/wta/projects/huhu/temp/dev/t26p-task02-persistence-http.log)
- **运行事实与待办隔离。** 测试观察失败、迟到回执、旧输入仍占用、提前派遣覆盖 `availableAt` 后仍检查 `startAt` 和前置。扫描回归覆盖 `tasks.list` 与扫描取同一个 readiness 口径。 [persistence-http.test.ts:1071 Agent 的失败回执只结束原执行，活跃重开保留绑定，空闲重开才产生新的输入修订](../../../../../../../../plugins/tasks/test/persistence-http.test.ts#L1071) · [persistence-http.test.ts:728 提前派遣只覆盖 availableAt，已领取后重新读取前置与开始时间](../../../../../../../../plugins/tasks/test/persistence-http.test.ts#L728) · [persistence-http.test.ts:2364 输入变化、窗口过期和任务关闭都阻止未发意图，未确认发送仍占用](../../../../../../../../plugins/tasks/test/persistence-http.test.ts#L2364) · [task-scan-occurrences.test.ts:1327 tasks.list 接下来与真实扫描预览共用前置、开始时间和损坏文件的判定](../../../../../../../../plugins/automations/test/task-scan-occurrences.test.ts#L1327)

「任务解锁至自动派发仅受理一次」在 Pass 3 的运行页定位失败，Pass 4 定向重跑通过。Pass 4 另通过「CLI 创建到派发回执与人工完成」。后续扫描的处理数为 0。两条旅程使用固定的受控 Codex 夹具，核对一次请求、同一运行身份和结果后任务仍为 open。 [automation-center.spec.ts:891 任务解锁至自动派发仅受理一次](../../../../../../../../tests/e2e/workflows/automation-center.spec.ts#L891) · [Pass 3 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass3/automation-nx08.log) · [Pass 4 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/auto-unlock.log) · [Pass 4 重跑汇总](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/summary2.txt) · [task-journey.spec.ts:1935 CLI 创建到派发回执与人工完成](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts#L1935) · [CLI 旅程日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/nx10.log)

## 行为与副作用

自动化为同一输入冻结候选，首次提交前再次校验任务、依赖、时间、目标和授权。运行受理后保留 `dispatchId`、`runId` 和原输入身份。发送未知时继续占用，肯定回执后显示已派发，任务完成仍由显式状态操作决定。

## 未验证/待最终候选复验

待最终候选复验派发前各阶段的失效原因、人工和扫描竞争、未知回执重启核实、同任务新输入及远端首发。重采回执态并与 v2 比对。全量单测、全量 E2E、打包及实机并排视觉验收均待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 6](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-6)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
