# Task 01：nx01 — Tasks 二态完成与状态隔离

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25v`（`codex-nx-core`）
- **派发单**：`task01.md`
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report01.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`（分支 `feat/wave-tasks`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/01-binary-completion.md`
- **关联验收报告（只读参考，勿直接编辑，由 Lead 验收后写入）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/01-binary-completion.md`

## 必读权威资料
1. 根项目指令：`AGENTS.md`（未发布不做任何兼容、直接删旧代码、测试与资源规则）
2. 行为规格与基线：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`（重点 S1、S5 状态隔离、S7）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/baseline.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/decisions.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/01-binary-completion.md`

## 目标与要求
实现 **nx01：把一项任务勾完，再重新打开**，将 Tasks 切换到 **schema 3** 二态完成模型（`open` / `completed`），并彻底隔离「任务完成状态」与「Agent 派发/执行状态」：

1. **Schema 3 与二态状态契约**（`packages/contracts/src/kinds/task.ts`、`packages/contracts/src/dto/task.ts`、`packages/contracts/src/events.ts` 等）：
   - `TASK_SCHEMA_VERSION = 3`（不做 schema 1/2 兼容或迁移；旧 schema 文件原字节保留，解析报错进入既有文件问题路径）。
   - `TaskStatusSchema = z.enum(["open", "completed"])`；移除 `not_started`、`in_progress`。
   - `status` 与 `completedAt` 强一致校验：`completed` 必须有非空 `completedAt`，`open` 必须为 `null`；非法组合在文件解析层报文件问题。
   - 清理旧任务内提醒字段（`reminders`）及其旧迁移/导入分支（统一提醒由 Automations 持有，见 S6/S7；确保 `plugins/automations/src/engine/task-reminder-plans.ts` 及所有调用方一并清理旧字段引用，不做兼容）。
   - 注意：`project` 字段的移除和多级分类 `folderId` 由紧随其后的 `nx02` 完成，本票先不动 `project` 字段语义（或保持干净不破坏 `nx02` 边界）。
   - 同步更新 `packages/contracts/src/events.ts` 的 `task.statusChanged` 载荷类型为二态，以及 `packages/kernel/src/event-log.ts` 文案。

2. **TasksService 状态写入与幂等/并发保护**（`plugins/tasks/src/engine/service.ts` 等）：
   - 重复提交同一目标状态（例如对已 `completed` 的任务再次标 `completed`）返回当前值，**不**写重复 `task.statusChanged` 事件，**不**刷新首次成功的 `completedAt`。
   - 仅真正发生状态转换时写一次 `task.statusChanged`，带真实 `from`/`to` 值。
   - 保留 `expectedVersion` 校验与只读 Vault 保护；版本过期且目标状态不同时拒绝（`VERSION_CONFLICT`）。
   - 重开（`completed` → `open`）清除 `completedAt`。
   - 重开 Agent 任务时：
     - 若存在活动运行或未知送达（`pending`/`claimed`/`sending`/`running`/`unknown` 等），任务保持 `open` 且**保留原绑定**、不强行破坏或新开意图；
     - 若确已结束或确定无活动，沿用 Huhu 重开新意图规则（允许按规则递增 `inputRevision`）。
   - `setStatus` 接口签名预留对等待项显式提前完成确认的扩展空间（如 `force?: boolean` 或待 `nx03` 补充前置校验）。

