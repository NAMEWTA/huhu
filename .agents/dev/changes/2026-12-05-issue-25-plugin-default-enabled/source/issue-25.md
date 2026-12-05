# GitHub Issue #25：【插件管理】功能插件按 manifest 声明默认启停，缺省关闭；按 Vault 保留选择并在各入口生效

## 来源与抓取范围

- 平台类型与实例：GitHub Issues（`github.com`）
- 账号、工作区及项目或仓库：`NAMEWTA/huhu`
- 原生报告 ID 与编号：`I_kwDOVmq61M8AAAABla8MeA`（#25）
- 原生引用：https://github.com/NAMEWTA/huhu/issues/25
- 作者与来源更新时间：`NAMEWTA`（Anner）；创建 `2026-12-05T03:46:03Z`，更新 `2026-12-05T03:46:03Z`
- 来源状态与关联对象：状态 `OPEN`；标签：无
- 抓取时间：`2026-12-05T12:10:00+08:00`（经 `gh issue view 25 --repo NAMEWTA/huhu`）
- 完整度：已取得完整标题、正文（7618 字符）、元信息与全部评论（0 条）；正文无内嵌待下载图片附件。
- 所属 Change 与当前契约：`.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/`；现行行为契约见 `../spec.md`，需求简报见 `../brief.md`。

## 原始正文

## 要解决的问题

打开一个新 Vault 或扫描到新功能插件时，用户应能看到有哪些功能可用，并决定启用哪些。**每个功能插件可以在 manifest 声明 `defaultEnabled: true | false`；省略即关闭。** 用户明确选过后，同一 Vault 以用户选择为准。关闭要落实到实际执行，包括后台回调和外部工具调用。

这是现有插件管理功能的一项独立改动。桌面、Web 和 Engine 共用现有插件中心、管理接口及生命周期。宿主内核和管理入口保持可达，所有可选功能关闭也是受支持的工作台状态。#23 的 Personal 和 #24 的 Automations 可以使用这一约定；本项可以单独实施和验收。

## Huhu 现状与具体落点

