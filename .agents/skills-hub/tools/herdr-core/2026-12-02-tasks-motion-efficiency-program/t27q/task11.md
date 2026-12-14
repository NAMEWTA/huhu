# Task 11: pass8「受控 Task 只调用授权工具」缺「未授权工具」
- 报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report11.md`，完成输出 `DONE t27q`。
- 工作树 `/home/wta/projects/huhu-program-work`，不跑 E2E/构建/lint/knip，不 commit；单测用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个文件>`。前端改动先按 zh-modern-web-guidance 检索。
- 先判断是产品回归还是断言过时：以规格、已确认原型和本轮已验收的视觉修正为准；产品回归就修产品，断言过时就按新界面改断言（不得放宽被测行为）。读 Playwright 的 error-context.md 和 trace.zip（`pnpm exec playwright show-trace` 不可用时可解压读 trace 内 JSON）。
- 报告写根因、改动、单测结果和需 Lead 重跑的用例。
- 日志 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass8/<名>.log`，上下文 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass8/r/<名>/`。
- 失败（task-journey）：task-journey.spec.ts:1401「受控 Task 只调用授权工具，结束和撤销后旧会话失效」:1469 `detail.getByText("未授权工具")` 不可见。与 task06/07 的派遣区与描述阅读器改动相关：确认受控运行的拒绝工具信息仍在详情中呈现（产品回归就修产品）。