3. **派发状态隔离与按输入查受理/占用摘要**（`plugins/tasks/src/engine/dispatch.ts`、`dispatch-store.ts`、`service.ts`、`plugins/automations/src/engine/scan.ts`、`task-scan-occurrences.ts`、`index.ts` 等）：
   - 彻底移除执行器受理后把任务状态写为 `in_progress` 的路径（例如 `recordDispatchAccepted` 不再变更 `task.status`；Agent 创建、排队、发送、等待问答、返回结果、失败均不自动改变任务完成态）。
   - 提供可信的「按当前输入（`taskId + inputRevision + inputHash`）查询派发/受理/占用摘要」读口（支持批量查询供列表/首页与 Automations 复用），明确区分：`unsubmitted`（未派发）、`queued`/`sending`（pending/claimed/sending）、`unknown`（送达待核实，占用）、`dispatched`（执行器肯定受理或已有绑定/结果，含运行态/已返回/失败）、`not_delivered`（明确未送达/取消/过期），以及旧输入是否仍占用任务。
   - 扫描（`plugins/automations/src/engine/scan.ts`、`task-scan-occurrences.ts`）改为使用 `status === "open"` + Tasks 提供的当前输入未派发/未占用摘要，不再依赖 `not_started`/`in_progress`。
   - 注意：会话/执行的运行中/等待状态词汇仍独立保留，不能误删！

4. **全仓三态消费面一次切换**：
   - 搜索全仓所有 `not_started`、`in_progress`（注意区分其他业务如自动化/会话/同步的同名状态，只替换属于 TaskStatus 的位置！），逐一核查并替换为二态：
     - `plugins/tasks/src/engine/*`、`plugins/tasks/src/shared/*`、`plugins/tasks/src/ui/*`（让现有 UI 正常适配二态并可编译运行；完整 NextTodo UI 改造将在 `nx04–06` 进行）
     - `plugins/tasks/src/ui/HomeWidget.tsx`
     - `plugins/automations/src/engine/*`、`plugins/automations/src/ui/*`（任务观察条件和编辑器）
     - `apps/cli/src/main.ts`（CLI `tasks status` 参数与帮助文本）
     - `apps/engine/src/boot.ts`（桌面摘要计数）
     - `packages/kernel/src/event-log.ts`、Agent Guide / 示例 / 夹具 / 单元测试中所有旧三态任务数据与 schema 2 夹具（全部切到 schema 3 与 `open`/`completed`）。

5. **测试与 E2E spec**：
   - 更新并补充定向单元测试，重点覆盖：
     - 重复提交相同完成态幂等（仅一次事件、保留原 `completedAt`）、过期版本拒绝、重开清空 `completedAt`；
     - 活动/未知运行重开保留原绑定，空闲重开规则，Agent 受理/返回/失败不自动完成；
     - 按当前输入查询受理与占用摘要；
     - schema 1/2 文件原字节保留并报告文件问题；
   - 在 `tests/e2e/workflows/task-journey.spec.ts` 中编写/更新对应场景「完成与重开独立于 Agent 回执」（**只写不跑 E2E**，在回执中列出 spec 路径与用例名供 Lead 执行）。

## 硬性约束
- **只写业务代码、单测和上述 E2E spec**，不要修改 `.agents/dev/changes/` 下的业务验收报告。
- **验证命令必须严格串行且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
  不得运行全仓 `typecheck`、`pnpm test`、`pnpm lint`、`pnpm knip`、构建、打包或 Playwright E2E。单包局部类型检查如确需验证，同样必须用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter <单个包> typecheck` 串行且单包运行。
- 完成后在 `feat/wave-tasks` 分支提交一个干净的 commit（仅包含本票改动）。
- 绝不再自行派发子 Agent。

## 交付与回执格式
完成后先在同一目录写临时稿再原子发布到：
`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25v/report01.md`
回执中须包含：
1. 任务身份核对（共享根、地址 `t25v`、`task01.md`、工作目录、分支与最终 commit SHA）
2. 执行状态（`done` 或 `blocked`）
3. 改动摘要（按包/文件列出核心变化，含旧枚举排查结果）
4. 已运行的定向单测清单与实际输出摘要（逐文件命令与通过数）
5. 未运行的验证项清单（显式列出 E2E spec 路径与用例名、全仓检查等交由 Lead）
6. 任何风险、遗留边界或需 `nx02`/`nx03` 注意的契约约定
