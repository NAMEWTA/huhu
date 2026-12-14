# Task 12: pass8 C01 打开任务按钮
- 报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report12.md`，完成输出 `DONE t27p`。
- 工作树 `/home/wta/projects/huhu-program-work`，不跑 E2E/构建/lint/knip，不 commit；单测用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个文件>`。前端改动先按 zh-modern-web-guidance 检索。
- 先判断是产品回归还是断言过时：以规格、已确认原型和本轮已验收的视觉修正为准；产品回归就修产品，断言过时就按新界面改断言（不得放宽被测行为）。读 Playwright 的 error-context.md 和 trace.zip（`pnpm exec playwright show-trace` 不可用时可解压读 trace 内 JSON）。
- 报告写根因、改动、单测结果和需 Lead 重跑的用例。
- 日志 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass8/<名>.log`，上下文 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass8/r/<名>/`。
- 失败（task-journey）：task-journey.spec.ts:234「C01 …」现已越过 Electron 启动，在 :58 `getByRole("button", { name: `打开任务 ${title}` }).click()` 超时。核对当前 Tasks 行的可达名称（t27q 的行操作与详情改动、TaskRows.tsx），以及该 helper 是否在正确的活动层/页面中查找；其他用例如何打开任务可参照 task-journey 中已通过的用例。