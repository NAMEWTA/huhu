# #25 / 02 已关闭的硬依赖不得被递归启动

- 共享根 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery`
- terminal_address — `t2cx`
- task — `task08.md`
- 任务文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/task08.md`
- 回执文件 — `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-05-four-issue-delivery/t2cx/report08.md`
- 业务验收报告 — `.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/evidences/02-preferences-and-startup-reconcile.md`，由 Lead 更新
- 执行结果 — `done`，本次授权的 P04 和 P16 独立判据已落实

## 成果与运行指针

工作目录为 `/home/wta/projects/huhu`。沿用 #25 01 的 `PluginSelection` 和 `desiredEnabled`、02 的真实 Vault 偏好及 #24 已验收作用域。只修改 PluginManager 和对应 Kernel 测试。 [原票](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/tasks/02-preferences-and-startup-reconcile.md)

- 修复前，真实 `PluginPreferences` 已把 base 设为关闭，`enableAll()` 读到关闭，但 `doEnable()` 仍执行了 base 和 child 的 `apply`。此次去掉递归启用，沿用 `enableAll()` 作为启动入口，先按硬依赖排序，再逐项检查启动选择及 `vault-open` 激活条件。 [失败日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_plugin-manager.test.ts.1796477740327520563.log) · [启动入口](../../../../../../packages/kernel/src/plugin-manager.ts#L254)
- `doEnable()` 检查硬依赖是否已登记、已运行、未在停用且当前获准。它可等待同批独立请求已经发起的启用。如果初始化期间失去硬依赖，沿用 Cordis 作用域回滚，父插件不会进入 active。待独立激活的按需插件不会被启动协调唤醒。 [依赖判定与回滚](../../../../../../packages/kernel/src/plugin-manager.ts#L108)
- 真实 Vault 测试用独立清单覆盖 `defaultEnabled` 为 true、false 和省略。两种登记顺序都能扫描发现全部样例，登记和读取阶段无 apply、订阅、定时器及偏好写入。明确关闭或缺失时父插件不运行，诊断包含依赖 ID。明确开启依赖后它先于父插件运行，多次及并发协调均只创建一份资源，偏好文件字节保持原样。相邻的 Kernel 管理入口测试现显式启动其依赖，继续核验原有连带停用确认和持久去重。 [真实偏好回归](../../../../../../packages/kernel/test/plugin-manager.test.ts#L26) · [管理入口前置](../../../../../../packages/kernel/test/kernel-exposure.test.ts#L74)

四个文件分别经 `temp/dev/2026-12-05-program-issues-21-24-25/runs/unit-one <测试文件>` 串行运行。本次最终运行均退出 0，共 140 项通过。

| 测试文件 | 通过 | 日志 |
| --- | ---: | --- |
| `packages/kernel/test/plugin-manager.test.ts` | 19 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_plugin-manager.test.ts.1796478002716870596.log) |
| `packages/kernel/test/kernel-exposure.test.ts` | 101 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_kernel-exposure.test.ts.1796478005321035943.log) |
| `packages/kernel/test/scoped-services.test.ts` | 5 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_scoped-services.test.ts.1796478011831220693.log) |
| `packages/kernel/test/plugin-preferences.test.ts` | 15 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_plugin-preferences.test.ts.1796478014343210700.log) |

## 阻碍与接续

本分项无阻碍。K2 确认及装配交接后，`reconcile` 可复用启动顺序并按来源或 ID 限制启用范围，`status(id)` 可直接调用 `dependencyBlock` 获取 `missing-dependency` 或 `dependency-disabled` 与实际阻塞的 ID。当前旧状态 API 仍使用原有失败状态和错误文本。真实启动入口由 `boot.ts` 先协调内置，再于私有监听就绪后登记并启动外部包。管理入口目前启用单个目标，确认 `alsoEnabled` 后的批量偏好写入和协调由 03 交接，外部安装及信任由 04 交接。 [启动装配](../../../../../../apps/engine/src/boot.ts#L695) · [外部启动](../../../../../../apps/engine/src/boot.ts#L813) · [管理入口](../../../../../../packages/kernel/src/capabilities/system.ts#L221) · [后续接口](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/design.md#pluginmanager-的接口变化)

### 未运行的验证

类型检查、Lint、构建、全量单测、E2E、真实 Engine 启动、十一项内置默认矩阵和外部包安装联验均待相应交接及 Lead 验收。本分项没有新增 E2E spec。

## Lead 验收

已核对依赖选择与生命周期、真实偏好写入前后及 140 项定向结果。提交 `d52828b641798054e45582ef36d0ca54a2544de3`，其余启动和管理接线见原票。
