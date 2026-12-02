# Task 02 · 闭合 Tasks 打磨第二批复审最后 7 项（t26n/report02）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26p`（`codex-tasks-final`）
- 工作区：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`（分支 `feat/wave-tasks`）
- 派发单：`t26p/task02.md`
- 回执：`t26p/report02.md`（完成后原子写入）

## 任务目标

闭合独立复审 `t26n/report02.md` 指出的全部 **3 项 P1 + 4 项 P2**，补齐回归单测并在 `feat/wave-tasks` 上提交，使整个 Stage 1 Tasks 交付达到 0 P0 / 0 P1 / 0 P2 的可合入状态。

## 逐项必须修复清单（详见 `t26n/report02.md`）

1. **[P1 · 1 · 隔离列表展示快照与权威准入/MCP 授权核对（T3 与权限安全边界）]**
   - 位置参考：`plugins/tasks/src/engine/task-batch.ts:63–104,167–217`、`plugins/tasks/src/engine/task-dependencies.ts:63–99`、`plugins/tasks/src/engine/service.ts:319–323,493–504`、`plugins/tasks/src/engine/dispatch.ts:219–230,1285–1291,1455–1533`、`apps/engine/src/boot.ts:429–443`、`packages/kernel/src/server/task-mcp.ts:41–69`。
   - 问题：`publishOrder` 在整个 Vault 范围覆盖 `DependencySnapshot` 缓存，导致 `TasksService.read` 在排序/移动事务期间返回旧快照；而本机/远端 `finalAdmission`（`sendingIssue`）以及 `task-mcp.ts` 授权 `current()` 都依赖 `TasksService.read`，从而在排序事务进行期间可能放行已重开前置的派发或已撤销的 MCP 授权！
   - 修复：将列表展示快照严格隔离在列表读模型展示层（例如仅 `list`/display projection 读取 `publishOrder` 的旧列表顺序快照），而 `read`（以及所有 `finalAdmission`、`sendingIssue`、授权 `current()` 等权威检查路径）始终读取当前权威 Vault 仓储与依赖事实（绝不读排序展示快照）。补齐两项回归单测：① 排序事务挂起期间外部重开前置，`finalAdmission`/`sendingIssue` 仍立即阻断；② 排序事务挂起期间撤销另一任务 MCP 授权，授权检查立即拒绝旧凭据。

2. **[P1 · 2 · 批量提前完成同时绑定已披露的等待原因（而非仅任务 ID）]**
   - 位置参考：`packages/contracts/src/task-mutations.ts`、`plugins/tasks/src/engine/task-batch.ts:109–135`、`plugins/tasks/src/ui/TaskOrganization.tsx:112–114,214–229,353–359`。
   - 问题：A 原仅因未来 `startAt` 等待，弹窗打开后另一窗口重开前置 B 使 A 新增「等待 B」原因但 A 文件版本不变；仅校验 A 的 ID 会静默提前完成用户未看到的等待原因。
   - 修复：将 `confirmedEarlyTaskIds` 升级为绑定任务 ID 及已披露的规范化等待原因（例如 `confirmedEarlyTasks: [{ id, reasons: string[] }]` 或稳定等待摘要，按未发布无兼容原则直接替换并同步所有调用方与测试）；引擎核对时不仅检查任务 ID 在已确认清单中，还检查当前投影的等待原因集合与已披露的完全一致（不漏掉新增前置或变化的 `startAt`），有变化则整组拒绝并返回最新待确认清单。补齐 Engine + UI 回归单测。

3. **[P1 · 3 + P2 · 5 · 详情切换/关闭保留待核对提醒意图，并在确认未写入后可结束核对]**
   - 位置参考：`plugins/tasks/src/ui/TaskReminderPlans.tsx:22–26,84–134`、`packages/contracts/src/task-reminder-write.ts:17–60`、`plugins/tasks/src/ui/TaskDetail.tsx:337–340`。
   - 问题：
     - (P1 #3) 提醒写入结果未知后关闭详情或切换另一任务再回来，`TaskReminderPlans` 卸载/换 key 丢掉 `pending`，重试生成第二个 `planId`；
     - (P2 #5) 第一次请求在到达 Engine 前中止且预约时刻已过，后续核对只读原 `planId` 返回 `null`，客户端永远停留在「核对原提醒」且日期输入禁用无法退出。
   - 修复：
     - 将待核对的未知提醒写入意图提升到跨详情切换存活的模块级映射（按 `engine` 实例 + `taskId` 索引，Vault 切换或核对终结时清理），确保关闭详情/切到别项再回来仍保留原未知意图并可核对；
     - 当已过预约时刻的核对读取返回 `null`（服务端明确不存在该 `planId`）时，给出清晰说明并提供明确的「确认未创建，重新填写」退出路径（或安全释放 `pending`），绝不陷入禁用死循环。补齐两条回归单测。

4. **[P2 · 4 · Engine 权威时钟校验新建启用提醒必须晚于当前时刻]**
   - 位置参考：`plugins/automations/src/engine/task-reminder-plans.ts:116–143,186–196`。
   - 问题：浏览器时钟偏慢或请求耗时跨过预约时刻时，前端校验通过后 Engine 仍接受已过去时刻的启用计划并立即触发递送。
   - 修复：在 `automations.plans.createTaskReminder` 的服务端写入口（持锁后、按权威 `now()`）对**新创建的启用提醒**检查触发时刻必须严格晚于当前权威时刻（否则返回 `INVALID_INPUT` 明确提示请选择未来时刻）；**关键幂等边界**：若相同 `intentId` 对应的计划已经落盘存在，直接按幂等返回已存在原计划（不因已到期误报错）。补齐 `plugins/automations/test/` 单测。

5. **[P2 · 6 · 排序回滚遗留待恢复文件时不在正常列表静默展示混合半批顺序]**
   - 位置参考：`plugins/tasks/src/engine/task-batch.ts:63–92,142–164`、`plugins/tasks/src/engine/service.ts:297–316`、`plugins/tasks/src/engine/task-recovery.ts:73–91`。
   - 问题：多行重排回滚遇外部修改把某条留在 `needs_attention` 后，`publishOrder` 释放旧投影，正常列表读回呈现混合顺序。
   - 修复：当排序操作遗留未结清的 `needs_attention` 恢复记录时，保留操作前的原始顺序映射用于列表展示并带清晰恢复提示，直到待恢复记录解决后才释放，避免向正常列表泄露半批混合顺序。补齐回归单测。

6. **[P2 · 7 · 解除 `tasks.batch.reorder` 1000 项固定上限阻塞合法大分类排序]**
   - 位置参考：`packages/contracts/src/task-mutations.ts:11–13,46`、`plugins/tasks/src/engine/task-batch.ts:189–202`、`plugins/tasks/src/ui/useTaskOrdering.ts:48–54`。
   - 问题：合法分类可含超过 1000 个未完成任务，而 `tasks.batch.reorder` 复用 1000 项数组上限同时又要求完整读集，导致大分类手工排序必被 schema 拒绝。
   - 修复：将 `tasks.batch.reorder` 的完整读集上限放宽到可容纳大分类（例如按 `max(10000)` 或改为携带排序锚点 + 邻接读集校验，确保既不破坏原子性与完整读集安全，也不因 1000 项限制阻断合法大分类排序；同步前后端契约与测试，覆盖 >1000 项的契约校验通过用例）。

## 验证与交付要求

- **定向单测（共享锁串行逐文件）**：
  `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件>`
  跑通 `plugins/tasks/test/service.test.ts`、`plugins/tasks/test/persistence-http.test.ts`、`plugins/tasks/test/tasks-module.test.tsx`、`plugins/tasks/test/task-reminder-plans.test.tsx`、`plugins/automations/test/task-scan-occurrences.test.ts` 及任何改动关联测试文件。
- **单包 typecheck 与静态检查（共享锁串行）**：`packages/contracts` typecheck，`plugins/tasks` & `plugins/automations` 对比基线 0 新增诊断；改动文件 `oxfmt --check`、`oxlint -c oxlint.json`、`git diff --check`。
- **不要运行**：全仓单测、Playwright E2E、全仓 typecheck/lint、`pnpm build`、`pnpm knip` 或打包。
- **提交与报告**：在 `feat/wave-tasks` 提交，完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26p/report02.md`。
