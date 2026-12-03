# Task 03: 修正三项实机采集失败
- 工作树、约束同 task02。**报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report03.md`；写完后输出 `DONE t27q`。
- **可写范围**：`tests/e2e/visual-stage1.spec.ts` 与 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/` 下脚本。

Lead 运行 `HUHU_SHOTS_DIR=/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app pnpm e2e tests/e2e/visual-stage1.spec.ts` 后三项保留了诊断图：`/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app/{tasks-completed,motion-15-inbox-split,motion-14-sort}.app.FAILED.png`，日志 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/app-run.log`（Playwright 附件在 `/home/wta/projects/huhu-program-work/temp/dev/stage1-visual/pw/`）。
- tasks-completed：画面已是「已完成」页且有一条完成任务，但某个 `toBeVisible` 失败——对照原型状态修正等待条件。
- motion-15-inbox-split：分栏已显示，`toHaveAttribute` 失败——查实际属性名/值。
- motion-14-sort：首页已进入编辑布局，但 `toBeVisible` 失败——查原型「排序中」状态在生产中的真实入口（拖动手柄拾起、键盘拾起）并采到等价终态。
只改采集脚本，让三项进入与原型同等的状态；若发现生产确实缺少原型状态，写进报告。另：原型脚本中 `site` 选择器已由 Lead 改成 `button.navlink[...]`，保持即可。
