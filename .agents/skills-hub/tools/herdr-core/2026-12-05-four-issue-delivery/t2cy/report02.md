# #24 / 01 与 #21 / 01 主体契约联验回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cy`
- task — `task02.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/task02.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cy/report02.md`
- 业务验收报告 — [01-contracts-policy-engine.md](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/evidences/01-contracts-policy-engine.md)，由 Lead 维护
- 执行结果 — `done`，待 Lead 验收

## 成果与运行指针

主检出 `/home/wta/projects/huhu`，最终联验 HEAD `ac85bc5e`。与 [首次回执](report01.md) 的改动一起交由 Lead 提交。

- `packages/contracts/src/automation-plan-model.ts` — 计划和发生接受由 `[vaultInstance, ...stablePrincipal(caller, subject)]` 产生的三元组。普通 caller 复用共享常量，插件 caller 复用清单 ID 校验。保留内部 `scheduler`。认证 subject 和物理 Vault 实例由宿主构造，DTO 移除原来用于普通 ID 的 256 字符限制。复用真实 `mcpSessionSubject` 验证更长的 HTTP MCP 复合归属可无损往返。
- `plugins/automations/src/engine/policy.ts` — 读现有计划和预览草稿都从已认证的 `plugin:<id>` 取插件 ID，并继续校验委托插件约束。用例覆盖 `plugin:tasks` 的 `task-dispatch` 主体可读和预览自身来源，以及 `plugin:mail` 使用 `tasks` 作为 subject 仍无法跨来源读或预览。内部 scheduler 可保存和读取，用户写入口继续拒绝其立即运行。
- `packages/contracts/test/automation-plan.test.ts`、`plugins/automations/test/plan-policy.test.ts` — 联验引用 #21 已有的八组主体样本，覆盖 Web Key 重登及桌面、CLI、MCP、HTTP、插件，另覆盖长 MCP 归属和两个方向的插件策略。

从仓根经指定串行入口运行，每次单文件。修复前契约用例复现拒收 `plugin:tasks`，以及物理 Vault 实例与 MCP subject 超出 256 字符。修 DTO 后、修策略前，策略用例复现 Mail 插件跨来源读取。原件分别为 [契约失败日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_contracts_test_automation-plan.test.ts.1796474412274788053.log) 和 [策略失败日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_plan-policy.test.ts.1796474451414318038.log)。

| 命令 | 结果及原件 |
| --- | --- |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/contracts/test/automation-plan.test.ts` | 16 通过，退出码 0。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_contracts_test_automation-plan.test.ts.1796474490917367620.log) |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one plugins/automations/test/plan-policy.test.ts` | 17 通过，退出码 0。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_plan-policy.test.ts.1796474492279109287.log) |
| `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one packages/contracts/test/public-host.test.ts` | 67 通过，退出码 0。[日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_contracts_test_public-host.test.ts.1796474493683702640.log) |

## 阻碍与接续

无阻碍。04 接线可使用 `PlanPrincipalSchema.parse([vaultInstance, ...stablePrincipal(caller, subject)])` 后交给 Plan、Occurrence、意图及策略。实际 Dispatcher 认证、存储、重传与跨连接隔离由后续票联验。本轮未运行类型检查、Lint、全量套件、构建、打包、E2E 或视觉验收。

## Lead 验收

主体联验已核对。Lead 在类型检查中将可选日历字段的 undefined 从 JSON 投影排除，Automations 类型检查和字段策略 17 项复跑通过。代码提交 `8bfa7eef0ac67682e8931f26eaa317787086f4cc`。[验收证据](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/evidences/01-contracts-policy-engine.md)
