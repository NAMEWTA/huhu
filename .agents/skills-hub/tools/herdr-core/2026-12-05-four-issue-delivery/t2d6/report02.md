# #25 03 派发回执

- 终端 — t2d6
- 派发 — [task02.md](task02.md)
- 结果 — done，待 Lead 验收和提交
- 业务验收记录由 Lead 更新。[03 验收记录](../../../../dev/archive/changes/implemented/feature_2026-12-05-issue-25-plugin-default-enabled/evidences/03-management-projection-and-dependencies.md)

## 交付

- `plugins.list` 返回共享 `PluginStatus[]`。`plugins.preferences.status` 独立返回偏好状态和修订号。`plugins.setEnabled` 与 `plugins.resetToDefault` 串行核对版本及双向精确依赖集合，原子保存目标选择和获准开启的依赖，再协调实际资源。依赖自动阻塞或恢复保留各自选择。非工作台读者移除 `error/contentDigest`，非工作台管理写入检查授权、清单版本和内置范围。[共享契约](../../../../../../packages/contracts/src/plugin-status.ts) · [管理能力](../../../../../../packages/kernel/src/capabilities/system.ts)
- Dispatcher 按声明检查授权、输入与意图，成功才触发按需激活。并发首调共用一次启动，执行前复核处理函数、调用者及委托链。停用先拒绝新调用，再回收资源。回收失败返回 `outcome: "unknown"`，需完成回收才可重开。真实 HTTP/MCP 及工作台命令可枚举冷声明，停用后旧调用返回 `PLUGIN_DISABLED`。[Dispatcher](../../../../../../packages/kernel/src/dispatcher.ts) · [PluginManager](../../../../../../packages/kernel/src/plugin-manager.ts)
- 桌面/Web 工作台等当前 Vault 的插件列表，重连取消旧请求。导航、设置及命令按活动或等待激活状态筛选。固定卡片等待插件实际运行，首页渲染不唤醒冷插件。已打开的不可用功能提供提示及插件中心入口。用现有开关和对话框衔接依赖确认。[工作台](../../../../../../packages/workbench-app/src/workbench.tsx) · [首页](../../../../../../packages/workbench/src/home/HomeModule.tsx) · [命令面板](../../../../../../packages/workbench/src/command-palette/CommandPalette.tsx)
- 真实 Engine 提醒用例跨到期时间验证，来源停用时原计划显示 `blocked / plugin-disabled`，下一次执行时间为空，通知为零。重复启用后同一 `planId/revision` 完成一次，任务保持打开。[Engine 回归](../../../../../../apps/engine/test/plugin-startup.test.ts)
- 修正 Lead 初轮指出的 Dispatcher `CapabilityContract`、同作用域 `owner` 重名、AppShell `activeModule` 可空，以及 Engine 启动夹具访问未经校验的 JSON。AppShell 的插件占位、贡献与菜单可用性改动属 03，`BrowserLogoutContext` 及退出按钮属 Lead 的 #21 hunk。启动夹具用 `AccessKeyCreateResultSchema` 对应现有令牌入口投影。

## 运行证据

13 个文件逐个通过，282 项通过、4 项保留原跳过标记。统一使用 `runs/unit-one`。综合 Engine、工具访问、目录与默认规则来自同一工作区的较早一轮。收口后复跑启动、管理、Dispatcher、外部命令和共享工作台专项。`git diff --check` 通过。`system-motion` 保留已有 jsdom `<search>` 与 React `act()` 提示。

