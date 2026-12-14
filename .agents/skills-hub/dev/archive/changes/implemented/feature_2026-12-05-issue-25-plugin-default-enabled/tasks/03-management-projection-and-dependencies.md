# 03 管理意图、依赖确认与业务调用准入

**规格与父项**　承担 P06、P07、P09–P20 的管理入口，P30–P35 的过滤/执行约束、P36–P38 的来源生命周期与全关管理。用户要求开启失败仍能查看选择，硬依赖不能绕过开关，已关闭的插件也不能从旧调用恢复执行。[NAMEWTA/huhu #25 · 【插件管理】功能插件按 manifest 声明默认启停，缺省关闭；按 Vault 保留选择并在各入口生效](../source/issue-25.md) · [运行投影与依赖](../spec.md#运行投影与依赖) · [关闭后的各入口](../spec.md#关闭后的各入口与-ui)

**共享上下文**　沿用 D03、D04、D06、D07、D09、D11。投影类型、事务顺序、原因优先级和权限边界已经固定。[管理事务](../design.md#管理能力的事务形状) · [原因代码与优先级](../spec.md#原因代码与优先级)

**交付**　从现有管理能力设置、重置或重新读取当前 Vault 的意图。调用者能看到未运行的原因并确认受影响的插件。Dispatcher 拒绝关闭插件的旧调用，只为获授权的真实能力调用按需激活。桌面和 Web 的现有入口在首屏只放出已知可用的贡献。

**直接依赖**　[02 偏好与启动协调](02-preferences-and-startup-reconcile.md) 的 `PluginPreferences.update/selection/status`、可重复调用的 `reconcile`、`status(id)`、依赖守卫和隔离 Vault 夹具。

**边界**　本票负责 `capabilities/system.ts`、`capabilities/health.ts` 的消费映射、Dispatcher、管理能力描述及对应单测。在 `plugin-manager.ts` 负责 `list/activateOnDemand`、连带集合、停止接单与回收确认，在 `boot.ts` 负责 `registerSystemCapabilities` 与 `new Dispatcher` 的选项。在工作台负责 `ContributionRegistry/PluginFilter`、首页卡片 pending、状态刷新和所有列表消费者的字段切换。插件中心文件在本票只做机械改名及使用新管理参数所必需的既有行为衔接，随后整文件交 06。若计数定位到某插件作用域泄漏，修复该资源所属的 `apply/dispose` 段。安装、重新授信的具体写入及安装能力归 04，新增可见交互归 06。

**当前代码指针**　`pluginChanges` 已串行管理操作，但只在启用成功后写偏好。Dispatcher 的 `run/discover`、`CapabilityRegistry.getDescriptor` 可定位声明与活动处理函数。列表消费者包括健康诊断、首页、Shell、财务笔记与 SSH 启动页，CLI 的 `plugins list` 透传管理能力。`plugin.stateChanged` 会驱动工作台重新查询。[管理入口](../../../../../../../../packages/kernel/src/capabilities/system.ts) · [Dispatcher](../../../../../../../../packages/kernel/src/dispatcher.ts) · [声明与绑定](../../../../../../../../packages/kernel/src/capabilities/define.ts) · [健康诊断](../../../../../../../../packages/kernel/src/capabilities/health.ts) · [工作台失效刷新](../../../../../../../../packages/workbench/src/engine-client/query.ts) · [共享桌面壳](../../../../../../../../packages/workbench-app/src/workbench.tsx) · [贡献注册表](../../../../../../../../packages/workbench/src/contributions.ts)

## 实施要点

1. `plugins.list` 输出 `PluginStatus[]`。`plugins.preferences.status` 保持独立能力，`plugins.resetToDefault` 与 `plugins.setEnabled` 共用 `changeSelection(id, next, confirm)` 串行路径。同步所有输出 schema、管理目录描述、消费者和状态通知。只改变意图来源、依赖原因或清理状态时也要使两端重读，不能只依赖 `active` 边沿变化。`contentDigest/error` 只对工作台可见。用符合投影契约的诊断样本核对损坏行保留安装标识。04 接入真实 `load` 的诊断并验证安装目录，无须等到 04 才验证本票的投影。
2. 校验权限、只读、非工作台内置范围和 `expectedVersion`。在同一串行操作里重新计算 `alsoEnabled/alsoDisabled` 精确集合。确认过期返回实际需求，取消保留原状。缺失依赖反馈其 id。停用只写目标 `false`，重置移除目标覆盖，确认一起启用时只把目标与用户同意的依赖一起写入。提交失败不改运行态，提交成功再协调。单独的信任确认按当前摘要交给外部扩展所有者处理。
3. 对已声明但未绑定的合法按需调用，先用原有授权与依赖检查，再合并激活、重取处理函数。关闭中和等待释放时立即阻止新增业务执行，清理监听、子进程、定时器及作用域。未确认回收时返回 `outcome: "unknown"`，再启动前重试。保留已被下游接收工作的回执。关闭 `mcp` 时先关监听，重新开启不扩充授权。
4. 前端机械切换前执行 `zh-modern-web-guidance` 的 `search/retrieve`。`pending` 只放出 `kernel` 和加载占位，当前 Vault 列表到达后允许 `active` 或 `awaiting-activation` 的贡献。换 Vault、重连时阻止旧列表污染首屏。同步 `PluginCenterModule`、`HomeModule`、`ShellBars`、`FinancialNotes`、`SshStartup` 的读取分支。#21 迁移共享入口时要带走 `PluginFilter` 和 `appearance.bindVault`。[Web 真实入口](../../../../../../../../apps/web/src/main.tsx) · [前端指南](../../../../../../../skills/zh-modern-web-guidance/SKILL.md)
5. 对现有 Task 提醒或来源端口验证停用释放、到点无派遣与重新注册。#24 消费 `plugin-disabled` 并负责 `ensureBuiltin`。本票在 #25 基线上独立检查生命周期。[既有计划可用性](https://github.com/NAMEWTA/huhu/blob/c38e8c9443a3d79f3da9ec7da5ef9b243beccef8/plugins/automations/src/engine/periodic-plans.ts)

## 验收

- [ ] P09–P15 工作台切换、恢复、同值重复写、冲突/只读拒绝、激活失败再关闭均给出正确投影。非工作台缺授权、缺/错清单版本、涉及外部插件均不改偏好。获准的内置管理操作成功。
- [ ] P16–P19 在含间接硬依赖、缺失项和可选项的图里，自动协调不写覆盖。`alsoEnabled` 首次漏报、过期、多报、取消及准确确认各有观察。`alsoDisabled` 精确确认后依赖者自动阻塞，再启用依赖后保留原意图并达成可运行状态。
- [ ] P06、P07、P20 同时发起数个真实声明调用，在授权之前入口计数为零，通过后 `apply` 仅一次，快速开关以最后提交为准。未授权、枚举、关闭后旧引用的业务计数均为零。
- [ ] P30–P35 在列表未就绪、已就绪与换 Vault 时核对贡献与固定卡片。慢释放期间旧处理函数、已授权工具及转发都不能新增业务执行。注入回收故障后投影带原因，恢复前不重复注册。
- [ ] P36–P38 从原 Task 提醒读到同一计划和参数，关闭来源后 `blocked / plugin-disabled`。重新启用只恢复一份来源，全关时 `kernel` 管理仍能重新开启一项功能。

## 验证入口

在仓库根按行为选择单个文件运行，如 `pnpm exec vitest run packages/kernel/test/kernel-exposure.test.ts`（管理权限/连带集合）、`pnpm exec vitest run packages/kernel/test/dispatcher.test.ts`（调用准入）、`pnpm exec vitest run packages/kernel/test/plugin-manager.test.ts`（竞态/回收）、`pnpm exec vitest run apps/desktop/test/settings-pages.test.ts`（首屏过滤）或 `pnpm exec vitest run apps/engine/test/tool-access.test.ts`（工具暴露）。逐个执行。实施者把 Playwright 场景及所需入口交 07 汇集，实际桌面/Web、CLI/MCP、截图和全量检查归 Lead。[验证分工](../../../../../../../../AGENTS.md)
