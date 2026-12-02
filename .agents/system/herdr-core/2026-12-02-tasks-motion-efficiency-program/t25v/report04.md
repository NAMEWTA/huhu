# Task 04　派发准入、分类复制与批量恢复

| 任务身份 | 核对结果 |
| --- | --- |
| 执行状态 | `done` |
| 共享根 | `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program` |
| 派发地址 | `t25v`（`codex-nx-core`） |
| 派发单 | `t25v/task04.md` |
| 回执 | `t25v/report04.md` |
| 工作目录 | `/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks` |
| 分支 | `feat/wave-tasks` |
| 前置提交 | `e0602f56af0f4e495153cc5ef80ab4b2b16ec2c3` |
| 最终提交 | `30d1eedc6699001664d1bd948f14c921ba5e21c2` |
| 工作树 | 干净 |

## 派发准入与 T3

- 自动化预览和真实发生分别在 Vault 图队列内读取同一权威任务投影。真实发生落盘后，受理仍按当前前置、`startAt`、Agent `availableAt`、任务状态、配置、恢复冻结和执行输入复核。桌面 `allowEarly` 只覆盖本次记录对应的 `availableAt`。
- 人工、CLI 和扫描进入同一个任务受理及占用路径。发送态落盘前后重新读取资格，在图锁内开始调用执行器。HomeCLI 本机在进程和版本验证后的实际写入回调再次调用 `taskFinalDispatchAdmission`。远端在持久化输入预留后、提交前作相同检查，拒绝时释放该次精确预留。确认未发送的拒绝记录为 `blocked` 并带原因。
- 待派、领取、发送中和待核实均与已确认派发分开。已领取、待核实或旧输入占用继续复用已验证的 `dispatchId` 和原请求。重交读取同一回执，重启对发送中或待核实只走对账。完成、失败和等待回答的回执继续独立于待办状态。
- `tasks.dispatch.summaries({ inputs: [{ taskId, inputRevision, inputHash }] })` 按输入顺序返回 `{ taskId, inputRevision, inputHash, state, occupied, occupiedByOtherInput, latest? }`。`latest` 在本 Vault 已核验且属于当前输入时包含 `{ dispatchId, runId, acceptedAt, reason, detail? }`。保留工作台读权限和批量索引入口。外部仍通过原派发读取能力按各自授权查询。`TaskDispatchReceipt` 新增可选 `detail`。`TaskDto.recoveryProblem` 给出冻结原因。

## 分类复制、批量写与系统删除

- 分类复制在同一 Vault 图锁和分类锁内运行。未指定 `parentId` 时放在源分类旁，显式 `null` 放根目录。默认重名依次尝试「副本」「副本 2」等，显式已占用名称返回冲突。保留子夹外观、既有手工顺序、任务普通输入和日期。新对象都获新 ID，任务回到 open 和输入修订 1。直接边仅映射副本内两端。Agent 保留普通执行配置并切换为新会话，历史、计划、绑定、凭证和动态 MCP 授权属于原件。复制事务本身没有派发步骤。[NextTodo 固定提交 copy.ts](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/domain/copy.ts)
- 批量状态、移动、串联先核对整个选区与逐项版本，按需要核对图版本，再由 Vault `OperationLog` 发布。提前完成未确认时返回整个等待清单。串联以传入顺序构造全部新边，在叠加后的图上检测环并返回闭合路径，预检失败没有业务写入。移动使用原文档路径并留下原执行输入身份。
- 删除预览给出分类、各任务的版本和跨界边。实际删除逐项交给 `SystemDeletion`，使用同一身份和版本确认永久删除。仅以已确认 `removed` 的集合清理关系。版本冲突、回收站拒绝和待核实项保留原有任务身份与归属，两端都留存的关系保持原样。文件夹在其计划范围内的任务全部移除后再清理元数据。新增任务或树版本变化会保住分类树，等待重新预览。
- 系统调用前先记持久尝试，成功后保存移除结果，再通过操作日志清理跨边。尚无法核实的项和关联任务保持冻结。可安全重试的旧条目要求原身份仍存在。对已不存在的待核实项，显式 `verifiedRemovedIds` 核对原路径和任务 ID 均已消失，结果标为 `verified`。原操作跳过已有成功项。单任务删除沿用现有二次确认输出，未知结果通过删除操作记录恢复。
- 多文件写入如果出现可归属但需核实的部分发布，`TaskDependencies` 从操作日志冻结涉及任务。删除日志中尚未清边的移除结果也维持冻结。已有用户外部编辑由 Vault 回滚规则保留。

## 能力签名

`Selection = { tasks: [{ id, expectedVersion }], expectedGraphVersion? }`。选择数组禁止重复 ID。`Confirmation = { id, confirmation: { token, revision } }`。写入支持传输层的持久 `intentKey`，读写按独立能力授权。

