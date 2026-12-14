# #25 02 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery
- terminal_address — t2d6
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2d6/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2d6/report01.md
- 业务验收报告 — [02](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/evidences/02-preferences-and-startup-reconcile.md)，由 Lead 更新
- 执行结果 — done，等 Lead 验收

## 成果

- [Engine 装配](../../../../../../apps/engine/src/boot.ts) 从 Vault 根绑定已交付的 `PluginPreferences`，全部登记后协调内置。私有监听就绪后协调外部，并按拓扑重访依赖这些外部扩展的内置插件。Engine 对 `PluginManager`、`ExternalPlugins` 和准入回调标记显式类型，解除 Lead 发现的循环推断。
- [PluginManager](../../../../../../packages/kernel/src/plugin-manager.ts) 提供 `status(id)`、`list()`、`reconcile({ origin?, ids? })` 和 `activateOnDemand(id)`。协调检查清单、持久选择、硬依赖的实际状态及外部准入。按需启动等待合法调用，同批和重复协调只保留一份运行资源。登记只声明，协调及资源回收不写偏好。
- [外部准入](../../../../../../packages/kernel/src/plugins/external.ts) 检查只读、本机信任与版本/内容哈希，不读取安装记录的旧启停字段。扩展成功登记后再协调；真实的提交前失败释放新占位，已提交安装在激活失败后保留以便重试。[工具开放](../../../../../../packages/kernel/src/exposure.ts) 只持有工具策略，所有生产调用方去掉旧路径参数。[管理接线](../../../../../../packages/kernel/src/capabilities/system.ts) 按现有管理入口先提交 Vault 选择，再协调资源。级联停用时只保存目标选择。
- [Engine 启动回归](../../../../../../apps/engine/test/plugin-startup.test.ts) 使用真实端口和外部 Node Host，覆盖默认开/关/省略、按需冷启动、前后两段、重复客户端、硬依赖关闭与恢复、本机未信任和同版本包替换、两个 Vault 与临时只读目录隔离、偏好写冲突时的字节和资源。沿用 [测试偏好辅助](../../../../../../apps/engine/test/fixtures/plugin-preferences.ts)。
- K2 夹具覆盖 apps/cli/test 的 CLI、批准终端、无界面 Engine、MCP 聚合和 SSH 两旅程，apps/engine/test 的 Agent、能力目录、外包、凭据、任务和分享入口。另改 packages/kernel/test 下插件管理、授权、MCP 与 scoped service 夹具，以及 plugins/automations、homecli、ledger、mail、notes、safe、ssh、tasks、versioning 的受影响业务夹具。合入时 `plugins/automations/src/engine/index.ts` 的 02 改动只含 `ExposureStore(api.vault.files)` 一行；其他计划逻辑由 #24 验收。工作区为 /home/wta/projects/huhu，Lead 固化提交，无 worker Git 索引操作。

## 运行证据

每条均经 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 串行执行。原始日志位于 [批次运行目录](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/)。

