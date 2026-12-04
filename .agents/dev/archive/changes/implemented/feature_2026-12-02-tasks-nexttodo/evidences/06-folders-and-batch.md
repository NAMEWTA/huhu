# 06　复制一套流程并批量整理任务的验收报告

**验收草稿，待 Lead 审定。** 以下结果来自实施阶段或既有 Linux 定向运行。 [实施票与判据](../tasks/06-folders-and-batch.md) · [行为规格](../spec.md) · [原型确认](../prototype-review.md)

## 实施提交

`30d1eedc` 实施后端复制、批量及删除恢复，纳入 `b355660a`。后端由 `2e5576cb`、`804aa80b`、`850f0072` 补审查修复。`d3b5f0a3` 实施界面，`02673811`、`bb7404e5` 补权威读集、排序恢复和批量确认，经 `8f4f7684` 合入。 [t25v/report04.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report04.md) · [t263/report01.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t263/report01.md) · [t269/report01.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t269/report01.md) · [t26p/report02.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26p/report02.md)

## 覆盖的判据 → 证据

- **复制模板和边。** 服务测试复制已完成任务、Agent 任务与内外部边。新对象获得新 ID，回到 open 且 `inputRevision=1`，仅重连副本内的边，原跨夹关系仍可读。测试核对外观、评论、权限和绑定隔离。 [service.test.ts:419 复制分类子树仅复制普通模板与内部边，编号重名，隔离授权、评论和运行](../../../../../../../plugins/tasks/test/service.test.ts#L419) · [persistence-http.test.ts:351 批量能力严格校验逐项版本，复制意图跨重启重放且只读禁止写入](../../../../../../../plugins/tasks/test/persistence-http.test.ts#L351) · [服务测试 60/60](/home/wta/projects/huhu/temp/dev/t26p-task02-service.log)
- **仅当前可见、串联、完成与移动。** 工作台测试覆盖当前可见全选、成环或冲突拒绝和混合选择。服务测试验证叠加整批变更后按全图预检，披露的等待原因变化则整批拒绝并重新确认。移动按提交顺序追加。 [tasks-module.test.tsx:647 批量仅全选当前可见行，串联按顺序，成环与冲突可见，混合状态可完成、重开及移动](../../../../../../../plugins/tasks/test/tasks-module.test.tsx#L647) · [service.test.ts:514 同一预约任务新增前置等待原因时整组拒绝，重新披露后原因顺序不影响确认](../../../../../../../plugins/tasks/test/service.test.ts#L514) · [service.test.ts:662 跨夹批量移动按提交顺序追加，超过目标夹全部已有任务的最大 order](../../../../../../../plugins/tasks/test/service.test.ts#L662) · [t26p/report02.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26p/report02.md)
- **取消、系统删除与恢复。** 工作台测试覆盖取消或失败时保留原行。服务测试覆盖回收站拒绝后的永久确认沿用同一操作、已回收项清边、版本冲突项保留，以及丢失系统回执后冻结至核实。Vault 操作测试模拟逐步骤崩溃并重启恢复。 [tasks-module.test.tsx:1169 取消、拒收或失败（%s）不执行删除收缩](../../../../../../../plugins/tasks/test/tasks-module.test.tsx#L1169) · [service.test.ts:678 分类系统删除按已移除项清边，确认时沿用同操作且不重复请求回收](../../../../../../../plugins/tasks/test/service.test.ts#L678) · [service.test.ts:805 批量删除保留版本冲突项；未收到系统回执时重启仍冻结并只在核实后清边](../../../../../../../plugins/tasks/test/service.test.ts#L805) · [operations.test.ts:441 步后崩溃 → 重启恢复到操作前状态](../../../../../../../packages/vault/test/operations.test.ts#L441) · [Vault 操作测试 46/46](/home/wta/projects/huhu/temp/dev/t26p-task02-operations.log)

「复制分类、批量串联和删除恢复」在 Lead 的 Linux 基线定向运行通过。Pass 2 组合用例通过，覆盖跨夹删除预览、回执与收行。 [task-journey.spec.ts:1784 复制分类、批量串联和删除恢复](../../../../../../../tests/e2e/workflows/task-journey.spec.ts#L1784) · [基线运行日志](/home/wta/projects/huhu/temp/dev/stage1-e2e/task-journey-nx06.log) · [tasks-motion-combo.spec.ts:21 阶段一组合：Tasks 窄屏转场、筛选、跨夹删除收行与 Inbox 即时入列](../../../../../../../tests/e2e/workflows/tasks-motion-combo.spec.ts#L21) · [Pass 2 组合日志](../../../../../../../temp/dev/stage1-e2e-pass2/tasks-motion-combo.log)

## 行为与副作用

复制保留分类结构、外观和普通任务输入，以新 ID 重连内部边。评论、动态授权、历史运行和绑定计划继续归属原件。批量操作先校验图和任务版本。删除按系统确认的条目清理引用边，保留未处理项和可核实回执，恢复中的任务暂停派发。

## 未验证/待最终候选复验

待最终候选复跑复制、批量选择、跨夹删除和崩溃恢复。对照 v2 的复制页与批量工具条，核对当前回收站夹具及永久删除确认各走一次真实入口。全量单测、全量 E2E、打包及实机并排视觉验收均待最终候选。 批量工具条及菜单落位见 [共享工作树回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report04.md)。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 5](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-5)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