| 文件 | 结果 | 证据 |
| --- | --- | --- |
| `apps/engine/test/plugin-startup.test.ts` | 5 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_plugin-startup.test.ts.1796514117434938247.log) |
| `packages/kernel/test/dispatcher.test.ts` | 29 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_dispatcher.test.ts.1796513828700258076.log) |
| `packages/kernel/test/plugin-manager.test.ts` | 19 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_plugin-manager.test.ts.1796513825733364678.log) |
| `packages/kernel/test/kernel-exposure.test.ts` | 108 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_kernel_test_kernel-exposure.test.ts.1796513846975377653.log) |
| `apps/engine/test/external-plugins.test.ts` | 22 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_external-plugins.test.ts.1796513831765123831.log) |
| `apps/engine/test/tool-access.test.ts` | 4 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_tool-access.test.ts.1796513602865622234.log) |
| `apps/engine/test/capability-catalog.test.ts` | 4 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_capability-catalog.test.ts.1796513410124654762.log) |
| `apps/engine/test/engine.test.ts` | 49 通过，4 跳过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/apps_engine_test_engine.test.ts.1796513376287072377.log) |
| `plugins/automations/test/default-task-scan.test.ts` | 7 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/plugins_automations_test_default-task-scan.test.ts.1796513364370066361.log) |
| `packages/workbench-app/test/workbench-plugin-filter.test.tsx` | 1 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_workbench-app_test_workbench-plugin-filter.test.tsx.1796514077282971030.log) |
| `packages/workbench/test/command-palette-search.test.tsx` | 12 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_workbench_test_command-palette-search.test.tsx.1796513883947327042.log) |
| `packages/workbench/test/ui-store.test.ts` | 11 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_workbench_test_ui-store.test.ts.1796513859439677568.log) |
| `packages/workbench/test/system-motion.test.tsx` | 11 通过 | [日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/packages_workbench_test_system-motion.test.tsx.1796513896677548605.log) |

按 Lead 指令在共享锁下运行了一次 `pnpm --filter @huhu/plugin-automations typecheck`，退出码 0。其余类型复验由 Lead 接回。[类型日志](../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/t2d6-03-automations-types.log)

## 04、06、07 接续

- **04 外部安装与卸载**。真实 `load()` 遇已登记但损坏的包时调用 `plugins.reportInvalidManifest({ id, title, version, error })`。成功登记会移除同 id 的诊断，卸载损坏包使用 `plugins.removeInvalidManifest(id)`。完成普通安装随默认、`enable: true` 显式覆盖与回滚、卸载去信任和覆盖。复用 `ExternalPlugins.admission(id)`、`contentDigest(id)` 及 `trust(id, expectedDigest)`。管理入口核对工作台传回的 `trustContent`，授信时重新计算，连带开启确认不会授予其他包信任。[外部实现](../../../../../../packages/kernel/src/plugins/external.ts)
- **06 插件中心**。使用 `desiredEnabled` 驱动开关，`defaultEnabled`、`selectionSource`、`runtimeState`、`reasonCode` 和 `missingOrDisabledDeps` 解释结果。`plugins.setEnabled({ id, enabled, expectedVersion?, alsoEnabled?, alsoDisabled?, trustContent? })` 和 `plugins.resetToDefault({ id, expectedVersion?, alsoEnabled?, alsoDisabled?, trustContent? })` 返回平坦 `PluginSelectionResult`，含目标状态及本次两个连带集合。收到 `INVALID_INPUT` 且 `details.reason === "dependency-confirmation"` 时以服务端返回的两个数组确认并重交。重新信任用当前行的 `contentDigest`，过期返回 `VERSION_CONFLICT` 后重读。`plugins.preferences.status()` 提供 `ready/missing/unrecognized` 和 `revision`。清理不明或提交回执不明时重读权威投影。正式详情、确认、恢复默认和发现体验接已确认原型。[管理契约](../../../../../../packages/contracts/src/plugin-status.ts)
- **07 联验**。沿用 `tests/e2e/shell.spec.ts` 的「插件中心：停用知识库后 rail 项消失，依赖提示；重启后保持；再启用恢复」和 `tests/e2e/workflows/acceptance.spec.ts` 的「首页看板通过可信目录添加 Git 和 SSH 卡片，停用后保留 SSH 实例」「AU03 任务提醒：通知定位原发生及来源任务，并标为已读」，补首屏延迟、重连、切 Vault、已打开页面停用及重新启用。沿用 `tests/e2e/workflows/mcp-aggregation.spec.ts` 的「L11 同一 MCP 目录保留外部工具，账本按授权开放、撤权与停用」，核对旧 MCP 会话、CLI 真进程及关闭后发现。联验再纳入全关工作台恢复和真实外部 Host 计数。

## 未运行验证

Web、CLI 及 Engine 的类型复验、构建、打包、全量套件、Playwright 和视觉验收由 Lead 负责。工作区未由本 worker 提交。
