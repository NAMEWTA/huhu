# nx01　Tasks 二态完成与状态隔离

| 任务身份 | 核对结果 |
| --- | --- |
| 执行状态 | `done` |
| 共享根 | `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program` |
| 派发地址 | `t25v`（`codex-nx-core`） |
| 派发单 | `t25v/task01.md` |
| 工作目录 | `/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks` |
| 分支 | `feat/wave-tasks` |
| 最终提交 | `a8d27eaddb7dfff28c4de917f8cd824748ff913f` |
| 工作树 | 干净 |

## 改动摘要

- `packages/contracts/src/kinds/task.ts` 和 `dto/task.ts` 将任务切到 schema 3。未完成为 `open` 且完成时间为 null，已完成为 `completed` 且写入完成时间。schema 1、2 和不一致的 schema 3 文件进入 Vault 文件问题路径。旧文件的字节保持原样。状态事件统一使用 `from` 和 `to`，`packages/kernel/src/event-log.ts` 同步生成完成与重开文案。
- `plugins/tasks/src/engine/service.ts` 串行处理同一任务的读取、校验与写入。重复提交同一目标返回当前值，保留已有完成时间和当前文档版本。目标不同时校验版本，真实流转发布一次事件。重开清空完成时间，已有活动或待核实派发时沿用原运行，占用解除后重开会递增 Agent 任务的输入修订。
- `plugins/tasks/src/engine/dispatch.ts`、`dispatch-store.ts`、`receipt-inbox.ts` 和 `index.ts` 从既有派发记录与绑定回执批量读取摘要。受理只补记原 runId 的派发评论。工作台通过 `tasks.dispatch.summaries` 读取，引擎内通过 `taskQuery.summaries` 复用。摘要按 `taskId + inputRevision + inputHash` 返回 `unsubmitted`、`queued`、`sending`、`unknown`、`dispatched` 或 `not_delivered`，同时返回 `occupied` 与 `occupiedByOtherInput`。该能力限工作台调用方使用。
- `plugins/automations/src/engine/service.ts`、`scan.ts` 和 `task-scan-occurrences.ts` 共用摘要判定候选。窗口内的未完成 Agent 任务须满足当前输入未提交且无占用，受理时重新核验。任务观察的完成条件读取二态待办，执行阈值读取运行、等待输入、返回或失败事实。任务提醒继续由统一计划持有，任务字段、旧导入分支和旧表单样式已删除。
- `plugins/tasks/src/ui/` 将行首和详情切到完成圆圈，共用 5 秒撤销。预览只更新圆圈和行样式，分组及派发面板读取已持久化状态。现有看板采用两列。首页小组件、Engine 摘要、CLI、Agent Guide、示例、版本历史守卫和相关夹具同步切换。
- 逐项核查了全仓 `not_started` 与 `in_progress`。剩余运行代码匹配属于 HomeCLI 会话观察、ACP 执行线程、派发重入原因及 Codex 协议夹具。旧任务状态仅出现在拒绝旧格式的测试和历史开发材料。新增及扩充的场景集中在指定的 task journey spec，其余现有 E2E 调用点与断言随二态和圆圈切换。

## 已运行的定向验证

22 个独立测试文件全部通过，653 个用例通过，4 个用例跳过。每次持有共享验证锁运行一个文件。Engine 文件的 4 个真实 Herdr Core 条件用例由测试自身跳过。原始输出保存在 [nx01 验证目录](/home/wta/projects/huhu/temp/dev/2026-12-02-tasks-nexttodo/nx01)。

| 命令 | 最终结果 |
| --- | --- |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/service.test.ts` | 17 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/persistence-http.test.ts` | 56 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/task-completion.test.tsx` | 2 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/task-status-changes.test.tsx` | 5 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/tasks-module-time-zone.test.tsx` | 3 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/dispatch-panel.test.tsx` | 3 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/shared.test.ts` | 10 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/tasks/test/ui-shared.test.ts` | 9 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/automations/test/scan.test.ts` | 7 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/automations/test/service.test.ts` | 49 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/automations/test/task-scan-occurrences.test.ts` | 43 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/contracts/test/sample.test.ts` | 8 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/contracts/test/automation-plan.test.ts` | 3 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/vault/test/repository.test.ts` | 21 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/vault/test/frontmatter.test.ts` | 11 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/vault/test/vault-index.test.ts` | 22 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/kernel/test/event-log.test.ts` | 2 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/versioning/test/history.test.ts` | 13 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/notes/test/service.test.ts` | 48 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run apps/cli/test/cli.test.ts` | 17 通过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run apps/engine/test/engine.test.ts` | 49 通过，4 跳过 |
| `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run packages/editor/test/golden-roundtrip.test.ts` | 255 通过 |

两项单包类型检查均退出 0。

- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter @huhu/plugin-tasks typecheck`
- `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm --filter @huhu/plugin-automations typecheck`

首次类型检查发现工作树缺少 Cordis 和 Cosmokit 的声明产物，TypeScript 回退到 vendor 源码，并检出测试用 Promise API 超过包的 ES2023 类型库。测试已改用现有的 Promise 夹具写法。核对 vendor 源码与主检出一致后，临时复用主检出已有的类型声明完成重跑，临时链接已回收。提交前 `git diff --cached --check` 通过。

## 未运行的验证

- Lead 的 E2E 入口为 `tests/e2e/workflows/task-journey.spec.ts`，用例「完成与重开独立于 Agent 回执」。该用例使用 Linux 上已获准的固定 `HUHU_CODEX_DISPATCH_BIN`，覆盖活动中重开保持原运行、迟到失败回执保留完成时间，以及空闲重开生成新意图。
- 实际 Electron 和 Web 走查、Playwright E2E、真实运行的 live 测试、全量单测、全仓类型检查、lint、knip、构建、打包和视觉截图由 Lead 整体验收安排。

## 后续票的契约

- `nx02` 接续 schema 3 移除 `project` 并引入 `folderId` 和分类顺序。完成状态、带版本的写入和快照输入身份可继续复用。
- `nx03` 在 `tasks.setStatus` 的版本校验后、持久化前接入等待项的确认。对已达到目标的重交保持幂等，只有实际完成或重开才产生事件。
- 任务文件、派发摘要和执行绑定分别以自身的字段为准。重试沿用实际发送的原冻结输入，新的任务输入可因旧执行仍活动或待核实而占用。普通扫描仅冻结当前输入为 `unsubmitted` 且整项任务无占用的候选。
- 列表和首页可沿同一批量接口接入后续视图。当前工作树供下一票接续，正式业务验收报告交 Lead 填写。


---
## Lead 阶段核验（2026-12-02 13:38）
- 清单决定：`task01.md` 阶段实施验收通过（`a8d27ead`，22 个单测文件 653 通过、单包 typecheck 全绿），待阶段一整合候选实机跑通 E2E 与截图验收后再回填 `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/01-binary-completion.md`。
- 后续安排：继续在同一终端 `t25v` 派发 `task02.md`（`nx02` 多级分类树与移除 `project`）。
