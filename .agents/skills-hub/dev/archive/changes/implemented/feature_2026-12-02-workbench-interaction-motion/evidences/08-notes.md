# 知识库、档案与查看器接入的验收记录

验收草稿，待 Lead 审定。[原票](../tasks/08-notes.md) · [原型走查](../prototype-review.md)

## 实施提交

- 7d525c2f 将档案、知识记忆及技能、检索与查看器接入共享原语。874ccde9 修复档案删除版本、列表先刷新时的收行、按已执行查询切换。14a8b3d7 合入。8330e11d 同步阶段一用例，90ef435e 收口阶段一相关焦点和用例。[实现回执](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report07.md) · [独立审查](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report03.md) · [修复回执](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26c/report01.md)
- t27n task04 的照片布局调整在工作树中，图片专项证据另见 04。[图片报告](04-photo.md)

## 覆盖的判据 → 证据

- 档案宽窄进退、原行恢复和字段调序。单测验证列表节点、搜索词和滚动保持，以及字段的键盘、鼠标和按钮同序。Pass 3 的「MO08 档案列表 → 记录页」失败，Pass 4 该项通过。[archive-browser.test.tsx](../../../../../../../../plugins/notes/test/archive-browser.test.tsx#L182) · [archive-type-editor.test.tsx](../../../../../../../../plugins/notes/test/archive-type-editor.test.tsx#L94) · [journey.spec.ts](../../../../../../../../tests/e2e/knowledge/journey.spec.ts#L330) · [Pass 3](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass3/knowledge-journey.log) · [Pass 4](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/journey.log)
- 记忆和技能布局切换、筛选只有应用才生效。单测包含技能返回原行、记忆宽窄切换及取消筛选。Pass 3「MO08 记忆详情」失败，Pass 4 该项通过。记录证明记忆范围筛选与窄屏回焦，技能走查仍待候选。[knowledge-detail-pane.test.tsx](../../../../../../../../plugins/notes/test/knowledge-detail-pane.test.tsx#L177) · [unified-recall.spec.ts](../../../../../../../../tests/e2e/knowledge/unified-recall.spec.ts#L108) · [Pass 3](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass3/knowledge-recall.log) · [Pass 4](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/recall.log)
- 检查器、知识检索与 HTML 模式同级切换。单测验证 200ms 淡入淡出、选区与焦点不动、减少动效、旧查询不得出现、内层应用不会提交外层检索。[crossfade-views.test.tsx](../../../../../../../../plugins/notes/test/crossfade-views.test.tsx#L146) · [已执行查询与筛选用例](../../../../../../../../plugins/notes/test/crossfade-views.test.tsx#L231)
- 删除取消、错误、拒收和回执后收行。单测验证失败保留对象和版本绑定，另有列表刷新早于回执的回归。Pass 2 的两项 MO08 档案删除通过，覆盖初始焦点、取消后保行、拒收后二次确认及关闭相应记录标签。[archive-browser.test.tsx](../../../../../../../../plugins/notes/test/archive-browser.test.tsx#L250) · [修复回执](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26c/report01.md) · [system-deletion.spec.ts](../../../../../../../../tests/e2e/knowledge/system-deletion.spec.ts#L186) · [Pass 2 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass2/knowledge-del.log)

## 行为与副作用

- 档案详情保留记录标签身份，窄屏返回到目录原行。字段排序提交真实字段次序，取消拖动不改草稿。
- 档案确认绑定目录身份与删除修订。只有真实 removed 回执后才收行。知识筛选草稿在应用前不改查询，检索结果转场以已执行查询为身份。

## 未验证/待最终候选复验

- 待最终候选在桌面和 Web 逐项复验技能、记忆、来源、新建文件或文件夹和档案分类。核对真实 IME 编辑跨分区、触摸横滑及长按、减少动效和普通动效。Pass 6 的 sys-del 只选 MO03，档案 MO08 复验以对应入口为准。[Pass 6 执行范围](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass6/run.sh)

- 全量套件、打包与视觉验收待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 19](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-19)、[缺口 20](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-20)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
