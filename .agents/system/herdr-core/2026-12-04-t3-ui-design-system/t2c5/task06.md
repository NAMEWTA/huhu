# task06.md 集成修正第六轮：全量单测失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c5；Lead 为 `t2br`
- 当前任务 — task06.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task06.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report06.md
- 工作目录 — /home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings（`t3/frame`）
- 回告 — 回执发布后终端最后输出一行 `DONE t2c5 task06` 并等待

## Lead 全量单测结果

Lead 在 `t3/frame`（`c7182eee`，task05 修正之前）加锁运行 `pnpm test`：353 文件 5 败，3707 例 6 败。日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/frame-unit1.log`（从「Failed Tests 6」起有完整错误）。

1. `packages/workbench/test/system-delete-dialog.test.tsx`「取消同样不写入，并在退出动画结束后才通知调用方」— 首帧期望 `{opacity:0.5, scale(0.96)}`，实际 `{opacity:0, scale(0.98)}`（01 把 Dialog 统一为 200ms、0↔1、.98↔1）。
2. `packages/workbench/test/system-motion.test.tsx`「SSH、通知中心与工作台导航共用互斥 SlideDrawer…」与「卸载扩展写入期间冻结操作…」— 第 104、318 行的目标元素为 undefined（04 的导航抽屉 / 06 的插件中心 Segmented 改变了入口结构）。
3. `plugins/inbox/test/inbox-actions.test.tsx`「a read-only vault also blocks the detail delete and the empty-list capture…」— 找不到「捕获新想法」（06 的收件箱空态改动）。
4. `plugins/tasks/test/task-graph-layout.test.ts`「静默 Worker 超时后回退…」— 全量并行下 30s 超时，可能是负载导致；单独加锁复跑判断是否稳定通过，若稳定通过只记录，不改。
5. `apps/desktop/test/mcp-sources-panel.test.ts`「renders visible loading and empty states for sources」— 找不到 `[role=status][aria-label=加载中]`（06 网关改动或 01 的状态组件）。

对每例判定：产品按 spec/决策的新行为是正确的 → 更新测试以断言新契约（写明依据）；若产品丢失了既有能力（如只读 Vault 仍应阻止捕获、加载状态应可被辅助技术感知）→ 修产品。不删除测试来消除失败。

## 要求、读写范围、提交、验证约束、回执格式

同 task01（中文 conventional 提交，末行 `Refs: Issue #22 集成修正`；只逐个加锁跑上述单测文件；不跑全量/E2E/构建；回执 .tmp 后 ln 发布，身份字段为 task06/report06）。
