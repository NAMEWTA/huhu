# 工作台导航、图标与搜索 · 产品验收

验收草稿，待 Lead 审定。[原票](../tasks/01-shell.md) · [原型走查](../prototype-review.md)

## 实施提交

- 786366ba 实现工作台同级转场、图标展开、左侧导航和顶栏搜索。6b584f1b 修复抽屉互斥、查询换库和键盘滚入视区，随 9d07d56f 合入。8330e11d 同步阶段一用例，940b4fa8 修正真实命中断言，58fcab16 统一工作台动效偏好。[首批实现](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report01.md) · [独立审查](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report02.md) · [审查修复](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report05.md)
- task04 的抽屉间距、搜索结果行与高亮调整为工作树改动，Lead 尚待并入候选。[视觉调整回执](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report04.md)

## 覆盖的判据 → 证据

- 图标起点、200ms 双层同级转场、连续切换与减少动效。单测「03 顶部标签切换」「连续切三次」「04 功能栏图标」「04 键盘激活」「工作台动效设置即时更新根属性和真实模块转场」断言实际几何、最后可交互层及偏好更新。Pass 6 的「03/04 转场」通过。[app-shell-motion.test.tsx](../../../../../../../../packages/workbench/test/app-shell-motion.test.tsx#L137) · [shell.spec.ts](../../../../../../../../tests/e2e/shell.spec.ts#L3715) · [Lead Pass 6 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass6/shell-motion.log)
- 左侧抽屉标记当前页、Esc、遮罩、回焦及独立原生菜单。单测「06 工作台导航」「06 选择目的地」检查焦点交接。Pass 2 的「06 工作台导航抽屉」用例通过。[app-shell-motion.test.tsx](../../../../../../../../packages/workbench/test/app-shell-motion.test.tsx#L355) · [shell.spec.ts](../../../../../../../../tests/e2e/shell.spec.ts#L3783) · [Lead Pass 2 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass2/shell.log)
- Mod+K、中文输入法、异步命中。单测覆盖合成中的 Esc 和 Enter、旧查询中止和切 Vault 丢弃旧结果。Pass 2 的「08 展开搜索」「08 Notes 编辑态」通过。Pass 3 和 Pass 4 的桌面及 Web 按命中身份跳转失败。Pass 5 在修正真实结果定位后通过，覆盖任务、收件项及带井号笔记。[command-palette-search.test.tsx](../../../../../../../../packages/workbench/test/command-palette-search.test.tsx#L116) · [shell.spec.ts](../../../../../../../../tests/e2e/shell.spec.ts#L3575) · [Lead Pass 2 日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass2/shell.log) · [命中身份用例](../../../../../../../../tests/e2e/workflows/acceptance.spec.ts#L2078) · [Pass 3](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass3/acceptance-fixes.log) · [Pass 4](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass4/acc-palette.log) · [Pass 5](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass5/acc-palette.log)

## 行为与副作用

- 功能栏用按钮中心计算展开原点。平级标签交叉渐变时离场层立即停止命中与键盘交互。退出守卫拒绝时维持原模块，编辑器会话仍由工作台持有。
- 搜索选择结果后让目标模块接管焦点。取消搜索会回到放大镜，旧 Vault 的响应不会覆盖当前结果。左侧导航和原生应用菜单各自保留入口。

## 未验证/待最终候选复验

- 待最终候选复验两端导航和搜索，包括关闭结果标签、真实输入法以及 task04 的 motion-06-drawer-dark、motion-08-search。Pass 6 的性能门槛仍失败，大 Vault 的三标签切换在 Electron 和 Web 各观测到 20 个超过 50ms 的长任务。[Web 分享用例](../../../../../../../../tests/e2e/workflows/web-share.spec.ts#L141) · [Pass 6 性能日志](../../../../../../../../temp/skills-hub/dev/stage1-e2e-pass6/motion-perf.log) · [后续长任务定位与待复测改动](../../../../../../tools/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report05.md)

- 全量套件、打包与视觉验收待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 9](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-9)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
