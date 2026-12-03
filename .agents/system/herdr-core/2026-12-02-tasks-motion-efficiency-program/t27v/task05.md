# Task 05: tasks-layout E2E 回归（U04 单栏、文件夹行操作）
- 报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27v/report05.md`，完成输出 `DONE t27v`。
- 工作树 `/home/wta/projects/huhu-program-work`，不跑 E2E/构建/lint/knip，不 commit；单测用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个文件>`。前端改动先按 zh-modern-web-guidance 检索。
- 先判断是产品回归还是断言过时：以规格、已确认原型和本轮已验收的视觉修正为准；产品回归就修产品，断言过时就按新界面改断言（不得放宽被测行为）。读 Playwright 的 error-context.md 和 trace.zip（`pnpm exec playwright show-trace` 不可用时可解压读 trace 内 JSON）。
- 报告写根因、改动、单测结果和需 Lead 重跑的用例。
- 失败 1（100% 与 125% 两例）：tasks-layout.spec.ts:379 `expect.poll(fits).toEqual({ stacked: true, narrow: true, fitsInline: true })` 实得 `stacked: false`。与 task04 的新建表单紧凑节奏/时区行改动相关。上下文 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/tl-graph/workflows-tasks-layout-U04-1280×800-100-个人待办和-Agent-单栏键盘创建/`。
- 失败 2：「多级分类与任务移动」tasks-layout.spec.ts:533 起，`getByRole('button', { name: '文件夹操作 网站' }).locator('..')` 期望 opacity "1" 实得 "0"。与 task04 第 3 条「行操作仅悬停/聚焦显示」相关：确认键盘与触屏仍可达，按新交互更新断言（先悬停或聚焦再断言）。上下文 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/tl-graph/workflows-tasks-layout-多级分类与任务移动/`。
- 日志 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/tl-graph.log`。