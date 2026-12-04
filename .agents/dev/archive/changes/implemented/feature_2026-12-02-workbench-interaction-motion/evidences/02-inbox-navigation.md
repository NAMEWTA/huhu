# 收件箱分类与宽窄阅读 · 产品验收

验收草稿，待 Lead 审定。[原票](../tasks/02-inbox-navigation.md) · [原型走查](../prototype-review.md)

## 实施提交

- 7308c2ae 实现收件箱宽窄阅读与滑动分类。6b584f1b 修复跨断点回焦、重复打开的阅读位置及滑动归位，随 9d07d56f 合入。8330e11d 同步阶段一 E2E。58fcab16 为大列表引入增量呈现。[实施回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report02.md) · [审查与修复](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report02.md) · [修复回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report05.md) · [大列表回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report03.md)
- t27n task04 的阅读排版、附件预览和列表归属调整在工作树中，实施者回执记录了 13 项导航单测通过。t27n task05 在工作树上按帧补挂列表，并调整分类拖动用例的起始条件。[视觉调整回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report04.md) · [分帧与分类修复](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report05.md)

## 覆盖的判据 → 证据

- 宽屏只换详情，跨断点保持身份，窄屏返回交还行焦点。单测覆盖「crossing the breakpoint keeps the selected record」「narrow: the list stays in front」及长记录重开。Pass 6 的「MO02 收件箱宽屏分栏只换右侧详情」通过，测试同时断言列表 DOM 保持、Enter 和 Esc 进退。[inbox-navigation.test.tsx](../../../../../../../plugins/inbox/test/inbox-navigation.test.tsx#L234) · [compact-inbox.spec.ts](../../../../../../../tests/e2e/knowledge/compact-inbox.spec.ts#L345) · [Lead Pass 6 日志](../../../../../../../temp/dev/stage1-e2e-pass6/compact-inbox.log)
- 点击、键盘和横向拖动的分类进度。单测「dragging the bar follows the finger on a shared progress and snaps to the nearest category on release」覆盖连续进度及落位。E2E「MO02 收件箱状态分类」在 Pass 2 通过，在 Pass 6 的拖动松手阶段失败，预期「已整理」被选中，实际 aria-selected 为 false。[swipe-category-bar.test.tsx](../../../../../../../packages/ui/test/swipe-category-bar.test.tsx#L190) · [分类 E2E](../../../../../../../tests/e2e/knowledge/compact-inbox.spec.ts#L392) · [Pass 2 日志](../../../../../../../temp/dev/stage1-e2e-pass2/compact-inbox.log) · [Pass 6 日志](../../../../../../../temp/dev/stage1-e2e-pass6/compact-inbox.log)
- 分类空态、处理后回位及阅读位置。导航单测覆盖空分类、原记录离组时相邻行回焦、再次打开长记录恢复滚动。窄屏转笔记后的同组回焦另有 MO02 生产用例，所查 Lead 日志未定位到该用例的运行结果。[inbox-navigation.test.tsx](../../../../../../../plugins/inbox/test/inbox-navigation.test.tsx#L225) · [转笔记回焦用例](../../../../../../../tests/e2e/workflows/workbench-knowledge.spec.ts#L226)

## 行为与副作用

- Inbox 持有分类、筛选与收件项身份。跨断点调整布局，共用同一列表实例和已选记录。返回优先聚焦打开记录的行，原行离组时选同组相邻行。
- 大列表分批挂载，选择一条记录时其余行预览保留。相关单测以真实记录 ID 检查选择、挂载批次和预览复用。[大列表单测](../../../../../../../plugins/inbox/test/inbox-navigation.test.tsx#L154)

## 未验证/待最终候选复验

- t27n task05 的拖动用例先等待「待处理」一页落位，再开始原手势。回执记录导航 14 项、滑动分类 17 项单测通过。待最终候选复跑 MO02 分类横拖及转笔记回焦，核对长列表第 30 条的列表滚动位置。Pass 6 的宽窄进退用例只种了三条记录。重采 motion-01-inbox-push、motion-09-category、motion-15-inbox-split。
- Pass 6 的大 Vault Web 连切三封收件记录仍有 1 个超过 50ms 的长任务，预算为 0。[Lead 性能日志](../../../../../../../temp/dev/stage1-e2e-pass6/motion-perf.log)

- 全量套件、打包与视觉验收待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 10](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-10)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
