# 03　连起前置和后续，得到可做清单的验收报告

**验收草稿，待 Lead 审定。** 以下结果来自实施阶段或既有 Linux 定向运行。 [实施票与判据](../tasks/03-task-dependencies.md) · [行为规格](../spec.md) · [原型确认](../prototype-review.md)

## 实施提交

`e0602f56` 实施关系图约束、可做与有效截止，`b355660a` 合入。`804aa80b`、`850f0072` 收紧后续发送前读取与扫描预检。`8f4f7684` 合入界面，`8330e11d` 对齐 E2E。 [t25v/report03.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report03.md) · [t25y/report03.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report03.md)

## 覆盖的判据 → 证据

- **跨夹菱形、解锁与有效截止。** 投影测试检查下游去重、同日优先自身、跨夹日期继承和稳定顺序。服务测试核对最早可做时间到点，完成及重开前置后重算可做项，并保留已完成后续和派发输入。 [task-board.test.ts:115 菱形可达后续去重，截止同日优先自身，轨道和图只隐藏冗余展示边](../../../../../../../../plugins/tasks/test/task-board.test.ts#L115) · [service.test.ts:371 跨夹全图投影、提前完成、时间到达和重开保持派发输入与已完成后续](../../../../../../../../plugins/tasks/test/service.test.ts#L371) · [服务测试日志](/home/wta/projects/huhu/temp/dev/t26p-task02-service.log)
- **互连、重复边与异常数据。** 同 Vault 的两个服务并发互连只落盘一条边。重交核对原文件字节和事件数。图投影和扫描分别验证悬空、损坏或恢复中的前置会关闭可做或首次派发资格。 [service.test.ts:337 同 Vault 的两个服务并发互连只提交一条边，幂等重交保持磁盘字节和事件数](../../../../../../../../plugins/tasks/test/service.test.ts#L337) · [task-board.test.ts:153 环路径、悬空前置、损坏前置及其后续关闭可做准入](../../../../../../../../plugins/tasks/test/task-board.test.ts#L153) · [task-scan-occurrences.test.ts:1327 tasks.list 接下来与真实扫描预览共用前置、开始时间和损坏文件的判定](../../../../../../../../plugins/automations/test/task-scan-occurrences.test.ts#L1327) · [扫描测试日志](/home/wta/projects/huhu/temp/dev/t26p-task02-task-scan-occurrences.log)
- **五组边界与上游样例。** 覆盖 T−1、T、T+1、T+7、T+8、无截止、当地午夜与先全图后筛选。用例读取固定的 `nexttodo-board.json`，对照可做、解锁、链步数、次序和有效截止。 [task-board.test.ts:94 当地午夜与 T−1/T/T+1/T+7/T+8/无截止五组，跨夹继承后再筛](../../../../../../../../plugins/tasks/test/task-board.test.ts#L94) · [task-board.test.ts:41 NextTodo 样例 $name](../../../../../../../../plugins/tasks/test/task-board.test.ts#L41) · [投影测试 14/14](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-polish-t26j/task-board.log)

Pass 4 的「任务解锁至自动派发仅受理一次」通过，观察到未完成前置阻止候选，完成前置后出现同一待办。专门的「前置解锁、有效截止与循环拒绝」有当前脚本，当前日志未定位到整例通过记录。 [automation-center.spec.ts:891 任务解锁至自动派发仅受理一次](../../../../../../../../tests/e2e/workflows/automation-center.spec.ts#L891) · [Pass 4 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/auto-unlock.log) · [task-journey.spec.ts:1715 前置解锁、有效截止与循环拒绝](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts#L1715)

## 行为与副作用

关系保存前置 ID。编辑关系在同一图写入队列校验版本、重复边和成环，拒绝成环时保留原图。有效截止、后续解锁数和五组先从全图计算，页面再筛分类。编辑任务正文保留原有 Markdown 引用语义。

## 未验证/待最终候选复验

待最终候选通过详情入口复验跨夹连线、反向边拒绝、继承截止提示及完成和重开后的查询。全量单测、全量 E2E、打包及实机并排视觉验收均待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票在缺口清单中没有剩余项。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