| 能力 | 输入 | 输出 |
| --- | --- | --- |
| `tasks.folders.copy` | `{ folderId, parentId?, name?, expectedTreeVersion? }` | `{ folderId, treeVersion, folderCount, taskCount }` |
| `tasks.folders.deletePreview` | `{ folderId }` | `{ folderIds, tasks: [{ id, expectedVersion, path, title }], crossingEdges: [[beforeId, afterId]], folderCount, taskCount, crossingEdgeCount, treeVersion, graphVersion }` |
| `tasks.folders.delete` | `{ folderId, expectedTreeVersion, expectedGraphVersion?, confirmations?: Confirmation[] }` | `DeletionResult` |
| `tasks.batch.setStatus` | `Selection` 加 `{ status: "open" \| "completed", confirmEarlyCompletion? }` | `{ changedIds, graphVersion }` |
| `tasks.batch.move` | `Selection` 加 `{ folderId: string \| null }` | `{ changedIds, graphVersion }` |
| `tasks.batch.chain` | `Selection`，至少两个任务 | `{ changedIds, graphVersion }` |
| `tasks.batch.delete` | `Selection` 加 `{ confirmations?: Confirmation[] }` | `DeletionResult` |
| `tasks.deletions.list` | `{}` | 当前调用归属的 `DeletionResult[]` |
| `tasks.deletions.resume` | `{ operationId, confirmations?: Confirmation[], verifiedRemovedIds?: string[] }` | `DeletionResult` |
| `tasks.delete` | 既有 `{ id, expectedVersion?, confirmation? }` | 既有 `SystemDeletionResult`，待恢复错误带 `details.deletionId` |

`DeletionResult = { operationId, folderId, foldersRemoved, state, recoveryProblem?, items: [{ id, result }], graphVersion, treeVersion }`。`state` 为 `complete | partial | needs_attention`。每项结果为 `removed`（`trash | deleted | verified`）、`confirm-permanent`（`token`、`revision`）、`conflict`、`uncertain` 或 `pending`，均带路径。后三类带原因。永久删除第二步通过 `tasks.deletions.resume` 提交逐项确认。同一请求的重放读取既有结果，后续步骤使用对应的新传输意图。

复制延续工作台专用分类写入。其他新增写能力声明高风险，默认关闭外部暴露。外部恢复须具备该操作原能力的当前授权，仍按稳定调用身份读取记录。当前票提供后端入口供 nx06 操作界面和 nx09 外部入口接入。

## 已运行验证

11 个定向测试文件全部通过，共 328 个用例通过，另有 4 个真实 Herdr Core 条件用例由 Engine 测试自身跳过。每次执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`。

| 测试文件 | 通过 | 跳过 |
| --- | ---: | ---: |
| `plugins/tasks/test/service.test.ts` | 31 | 0 |
| `plugins/tasks/test/persistence-http.test.ts` | 62 | 0 |
| `plugins/automations/test/task-scan-occurrences.test.ts` | 46 | 0 |
| `plugins/homecli/test/remote-task-dispatch.test.ts` | 1 | 0 |
| `packages/vault/test/operations.test.ts` | 46 | 0 |
| `packages/vault/test/repository.test.ts` | 21 | 0 |
| `packages/vault/test/system-deletion.test.ts` | 3 | 0 |
| `plugins/automations/test/scan.test.ts` | 7 | 0 |
| `plugins/automations/test/service.test.ts` | 49 | 0 |
| `plugins/homecli/test/tool-exposure.test.ts` | 13 | 0 |
| `apps/engine/test/engine.test.ts` | 49 | 4 |

每个包分别执行 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter <包名> typecheck`。

| 单包类型检查 | 结果 |
| --- | --- |
| `@huhu/contracts` | 退出 0 |
| `@huhu/vault` | 退出 0 |
| `@huhu/plugin-tasks` | 退出 0 |
| `@huhu/plugin-automations` | 退出 0 |
| `@huhu/plugin-homecli` | 退出 0 |

首次检查发现扫描输入在异步回调中丢失类型收窄，删除令牌刷新支路需明确递归返回类型，以及本机执行器回执的类型需包含新增原因详情。均已修正并重跑。单包类型检查临时复用主检出已有的 Cordis 和 Cosmokit 声明，核对了 vendor 源一致性，结束后移除了临时链接。提交前格式检查和 `git diff --cached --check` 通过。[验证日志](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-nexttodo/nx07-nx06)

## 未运行的验证

- Lead 的 E2E 入口为 `tests/e2e/workflows/automation-center.spec.ts`，用例「任务解锁至自动派发仅受理一次」。场景用已关闭的夹具会话观察 Engine 受理，覆盖前置未完成时的扫描跳过、完成后的唯一受理，以及同意图重交和下一次扫描。执行器终端边界另有定向测试证据。
- 真实 Electron 与 Web 走查、Playwright、真实 Agent 的 live 测试、全量单测、全仓类型检查、全仓 lint、knip、构建、打包与截图属于 Lead 整体验收。


---
## Lead 阶段核验（2026-12-02 15:13）
- 清单决定：`task04.md` 阶段实施验收通过（`30d1eedc`，11 个单测文件 328 通过、5 个单包 typecheck 退出 0，并已闭合 `t25y/report03.md` P1 #2 首发前重开复核）。
- 后续安排：继续在同一终端 `t25v` 派发 `task05.md`（`nx09` 外部入口与实时刷新 + 修复 `t25y/report03.md` 其余全部 6 项 Tasks 审查问题）。
