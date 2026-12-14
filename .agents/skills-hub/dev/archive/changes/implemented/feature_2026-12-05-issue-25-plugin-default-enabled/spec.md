# Issue #25 功能插件的默认启停与 Vault 选择

**已签原型**　`9f6ebd0ae2d2`，2026-12-06 用户确认。[原型入口](prototype/index.html) · [签收范围](prototype-review.md#用户确认)

## 问题与目标体验

用户打开一个 Vault，应能先看到有哪些功能可用，再决定运行哪些。插件作者可以声明默认值，用户可以在某个 Vault 里覆盖它。关闭插件后，用户从已打开的页面、CLI 或 MCP 发来的调用和后台的下一次派遣都应受同一个开关约束。即使关闭全部可选功能，用户仍能回到插件中心重新开启一个插件。

本规格以 Issue 的原文和六条验收为来源，以 D01–D11 为取舍依据。本地观察基线为 `main@b391f0a6`，原 Issue 的源码链接指向 `5eee0e9e`。表中和清单中的预期结果供实施后验收。[原始 Issue 与讨论](source/issue-25.md) · [决策记录](decisions.md) · [结构设计](design.md) · [仓库约定](../../../../../../../AGENTS.md)

## 清单与发现

`desiredEnabled = userOverride ?? manifest.defaultEnabled ?? false`。`userOverride` 是当前 Vault 中显式覆盖的布尔值。三个取值列描述有效清单，表格每格均为期望值，实际运行还取决于激活时机、依赖和准入检查。内置与外部插件使用同一公式。[D02、D03](decisions.md)

| 当前 Vault | 清单 `true` | 清单 `false` | 清单省略 | `selectionSource` |
| --- | --- | --- | --- | --- |
| 跟随默认 | 开 | 关 | 关 | `default` |
| 明确开启 | 开 | 开 | 开 | `user` |
| 明确关闭 | 关 | 关 | 关 | `user` |

清单只接受布尔字面值。安装或扫描遇到非法值，报告插件标识（可得时）、字段和错误原因，阻止执行。扫描已安装但清单已损坏的扩展时，以可信的安装记录标识保留管理诊断和原名称归属。发现、搜索、展示声明和执行入口代码是不同的操作。扫描可以登记合法声明，不能执行入口、绑定业务处理函数、创建子进程、订阅或计时器。[D05–D07](decisions.md) · [外部扩展设计](design.md#外部扩展)

K2 的推荐清单逐个显式填写。实现说明或 PR 逐个注明理由。`mcp` 指内核登记的可选插件，宿主 `kernel` 始终可管理 Vault。[D02 矩阵与理由](decisions.md#d02-11-个内置插件的-defaultenabled-矩阵)

| 写入值 | 插件与理由 |
| --- | --- |
| `true` | `tasks` 提供核心待办，`notes` 提供知识库，`automations` 提供任务提醒与内置计划 |
| `false` | `inbox` 为可选捕获，`ledger` 为财务功能，`mail` 需账户，`safe` 需主密码，`homecli` 需本机工作台，`ssh` 需主机凭据，`versioning` 涉及同步写入，`mcp` 涉及外部接入 |

打开 Vault 时先读取偏好、登记内置与外部清单，随后按依赖顺序协调 `vault-open` 的内置插件。#24 在此顺序中登记动作并确保内置计划。外部扩展需要回调 Engine，只能在私有回环服务就绪后用同一协调入口启动。#21 随后装配公开 Host，同一个 Engine 中的第二个工作台连接复用已有实例。反复扫描同一来源、协调和刷新不会追加登记或执行实例。[D11](decisions.md#d11-跨-change-接口边界2421)

对于 `on-demand`，条件满足、期望开启且尚未触发时显示 `inactive / awaiting-activation`。唯一合法触发是调用者通过 Dispatcher 实际调用一个已声明、可获授权的能力。先按描述符检查调用方、工具暴露与相关权限，随后合并同一插件的并发激活，再查找绑定并执行。目录、工具枚举、搜索或渲染不触发。期望关闭时即使带旧工具名或有效令牌也不能唤醒插件。若 `vault-open` 父插件硬依赖一个期望开启但尚未触发的 `on-demand` 插件，父插件等待并显示 `dependency-disabled`（列出该依赖），直至该依赖经合法能力调用激活后再推进；无独立可达触发入口的被依赖插件应声明 `activation: "vault-open"`。[D06](decisions.md#d06-依赖不绕过开关按需激活的语义)

## Vault 偏好与管理写入

`PluginPreferences` 独占 Vault 根下的 `.huhu/plugins.json`。新格式为 `{ "formatVersion": 1, "revision": 3, "overrides": { "notes": { "enabled": false } } }`。未选过的 id 没有覆盖项。手动设为与清单相同的值也保留覆盖。`plugins.resetToDefault` 移除目标覆盖，重新按当前清单及激活规则协调。未设置者随清单升级，有覆盖者跨升级、刷新和重启保留选择。[D03、D04、D09](decisions.md)

- 读取以 Vault 根为准。只读打开且运行用 `stateDir` 回退临时目录时，仍读取原 Vault 的偏好。缺少文件返回 `missing`，存在但不可读、格式不支持或内容损坏时返回 `unrecognized`，均按无覆盖处理。插件中心能说明格式问题与下次手动更改的效果。打开、查询和自动协调不重写文件。
- `plugins.setEnabled` 和 `plugins.resetToDefault` 共用串行写入路径。先检查调用方、清单版本、只读、必要的内容确认和准确的连带集合。CLI、MCP 等非工作台入口需要既有管理授权、目标清单 `expectedVersion`，且操作涉及的插件全是内置。两种写入均遵守既有管理能力的暴露和权限规则。
- 通过 `VaultFiles` 原子提交本次明确选择的全部覆盖，按读到的文件版本做 CAS。清单 `expectedVersion` 与偏好文件的写入版本分别检查。拒绝写入、确认失效、外部修改冲突或落盘失败时返回错误，运行态保持原状，客户端重新读取权威投影。持久化成功后才应用运行态，激活失败保留选择，返回实际结果，允许重试及关闭。只读管理写入返回 `READ_ONLY_VAULT`。
- 扫描、清单升级、依赖自动阻塞或恢复均不写覆盖。停用 `mcp` 时先关监听，再释放作用域。重新启用插件仍需单独打开监听和授予工具权限。

## 运行投影与依赖

`plugins.list` 保持数组形状。每行含 `id/title/description/version/origin`、`activation/dependsOn/optionalDeps/permissions/contributes`，以及 `defaultEnabled`（省略投影为 `false`）、`selectionSource`、`desiredEnabled`、`runtimeState`、可选 `reasonCode` 和 `missingOrDisabledDeps`。`runtimeState` 取 `active | inactive | failed`。旧输出字段 `state` 及其消费者同批替换。原始 `error` 和外部包的 `contentDigest` 仅提供给工作台调用方。`plugins.preferences.status` 单独返回 `{ state: "ready" | "missing" | "unrecognized", revision }`。所有客户端均消费 Engine 的判断。[D07](decisions.md#d07-pluginslist-统一投影与首屏不闪现) · [接口类型](design.md#数据)

### 原因代码与优先级

同一时刻使用以下顺序取首个适用原因。原因取自当前条件与最近执行结果，条件解除后重新计算。处于 `active` 的行省略未运行原因。`missingOrDisabledDeps` 给出实际阻塞的硬依赖 id，无阻塞时为空。前 8 个共享诊断代码（`invalid-manifest`、`plugin-disabled`、`missing-dependency`、`dependency-disabled`、`read-only`、`untrusted`、`hash-mismatch`、`activation-failed`）可由 Automations 等消费方在来源详情中透传，而 Automations 计划调度判据统一为 `blocked / plugin-disabled`。另 2 个生命周期展示代码中：`cleanup-unconfirmed` 在调度层仍按来源不可用拒绝（非插件中心呈现通用不可用说明），贡献过滤继续隐藏；`awaiting-activation` 在非插件中心省略未运行告警，工作台贡献过滤继续展示入口。[投影决定](decisions.md#d07-pluginslist-统一投影与首屏不闪现) · [协调规则](design.md#pluginmanager-的接口变化)

| 优先顺序 | 条件 | `reasonCode` 与结果 |
| --- | --- | --- |
| 1 | 清单校验失败 | `inactive / invalid-manifest`，保留可识别的诊断，禁止激活 |
| 2 | 已停止接单但尚无法确认资源回收 | `cleanup-unconfirmed`，保持 `inactive`，重试回收后才能再执行 |
| 3 | 有效清单的期望为关 | `plugin-disabled`，停用 |
| 4、5 | 有硬依赖未安装，或已安装的硬依赖未运行 | 依次为 `missing-dependency`、`dependency-disabled`，父插件等待 |
| 6、7、8 | 外部扩展的 Vault 只读、本机缺信任、版本或内容与信任不符 | 依次为 `read-only`、`untrusted`、`hash-mismatch`，不启动 Host |
| 9 | 已尝试激活而失败，或运行时故障后已释放作用域 | `activation-failed`，显示 `failed` 及可用的重试入口 |
| 10 | 可准入的按需插件尚待合法触发 | `awaiting-activation`，显示 `inactive`，可展示贡献入口 |

自动协调只启动期望为开且条件满足的插件。硬依赖缺失、关闭、失败或受准入条件阻塞，均不得使父插件越过依赖直接执行。被阻塞的依赖者保留自己的意图。`optionalDeps` 中单项不可用只影响相关操作。登记仍拒绝硬依赖环。[D06](decisions.md#d06-依赖不绕过开关按需激活的语义)

手动启用时，Engine 算出期望为关的硬依赖闭包。`alsoEnabled` 未精确匹配时返回 `INVALID_INPUT`、`details.reason = "dependency-confirmation"` 及所需的 `details.alsoEnabled`。拒绝或过期确认不产生写入，用户可查看最新集合。确认后同次写入目标和获准依赖的 `true` 覆盖，再按拓扑协调，每项各自检查权限、信任及只读。未安装的依赖不能写入连带集合，反馈 `missing-dependency`。手动停用要求 `alsoDisabled` 精确确认会停下的依赖者，只把目标覆盖设为 `false`。恢复默认同样检查实际连带影响，目标操作为移除覆盖。成功响应给出目标投影与 `alsoEnabled/alsoDisabled`。重新启用依赖时，仍期望为开的依赖者按各自激活条件恢复。[管理能力设计](design.md#管理能力的事务形状)

## 外部扩展的安装、信任与回滚

发现页先展示清单、所需权限和普通安装后的期望。用户确认权限后，安装事务校验来源、清单、权限完全匹配及名称归属，复制包，写安装记录 `{ version, grants }` 和本机信任，登记清单并确认名称。普通安装沿用清单默认。只有显式选择「安装后启用」才带 `enable: true` 并在安装事务中写覆盖。完整安装后才调用同一个 `reconcile`。默认关的包仍可管理，名字得到保留，重启时不拉进程。[D05](decisions.md#d05-外部扩展安装与启用分开信任绑定内容) · [安装与卸载](design.md#外部扩展)

- 本机信任绑定版本及当前包字节摘要。同步或复制能带来包和 Vault 偏好，不能授予本机信任。工作台重新信任要求用户核对该包内容及权限，将当前 `contentDigest` 作为 `trustContent` 传回，Engine 再计算并比对后才授信。包再次变化须展示新摘要并重新确认。连带开启许可不能替代另一包自己的内容确认。只读 Vault 的外部包均不启动。
- 复制、权限、登记、名称确认或显式覆盖提交等安装步骤失败时，撤销本次新增的文件、记录、信任、名称占位和覆盖，保全已有名称归属、数据目录和他项记录。可重试同一安装。已经成功安装、随后 `apply` 失败时，保留包、授权和选择，返回 `failed / activation-failed`。默认卸载移除安装、信任和该包覆盖，保留业务数据，重新安装从清单默认开始。

## 关闭后的各入口与 UI

桌面和 Web 共用插件中心、`PluginFilter` 与 `ContributionRegistry`。等待当前 Vault 第一份权威列表时只展示 `kernel` 贡献，固定卡片显示加载状态。列表到达后，只给 `active` 或 `awaiting-activation` 的插件提供相应可见入口。已关闭的插件仍在管理列表，详情用同一个开关显示 `desiredEnabled`，同时给出默认值、选择来源、运行状态和原因。已打开的页面和固定卡片可说明插件已停用，不再触发业务。回到全关的工作台仍可管理、发现和重新启用插件。[D07、D08](decisions.md)

停用时，Dispatcher 先拒绝新业务调用，再由作用域释放处理函数、子进程、监听、计时器和订阅，最后确认设备资源已停。常规工具发现移除可执行入口。陈旧引用、令牌、打开的页面与受托调用均重新经过准入。可取消的在途作业按既有生命周期结束，已经被邮件或 HomeCLI 下游受理的工作保留真实回执。回收不能确认时返回带 `outcome: "unknown"` 的错误，显示原因，保持关闭。同一插件重开前先确认回收，避免重复订阅及派送。[D04、D06](decisions.md)

保留插件数据、设置与计划。Automations 正在运行而计划的来源插件关闭时，已有计划显示 `blocked / plugin-disabled`，不可调度，到点投递数为零。来源恢复后按原计划的意图、参数和排期处理。#25 负责作用域释放与不重复注册，#24 的 `ensureBuiltin` 幂等确保内置计划并保留用户参数。插件总开关、单条计划开关、CLI/MCP 工具暴露各自保存。[D11](decisions.md#d11-跨-change-接口边界2421) · [#24 来源](../feature_2026-12-05-issue-24-automations-refactor/source/issue-24.md)

插件中心详情、发现与安装预览、双向依赖确认、重新信任及恢复默认已于 2026-12-06 随 `9f6ebd0ae2d2` 确认。正式 UI 实施以该版本的 HTML/CSS/JS 定位为准。沿用 T3 的 `SlideDrawer`、`<820px` 断点、`data-control-toolbar`、`appearance.density` 三档、`DataTable` 和现有 CSS `@layer` 顺序。前端实施先执行 `zh-modern-web-guidance` 的 `search` 与 `retrieve`。桌面按实际 Electron Chromium，Web 按目标浏览器，未指定时按 Baseline Widely available。[签收记录](prototype-review.md#用户确认)。[T3 设计系统](../../../../notes/context/design-system.md) · [原型票](tasks/05-plugin-center-prototype.md)

## 验收

以下为实施后可勾选的判据。P42 按 K1 固定验证直接替换。K2 的默认矩阵及其调整影响见本规格末段。

### 清单、发现与激活

- [ ] **P01** 对三种清单默认和三种 Vault 选择逐格断言上述九个布尔结果及来源，覆盖 `false` 压过 `true`。
- [ ] **P02** `"false"`、`1`、`null` 均报告清单字段错误。安装被拒，已登记的损坏包保留可定位的 `invalid-manifest` 诊断且从未执行入口。
- [ ] **P03** 十一项内置清单含内联 `mcp` 按 K2 声明。插件作者文档、最小清单样例及实施说明能对应字段、缺省行为和逐项理由。
- [ ] **P04** 在空 Vault 扫描 `true/false/省略` 三个样例并重复刷新，全部可发现，扫描自身的入口执行、worker、订阅与定时器计数均为零，偏好文件字节不变或仍缺失。
- [ ] **P05** 接 P04 执行启动协调，仅条件满足的 `vault-open/true` 样例启动一次。重复协调或第二个客户端连接无第二次 `apply`，重启后每个符合条件的样例仍只有一个实例。
- [ ] **P06** 期望开的按需插件冷启动为 `inactive / awaiting-activation`。并发的获授权声明能力调用只激活一次，各请求得到各自的真实执行结果。
- [ ] **P07** 工具枚举、搜索、渲染、未获授权调用均无法触发按需激活。关闭后直调已声明能力得到 `PLUGIN_DISABLED`，旧引用也不会拉起进程。

### 意图、管理与依赖

- [ ] **P08** A、B 两个 Vault 对同一插件选择相反值。即使与本版默认一致也显示 `user`，重启及刷新后各自保持。
- [ ] **P09** 更换清单默认后，无覆盖者随新版、有覆盖者保持。恢复默认只移除目标覆盖，立即按新值协调。再次恢复得到同一期望和资源数。
- [ ] **P10** 原子写失败或读后遇外部偏好字节变化时，调用失败（冲突为 `VERSION_CONFLICT`），无部分覆盖或运行态变化，重读显示权威状态。
- [ ] **P11** 只读 Vault 使用临时运行目录时，列表仍反映 Vault 根偏好。启用、停用和重置均返回 `READ_ONLY_VAULT`，原文件及运行态不变。
- [ ] **P12** 分别读取有效、缺失、不可识别偏好，`plugins.preferences.status` 给出 `ready/missing/unrecognized` 及 `revision`。缺失、损坏时跟随默认，查看状态不写文件，损坏时插件中心给出格式说明。
- [ ] **P13** 从桌面、Web 与获准的管理调用方读取 `plugins.list`，同一 Vault 的意图、来源、运行态、原因及阻塞依赖一致。非工作台调用方看不到 `error/contentDigest`，多个阻塞按上述优先级报告。
- [ ] **P14** 尝试越权、版本失配或含外部目标的 CLI/MCP 管理操作时被拒，文件与运行态不变。显式授权且版本、集合正确的内置启停及重置可用。
- [ ] **P15** 已确认的启用先持久化。注入 `apply` 失败，返回 `desiredEnabled: true`、`failed / activation-failed`，设备资源回滚。可重试成功，或在失败状态直接关闭并保存 `false`。
- [ ] **P16** 自动启动的父插件遇到缺失或未运行的硬依赖时分别给出 `missing-dependency/dependency-disabled` 及依赖 id。没有启动依赖或写偏好，手动启用也不能创建缺失插件。
- [ ] **P17** 省略、多给或漏给 `alsoEnabled` 时，Engine 返回精确闭包与确认诊断。取消无变化。确认后目标与获准依赖一次写入，逐项校验并拓扑启动，依赖仍受阻时父插件保留开启意图。
- [ ] **P18** 停用硬依赖或恢复默认产生连带停用时须确认精确 `alsoDisabled`。确认后只改目标意图，父插件待依赖。恢复条件后仍期望开启的父插件自行恢复。
- [ ] **P19** 可选依赖关闭时其余功能照常执行，涉及关闭插件的能力调用受拒。硬依赖环登记被拒，无半注册或后台执行。
- [ ] **P20** 交错开关、重复设值、并发调用及失败后关闭，按已提交选择收敛。核对最终偏好、列表、UI 和资源数，每项活动资源最多一份。

### 外部扩展

- [ ] **P21** 普通安装默认关的目录或 zip 包，核准权限后成功登记并保留名称、授权与本机信任。无用户覆盖，重启不启动 Host，稍后手动打开可执行其命令。
- [ ] **P22** 发现页正确预览安装后的期望。普通安装默认开者显示 `default`，显式选择「安装后启用」才写 `user/true`。两者只在激活条件满足时执行。
- [ ] **P23** 复制或同步来的包即便期望为开也显示 `untrusted`，同版本内容被替换显示 `hash-mismatch`。过期摘要不能授信，仅工作台明确确认、重算相符后才允许运行。
- [ ] **P24** 只读打开已受信且期望开的外部包，显示 `read-only` 且进程数为零。安装、启停、授权性写入或恢复默认被拒，包、信任与偏好无变动。
- [ ] **P25** 名称冲突、权限不匹配或注入复制、登记、提交偏好等安装失败，既有名称和数据完好，本次新占位/包/记录/信任无残留，可修正后重试。
- [ ] **P26** 已成功安装后启动失败保留安装、意图和原因。可以重试或关掉。默认卸载后原数据保留、目标覆盖移除，重装重新跟随清单。

### 工作台、执行与整合

- [ ] **P27** 用户已确认固定指纹原型及对应场景。真实桌面和 Web 按同状态、主题、密度和宽窄视口与该原型逐页比对，通过交互、键盘焦点与视觉验收。
- [ ] **P28** 详情单开关绑定 `desiredEnabled`，展示默认值、跟随默认或用户选择、实际状态与原因。开启但等待依赖或激活失败仍显示开，用户能查看依赖、重试或关闭。
- [ ] **P29** 从详情和发现页完成恢复默认、双向依赖确认与取消、安装预览和内容重新信任。提交错误、过期确认或响应不明后重读权威状态，无误报成功。
- [ ] **P30** 桌面与 Web 首屏延迟列表、刷新或换 Vault 时，当前列表就绪前仅宿主贡献可用。固定卡片先显示加载态，列表到达后才按 `active/awaiting-activation` 筛选。
- [ ] **P31** 关闭后导航、页面、设置页、命令、Widget 不再提供活动入口。已打开页面或固定卡片说明停用，管理详情仍可发现并可再次开启。
- [ ] **P32** 用受控的慢释放作用域停用插件，释放期间和完成后从旧页面或 Engine 直调、CLI、MCP 及受托调用均不能新增业务执行，检查实际调用数。
- [ ] **P33** 正常工具发现移除关闭插件，管理目录可解释 `plugin-disabled`。重开插件不会新授予 CLI/MCP 暴露或令牌。`mcp` 插件与监听均开启才可接入，关闭插件先停监听。
- [ ] **P34** 停用后监听、订阅、计时器、扩展 Host 释放，后续派遣为零。可取消的在途工作收尾。已被下游接收的邮件或 HomeCLI 工作用真实回执核对。
- [ ] **P35** 资源回收无法确认，返回 `outcome: "unknown"`，意图为关，显示 `cleanup-unconfirmed`。再启用前先重试回收，禁止叠加资源。
- [ ] **P36** 保存单条已启用的 Task 提醒或 HomeCLI 计划后关闭来源插件，原计划、参数和插件数据保留，计划显示 `blocked / plugin-disabled`，无下次可执行时间，到点投递数为零。
- [ ] **P37** 恢复来源插件后按原计划条件和调度策略执行，单条暂停及用户参数保留。多次恢复不重复注册、建计划或投递。与 #24 联验时由 `ensureBuiltin` 保证同一内置计划只保留一条。
- [ ] **P38** 在可写 Vault 明确关闭全部可选插件（含 `mcp`）后重开，宿主管理、发现、工作台仍可达，可从插件中心使一个插件恢复工作。
- [ ] **P39** 选一个同时提供命令、页面或卡片及可计数后台行为的样例完成开→关→开。核对真实入口、处理函数、后台回调或投递增量（开一次、关零、再开一次）及资源释放。
- [ ] **P40** 在同一 Engine 保持 MCP 监听、工具授权和原令牌，停用某个业务插件。在刷新后的 Desktop/Web、CLI 真进程与既有 MCP 会话验证无越权执行，重启后再读同一 Vault 选择。
- [ ] **P41** 新 Vault 默认样例保持无覆盖。依赖业务插件的既有单测与 E2E 显式声明所需前置，三处旧格式夹具同步改写，工具开放与插件启停可独立验证。
- [ ] **P42** 按 `AGENTS.md` 无兼容口径，旧内置有记录/无记录、旧外部明确关/来源不明 `true` 均不走旧格式读取或迁移，按新清单及准入规则处理。重复或只读打开不改旧字节，插件中心给出格式不受支持说明。下一次显式修改才写新格式，恢复默认有效，外部扩展包、业务数据、授权、本机信任均保留。

## 实现与验证归属

| 决定 | 实现责任与验收定位 |
| --- | --- |
| D01、D09 | `PluginPreferences` 与 `VaultFiles` 负责按 Vault 读取、只读与格式诊断，K1 落在 P11、P12、P42 |
| D02、D03 | contracts 与清单确定默认值，只有管理选择写覆盖，见 P01–P03、P08、P09 |
| D04 | 偏好原子提交、生命周期协调与回收确认，见 P10、P15、P20、P35 |
| D05 | `ExternalPlugins` 负责安装记录、内容信任和回滚，见 P21–P26 |
| D06 | `PluginManager` 和 Dispatcher 负责依赖、按需准入与关闭顺序，见 P06、P07、P14、P16–P20、P32–P35 |
| D07、D08 | Engine 提供统一投影，工作台消费它，见 P12、P13、P27–P31、P38、P40 |
| D10 | 按例声明测试前置并从真实入口核对，见 P04、P05、P39–P42 |
| D11 | #25 提供生命周期与共用工作台入口，#24、#21 分别接续计划与公开 Host，见 P05、P30、P36–P40 |

先在 contracts、Kernel、Engine 的定向单测中使用隔离 Vault、真实偏好字节、受控的失败和计数器核对契约。工具授权、外部 Host 和停用期间不能执行须核对真实返回与副作用。最终由 Lead 在同一候选版串行运行桌面及 Web 路径、CLI 与 MCP SDK、计划到点和资源回收场景，保存计数、回执以及与确认原型同条件的 Linux 截图。逐项实现者、命令与整合责任见[实施计划](plan.md)。

## 实施前确认与范围

- **K1 已确认。** 按 P42 与根 AGENTS.md 直接替换，沿已定说明向用户交代重新配置范围。用户项目文件由用户所有。[决定与签收](decisions.md)
- **K2 已确认。** 十一项内置矩阵中，新 Vault 默认启用 tasks、notes、automations，含 mcp 在内的其余八项默认关闭。测试按业务场景显式启用，变更矩阵时对应修订清单、回归与批次旅程。[决定与签收](decisions.md)
- #25 可独立验收。#24 自动化动作/计划服务和持久主体、#21 Web Key/公开监听或多 MCP registry 属于各自 Change。#21 迁移共享入口时须保留 `PluginFilter` 和 `appearance.bindVault`。复用本地核实的 DeepSeek Harness `841f76d3` 的选择先落盘、按实际运行结果显示与验证的做法，沿用 Huhu 原有 Vault、工作台和作用域。DSH 的 profile、HMR 和包管理器不进入本次交付。[复用台账](reuse.md) · [上游启停实现](https://github.com/deepseek-ai/deepseek-harness/blob/841f76d3c51966375ebed9b25512ebce4ac02079/packages/boot/plugin-manager/src/index.ts#L974-L998) · [#21 来源](../feature_2026-12-05-issue-21-web-h5-unified-host/source/issue-21.md)

## 现状证据

以下为 `b391f0a6` 的静态观察。实施时以符号重新定位，执行结果由对应票据产生。[源码调查](research.md)

| 入口 | 当前可核对的差距 |
| --- | --- |
| [清单](../../../../../../../packages/contracts/src/plugin-manifest.ts) · [内联 MCP](../../../../../../../packages/kernel/src/mcp-sources/index.ts) | `PluginManifestSchema` 没有默认启停字段，`createMcpSourcePlugin` 另外提供第十一个内置清单 |
| [ExposureStore](../../../../../../../packages/kernel/src/exposure.ts) · [VaultFiles](../../../../../../../packages/vault/src/write.ts) | `pluginEnabled` 缺省即开，`setPluginEnabled` 整体直写。工具暴露的 `setMany` 已有可复用的只读与 CAS 路径 |
| [启动装配](../../../../../../../apps/engine/src/boot.ts) · [生命周期](../../../../../../../packages/kernel/src/plugin-manager.ts) | `enableAll` 只筛内置，外部另有监听后启动循环，`doEnable` 递归开启硬依赖 |
| [管理能力](../../../../../../../packages/kernel/src/capabilities/system.ts) · [Dispatcher](../../../../../../../packages/kernel/src/dispatcher.ts) | 启用成功后才记意图，级联关闭改写依赖者。Dispatcher 现有只读账本检查覆盖面不足以保护插件偏好 |
| [外部扩展](../../../../../../../packages/kernel/src/plugins/external.ts) · [名称登记](../../../../../../../packages/kernel/src/capabilities/define.ts) | `load` 可只登记，`install` 固定写 `enabled: true`，只有进入 `active` 才视为安装成功。待确认名称与历史归属已有区分 |
| [插件中心](../../../../../../../packages/workbench/src/plugins/PluginCenterModule.tsx) · [贡献过滤](../../../../../../../packages/workbench/src/contributions.ts) · [Web 入口](https://github.com/NAMEWTA/huhu/blob/b391f0a6993dc616db1ba985c9532411cac8a6f2/apps/desktop/src/web/main.tsx) | 开关读 `state === "active"`，过滤器未就绪时展示全部贡献。Web 与桌面复用 `WorkbenchApp` |
| [计划可用性](https://github.com/NAMEWTA/huhu/blob/c38e8c9443a3d79f3da9ec7da5ef9b243beccef8/plugins/automations/src/engine/periodic-plans.ts) · [跨端用例](https://github.com/NAMEWTA/huhu/blob/c38e8c9443a3d79f3da9ec7da5ef9b243beccef8/tests/e2e/workflows/web-share.spec.ts) | 来源缺失/中止已有 `blocked / plugin-disabled` 路径。现成用例能把真实桌面、浏览器、CLI 和 MCP 连接到同一 Engine |
