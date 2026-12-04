# 新建筛选、行操作与删除回执 · 产品验收

验收草稿，待 Lead 审定。[原票](../tasks/03-inbox-actions.md) · [原型走查](../prototype-review.md)

## 实施提交

- 48e3c845 接入居中表单、删除确认和揭示行操作。6b584f1b 修复退出动画中再次提交、只读入口与慢列表刷新，并随 9d07d56f 合入。8330e11d 同步整合用例，42e0bf09 修复删除完成后的焦点回位。[实现回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report03.md) · [审查修复](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report05.md) · [整合修复](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26r/report01.md)
- task04 已报告工作树中的删除确认外观及行删除区调整。新建和筛选的视觉收口要和 Inbox 的写入归属一起由 Lead 核对。[删除确认回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report04.md) · [Inbox 视觉回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report04.md)

## 覆盖的判据 → 证据

- 居中打开、草稿重开、只读和失败重试。单测覆盖空标题、Esc 和遮罩、写入失败保留草稿、重试只增一条；同一文件包含只读禁止写入用例。Pass 6 宽窄两组「MO03 收件箱新建弹窗」及「MO03 收件箱筛选弹窗」通过。E2E 验证标题焦点、草稿恢复、筛选取消与应用。[inbox-actions.test.tsx](../../../../../../../plugins/inbox/test/inbox-actions.test.tsx#L199) · [compact-inbox.spec.ts](../../../../../../../tests/e2e/knowledge/compact-inbox.spec.ts#L452) · [Pass 6 日志](../../../../../../../temp/dev/stage1-e2e-pass6/compact-inbox.log)
- 行操作揭示与反向收起。原语单测「a left swipe only reveals」及「the … button is the keyboard equivalent」覆盖滑动只揭示、键盘焦点交接。Pass 6 的「MO03 收件箱行的 … 入口在键盘上可达」通过，运行路径使用键盘。[swipe-action-row.test.tsx](../../../../../../../packages/ui/test/swipe-action-row.test.tsx#L108) · [compact-inbox.spec.ts](../../../../../../../tests/e2e/knowledge/compact-inbox.spec.ts#L551) · [Pass 6 日志](../../../../../../../temp/dev/stage1-e2e-pass6/compact-inbox.log)
- 撤销、永久确认、版本拒绝和成功收行。单测覆盖失败重试、忙碌防重复提交、回执和二次确认令牌。Pass 3 首次删除用例曾在焦点断言失败，Pass 4 与 Pass 6 的 MO03 三项均通过，覆盖 Esc 和遮罩保留记录、回收站拒收、对象版本变更。[system-delete-dialog.test.tsx](../../../../../../../packages/workbench/test/system-delete-dialog.test.tsx#L116) · [system-deletion.spec.ts](../../../../../../../tests/e2e/knowledge/system-deletion.spec.ts#L62) · [Pass 3](../../../../../../../temp/dev/stage1-e2e-pass3/knowledge-del.log) · [Pass 4](../../../../../../../temp/dev/stage1-e2e-pass4/sys-del.log) · [Pass 6](../../../../../../../temp/dev/stage1-e2e-pass6/sys-del.log)

## 行为与副作用

- 新建关闭后草稿仍由 Inbox 持有，成功保存才清空。筛选只在应用后提交，取消和 Esc 丢弃筛选草稿。
- 删除确认初始焦点在取消。只有收到 removed 的行才收缩，同时更新计数及详情。回收站拒收时保留行并发出第二次确认，版本变化保留对象和错误。

## 未验证/待最终候选复验

- 待最终候选验证触屏横滑及反向、纵向滚动与横滑互斥、批量部分成功后失败再试的真实写入次数和剩余行。以上与已有键盘 E2E 分开复核。
- 重采 motion-05-new、motion-05-filter、motion-07-delete、motion-13-reveal，确认新建正文高度、筛选描边和危险操作布置。收件箱入口改名后，旧 E2E 定位按 Inbox 回执核对。[视觉差异](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report04.md)

- 全量套件、打包与视觉验收待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 11](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-11)、[缺口 12](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-12)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
