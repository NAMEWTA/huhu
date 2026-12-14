# Task 01 · Tasks / Automations 后端 P2 回执

两项修复和回归测试已提交到 `main`，提交为 `850f00721bdbca8be779a6f7a9d4ac6b7e2d977a`。基线为 `804aa80ba51f17e7e903f9d4845d16631dc79acc`。

## 修复与回归

1. **扫描补证。** 预览与发生冻结共用目标预检。每轮锁内重读任务图，锁外批查首次进入候选集的 `existing` 与 `resume` 目标，每个工作区在同批复用一次查询。最多执行三轮目标查询，包含首轮。最终核对后，将仍无证据的候选写为 `target-preflight-incomplete`，并附中文诊断。已取证的候选仍核对任务输入修订、摘要和工作区修订。规则、授权与计划状态在相应提交边界继续复核。
   - 修复前，慢查询期间前置完成的任务 B 被记为 `session-unavailable`。修复后，两个同工作区的新候选在一次补查后均以 `pending` 冻结。补查等待期间，另一项任务和一条规则都能写入。轮数上限用例核对前三个可用候选和第四个未核实候选的不同结果。
2. **普通批量删除。** 每个已提交清边步骤按实体 ID、路径和原任务版本匹配，在同一操作中记录自身写入的新版本。重交旧确认时取得新系统修订的确认，沿原 operation 完成永久删除。不同来源的版本变动在续办时返回冲突。
   - 修复前，A 回收成功、B 回收拒收后，续办 B 返回版本冲突。修复后，`batch` 和 `folder` 均通过重新确认、外部编辑拦截和清边后日志写入中断恢复。

## 验证

| 共享锁下串行验证 | 结果 |
| --- | --- |
| `pnpm exec vitest run plugins/tasks/test/service.test.ts` | 52 通过 |
| `pnpm exec vitest run plugins/automations/test/task-scan-occurrences.test.ts` | 53 通过 |
| `pnpm exec vitest run plugins/automations/test/service.test.ts` | 49 通过 |
| `pnpm exec vitest run plugins/automations/test/scan.test.ts` | 10 通过 |
| `pnpm --dir plugins/tasks typecheck` | 通过 |
| `pnpm --dir plugins/automations typecheck` | 通过 |
| 六个改动文件的 `oxfmt --check` 和 `oxlint -c oxlint.json` | 通过 |
| `git diff --cached --check` | 通过 |

### 未运行的验证

依派发单，本次未运行全仓单测、Playwright E2E、全仓 typecheck/lint、构建、`pnpm knip` 或打包。

## 提交范围

- `plugins/automations/src/engine/scan.ts`
- `plugins/automations/src/engine/service.ts`
- `plugins/automations/src/engine/task-scan-occurrences.ts`
- `plugins/automations/test/task-scan-occurrences.test.ts`
- `plugins/tasks/src/engine/task-deletion.ts`
- `plugins/tasks/test/service.test.ts`

## Lead 验收

- 2026-12-02 17:44 Lead 核对：`850f0072` 已提交至 `main`，4 份单测 164/164 通过、2 包 typecheck 与静态检查全绿；同时已将 `feat/wave-motion-adopt`（`mo09` + 共享原语）无冲突合入 `main`（`b2770389`）、回收 `wave-motion-adopt` 工作树，并将 `main` 同步入 `feat/wave-tasks`（`60b12154`）。回收 `t26h`。
