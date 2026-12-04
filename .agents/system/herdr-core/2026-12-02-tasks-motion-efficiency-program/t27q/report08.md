# Task 08 关系图细点阵回执

- 执行人 Herdr Core `t27q`，对应 [task08.md](task08.md)。按 Lead 的直接指示，在 [task07 完成](report07.md)后接续。
- 工作树 `/home/wta/projects/huhu-program-work`，分支 `feat/tasks-motion-efficiency`，基线 `aa9213e1`。执行状态 `done`，改动留在共享工作树，由 Lead 提交。

## 依据与改动

第三轮宽屏和窄屏并排图的实机画布近似纯色。原型的径向渐变以 0.8px 为实色半径，每 15px 重复。现有 React Flow 的 `Background` 将 `size` 当作直径，旧值 0.8 只渲染出半径 0.4px 的圆点。把 `size` 改为 1.6，原始缩放下得到半径 0.8px、横纵均为 15px 的点阵。继续使用原型的 `--line-strong`，浅色和深色由工作台主题分别解析。保留现有点阵随画布平移、缩放的行为。 [第三轮审查](/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/reviews-r3/b1.md:10) · [原型尺寸](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/style.css:903) · [原型主题](/home/wta/projects/huhu-program-work/.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/theme.css:2) · [生产组件](/home/wta/projects/huhu-program-work/plugins/tasks/src/ui/TaskGraphView.tsx:347)

## 验证与重采

通过共享 `verify.lock` 运行 `pnpm exec vitest run plugins/tasks/test/task-graph-view.test.tsx`，27 项通过。新增横排和竖排两项，用 React Flow 实际生成的 SVG 验证图案宽高、圆点半径和主题令牌。 `git diff --check` 通过。 [回归断言](/home/wta/projects/huhu-program-work/plugins/tasks/test/task-graph-view.test.tsx:155)

未运行 E2E、构建、lint、knip 或截图采集。由 Lead 使用现有 `visual-stage1.spec.ts` 的 `tasks-graph`、`tasks-graph-narrow` 状态重采复审，实机也可切换深色确认主题线色。 [采集状态](/home/wta/projects/huhu-program-work/tests/e2e/visual-stage1.spec.ts:224)

## Lead 验收
