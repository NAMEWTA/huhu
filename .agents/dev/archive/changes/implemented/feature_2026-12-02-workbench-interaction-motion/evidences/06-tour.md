# 可跳过的初次使用导览 · 产品验收

验收草稿，待 Lead 审定。[原票](../tasks/06-tour.md) · [原型走查](../prototype-review.md)

## 实施提交

- ca1a1e93 实现启动页与工作台抽屉共用的导览。26f0cc6b 修复按钮滚动被手势接管、跳过后残留计时和播放中开启减少动效，随 9d07d56f 合入。8330e11d 同步阶段一用例。[实施回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report04.md) · [独立审查](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report03.md) · [修复回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report06.md)
- task04 将圆点放到底栏左侧，调整弹窗间距。工作树回执记录导览交互 20 项和入口 2 项通过。[视觉调整回执](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report04.md)

## 覆盖的判据 → 证据

- 三页、方向键、圆点、跳过与完成。单测「while scrolling the dots follow the candidate」「without scrollend」「reduced motion switching on during a smooth scroll」验证滚动预览、落位语义、缺少 scrollend 和动效偏好中途切换。实施者回执记录滚动被手势接管的红绿检查。[workbench-tour-dialog.test.tsx](../../../../../../../packages/workbench/test/workbench-tour-dialog.test.tsx#L138) · [动效切换单测](../../../../../../../packages/workbench/test/workbench-tour-dialog.test.tsx#L413) · [审查修复验证](/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report06.md)
- 两个入口的回焦、Vault 操作仍可达。单测「启动页：工作台导览与打开/示例/新建/导入入口并存」和「工作台抽屉：点『工作台导览』」覆盖入口与焦点。Pass 2 的「MO06 启动页导览」和「MO06 工作台抽屉导览」均通过。两份邀请的 Web 用例含导览路径，所查 Pass 3 至 Pass 6 日志未定位到该项独立运行结果。[tour-entries.test.tsx](../../../../../../../packages/workbench/test/tour-entries.test.tsx#L54) · [shell.spec.ts](../../../../../../../tests/e2e/shell.spec.ts#L96) · [Lead Pass 2 日志](../../../../../../../temp/dev/stage1-e2e-pass2/shell.log) · [Web 分享用例](../../../../../../../tests/e2e/workflows/web-share.spec.ts#L141)

## 行为与副作用

- 圆点在滚动中标记候选页，整页落位后才更新当前页语义和播报。手势接管按钮发起的滚动后按实际位置收尾。开启减少动效时直接落位。
- 跳过、完成或 Esc 退出后焦点回到相应入口。导览打开时不会新建、导入或切换 Vault。

## 未验证/待最终候选复验

- 待最终候选复跑两个 Shell 用例和获邀 Web 导览，实际执行触摸横滑，核对缩放、改宽及浏览器原生 scrollend；重采 motion-10-tour，验证左侧圆点与右侧翻页按钮在同一底栏。

- 全量套件、打包与视觉验收待最终候选。

## Lead 最终候选验收（2026-12-03）

**通过（Linux）。** 阶段一候选 7 `9b593014ad783f85eb4d6c734183f9bd487e29aa`（基线 `9eb5a629`）：Vitest 3,562 通过 / 0 失败，Playwright 671 通过 / 0 失败，打包、冒烟与 15 项包内验收通过（`native` 一次性超时经 3/3 复跑通过，`dashboard` 计数已修正）。本票「待最终候选复验」各项的覆盖用例映射见 [pending-map](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md)，映射内用例在本候选全部通过。原型 v2 并排视觉对照见[第五轮判定](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r5/justification.md)。本票仍缺直接证据、不计为通过的项：[缺口 16](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/stage1-visual/reviews-r4/pending-map.md#gap-16)。 [阶段汇总](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-motion-efficiency-program/runs/s1/cand7/summary.txt)
