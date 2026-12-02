# Task 01 · Tasks 后端审查修复

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端 — `t263`（`codex-nx-fix2`）
- 派发单 — `t263/task01.md`
- 回执 — `t263/report01.md`
- 工作区 — `/home/wta/projects/huhu`，分支 `main`，起始提交 `b355660a`
- 执行结果 — `done`，交回 Lead 验收
- 最终提交 — `2e5576cb45f734c942f6a1bbaeb319a1bce51a18`

## 修复与回归

| 审查项 | 实现位置及行为 | 回归 |
| --- | --- | --- |
| 1 · P1 | `plugins/tasks/src/engine/dispatch.ts` 在重试受理、受理落盘、领取、发送和宿主最终回调复核当前可做性与配置。无绑定且原回执证明未送达时应用首发准入，并保留原快照、执行身份与原回执证据检查。 | `plugins/tasks/test/persistence-http.test.ts` 覆盖前置重开、损坏前置、失效工作区、未来 `startAt`、目标预检返回前发生变化、发送态落盘后外部改文件和执行器提交前撤销。 |
| 2 · P1 | `plugins/homecli/src/engine/remote-task-dispatch.ts` 在预留后、提交前复核工作区版本、机器、Core 与目录。变更时释放对应执行预留并保存明确未送达原因。Tasks 在 `index.ts` 检查冻结目标的版本和机器，`agent-dispatch-executor.ts` 把投递、重查的明确未送达回执投影为 `blocked`。 | `plugins/homecli/test/remote-task-dispatch.test.ts` 在预留写入后将同 ID 工作区改绑到另一台机器和目录，确认提交次数保持不变、预留解除、重新创建适配器后查验和重交返回同一回执。`plugins/tasks/test/agent-dispatch-executor.test.ts` 验证投递及重查结果映射。 |
| 3 · P1 | `packages/contracts/src/task-mutations.ts` 与 `plugins/tasks/src/engine/task-deletion.ts` 要求预览树版本、图版本及逐项任务版本，提交时核对精确成员集合。版本冲突保留文件及其前置链接，成员有增减时要求重新预览，移除分类树前再次确认成员为空。 | `plugins/tasks/test/service.test.ts` 覆盖评论编辑后逐项冲突、无冲突项仍可移除、新增成员和使用新图版本搭配旧任务集。`plugins/tasks/test/persistence-http.test.ts` 验证 HTTP 拒绝缺少预览任务数组。 |
| 4 · P1 | `packages/vault/src/semantic/repository.ts` 和 `packages/vault/src/operations.ts` 保存写入步骤的实体 ID。`plugins/tasks/src/engine/task-recovery.ts` 按稳定任务 ID 投影未完成日志；现有依赖图沿关系传递问题。日志缺少可验证任务身份时冻结整个任务图的派发准入。 | `plugins/tasks/test/service.test.ts` 让自定义文件名的前置在半批中变为完成，回滚进入 `needs_attention`；重启后前置及相关后续关闭准入，独立任务仍可做。移除日志中的任务身份后，独立任务也被冻结。 |
| 5 · P1 | `plugins/tasks/src/engine/index.ts` 与 `task-batch.ts` 复用普通任务的桌面写入配置校验。Web 工作台复制含 `workspace-write` 的子树时整次操作报权限错误，并说明需要本机桌面。 | `plugins/tasks/test/persistence-http.test.ts` 以 `web:fixture` 调用真实 Dispatcher，验证拒绝且分类树无新副本；桌面调用成功。 |
| 6 · P2 | `plugins/automations/src/engine/scan.ts`、`service.ts`、`task-scan-occurrences.ts` 与 Tasks 的 `index.ts`、`dispatch.ts`、`agent-dispatch-executor.ts` 共用已选目标可用性检查。扫描将会话结束、失效与暂时占用区分处理；首次受理拒绝已结束或失效的目标。 | `plugins/automations/test/task-scan-occurrences.test.ts` 覆盖预览、发生冻结、桌面和 CLI 首次受理，以及会话在冻结后、受理前结束。 |
| 7 · P2 | `plugins/tasks/src/engine/task-deletion.ts` 在系统删除前及删除提交处预检需改写的后续任务。删除返回后发生只读或写入冲突时保存 `needs_attention` 和冲突原因，恢复可沿原操作继续清边。 | `plugins/tasks/test/service.test.ts` 覆盖只读后续阻止系统回收、回收期间变只读、重启后仍冻结、恢复写入后只清边一次。 |

