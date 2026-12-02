# Task 06：修复 mo06（WorkbenchTourDialog）独立审查 2 项 P2

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25w`（`claude-mo-shell`）
- **派发单**：`task06.md`（承接 `task05.md` / `6b584f1b`）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report06.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`（分支 `feat/wave-motion`）
- **参考审查报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report03.md`（第 6、7 项 P2）

## 目标与要求（仅 `WorkbenchTourDialog.tsx` 及其单测）
1. **[P2 #6] 按钮启动滚动后反向拖动圆点更新 & 关闭/跳过重开清理**：
   - 将「命令待达目标（`pending`）」「实际候选页（`candidate`）」「已落位语义页（`settled`）」清晰分离；
   - 当用户通过手势/滚轮/触摸截断按钮引发的平滑滚动（如 `pointerdown`/`touchstart`/`wheel` 或滚动方向反向离开 `pending`）时，清除 `pending` 并让圆点立即跟踪真实滚动位置；
   - 关闭/跳过导览或卸载时，务必立即清除 `pending` 与无 `scrollend` 回退定时器，确保再次打开同一入口时不受上一轮残留状态或迟到定时器影响；
   - 补回归单测覆盖：点圆点 3 后中途手势截断回拖更新圆点、滚动中立刻跳过再重开无残留定时器或被忽略的拖动。
2. **[P2 #7] 滚动开始后打开减少动效立即中断平滑滚动**：
   - 当 `useMotionPolicy().reduced` 在平滑滚动途中变为 `true` 时，立即以 `behavior: "instant"` 定位到当前目标页（清除 `pending` 与回退定时器），同步更新候选圆点与语义当前页（`aria-current="step"` 与播报）。
   - 补回归单测覆盖正常动效点末页后途中切换 `reduced` 立即瞬切落位。

## 硬性约束
- 仅修改 `packages/workbench/src/launch/WorkbenchTourDialog.tsx` 及其对应测试 `packages/workbench/test/workbench-tour-dialog.test.tsx`。
- 用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/workbench/test/workbench-tour-dialog.test.tsx` 与 `tour-entries.test.tsx` 验证，`oxfmt`/`oxlint` 检查后在 `feat/wave-motion` 提交一个干净的 commit。
- 原子发布回执到 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report06.md`。
