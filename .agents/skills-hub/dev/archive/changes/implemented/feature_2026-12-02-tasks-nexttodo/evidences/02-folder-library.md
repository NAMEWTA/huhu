# 02　用一棵多级分类树收纳任务的验收报告

**验收草稿，待 Lead 审定。** 以下结果来自实施阶段或既有 Linux 定向运行。 [实施票与判据](../tasks/02-folder-library.md) · [行为规格](../spec.md) · [原型确认](../prototype-review.md)

## 实施提交

`fa856d60` 实施分类树、`folderId` 与外部输入切换。后端合入 `b355660a`，分类菜单及排序界面经 `8f4f7684` 合入。视觉调整另有共享工作树回执，其中的布局改动以 Lead 的最终候选为准。 [t25v/report02.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report02.md) · [t27v/report01.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27v/report01.md)

## 覆盖的判据 → 证据

- **空夹、同名子夹、改名与跨级移动。** 服务测试读回不同父级的同名夹、子树计数和普通标签检索。另一用例在改任务分类后读回原物理文件名和双链。 [service.test.ts:265 新建空夹和同名子夹，改名与跨级移动立即刷新路径、计数、查询和标签](../../../../../../../../plugins/tasks/test/service.test.ts#L265) · [service.test.ts:45 只改任务分类时保留自定义物理文件名及原双链](../../../../../../../../plugins/tasks/test/service.test.ts#L45) · [服务测试 60/60](/home/wta/projects/huhu/temp/dev/t26p-task02-service.log)
- **非法输入和并发。** 同父重名、移入后代和只读写入均被拒。两个服务交换父级只允许一个写入，重读树后仍有且只有一个根级节点。HTTP 测试覆盖旧 `project` 输入、版本及权限拒绝。 [service.test.ts:965 并发互移至多一项成功，重新读盘仍无环或孤儿](../../../../../../../../plugins/tasks/test/service.test.ts#L965) · [service.test.ts:983 拒绝空名、分隔符、重名、移动到后代、无效外观及只读写入](../../../../../../../../plugins/tasks/test/service.test.ts#L983) · [persistence-http.test.ts:173 分类创建意图跨 Engine 重启重放，版本、权限与旧字段校验走正常能力入口](../../../../../../../../plugins/tasks/test/persistence-http.test.ts#L173) · [HTTP 测试日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-nexttodo/nx02/plugins_tasks_test_persistence-http.test.ts.final.log)
- **外观、排序与普通标签。** 外观用例覆盖 14 色、40 个图标及自定义色归一。工作台测试核对同级拖拽、方向键和按钮提交相同锚点，拖到另一文件夹可跨父移动。真实外观进入左树的测试见任务 01 回执。 [shared.test.ts:7 分类外观采用 14 色与 40 图标，自定义色归一为 #rrggbb](../../../../../../../../plugins/tasks/test/shared.test.ts#L7) · [外观单测日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-nexttodo/nx02/plugins_tasks_test_shared.test.ts.log) · [tasks-module.test.tsx:820 同级分类拖拽、方向键和按钮提交相同的同级锚点，拖到分类名内可跨父移动](../../../../../../../../plugins/tasks/test/tasks-module.test.tsx#L820) · [t27v/report01.md](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27v/report01.md) · [scan.test.ts:78 标签筛选：全部匹配才通过；规则无标签 = 不筛选](../../../../../../../../plugins/automations/test/scan.test.ts#L78)

「多级分类与任务移动」在 Linux 基线及 Pass 2 均通过，覆盖编辑任务归属后保留任务 ID、物理路径和输入身份，改分类外观与移动后路径和计数更新。Pass 3 的外壳任务用例通过，补充导航计数和分类入口。 [tasks-layout.spec.ts:527 多级分类与任务移动](../../../../../../../../tests/e2e/workflows/tasks-layout.spec.ts#L527) · [Pass 2 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass2/tasks-layout.log) · [shell.spec.ts:3435 任务界面：分类计数、搜索、新建对话框（截止日 / 分类 / Agent 执行）、接下来 / 已完成 / 月历、详情面板、编辑与删除](../../../../../../../../tests/e2e/shell.spec.ts#L3435) · [Pass 3 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass3/shell-tasks.log)

## 行为与副作用

归属写入稳定的 `folderId`，分类元数据保存在 Vault 的 `.huhu/tasks/folders.json`。路径、祖先和计数由当前树及任务状态计算。改归属保留任务 ID、物理路径与派发输入身份。普通标签继续独立于多级分类，供跨夹匹配。

## 未验证/待最终候选复验

待最终候选复跑最新悬停和键盘聚焦显现的分类操作，重采左树与副本、空夹外观。验证带自定义色和图标的样本、浮起让位及菜单与拖放落点。全量单测、全量 E2E、打包及实机并排视觉验收均待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 2](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-2)、[缺口 3](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-3)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
