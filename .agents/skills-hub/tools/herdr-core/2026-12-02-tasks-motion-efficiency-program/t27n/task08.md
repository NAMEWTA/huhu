# Task 08: compact-inbox MO02 回归
- 报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27n/report08.md`，完成输出 `DONE t27n`。
- 工作树 `/home/wta/projects/huhu-program-work`，不跑 E2E/构建/lint/knip，不 commit；单测用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个文件>`。前端改动先按 zh-modern-web-guidance 检索。
- 先判断是产品回归还是断言过时：以规格、已确认原型和本轮已验收的视觉修正为准；产品回归就修产品，断言过时就按新界面改断言（不得放宽被测行为）。读 Playwright 的 error-context.md 和 trace.zip（`pnpm exec playwright show-trace` 不可用时可解压读 trace 内 JSON）。
- 报告写根因、改动、单测结果和需 Lead 重跑的用例。
- 可写：plugins/inbox/src/ui/**、tests/e2e/knowledge/compact-inbox.spec.ts、对应单测；若根因在 packages/ui 的 MasterDetailPane/CrossfadeSwitch 或 AppShell（t27p 的 task07/08 保活与 Esc 归属），在报告说明并给出最小修复建议，不直接改。
- 失败：compact-inbox.spec.ts:345「MO02 收件箱宽屏分栏只换右侧详情，窄屏推入详情、返回恢复触发行焦点，并随窗口宽度往返」，`getByTestId('inbox-pane')` 期望 data-detail "open" 实得 "closed"。日志 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/compact-inbox.log`，上下文 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/compact-inbox/`。