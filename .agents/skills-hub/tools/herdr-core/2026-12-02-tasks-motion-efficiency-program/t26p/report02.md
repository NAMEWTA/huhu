# Task 02 · Tasks 组织操作与月历提醒末轮修复

- 状态 `done`。本轮复审的 3 项 P1 和 4 项 P2 均已修复并补齐定向回归。
- 分支 `feat/wave-tasks`，基线 `f452a220cdcc6364dea162e0f3b2489b9f874fa3`，交付提交 `bb7404e58b6ff2cc1db03c0109737d3bf4158f93`。工作树干净。
- [派发单](task02.md) · [独立复审](../t26n/report02.md) · [上一批回执](report01.md)

## 逐项修复

| 审查项 | 实现及证据 |
| --- | --- |
| P1 · 1 · 权威读取 | 移除覆盖 Vault 依赖快照的排序缓存。列表和分类计数单独投影未结算操作的原位置，`TasksService.read` 及其派发和 MCP 授权调用方读取当前仓储与依赖。HTTP 回归把重排序停在首步落盘后、事务提交前，验证外部重开前置会阻断最终发送，以及撤销另一任务的 MCP 授权会立即使原凭据失效。 |
| P1 · 2 · 批量提前完成 | `confirmedEarlyTasks` 绑定任务 ID 和已披露的等待原因。引擎按原因集合核对整批，变化时返回完整待确认清单，所有任务保持原状态。Engine 与界面回归覆盖原任务文件版本未变、其等待原因已新增，重新披露后须再次确认。 |
| P1 · 3 · 提醒意图归属 | 以 Engine 实例和任务 ID 保存未结算提醒写入。关详情、切任务或重挂时可接续原意图。原请求仍在途时，重挂入口保持禁用。测试核对请求参数和意图键、单个计划以及任务隔离。 |
| P2 · 4 · Engine 时间校验 | 新建启用提醒在配置锁内及 Vault 发布前，按 Engine 时钟校验计划时刻严格晚于当前时刻。匹配的已落盘意图先返回原计划。测试覆盖过去、等于当前、提交期间到期和到期后重放。 |
| P2 · 5 · 到期未创建可结束核对 | 到期后的核对在提醒创建所用的锁内查询原计划。Engine 仍未到期时保留原意图，确认已到期且缺失时释放意图，向用户说明原提醒未创建并恢复日期输入。测试覆盖已落盘、浏览器先到期及引擎确认缺失后按新日期保存。 |
| P2 · 6 · 排序恢复期间的展示 | 列表复用 Vault 操作日志核对过身份和版本的原文件，只恢复分类和顺序字段。即使重建 Tasks 服务，`needs_attention` 仍保留原位置及恢复提示，并显示任务的最新外部编辑。无法核对原位置时列表返回明确恢复错误。回归覆盖半批回滚、待恢复展示和回滚完成后解除。 |
| P2 · 7 · 大分类排序 | 手工重排的完整读集上限调整为 10,000 项，沿用原有的成员、版本及唯一性校验。契约测试接受 1,001 项完整输入并拒绝重复项。 |

## 已运行的验证

全部定向单测在共享 `verify.lock` 下逐文件串行运行，8 个文件共 303 项通过。

| 文件 | 通过 |
| --- | ---: |
| `plugins/tasks/test/service.test.ts` | 60 |
| `plugins/tasks/test/persistence-http.test.ts` | 71 |
| `plugins/tasks/test/tasks-module.test.tsx` | 42 |
| `plugins/tasks/test/task-reminder-plans.test.tsx` | 12 |
| `plugins/tasks/test/task-rows.test.tsx` | 9 |
| `plugins/tasks/test/task-folder-views.test.tsx` | 9 |
| `packages/vault/test/operations.test.ts` | 46 |
| `plugins/automations/test/task-scan-occurrences.test.ts` | 54 |

- `@huhu/contracts` 单包 typecheck 通过。Tasks 与 Automations 单包各有 105 条既有 `vendor/cordis` 和 `vendor/cosmokit` 诊断，修改前后日志逐字一致，新增 0 条。日志位于 `/home/wta/projects/huhu/temp/dev/t26p-task02-*.log`。
- 19 个改动文件通过 `oxfmt --check`、`oxlint -c oxlint.json` 与 `git diff --check`。
- `acceptance.spec.ts` 的 AU03 使用未来时刻创建提醒，继续验证到期递送，语法检查通过。 [AU03](/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks/tests/e2e/workflows/acceptance.spec.ts:1823)

## 未运行的验证

Playwright E2E、全仓单测、全仓 typecheck 和 lint、构建、打包、`pnpm knip` 以及视觉验收按派发要求保留给整合验证。没有启动额外 Agent、开发服务器或 worktree。

## Lead 验收

- 2026-12-02 19:09 Lead 核对：`bb7404e5` 已落在 `feat/wave-tasks`，最后 7 项审查缺陷全部闭合、8 份单测 303/303 通过、0 新增类型错误与静态检查全绿。立即回收 `t26p`，将 `feat/wave-tasks` 合入 `main` 并回收最后一座额外工作树，正式进入 Stage 1 整合清理与全量 Linux 验收！
