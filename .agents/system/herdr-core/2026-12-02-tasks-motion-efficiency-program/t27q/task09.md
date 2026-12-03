# Task 09: tasks-layout「分类轨道与关系图共用依赖」窄窗方向
- 报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27q/report09.md`，完成输出 `DONE t27q`。task08 完成后再做。
- 工作树 `/home/wta/projects/huhu-program-work`，不跑 E2E/构建/lint/knip，不 commit；单测用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个文件>`。前端改动先按 zh-modern-web-guidance 检索。
- 先判断是产品回归还是断言过时：以规格、已确认原型和本轮已验收的视觉修正为准；产品回归就修产品，断言过时就按新界面改断言（不得放宽被测行为）。读 Playwright 的 error-context.md 和 trace.zip（`pnpm exec playwright show-trace` 不可用时可解压读 trace 内 JSON）。
- 报告写根因、改动、单测结果和需 Lead 重跑的用例。
- 失败：`/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/tl-graph.log` 用例 1，tasks-layout.spec.ts:306，窗口 setContentSize(620, 800) 后 `task-graph` 的 data-direction 期望 "down"，实际一直 "across"。上下文 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/tl-graph/workflows-tasks-layout-分类轨道与关系图共用依赖/`。与 task04/06 的关系图改动（取景、窄屏宽度、ELK 参数）相关。