# #24 / 02 作用域服务、动作登记与清单回执

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cx`
- task — `task05.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/task05.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report05.md`
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-24-automations-refactor/evidences/02-registry-builtin-plan-store.md`，由 Lead 写入
- 执行结果 — `done`，本次独立于 D10 的分项完成。02 尚有装配和存储交付。

## 成果与运行指针

工作目录为 `/home/wta/projects/huhu`。从 `ac03205859915256c9b113531820c154cf67fc59` 开始，最终复核时 HEAD 为 `dc37cbeef466f4cc698bc8cca5364c85d6434283`。下列文件待 Lead 保存提交。 [原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-24-automations-refactor/tasks/02-registry-builtin-plan-store.md)

- Kernel 使用 Cordis 的 `provide`、`inject` 和 effect 实现 `provideScoped/useService`。提供者只能发布自己插件前缀下的服务。绑定包含双方实际插件 ID、来源、Vault、fiber 代次、实时授权和取消信号。任一方停止时撤销绑定并清理已登记资源，迟到的 setup 清理函数返回后执行一次。真实授权由 Kernel 管理入口供给，`PluginEntry.grantedPermissions()` 为后续外部装配入口，缺少授权来源时外部权限集合为空。 [context.ts](../../../../../../packages/kernel/src/context.ts) · [plugin-manager.ts](../../../../../../packages/kernel/src/plugin-manager.ts) · [scoped-services.test.ts](../../../../../../packages/kernel/test/scoped-services.test.ts)
- `ActionRegistry.provide(api)` 向真实作用域暴露 `automations.host`。复用 01 的动作和内置定义校验，按 Vault 及绑定核验动作、定义和对象选择器，领域对象校验由已登记回调回答。注销动作时撤销处理器及其内置定义，在途调用接收合并后的作用域取消信号。快照仅由后续 PlanService 持久化。外部授权 `automations.register` 只允许登记动作，本身无业务能力。 [action-registry.ts](../../../../../../plugins/automations/src/engine/action-registry.ts) · [Engine 导出](../../../../../../plugins/automations/src/engine/index.ts) · [权限表](../../../../../../packages/kernel/src/permissions.ts) · [action-registry.test.ts](../../../../../../plugins/automations/test/action-registry.test.ts)
- 清单的 `contributes.automationActions` 使用严格对象。每项的 `definition` 通过动作领域模块解析，执行、预检和核对字段解析到本包的唯一命令，预检与核对要求只读。既有外部安装检查继续编译命令输入输出。此引用从动作定义子模块导入，避开 PlanPrincipal 对插件清单 ID schema 的依赖。 [plugin-manifest.ts](../../../../../../packages/contracts/src/plugin-manifest.ts) · [automation-action-manifest.test.ts](../../../../../../packages/kernel/test/automation-action-manifest.test.ts)
- 同一扩展 `automation-fixture@1.0.0` 供 03 和 09 接续。按现有安装信任算法计算的包指纹为 `1.0.0:92bff81032d322ccc08984e4ea8e33abbe9c3b41c2b7601e662ae667832f2324`。执行通过授权的 `notes.create` 将测试回执写为按 `operationRef` 定位的 Vault 笔记，核对读同一笔记，包外辅助独立检查是否受理及受理次数。两个只读命令含 `probeWrite` 测试入口，供后续真实 Dispatcher 阶段门控验收。当前文件经实际 `ExternalPlugins.inspect` 及命令 schema 校验，用例通过受控调用上下文运行同一入口模块。 [扩展清单](../../../../../../tests/fixtures/automation-action/extension/huhu-plugin.json) · [扩展入口](../../../../../../tests/fixtures/automation-action/extension/main.mjs) · [包外回执](../../../../../../tests/fixtures/automation-action/receipts.ts)
- 已按 Lead 的类型检查反馈将生命周期判断改为运行时 `fiber.uid` 和 Cordis 严格服务查询，测试改用现有 `new Promise`，包外夹具通过仓内路径引用 `VaultFiles`。组合取消信号按 Modern Web Guidance JavaScript 指南实现。

每条命令使用 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 单独运行。五次 Exit 0，共 56 项通过。

| 测试文件 | 用例 | 日志 |
| --- | ---: | --- |
| `packages/kernel/test/scoped-services.test.ts` | 5 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_scoped-services.test.ts.1796475947854175309.log) |
| `plugins/automations/test/action-registry.test.ts` | 2 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_action-registry.test.ts.1796475950159936952.log) |
| `packages/kernel/test/automation-action-manifest.test.ts` | 10 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_automation-action-manifest.test.ts.1796475952353526144.log) |
| `packages/kernel/test/plugin-manager.test.ts` | 14 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_plugin-manager.test.ts.1796475955944795142.log) |
| `packages/contracts/test/plugin-defaults.test.ts` | 25 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_contracts_test_plugin-defaults.test.ts.1796475958249291671.log) |

## 阻碍与接续

本分项无阻碍。D10 确认后接 PlanService、`ensureBuiltin/retireBuiltin`、计划存储与数据包排除。#25 交接后，在 `boot.ts` 及外部装配中实际提供注册表和扩展授权来源，使用绑定来固定动作阶段和包命令修订，并由 Dispatcher 接入调用、子步骤门控、撤权取消及父回执恢复。03 与 09 按上面的同一份扩展和回执观察入口接续。提交 SHA 由 Lead 保存后补入业务验收报告。

### 未运行的验证

未执行真实扩展安装、外部子进程与 Dispatcher 阶段门控、PlanService、持久父回执恢复及发布集成验证。本分项没有新增 E2E spec。未运行类型检查、Lint、构建、全量单测和 E2E。类型复核由 Lead 执行。

## Lead 验收

提交为 `1be283079e0ccffa370c592e56f0314a7cde7d47`。Lead 在提交前运行仓库的 oxfmt，固定扩展最终字节指纹为 `1.0.0:dab550c5a32cce4b3d72e60b8bb8835b538cc7029bbc7efa990a04c15d4f8351`。后续票据请使用此提交的扩展。三个新测试文件已在独立检出复验，Contracts、Kernel 和 Automations 三包类型检查通过。
