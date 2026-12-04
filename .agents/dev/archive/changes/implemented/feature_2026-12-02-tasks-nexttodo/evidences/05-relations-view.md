# 05　在文件夹列表和关系图中调整先后的验收报告

**验收草稿，待 Lead 审定。** 以下结果来自实施阶段或既有 Linux 定向运行。 [实施票与判据](../tasks/05-relations-view.md) · [行为规格](../spec.md) · [原型确认](../prototype-review.md)

## 实施提交

`c33f6441` 实施依赖轨道与懒加载关系图。`afd5118b`、`f452a220` 修复审查项，经 `8f4f7684` 合入。`8330e11d` 对齐整合 E2E，`90ef435e`、`940b4fa8`、`58fcab16` 调整观测、节点命中和取景。 [t260/report02.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t260/report02.md) · [t261/report05.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report05.md) · [t26p/report01.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26p/report01.md) · [t27q/report02.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report02.md) · [后续视觉与交互回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report04.md)

## 覆盖的判据 → 证据

- **列表、跨夹、冗余线及过密。** 测试串行与多轨列表布局、跨夹邻接、传递冗余线仅在图中隐藏，以及轨道过密时降级到图入口。 [task-folder-views.test.tsx:118 夹内未完成项沿拓扑次序：前置在前，即使手动顺序相反；已完成默认折叠](../../../../../../../plugins/tasks/test/task-folder-views.test.tsx#L118) · [task-folder-views.test.tsx:148 桌面超过 5 道：不画连线，列表前给「前往关系图查看」入口](../../../../../../../plugins/tasks/test/task-folder-views.test.tsx#L148) · [task-graph-scene.test.ts:19 关系图场景：文件夹节点加紧邻的跨夹节点，隐去传递冗余边，默认不含已完成](../../../../../../../plugins/tasks/test/task-graph-scene.test.ts#L19) · [场景单测 6/6](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-polish-t26j/task-graph-scene.log)
- **加边、成环、取消和移除。** 图视图用例核对两点连边附带图版本、成环提示任务且不发写请求、键盘入口的增删共用关系写入。关系消失后的同详情状态须结合以下 E2E 复验。 [task-graph-view.test.tsx:203 连线：先点前置再点后续，调用 tasks.dependencies.add 并带 expectedGraphVersion；通知重读](../../../../../../../plugins/tasks/test/task-graph-view.test.tsx#L203) · [task-graph-view.test.tsx:250 成环：列出涉及的任务，不发请求，原图不变](../../../../../../../plugins/tasks/test/task-graph-view.test.tsx#L250) · [task-graph-view.test.tsx:294 键盘等价入口：选中节点后用下拉添加前置、后续，逐条移除（同一写入口）](../../../../../../../plugins/tasks/test/task-graph-view.test.tsx#L294) · [图视图单测 23/23](/home/wta/projects/huhu/temp/dev/t26p-task-graph-view.log)
- **宽窄排版、选中与已完成显隐。** 测试检查宽屏横排、窄屏纵排、选中血缘和已完成显隐。列表按需加载测试核对打开关系图前不加载图组件。后续视觉调整的关系图用例记录为 25 项通过，状态仍待实机对照。 [task-graph-view.test.tsx:179 宽屏横排、窄屏竖排；竖排节点变窄](../../../../../../../plugins/tasks/test/task-graph-view.test.tsx#L179) · [task-graph-view.test.tsx:167 显示已完成开关：打开后加入已完成节点并重新排版](../../../../../../../plugins/tasks/test/task-graph-view.test.tsx#L167) · [task-graph-scene.test.ts:33 选中节点的血缘：前置链与后续链，其余可淡化](../../../../../../../plugins/tasks/test/task-graph-scene.test.ts#L33) · [task-folder-views.test.tsx:187 关系图按需加载：渲染列表时不加载；打开后先显示加载态再出现关系图并带上同一份数据](../../../../../../../plugins/tasks/test/task-folder-views.test.tsx#L187) · [t26p/report01.md](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26p/report01.md) · [共享工作树回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report04.md)

「分类轨道与关系图共用依赖」在 Pass 3–6 均失败。Pass 5 的节点点击被侧栏挡住。Pass 6 已执行移除且权威任务读回无该边，随后宽匹配的详情文本断言仍命中一处。当前工作树用节点按钮精确定位并补了「查看连线」的断言，尚待实跑。 [tasks-layout.spec.ts:105 分类轨道与关系图共用依赖](../../../../../../../tests/e2e/workflows/tasks-layout.spec.ts#L105) · [Pass 3 日志](../../../../../../../temp/dev/stage1-e2e-pass3/tasks-layout-2.log) · [Pass 4 日志](../../../../../../../temp/dev/stage1-e2e-pass4/tl-graph.log) · [Pass 5 日志](../../../../../../../temp/dev/stage1-e2e-pass5/tl-graph.log) · [Pass 6 日志](../../../../../../../temp/dev/stage1-e2e-pass6/tl-graph.log)

## 行为与副作用

列表按文件夹内拓扑次序画轨道。关系图打开后才加载 React Flow 与 ELK，图中隐藏传递冗余边，详情读取完整显式关系。图和详情使用同一版本化关系能力，拒绝成环时保留当前图。

## 未验证/待最终候选复验

Pass 6 的删边后详情仍命中文本，已另设调查任务。待最终候选核对真实关系行和详情查询刷新，复验侧栏打开时两点连线、详情同步、取消与键盘增删。重采宽屏和窄屏图，核对节点起始位置、画布尺寸、显式连线列表和选中态。全量单测、全量 E2E、打包及实机并排视觉验收均待最终候选。 [删边后刷新调查](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/task05.md)

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票在缺口清单中没有剩余项。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