分类删除调用方应将 `tasks.folders.deletePreview` 返回的 `treeVersion`、`graphVersion` 映射为 `expectedTreeVersion`、`expectedGraphVersion`，并转交 `tasks.map(({ id, expectedVersion }) => ({ id, expectedVersion }))`。分类删除 UI 的接入归原工作分工。

## 验证

Vitest 每次一个文件，使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <路径>` 串行运行。日志保存在 `temp/dev/t263-task01/`。

| 文件 | 结果 |
| --- | --- |
| `plugins/tasks/test/service.test.ts` | 44 通过。基线试跑中本次仓储改动对应的 4 条回归均触发缺陷。 |
| `plugins/tasks/test/persistence-http.test.ts` | 68 通过。追加损坏前置及失效工作区断言后，相关回归单独复跑通过。 |
| `plugins/tasks/test/agent-dispatch-executor.test.ts` | 4 通过。 |
| `plugins/homecli/test/remote-task-dispatch.test.ts` | 1 通过。 |
| `plugins/automations/test/task-scan-occurrences.test.ts` | 整文件 45 通过、1 失败。新增已有会话回归单独执行通过。 |
| `plugins/automations/test/scan.test.ts` | 7 通过。 |
| `plugins/automations/test/service.test.ts` | 49 通过。 |
| `packages/vault/test/operations.test.ts` | 46 通过。 |
| `packages/vault/test/repository.test.ts` | 21 通过。 |

Automations 整文件中的旧用例「AW6 AU17 同一计划区分源插件停用和只读，外部只发现批准的领域能力」预期 `INVALID_INPUT`，实际返回 `READ_ONLY_VAULT`。已从 `b355660a` 核对相同旧断言及内核返回分支，分别位于 `plugins/automations/test/task-scan-occurrences.test.ts:1727` 和 `packages/kernel/src/dispatcher.ts:243`。本次改动范围以外的失败原样记录。

### 单包 typecheck 与静态检查

以下检查均在共享锁下串行完成。

- `@huhu/contracts`、`@huhu/vault`、`@huhu/plugin-tasks`、`@huhu/plugin-homecli`、`@huhu/plugin-automations` 的 `pnpm --filter <包> run typecheck` 均通过。
- 20 个改动文件的 `oxfmt --check` 与 `oxlint -c oxlint.json` 均通过。
- `git diff --cached --check` 通过，提交范围为 20 个源码和测试文件。

### 未运行

- 全仓验证、Playwright E2E、真实远端 Codex 与桌面系统回收验收。远端与回收回归在测试适配器中验证。
- Lead 实机验收入口为 `tests/e2e/workflows/automation-center.spec.ts` 的「任务解锁至自动派发仅受理一次」和 `tests/e2e/workflows/task-journey.spec.ts` 的「T7.2 AU13 Linux 定时与手动运行共享 Tasks 派遣，待处理可定位受阻子运行」。分类复制和删除恢复由分类操作 UI 接入后验收。

## Lead 验收

- 2026-12-02 16:39 Lead 核对：`2e5576cb` 已落在 `main`，审查项 1–7 对应修复、定向单测、5 包 typecheck 与静态检查完整。派发 `t261` 复审 `b355660a..2e5576cb` 闭环确认；`tasks.folders.delete` 的新契约（`expectedTreeVersion`、`expectedGraphVersion`、`tasks: [{ id, expectedVersion }]`）将在 `nx06-UI` 中一并接入。`AW6 AU17` 既有失败已记录并由 Lead 核查。准备回收 `t263`。
