# Task 03 · 接入通知清已读单行收缩（t26b/report01 第三节第 7 项）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26c`（`codex-mo08-shell-fix`）
- 工作区：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`（分支 `feat/wave-motion`，当前提交 `4354f22f`，已合入 `main` 含 `@huhu/ui` 共享 `CollapsibleRow`）
- 派发单：`t26c/task03.md`
- 回执：`t26c/report03.md`（完成后原子写入）

## 任务目标

修复 `t26b/report01.md` 第三节第 7 项：
- 位置：`packages/workbench/src/notifications/NotificationBell.tsx`（及对应样式/单测 `packages/workbench/test/system-motion.test.tsx`）。
- 要求：
  1. 「清除已读」免确认、直接调用后端接口；
  2. 收到成功回执后，**不要**递增整个列表的 `CrossfadeSwitch` key 重挂载未读行；改为复用 `@huhu/ui` 的 `CollapsibleRow`，在原位为被清除的已读通知保留不可交互快照并逐行收缩至零高度，完成后释放快照；
  3. **未读通知行的 DOM 节点身份全程保持不变**（不重挂载、不闪动）；减少动效模式下立即落位；清除失败时保留原列表并展示错误。
  4. 补齐 `packages/workbench/test/system-motion.test.tsx` 回归单测：断言清已读成功后，被清除的已读行进入 `CollapsibleRow` 收缩并移除，未读行的 DOM 元素引用（`===`）全程不变，失败时列表不变。

## 验证与交付要求

- 共享锁串行运行：
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/workbench/test/system-motion.test.tsx`
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --dir packages/workbench typecheck`
  - 改动文件 `oxfmt --check`、`oxlint -c oxlint.json`、`git diff --check`。
- 在 `feat/wave-motion` 提交，完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26c/report03.md`。
