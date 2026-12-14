# 首页卡片参数与布局草稿 · 产品验收

验收草稿，待 Lead 审定。[原票](../tasks/05-home.md) · [原型走查](../prototype-review.md)

## 实施提交

- 30fdb57e 实现卡片翻面、单列长按和排序。6b584f1b 修复审查问题，随 9d07d56f 合入。b0452d82 修正宽屏缩放预览，940b4fa8 修正滚动条预留和缩放几何。8330e11d 同步阶段一 E2E。[首批实施](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25x/report01.md) · [独立审查](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report01.md) · [整合收口](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report02.md)
- task04 的卡片背面与目录末排滚动调整在工作树中。回执记录 dashboard-catalog 9 项单测通过。[视觉调整回执](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report04.md)

## 覆盖的判据 → 证据

- 翻面焦点、快速反转、停用插件后仍能读参数、添加与恢复。目录单测的「插件不可用时仍可翻面阅读参数，添加按钮保持禁用」与「翻到背面后添加与恢复隐藏卡片仍可操作」覆盖两种可用状态。Pass 5 的「首页看板通过可信目录添加 Git 和 SSH 卡片，停用后保留 SSH 实例」通过。它未断言翻面几何。[dashboard-catalog.test.tsx](../../../../../../../../packages/workbench/test/dashboard-catalog.test.tsx#L151) · [可信目录用例](../../../../../../../../tests/e2e/workflows/acceptance.spec.ts#L2547) · [Lead Pass 5 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass5/acc-board.log)
- 280ms 长按、提前滑动、Esc 和 pointercancel、同序与草稿。SortableList 单测验证拾起、让位、取消与键盘。草稿单测验证取消恢复、保存失败留草稿、以同一意图重试及按实例 ID 回读。Pass 3 和 Pass 4 宽屏拖动与缩放预览失败。Pass 5 的看板 10 项通过，其中包含宽屏拖动、触摸中断和窄屏重开同一布局。[sortable-list.test.tsx](../../../../../../../../packages/ui/test/sortable-list.test.tsx#L93) · [dashboard-draft.test.tsx](../../../../../../../../packages/workbench/test/dashboard-draft.test.tsx#L62) · [宽屏及预览用例](../../../../../../../../tests/e2e/workflows/acceptance.spec.ts#L793) · [Pass 3](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass3/acceptance-fixes.log) · [Pass 4](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/acc-board.log) · [Pass 5](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass5/acc-board.log)

## 行为与副作用

- 翻转面携带来源和推荐尺寸，操作按钮放在转动区外。当前面向读屏可达，另一面惰性。添加和恢复可用性由目录业务状态决定。
- 排序只变更编辑草稿，取消恢复已保存布局。写入失败保留草稿，重试以实际成功回执及实例 ID 作为回读依据。

## 未验证/待最终候选复验

- 待最终候选运行「候选看板：卡片目录翻卡与单列长按排序、取消、保存失败重试和重开读回」。该用例启用固定候选制品，当前仍断言背面含「当前可用」，需改为核对可用的添加操作。重采 motion-12-flip、motion-14-sort，另在短窗检查末排操作可滚入视口。[候选包用例](../../../../../../../../tests/e2e/workflows/dashboard-appearance-package.spec.ts#L109) · [需更新的断言](../../../../../../../../tests/e2e/workflows/dashboard-appearance-package.spec.ts#L145) · [补充回执](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report05.md)

- 全量套件、打包与视觉验收待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 15](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-15)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
