# Task 01：修复 t261/report01.md Tasks 后端 7 项审查缺陷（5 P1 + 2 P2）

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t262`（`codex-nx-fix`）
- **派发单**：`task01.md`
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t262/report01.md`
- **代码工作目录**：`/home/wta/projects/huhu`（分支 `main`，基准 `b355660a`）
- **权威审查报告**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report01.md`

## 重要保护提醒
- 主检出中存在用户未提交的 `.agents/dev/context/team/huhu-development*.md` 与未跟踪的 `.agents/system/herdr-core/`，**绝不要修改、还原或 `git add` `.agents/` 下的任何文件**！
- **绝不要修改 `plugins/tasks/src/ui/*`**（`t260` 正在 `wave-tasks` 重构 Tasks UI；第 8 项 `useTaskToday.ts` 由 `t260` 处理，不在本任务范围）。
- 提交时只 `git add` 你自己修改的具体源码和测试文件！

## 目标与要求（逐条修复 `t261/report01.md` 第 1–7 项并补回归单测）
1. **[P1 #1 · nx07 / T3] 原记录明确未送达（如 `blocked/target_unavailable`、无执行绑定）时的重试必须执行完整首次派发可做与配置校验**：
   - 在 `plugins/tasks/src/engine/dispatch.ts`（`retry` 受理、领取、`sendingIssue` 及最终回调分支）：当原记录确认从未送达（无绑定、处于 `blocked`/明确未送达态）时，重试本质是该输入的首发，必须复核全部前置完成、无损坏前置、`startAt` 已到、无恢复冻结与当前配置有效，绝不绕过前置或未来 `startAt` 投递；同时保留原有回执证据检查。补回归单测。
2. **[P1 #2 · nx07 / T3] 远端工作区改绑后提交前必须复核 `spaceRevision`/宿主/目录**：
   - 在 `plugins/homecli/src/engine/remote-task-dispatch.ts` 与 `plugins/tasks/src/engine/index.ts`：远端提交前回调不仅检查工作区 ID 存在，还须校验 `spaceRevision`、目标 `machine` 与 `root` 与预留准备时一致；若发生变化，必须拒绝提交、释放精确预留，并记录明确未发送原因（`blocked`）。补回归单测。
3. **[P1 #3 · nx06 / S2/S4/S7] 分类删除必须绑定原预览的逐项任务 ID 与 `expectedVersion`**：
   - 更新 `packages/contracts/src/task-mutations.ts` 的 `tasks.folders.delete` 输入与 `plugins/tasks/src/engine/task-deletion.ts`：接收/绑定预览时的 `tasks: [{ id, expectedVersion }]`（以及 `expectedTreeVersion`/`expectedGraphVersion`）；预览后若某任务正文/评论被编辑（版本变更），该项进入 `conflict` 结果保留原文件与链路；预览后新增进该分类的任务绝不被静默纳入删除，且保留分类树等待重新预览。补回归单测。
4. **[P1 #4 · nx06 / S7/T3] 自定义文件名任务的未完成批量写入不漏掉恢复冻结**：
   - 在 `plugins/tasks/src/engine/task-batch.ts`、`task-recovery.ts`、`task-dependencies.ts`（及按需 `packages/vault/src/operations.ts`）：在批量操作日志/恢复记录中显式记录稳定任务 ID（或反查仓储 frontmatter `huhu.id`），投影恢复冻结范围时以稳定任务 ID 为准；若出现无法解析任务身份的未完成任务操作，保守关闭相关准入，绝不放行。补自定义文件名任务半批进入 `needs_attention` 冻结测试。
5. **[P1 #5 · nx06 / S2/S7 & 规则违反] Web 工作台复制分类严禁绕过 `workspace-write` 桌面授权边界**：
   - 在 `plugins/tasks/src/engine/index.ts` 与 `plugins/tasks/src/engine/task-batch.ts`（分类复制）：当调用方不是本机桌面（如 Web 工作台）且被复制子树内存在 `profile: "workspace-write"` 的 Agent 任务时，绝不静默写出带 `workspace-write` 的新任务（按桌面授权边界校验：非桌面调用拒绝或降级清除执行 profile 并通过 `dispatchBlockers` 清晰说明欠缺，优先复用新任务创建同源的 `assertExecutionProfileAuthorized` / 桌面边界，或清除需重新授权的 `workspace-write` 并标明原因让用户在本机桌面重配——核对 S2「复制 Agent 配置须重新核验授权，配置欠缺时显示原因」确保行为严格对齐规格！）。补 Web 调用复制含 `workspace-write` 任务测试。
6. **[P2 #6 · nx07 / S5] 已结束的 `existing` 会话在扫描预览、发生冻结与首次受理时即提前拦截**：
   - 在 `plugins/automations/src/engine/scan.ts`、`service.ts`、`plugins/tasks/src/engine/index.ts`、`dispatch.ts`、`agent-dispatch-executor.ts`：扫描预览、发生冻结和首次受理共用目标会话可用性校验（区分 `existing` 会话已结束/失效与暂时占用），不再等到执行器 `ready` 才报错。补回归单测。
7. **[P2 #7 · nx06 / S2/S7] 删除前置前预检待清理入边任务的只读/可写性，并对删除后变化保留可核实冲突**：
   - 在 `plugins/tasks/src/engine/task-deletion.ts`：同意调用系统删除前，检查所有需要移除入边的后续任务是否只读（只读则拒绝/标冲突，避免删完前置卡死清边）；在系统删除后的清边阶段捕获 `INVALID_INPUT`/只读异常，记入 `needs_attention` / 冲突详情而不是让调用直接抛错中断。补含只读后续任务的删除预检与冲突回归单测。

## 硬性约束
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 对改动包串行跑单包 typecheck（持锁），对改动文件做 `oxfmt`/`oxlint` 检查。
- **只 `git add` 自己修改的具体文件**并提交一个干净 commit 在 `main` 上；绝不动 `.agents/` 下任何文件，绝不动 `plugins/tasks/src/ui/*`；绝不派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t262/report01.md`，逐条对照上述 1–7 项给出修改位置、回归单测、单包 typecheck 结果及最终 commit SHA。
