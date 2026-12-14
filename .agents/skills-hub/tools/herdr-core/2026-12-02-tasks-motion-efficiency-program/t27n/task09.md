# Task 09: workbench-pages UX06 两例
- 报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report09.md`，完成输出 `DONE t27n`。task08 完成后再做。
- 工作树 `/home/wta/projects/huhu-program-work`，不跑 E2E/构建/lint/knip，不 commit；单测用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个文件>`。前端改动先按 zh-modern-web-guidance 检索。
- 先判断是产品回归还是断言过时：以规格、已确认原型和本轮已验收的视觉修正为准；产品回归就修产品，断言过时就按新界面改断言（不得放宽被测行为）。读 Playwright 的 error-context.md 和 trace.zip（`pnpm exec playwright show-trace` 不可用时可解压读 trace 内 JSON）。
- 报告写根因、改动、单测结果和需 Lead 重跑的用例。
- 失败 1：workbench-pages.spec.ts:167「UX06：快速捕获的斜线菜单在模态框内…」:173 `getByRole("button", { name: "快速捕获", exact: true }).click()` 30s 超时。
- 失败 2：workbench-pages.spec.ts:231「UX06 / TW8 AT-A14：转换身份、待处理跳转与通知清除保留原任务和投递」`getByText('这条记录已归档', { exact: true })` 不可见。
- 与 task04–07 的收件箱改动（新建弹窗 compact、详情/归档文案、保活）相关。日志 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/wb-pages.log`，上下文 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/wb-pages/`。