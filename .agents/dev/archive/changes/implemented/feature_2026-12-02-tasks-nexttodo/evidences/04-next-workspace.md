# 04　从「接下来」快速录入、勾选与回看的验收报告

**验收草稿，待 Lead 审定。** 以下结果来自实施阶段或既有 Linux 定向运行。 [实施票与判据](../tasks/04-next-workspace.md) · [行为规格](../spec.md) · [原型确认](../prototype-review.md)

## 实施提交

`cee8bc12` 重做工作台主框架。`afd5118b`、`f452a220` 修复工作台审查项，经 `8f4f7684` 合入。`5646c22c` 修复按 ID 打开和弹窗重开，`42e0bf09`、`90ef435e` 修复离场焦点和流程。单列新建表单有共享工作树回执。 [t260/report01.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t260/report01.md) · [t261/report02.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report02.md) · [t26p/report01.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26p/report01.md) · [t27v/report01.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27v/report01.md)

## 覆盖的判据 → 证据

- **独立命中、筛选与栏宽。** 任务行测试区分完成圆圈与标题、验证分类路径入口，工作台用例覆盖筛选空态和「看全部」。分隔线测试覆盖方向键、上下限、双击复位与指针拖动。 [task-rows.test.tsx:88 圆圈和标题是两个独立命中目标：圆圈只切换状态，标题只打开详情](../../../../../../../plugins/tasks/test/task-rows.test.tsx#L88) · [task-rows.test.tsx:129 次行：分类路径可点进文件夹，逾期用危险色，等待前置、解锁数与 Agent 状态各自成段](../../../../../../../plugins/tasks/test/task-rows.test.tsx#L129) · [column-separator.test.tsx:64 双击还原标准宽度；指针拖动按位移改变宽度并夹在上下限内](../../../../../../../plugins/tasks/test/column-separator.test.tsx#L64) · [分隔线 4/4](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-polish-t26j/column-separator.log) · [tasks-module.test.tsx:241 筛选后没有可做任务：显示筛选空状态，「看全部」清除筛选](../../../../../../../plugins/tasks/test/tasks-module.test.tsx#L241)
- **撤销、提交与完成历史。** 状态测试核对 5 秒内预览及撤销、正常退出提交一次、冲突重读和原投影冻结。完成历史用例核对按工作台时区的完成日倒排。 [task-status-changes.test.tsx:95 完成在原分组预览五秒，最终只提交一次并重读完整投影](../../../../../../../plugins/tasks/test/task-status-changes.test.tsx#L95) · [task-status-changes.test.tsx:157 桌面退出将窗口中仍待写的完成提交一次](../../../../../../../plugins/tasks/test/task-status-changes.test.tsx#L157) · [task-status-changes.test.tsx:192 冲突撤去预览但阻止旧版本重试，等待列表读回后允许新版本](../../../../../../../plugins/tasks/test/task-status-changes.test.tsx#L192) · [task-lists.test.ts:61 已完成按工作台时区的完成日分组，日期与组内都是新到旧](../../../../../../../plugins/tasks/test/task-lists.test.ts#L61) · [状态单测 15/15](/home/wta/projects/huhu/temp/dev/t26p-task-status-changes.log) · [tasks-module.test.tsx:1146 完成前置的回执后仍显示原投影，权威列表到齐才一起移走前置并解锁后续](../../../../../../../plugins/tasks/test/tasks-module.test.tsx#L1146)
- **触屏滑动。** 共享行测试确认左滑只露出删除按钮。任务行测试覆盖右滑超过 90px 才走完成以及鼠标拖动不触发。工作台测试覆盖取消、系统拒收或失败时原行保留。 [swipe-action-row.test.tsx:108 a left swipe only reveals: scrolling to the end never deletes, pressing the button requests the confirmation](../../../../../../../packages/ui/test/swipe-action-row.test.tsx#L108) · [task-rows.test.tsx:181 触屏右滑超过 90px 走完成，不足不触发；没有触摸的滚动（鼠标拖拽）不触发](../../../../../../../plugins/tasks/test/task-rows.test.tsx#L181) · [tasks-module.test.tsx:1169 取消、拒收或失败（%s）不执行删除收缩](../../../../../../../plugins/tasks/test/tasks-module.test.tsx#L1169) · [t26j/report01.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26j/report01.md)
- **错误、输入法与窄屏焦点。** 快速录入测试覆盖中文合成 Enter、写失败后的原草稿和重试意图。工作台测试覆盖只读、加载失败、工作台时区读取失败和返回原任务标题焦点。 [task-quick-add.test.tsx:75 输入法合成期间的 Enter（isComposing 或 keyCode 229）只确认候选，不提交](../../../../../../../plugins/tasks/test/task-quick-add.test.tsx#L75) · [task-quick-add.test.tsx:114 创建失败：输入、目标和同一个意图键都保留，重试不重复创建，成功后才清空](../../../../../../../plugins/tasks/test/task-quick-add.test.tsx#L114) · [tasks-module.test.tsx:187 后台刷新时区失败不卸载工作台：编辑草稿与撤销窗口存活，显示重试条且沿用全局时区](../../../../../../../plugins/tasks/test/tasks-module.test.tsx#L187) · [tasks-module.test.tsx:322 窄容器进入详情后返回，焦点回到列表里的任务标题](../../../../../../../plugins/tasks/test/tasks-module.test.tsx#L322) · [快速添加 9/9](/home/wta/projects/huhu/temp/dev/t26p-task-quick-add.log) · [t27v/report01.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27v/report01.md)

Pass 2 的「接下来、快速收集与完成历史」和阶段一组合用例通过，后者观察窄屏往返、筛选、删除收行与 Inbox 入列。Pass 3 外壳任务用例通过。Pass 4 在 100% 与 125% 通过的是当时的双栏创建用例。 [tasks-layout.spec.ts:17 接下来、快速收集与完成历史](../../../../../../../tests/e2e/workflows/tasks-layout.spec.ts#L17) · [Pass 2 日志](../../../../../../../temp/dev/stage1-e2e-pass2/tasks-layout.log) · [tasks-motion-combo.spec.ts:21 阶段一组合：Tasks 窄屏转场、筛选、跨夹删除收行与 Inbox 即时入列](../../../../../../../tests/e2e/workflows/tasks-motion-combo.spec.ts#L21) · [组合通过日志](../../../../../../../temp/dev/stage1-e2e-pass2/tasks-motion-combo.log) · [Pass 3 外壳日志](../../../../../../../temp/dev/stage1-e2e-pass3/shell-tasks.log) · [Pass 4 双栏日志](../../../../../../../temp/dev/stage1-e2e-pass4/tl-u04.log)

## 行为与副作用

快速录入带入当前目标，响应失败保留标题、归属和提交意图。撤销窗口内仍使用原分组和既有派发资格。真实提交后等待权威列表，再更新已完成历史和解锁状态。左滑只进入确认，确认收到删除回执后才收起行。

## 未验证/待最终候选复验

待最终候选用更新后的「U04 1280×800」单栏场景复验两个缩放档的键盘录入、表单滚动与固定保存栏。实机复核触屏手势、撤销、窄屏返回、分类筛选和原型 v2 逐图对照。全量单测、全量 E2E、打包及实机并排视觉验收均待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 4](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-4)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
