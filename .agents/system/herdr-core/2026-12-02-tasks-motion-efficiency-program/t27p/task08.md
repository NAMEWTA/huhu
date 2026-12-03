# Task 08: 保活收件箱的 Esc 归属与 shell E2E 断言
- 工作树/约束同 task04（不跑 E2E，不 commit，单测加锁单文件）。报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report08.md`，完成输出 `DONE t27p`。
- **可写范围**：`packages/ui/src/components/MasterDetailPane.tsx` 及其单测；`tests/e2e/shell.spec.ts` 中受 task07 保活影响的断言（图标循环 03/04 附近）。
- 依据：你的 `report07.md`「待验收」两条。
  1. MasterDetailPane 的 document 级 Esc 监听只在所在 CrossfadeSwitch pane 活动时注册（订阅 `useCrossfadePaneActive()`；不在 CrossfadeSwitch 内时视为活动）。补单测：pane 非活动时 Esc 不回退列表；活动时行为不变。
  2. 更新 shell E2E：切到其他模块后只有一层 active、无 leaving，收件箱 pane 为 hidden+inert；切回后保持原记录与滚动。只写不跑，报告列出需 Lead 运行的用例名。
