# task08.md A07 复审外科修复（关闭 R1/R2/R3 Major 与 R4 Minor）

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gn`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gn`，`codex-impl-1`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task08.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\task08.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gn\report08.md`
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`（当前分支 `feat/a07-tasks-conflict-drafts`，父提交 `21c49f05fb474118fa5536ec263998c89bd4ea90`）
- 接续依据 — 承接独立复审报告 `t1gq/report05.md`（首审 7 项原反例均关闭，仅余新增 R1/R2/R3/R4 四项）。

## 目标与修复清单

请阅读 `t1gq/report05.md`，在 `feat/a07-tasks-conflict-drafts` 追加干净提交完整关闭以下 4 项：

1. **R1（Major）— 跨库退出守卫允许从其他库 B 切回待补写库 A，仍保护切离 A 与关窗**：
   - 修复 `plugins/tasks/src/ui/task-drafts.ts` 与 `TasksModule.tsx`：区分“从当前持有未落盘稿的库 A 切离”与“已挂在另一库 B、请求切库（`vault`）返回待补写库 A”以及“真正销毁窗口/退出应用（`close`/`quit`）”。
   - 处于库 B 时允许 `vault` 切换（使 B 可切回 A 触发补写恢复），同时 B 不得读写 A 的草稿；处于库 A 时继续拦截离开与切库；窗口关闭/退出时如任一库仍有未落盘桌面稿则继续拦截保护，直至切回 A 补写完成后方可正常关窗。
   - 在 `tasks-module.test.tsx` 中经真实 `checkExitParticipants(localExitRequest("vault"))` 与关闭请求验证：B 不读写 A、B 可通过真实切库检查切回 A、A 补写完成前关窗被拒、A 补写完成后关窗放行。
2. **R2（Major）— 桌面超限另存实时取当前最新草稿，编辑/采用新版/放弃时同步失效旧提示**：
   - 修复 `plugins/tasks/src/ui/TaskEditor.tsx`：点击“另存完整草稿”时始终从当前最新的完整待抢救草稿动态生成导出文本（绝不写出早先点击复制时冻结的旧快照 A）；当草稿内容变化、采用最新版本或放弃修改时同步清除旧的导出提示与状态。
   - 扩展 `tasks-module.test.tsx`：在超限提示与点击另存之间取消离开并将标题由 A 改为 B，断言另存文件内容包含 B（无旧 A 残留）；另测放弃修改后旧另存入口消失。
3. **R3（Major）— 已确认新建任务被他端删除后，续办提醒可显式确认放弃并释放新建入口**：
   - 修复 `plugins/tasks/src/ui/TaskEditor.tsx`：对已持久化 `taskId` 的续办记录，当 `tasks.read` 返回 `NOT_FOUND`（任务已被删除）时，既保留重试入口，也提供需经明确确认（如 `<ConfirmDialog>`）的“放弃续办记录”操作，仅清理本地续办记录而不依赖 `confirmedTask`、不自动清稿、不把 `NOT_FOUND` 当成功、不重发 `tasks.create`。
   - 补回归单测：任务创建响应丢失 → 核查提醒失败 → 他端删除任务 → 重开后仍保留且可重试 → 明确确认放弃后同范围 `+` 可正常新建其他任务，且原任务创建次数始终为 1。
4. **R4（Minor）— 提醒意图键单测改用递增唯一桩**：
   - 修改 `plugins/tasks/test/tasks-module.test.tsx` 中的 `createPlanIntentId` stub 为递增唯一值，取出建单前持久化的实际 `reminderIntentId`，对照恢复后的 `intentId` 与 `idempotencyKey` 并断言仅生成一次。

## 读写范围与产物

- 可写范围 — 仅限 `wt-slot-1` 内的 `plugins/tasks/src/ui/**` 与 `plugins/tasks/test/**`。
- 预期产物 — 在 `feat/a07-tasks-conflict-drafts` 追加干净提交（以 `21c49f05fb474118fa5536ec263998c89bd4ea90` 为父提交，`git status --short` 为空），原子发布 `t1gn/report08.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。

## 验收与验证

- 经互斥锁逐文件串行运行 `tasks-module.test.tsx`、`task-quick-add.test.tsx`、`task-reminder-plans.test.tsx` 及本次改动文件的定向 Oxlint。
