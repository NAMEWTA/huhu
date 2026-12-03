# Task 11: task-journey C01 启动失败与 T7.2 AU13 定时运行
- 报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report11.md`，完成输出 `DONE t27p`。
- 工作树 `/home/wta/projects/huhu-program-work`，不跑 E2E/构建/lint/knip，不 commit；单测用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个文件>`。前端改动先按 zh-modern-web-guidance 检索。
- 先判断是产品回归还是断言过时：以规格、已确认原型和本轮已验收的视觉修正为准；产品回归就修产品，断言过时就按新界面改断言（不得放宽被测行为）。读 Playwright 的 error-context.md 和 trace.zip（`pnpm exec playwright show-trace` 不可用时可解压读 trace 内 JSON）。
- 报告写根因、改动、单测结果和需 Lead 重跑的用例。
- 可写：tests/e2e/workflows/task-journey.spec.ts 中这两个用例及其 helper；若根因在产品（automations 调度/派遣），可改对应 plugins/automations、plugins/tasks 引擎代码与单测，在报告写明。
- 失败 1：task-journey.spec.ts:203「C01 任务编辑器直接恢复所选的 Codex 持久历史…」electron.launch 失败：`Failed to connect to Wayland display`。本机是 Wayland 会话；覆盖 XDG_RUNTIME_DIR 的用例必须同时去掉 WAYLAND_DISPLAY/WAYLAND_SOCKET 并加 `--ozone-platform=x11`（参照 tests/e2e/helpers 中 task-codex.ts 已有做法，见提交 42e0bf09）。
- 失败 2：task-journey.spec.ts:70「T7.2 AU13 Linux 定时与手动运行共享 Tasks 派遣…」:101 等待 30s 后定时激活 `summary.processed` 仍为 0（期望 1）。上下文 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/r/task-journey/workflows-task-journey-T7--87473-手动运行共享-Tasks-派遣，待处理可定位受阻子运行/`。判断是本轮改动（派遣面板/准入、任务 prerequisites、AppShell 保活等）引起的回归，还是夹具时间问题。
- 日志 `/home/wta/projects/huhu-program-work/temp/dev/stage1-e2e-pass7/task-journey.log`。