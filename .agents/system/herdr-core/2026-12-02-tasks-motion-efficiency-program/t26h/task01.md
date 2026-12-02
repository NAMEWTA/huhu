# Task 01 · 闭合 Tasks/Automations 后端最后 2 项 P2（t26b/report01）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26h`（`codex-be-p2`）
- 工作区：`/home/wta/projects/huhu`（分支 `main`，当前提交 `804aa80b`）
- 派发单：`t26h/task01.md`
- 回执：`t26h/report01.md`（完成后原子写入）

## 任务目标

闭合独立审查 `t26b/report01.md` 第一节剩余的 **2 项 P2**，补齐回归单测并在 `main` 上做一次精确提交。

> **重要工作区纪律**：主工作区当前有用户未提交的 `.agents/dev/context/team/huhu-development.md`、`.agents/dev/context/team/huhu-development-gpt.md` 以及未跟踪的 `.agents/system/herdr-core/...`。**严禁修改、暂存或提交这些文件！** 提交时仅精确 `git add` 本次修复的源码与测试文件。

## 必须修复清单

1. **[P2 · 锁外预检期间刚变为可派的新候选不得误记为 `session-unavailable` / `history-unavailable`（见 `t26b/report01.md` 一·1）]**
   - 位置参考：`plugins/automations/src/engine/service.ts:365,369,389,405`、`plugins/automations/src/engine/scan.ts:93`、`plugins/automations/src/engine/task-scan-occurrences.ts:364,374,395,431`。
   - 问题：任务 A 锁外会话探测等待期间，同窗口内原本未到 `availableAt` 或前置刚完成的任务 B 变为可做且指向有效已有会话/历史目标；最终冻结重新分类时 B 进入最终候选，但因缺少第一轮预检条目而被直接误记为 `session-unavailable` / `history-unavailable`。
   - 修复：在临界区重分类若发现最终候选中存在本轮尚未取证的新增 `existing`/`resume` 任务，释放图锁（设合理循环上限如 2–3 轮防活锁），在锁外为新增候选补齐目标可用性证据后再进入短临界区重核并冻结；若超出补证上限仍不断变化，再明确记为可区分的原因而不是伪造目标不可用；保留现有零锁阻塞、按工作区去重与全部 T2/T3 不变量。
   - 回归单测：在 `plugins/automations/test/task-scan-occurrences.test.ts` 补测「任务 A 慢探测期间任务 B 的前置完成（或到期）变为可做且指向有效已有会话 -> 最终冻结对 B 锁外补证并正常进入待派/可用，绝不误记为 `session-unavailable`」。

2. **[P2 · 普通批量删除 `batch` 同样跟踪自身清边版本，允许沿同一 operation 重新确认永久删除（见 `t26b/report01.md` 一·2）]**
   - 位置参考：`plugins/tasks/src/engine/task-deletion.ts:90,236,260,336,365`。
   - 问题：同一 `batch` 删除选中 A 和依赖 A 的 B，回收 A 成功、B 回收拒收后，本操作清边改写 B；目前 `cleanupVersion` 推进条件仅覆盖 `folder` 模式，`batch` 恢复确认 B 时被误判为终态版本冲突。
   - 修复：让 `batch` 与 `folder` 删除共享同一自身清边版本追踪与按新修订重新确认永久删除的逻辑，同时保留外部并发编辑的冲突拦截保护。
   - 回归单测：在 `plugins/tasks/test/service.test.ts` 补测「普通批量删除选中 A 与依赖 A 的 B -> A 回收成功、B 回收拒收 -> 自身清边后沿同一 operation 重新确认并完成 B 永久删除，外部并发修改仍冲突」。

## 验证与交付要求

- **定向单测（共享锁串行逐文件）**：
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/service.test.ts`
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/automations/test/task-scan-occurrences.test.ts`
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/automations/test/service.test.ts`
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/automations/test/scan.test.ts`
- **单包 typecheck 与静态检查（共享锁串行）**：`pnpm --dir plugins/tasks typecheck`、`pnpm --dir plugins/automations typecheck`，改动文件 `oxfmt --check`、`oxlint -c oxlint.json`，`git diff --cached --check`。
- **不要运行**：全仓单测、Playwright E2E、全仓 typecheck/lint、`pnpm build`、`pnpm knip` 或打包。
- **提交与报告**：在 `main` 精确提交本次修复文件，完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26h/report01.md`。