| 路径 | 当前行为 | 实施落点 |
| --- | --- | --- |
| 清单与内置偏好 | 现有 `activation` 定义何时激活。内置偏好读取用 `enabled !== false`，无记录就开。 | 清单增加布尔字段；偏好读取保留“未设置”；集中计算期望状态。[清单](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/packages/contracts/src/plugin-manifest.ts#L27-L47) · [偏好读取](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/packages/kernel/src/exposure.ts#L123-L134) |
| 外部扩展 | 启动扫描已有只登记清单的路径。安装流程却固定写 `enabled: true`、记录本机信任、立即启动，未成功进入 active 就回滚；重启还有独立的外部启动循环。 | 安装和重启走同一决策。支持成功安装并保持关闭，沿用权限确认、包内容校验、名称归属和故障回滚。[登记与安装](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/packages/kernel/src/plugins/external.ts#L328-L379) · [本机信任](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/packages/kernel/src/plugins/external.ts#L154-L183) · [重启](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/apps/engine/src/boot.ts#L812-L821) |
| 生命周期、依赖与管理写入 | 顶层启动有筛选，但硬依赖递归直接 `enable(dep)`。管理写入目前只在启动成功时记 true，仅对实际停下的列表记 false。 | 覆盖递归、失败状态和重复设值，保留已有串行启停、依赖影响确认及资源清理。[依赖](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/packages/kernel/src/plugin-manager.ts#L82-L105) · [关闭](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/packages/kernel/src/plugin-manager.ts#L135-L166) · [管理接口](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/packages/kernel/src/capabilities/system.ts#L176-L235) |
| 工作台 | 插件详情按 `state === "active"` 画开关。贡献注册表在启用名单尚未到达时允许展示所有插件贡献。 | 开关显示启用意图，旁边显示实际状态和原因；首次加载只展示已知可用贡献与宿主入口。[插件中心](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/packages/workbench/src/plugins/PluginCenterModule.tsx#L351-L379) · [贡献过滤](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/packages/workbench/src/contributions.ts#L151-L170) |

## 可复用的 DeepSeek 实现

参照 DeepSeek 官方开源的 **DeepSeek Harness**。它随程序提供一批可选组合包，用户可以在插件页发现它们，选中后才运行；关闭保留已安装的包。管理器先保存选择，再应用运行态变更；选中后加载失败，页面仍能显示“已选择、未运行”和原因。官方端到端测试核对启用前后的实际加载条目，以及关闭后是否恢复。[随附可选包的设计](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/.agents/notes/implemented/process/2026-09-15-shipped-optional-bundles.zh.md#L9-L15) · [启停实现](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/boot/plugin-manager/src/index.ts#L992-L997) · [设置页](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/client/ui-plugin-manager/README.zh.md#L83-L89) · [端到端测试](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/apps/web/tests/preview-boot.e2e.ts#L729-L749)

Huhu 复用三点：扫描只登记、保存选择与报告运行结果分开、测试实际功能是否启停。DeepSeek 的 `listedByDefault` 只影响展示，主动安装的新组合包默认启用，无 HMR 时部分变更需重启。Huhu 的启用默认值取自本插件的 manifest；停用沿用 Huhu 已有的运行时撤销能力。配置继续存于现有 Vault 插件偏好，不引入 DeepSeek 的 profile 文件格式或 HMR 子系统。[DeepSeek 管理契约](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/boot/plugin-manager/README.zh.md#L35-L46) · [重载语义](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/boot/plugin-manager/README.zh.md#L12-L16)

## 行为契约

```ts
// 插件作者可省略 defaultEnabled。userOverride 仅在当前 Vault 有明确选择时取值。
const desiredEnabled = userOverride ?? manifest.defaultEnabled ?? false
```

| 当前 Vault 的用户选择 | 清单写 true | 清单写 false | 清单未写 |
| --- | --- | --- | --- |
| 跟随插件默认 | 开 | 关 | 关 |
| 用户选开启 | 开 | 开 | 开 |
| 用户选关闭 | 关 | 关 | 关 |

表中“开”表示希望启用。实际运行还要满足已安装、激活时机、硬依赖，以及外部扩展的本机信任、权限和只读限制。仅接受布尔字面值；例如字符串 `"false"` 是清单错误，应给出诊断并阻止激活。内置和外部功能共用规则。现有功能逐个核对，确需开箱即用的逐个在清单写 `true` 并在 PR 说明理由；其余留空或写 `false`。不设“所有内置默认开”的兜底。

1. **发现与启动分两步。** 启动、刷新或测试扫描可以读取清单、列出插件和声明的能力。扫描动作本身不得执行扩展入口、创建 worker、订阅事件或开定时器。启动协调阶段按上述规则处理 `vault-open`。对 `on-demand`，已选择启用仍需等合法的按需触发，处于关闭状态的插件不会被一次搜索、工具枚举或旧的调用引用唤醒。
2. **偏好按 Vault 保存。** 只持久化明确的用户意图。扫描不能把解析出来的默认值批量写为用户选择。手动开关即使与本版清单值相同也要保留；只有“恢复插件默认”才移除覆盖。无覆盖的插件随新版 manifest，已有覆盖的插件跨刷新、重启和升级保持选择。启停和恢复默认均沿用既有调用方权限、版本检查和连带变更确认。管理写入失败时给出失败结果并重新读取权威状态。
3. **安装成功可以处于关闭状态。** 外部扩展安装页展示安装后的预期状态。普通“安装”采用清单默认；只有用户明确选了启用才记为用户覆盖。已安装但关闭的包应完成清单登记和名称归属，不拉起子进程，并保留稍后启用的入口。沿用本机版本和内容哈希信任、权限批准、只读 Vault 规则；复制来的包或被替换的包不能靠声明 `true` 自行取得信任。已明确授权的启用请求如果启动失败，要能查看原因、重试或关闭。安装事务本身失败继续回滚，不伤及原有用户数据。
4. **依赖不得绕过开关。** 自动启动遇到缺失或处于关闭状态的硬依赖时，父插件显示“待依赖”，列出依赖名；不暗中启用依赖。用户手动启用时，复用插件中心已有的依赖展示与确认交互，补充此次需要启用的依赖清单，由用户明确同意一并启用受影响项，逐项通过原有权限与信任检查。可选依赖关闭时，其他可用功能继续运行。手动停用仍列出受影响的依赖者；只有经确认的用户选择写入偏好，自动阻塞不篡改依赖者意图。

## 关掉后，用户应能观察到什么

| 位置 | 必须可验证的结果 |
| --- | --- |
| 桌面与 Web 工作台 | 插件中心仍展示该插件、默认值、选择来源和运行原因，可再次开启。属于它的导航、页面、设置页、命令和 Widget 不再提供活动入口；已打开页面和固定卡片可说明“插件已停用”。首次加载不能闪现已关插件。 |
| Engine、CLI、MCP 和外部调用 | 先拒绝新业务调用，再清理作用域。正常工具发现不提供可执行入口；管理目录仍可显示声明和 `plugin-disabled` 原因。陈旧工具名、已授权令牌、已打开页面的直调都不能继续执行业务。启用插件不自动扩大 CLI/MCP 工具授权。 |
| 进程、监听、定时和派遣 | 取消所有归属该插件的监听、计时器和订阅，关闭扩展 host，停止新的派遣。可取消的在途工作沿用现有生命周期收尾；已被下游接收的邮件或 HomeCLI 工作保留真实回执。资源回收失败要报告；重新开启不能叠加监听或重复派送。 |
| 已保存数据与自动化 | 禁用保留插件数据、设置和已有计划。例如关闭提醒的来源插件后，Automations 可把原计划显示为 `blocked / plugin-disabled`，到点不执行。重新启用后按原计划的可用条件和调度策略处理。插件总开关、单条计划开关、工具暴露是三个独立设置。[现有计划可用性](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/engine/periodic-plans.ts#L94-L106) · [调度检查](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/plugins/automations/src/engine/periodic-plans.ts#L466-L503) |

工作台复用插件详情的一个开关。开关绑定 `desiredEnabled`；详情补充“跟随默认（开/关）/ 用户已选择”、运行状态与原因。举例：用户选择开启但依赖未满足，开关保持开，显示“未运行，依赖 X 已关闭”，用户可以查看依赖或取消启用。Engine 的 `plugins.list` 提供同一份投影，桌面与 Web 不自行推断。

## 旧 Vault 的确定性处理

已有内置插件的显式布尔记录继续有效。无记录的插件第一次用新版本打开时按新清单取值。旧版外部扩展安装代码无条件写入过 `enabled: true`，该字段本身不能证明用户主动开启。建议保留旧记录中的明确关闭，以及有可靠来源的手动开启；历史 true 无法区分来源时，回到清单默认，并在受影响插件旁一次说明“已改为跟随插件默认”，用户可重新开启。升级说明应提前点明这可能暂停原先在运行的旧扩展。迁移幂等，只读打开不改偏好，不删除扩展包、业务数据或授权记录。

## 实施顺序与验收

1. 在 contracts 中定义字段并更新插件作者文档与最小清单示例；在现有 Engine/Kernel 启停路径统一计算期望状态、原因和实际状态。
2. 贯通内置启动、外部安装/重启、依赖递归、手动启停和偏好迁移；区分安装登记与执行绑定，保留名称冲突及回滚校验。
3. 复用工作台插件中心、发现页和贡献过滤；更新依赖业务插件的现有测试前置条件，避免靠“所有插件都开”的隐含假设通过。

- [ ] 单测覆盖上方九格、非法值和清单升级；显式 false 不被 true 默认值覆盖。两个 Vault 设置相反、反复扫描、重启及恢复默认均得到预期结果。
- [ ] 在新 Vault 扫描三个样例（true、false、未声明），三者在插件中心可发现，只有满足启动条件的 true 样例执行一次。全部关闭时可通过管理入口重新开启；反复扫描不产生启动副作用或伪造偏好记录。
- [ ] 默认关闭的外部包能安装成功、保持登记、重启不拉进程；手动开启后可用。覆盖未信任、哈希变化、只读、按需激活、名称冲突、安装失败回滚和后来启用失败。
- [ ] 默认开启的插件依赖一个已关插件时没有后台偷偷启动；明确启用依赖、拒绝连带操作、缺失依赖和可选依赖各有用例。快速开关、并发调用或启用失败后关闭，最终偏好、资源数和 UI 一致。
- [ ] 端到端样例同时贡献命令、页面或 Widget，以及一个可计数的后台回调。开→关→开，核对真实注册、调用计数和资源回收；Desktop/Web 页面刷新与旧 CLI/MCP 调用均不能绕过关闭。以 Task 提醒或 HomeCLI 派遣模拟一次到点触发，关闭期间投递数为零。
- [ ] 在旧 Vault 样本覆盖内置有/无记录、外部明确关闭及来源不明的 true；重复迁移、只读打开、恢复默认都不丢业务数据。现有外部调用方权限、受信校验及工具暴露回归通过。

可扩展现有回归：[桌面插件开关](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/tests/e2e/shell.spec.ts#L1268-L1300) · [桌面与 Web 同步](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/tests/e2e/workflows/web-share.spec.ts#L125-L133) · [CLI 停用拒绝](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/apps/cli/test/cli.test.ts#L387-L399) · [工具授权与停用](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/apps/engine/test/tool-access.test.ts#L315-L330) · [外部扩展安装与回滚](https://github.com/NAMEWTA/huhu/blob/5eee0e9e4352dd875d523624ae3fb6847a9bb021/apps/engine/test/external-plugins.test.ts#L157-L205)。

## 原始讨论

本次读取无评论。

## 抓取与版本说明

- 原始 API JSON 快照保存在同目录 [issue-25.json](issue-25.json)。
- Issue 正文声明的 Huhu 基线提交为 `5eee0e9e4352dd875d523624ae3fb6847a9bb021`；本次建立 Change 时的本地 `main` HEAD 为 `b391f0a6993dc616db1ba985c9532411cac8a6f2`。
- 本快照仅保留原样抓取材料，不包含需求分析、决策或实施结论；分析与契约请见同 Change 的 `brief.md`、`research.md`、`decisions.md`、`design.md`、`spec.md` 与 `plan.md`。
