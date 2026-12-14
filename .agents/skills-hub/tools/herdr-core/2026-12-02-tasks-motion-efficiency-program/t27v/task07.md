# Task 07: pass8 剩余 E2E（U04 100%、UX05 窄窗关闭详情）
- 报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27v/report07.md`，完成输出 `DONE t27v`。
- 工作树 `/home/wta/projects/huhu-program-work`，不跑 E2E/构建/lint/knip，不 commit；单测用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个文件>`。前端改动先按 zh-modern-web-guidance 检索。
- 先判断是产品回归还是断言过时：以规格、已确认原型和本轮已验收的视觉修正为准；产品回归就修产品，断言过时就按新界面改断言（不得放宽被测行为）。读 Playwright 的 error-context.md 和 trace.zip（`pnpm exec playwright show-trace` 不可用时可解压读 trace 内 JSON）。
- 报告写根因、改动、单测结果和需 Lead 重跑的用例。
- 日志 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass8/<名>.log`，上下文 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass8/r/<名>/`。
- 失败 1（tl）：tasks-layout.spec.ts:359「U04 1280×800 100% 个人待办和 Agent 单栏键盘创建」`task-editor` 内 `task-available-at` toBeInViewport 实得 0.996（约 1px 被裁）。判断是表单滚动区底部/顶部 1px 裁切（产品）还是断言条件需要先 scrollIntoView。125% 已通过。
- 失败 2（wb-pages）：workbench-pages.spec.ts:60「UX05 …」:159 `detail.getByRole("button", { name: "关闭任务详情" }).click()` 30s 超时。t27q task06 把窄屏详情的返回按钮放进详情标题右侧（可达名称可能改为「返回」类）。按当前产品的可达名称更新，若窄屏下不再存在关闭而只有返回，确认返回语义符合 Tasks 规格 S4 后改断言。