| 单文件 | 结果 | 原始记录 |
| --- | --- | --- |
| `apps/engine/test/plugin-startup.test.ts` | 3 passed (3) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_plugin-startup.test.ts.1796512120839478088.log) |
| `packages/kernel/test/plugin-preferences.test.ts` | 15 passed (15) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_plugin-preferences.test.ts.1796511492702787975.log) |
| `packages/kernel/test/plugin-manager.test.ts` | 19 passed (19) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_plugin-manager.test.ts.1796511988446009023.log) |
| `packages/kernel/test/kernel-exposure.test.ts` | 101 passed (101) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_kernel-exposure.test.ts.1796511494764780107.log) |
| `packages/kernel/test/mcp-sources.test.ts` | 25 passed (25) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_mcp-sources.test.ts.1796511502669926725.log) |
| `apps/engine/test/web-share.test.ts` | 2 passed (2) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_web-share.test.ts.1796511617346385866.log) |
| `apps/engine/test/tool-access.test.ts` | 4 passed (4) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_tool-access.test.ts.1796511658691478424.log) |
| `apps/engine/test/endpoint-contract.test.ts` | 4 passed (4) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_endpoint-contract.test.ts.1796511718567793613.log) |
| `apps/engine/test/capability-catalog.test.ts` | 4 passed (4) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_capability-catalog.test.ts.1796511991365027198.log) |
| `apps/engine/test/engine.test.ts` | 49 passed | 4 skipped (53) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_engine.test.ts.1796511944242951388.log) |
| `apps/engine/test/external-plugins.test.ts` | 22 passed (22) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_external-plugins.test.ts.1796512220011097388.log) |
| `apps/engine/test/agent-workspace.test.ts` | 5 passed | 3 skipped (8) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_agent-workspace.test.ts.1796512051443757656.log) |
| `apps/cli/test/cli.test.ts` | 17 passed (17) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_cli_test_cli.test.ts.1796511839299601704.log) |
| `apps/cli/test/mcp-aggregate.test.ts` | 1 passed | 1 skipped (2) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_cli_test_mcp-aggregate.test.ts.1796511777259369726.log) |
| `plugins/tasks/test/persistence-http.test.ts` | 72 passed (72) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_tasks_test_persistence-http.test.ts.1796511882254837078.log) |
| `plugins/automations/test/action-registry.test.ts` | 2 passed (2) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_action-registry.test.ts.1796512234939159057.log) |
| `plugins/automations/test/task-scan-occurrences.test.ts` | 55 passed (55) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_task-scan-occurrences.test.ts.1796512237808174170.log) |
| `plugins/mail/test/tool-exposure.test.ts` | 5 passed (5) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_mail_test_tool-exposure.test.ts.1796512301817996712.log) |
| `plugins/safe/test/external.engine.test.ts` | 3 passed (3) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_safe_test_external.engine.test.ts.1796512321495425978.log) |
| `plugins/ssh/test/host-auth.engine.test.ts` | 11 passed (11) | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_ssh_test_host-auth.engine.test.ts.1796512420484659891.log) |

## 接续

- 03 接 `PluginManager.status(id)` 的 `PluginStatus | undefined`、`list()`、`reconcile({ids})` 与 `activateOnDemand(id)`。管理层计算并核对精确连带集合，提交 `PluginPreferences.update(Map)`，再调用 `reconcile`。按需接口应在 Dispatcher 对声明能力授权之后调用。公开 `plugins.list` DTO、重置、偏好状态、诊断等接口照 03 切换并连带更新客户端和相关断言。
- 04 接 `ExternalPlugins.admission(id)` 的 `read-only / untrusted / hash-mismatch / null` 和名称确认。显式安装启动选项、偏好事务回滚、内容摘要重新授信、损坏清单的保留诊断、卸载移除覆盖仍归 04。跨库复制的启动验证已覆盖；设置普通启用不会隐式授信。
- #24 内置动作/计划装配接在内置协调后、私有回环开始前，外部动作装配接在外部协调后。#21 按设计接公开 Host，复用同一插件投影。
- 07 的初始 Vault 使用 `seedPluginPreferences(vaultPath, { ... })`，只列出本例依赖。旧字节样本集中在 `tests/e2e/shell.spec.ts` 的停止 Notes 断言、`tests/e2e/workflows/acceptance.spec.ts` 的暂停 Automations 夹具、`tests/e2e/ssh/independent-runtime.spec.ts` 的 SSH 独立运行夹具。优先盘点 `workflows/web-share.spec.ts`、`workflows/standalone-web.spec.ts`、`workflows/mcp-aggregation.spec.ts`、`workflows/automation-center.spec.ts`、`agents/*.spec.ts`、`ssh/*.spec.ts` 及实际调用 Ledger、Mail、Safe、Inbox、Versioning 的 workflows。两个 Vault 应分别写自己的前置，自然默认测试保持空白。
- 类型检查、构建、打包、依赖安装、全量测试、Playwright 和视觉验收未由本 worker 运行。表内跳过项为真实环境门禁；未列出的业务夹具只作了静态核对。SSH 定向验证发现部分 Node 测试夹具仍用 #21 之前的 `EngineEndpoint` 平铺令牌，本票更新了涉及的桌面夹具。SSH 浏览器旅程的会话端点与下载能力绑定交 #21/07 联调；未作为本票已通过证据。
- 无本票阻塞。共享检出未创建附加 worktree 或子 Agent。

## Lead 验收

Lead 核对 20 份逐文件日志，共 419 项通过；跳过项保留原标记。修正 Engine 的循环类型推断后，CLI 的传递类型检查通过。工作台管理投影由 03 接续。
