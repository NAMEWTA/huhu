# Issue #25 插件默认启停：决策记录

2026-12-05（台北）在 `main@b391f0a6` 上核对 Issue #25 原文、Wave 1 的调查与复用台账，以及 Lead 锁定的八项跨 Change 契约，作出以下决定。本文回应 [简报](brief.md#已决事项)汇总的 12 项初审问题。行为契约见 [spec.md](spec.md)，结构设计见 [design.md](design.md)，实施票见 [plan.md](plan.md)。来源：[Issue 快照](source/issue-25.md) · [现状调查](research.md) · [复用台账](reuse.md) · [Lead 跨 Change 契约](../../../../../tools/herdr-core/2026-12-05-issues-21-24-25-docs/topic.md#lead-锁定的跨-change-契约wave-1-收敛结果基线-mainb391f0a6)

## 需用户在实施前确认的开关

K1 的重新配置说明及 K2 的默认启停矩阵均已在 2026-12-06 获用户确认。

| 事项 | 本批规格 | 确认范围与影响 |
| --- | --- | --- |
| **K1 旧 Vault 升级说明**（[D01](#d01-未发布阶段不做兼容旧-vault-直接替换为新偏好格式)） | 现行可执行口径按 `AGENTS.md` 固定为直接替换（不写旧偏好读取器/迁移器），旧样本验证拒读、保全业务数据/外部扩展包与用户重新配置。本项仅核对发布说明中的重新配置提示措辞 | [02](tasks/02-preferences-and-startup-reconcile.md)、[04](tasks/04-external-install-and-trust.md)、[07](tasks/07-fixtures-and-e2e-regression.md) 均按 P42 验证。若未来变更项目兼容政策，由新的 Change 处理 |
| **K2 内置默认矩阵**（[D02](#d02-11-个内置插件的-defaultenabled-矩阵)） | `tasks`、`notes`、`automations` 写 `true`，其余 8 个（含 `mcp`）写 `false` | 改选将更新 [01](tasks/01-manifest-default-contract.md) 清单值与契约测试表、[07](tasks/07-fixtures-and-e2e-regression.md) 相关夹具；若调整 `automations` 或 `mcp`，还需同步核对 `#24` 全新 Vault 演示、`#21` CLI/MCP 实测及批次组合旅程前置 |

## 待决问题与决定的对应

| 初审问题 | 决定 |
| --- | --- |
| 1 旧 Vault 迁移与 AGENTS 冲突 | [D01](#d01-未发布阶段不做兼容旧-vault-直接替换为新偏好格式)（K1） |
| 2 各内置插件默认值 | [D02](#d02-11-个内置插件的-defaultenabled-矩阵)（K2） |
| 3 与默认相同的手动设置是否保留 | [D03](#d03-手动选择一律保存为用户覆盖只有恢复默认才移除) |
| 4 启用失败是否保存意图 | [D04](#d04-偏好存储先保存意图再应用运行态) |
| 5 安装时是否写信任 | [D05](#d05-外部扩展安装与启用分开信任绑定内容) |
| 6 外部 `defaultEnabled: true` 的效力 | [D05](#d05-外部扩展安装与启用分开信任绑定内容) |
| 7 启用依赖的确认交互 | [D06](#d06-依赖不绕过开关按需激活的语义)、[D08](#d08-ui-改动须先确认交互原型) |
| 8 只读 Vault 的偏好来源 | [D09](#d09-偏好的载体与只读-vault) |
| 9 `mcp` 默认值与 MCP 监听开关 | [D02](#d02-11-个内置插件的-defaultenabled-矩阵) |
| 10 `on-demand` 的语义 | [D06](#d06-依赖不绕过开关按需激活的语义) |
| 11 测试夹具的改造范围 | [D10](#d10-测试前置条件逐个声明不设全开兜底) |
| 12 Web 是否复用 `PluginFilter` | [D07](#d07-pluginslist-统一投影与首屏不闪现) |

## D01 未发布阶段不做兼容，旧 Vault 直接替换为新偏好格式

**冲突。** Issue #25「旧 Vault 的确定性处理」要求保留旧记录中的明确关闭、区分外部扩展历史 `true` 的来源，并对改为跟随默认的插件一次性提示。[AGENTS.md](../../../../../../../AGENTS.md) 规定未发布阶段不写旧格式读取器、迁移器或过渡分支，并要求规格或 Issue 出现迁移要求时以 AGENTS 为准、在决策记录中注明。两者直接冲突。

**事实。** 仓库有 `v0.0.1`、`v0.0.2`、`v0.0.3` 三个标签，`5eee0e9e` 的提交信息是「记录 v0.0.3 正式发布与资产校验」（[research.md §7.1](research.md#71-尚未正式发布与仓库的发布记录)）。AGENTS 仍写「尚未正式发布」。代码无法判断是否存在需要照顾的外部用户。

**决定。** 本批按项目规则直接替换。

- 偏好文件 `.huhu/plugins.json` 改用带 `formatVersion` 的新格式，只保存显式用户覆盖（[D04](#d04-偏好存储先保存意图再应用运行态)）。不读取旧的 `builtin.<id>.enabled` 结构，也不写迁移器。
- 读到旧格式或损坏的文件时视为「无覆盖」，所有插件按清单默认运行。插件中心显示一条状态说明：偏好文件格式不受支持，已按插件默认运行，下一次修改会以新格式重写。这是对任意无法解析文件的统一诊断，不区分来源，不是迁移分支。
- 外部扩展记录 `plugins/external.json` 删除 `enabled` 字段。旧记录里的 `enabled` 不再读取，外部扩展同样按清单默认处理。
- 不删除任何用户 Vault 业务文件、外部扩展包、扩展数据目录或授权记录（`grants`、本机信任）。旧偏好文件只在用户下一次显式修改时被新格式覆盖。

**K1 政策边界说明。** 依据 `AGENTS.md` 现行规则，本 Change 可派发范围固定为上述无兼容直接替换，不在当前计划或代码中保留迁移动态分支；重新配置说明已获用户确认。若用户后续明确变更 `AGENTS.md` 政策、要求照顾 `v0.0.x` 旧偏好，再另行授权并独立立项修订相关票据。

## D02 11 个内置插件的 `defaultEnabled` 矩阵

覆盖 `plugins/*` 的 10 个插件和内核注册的 `mcp`（`apps/engine/src/boot.ts:351`，清单在 `packages/kernel/src/mcp-sources/index.ts:127`）。原则来自 Issue：确需开箱即用的逐个写 `true` 并说明理由，其余写 `false`，不设「内置全开」兜底。为了让每个清单的取值可审查，**8 个关闭的插件显式写 `false`，不省略**。

| 插件 | 推荐 | 理由 |
| --- | --- | --- |
| `tasks` 任务 | `true` | 工作台的核心待办与首页卡片。`inbox`、`automations`、`homecli` 都以它为目标。无需账户或外部运行时。 |
| `notes` 知识库 | `true` | 核心笔记与首页最近笔记。知识授权（`knowledgeAccessState`）和多数工作流以它为前提。无需外部配置。 |
| `automations` 自动化 | `true` | Task 提醒（`task-reminder-plans.ts`）与 #24 的内置计划都挂在它下面。关闭会让任务提醒在新 Vault 中整体显示 `blocked / plugin-disabled`。首页截止日入口也依赖它（`boot.ts:581`）。与 #24 共同确认。 |
| `homecli` 工作台（hc） | `false` | 依赖本机 `hc` / Herdr Core 与 Agent 终端，能力面大（110 项），有派遣入口。 |
| `inbox` 收件箱 | `false` | 辅助捕获。关闭不影响其他功能。 |
| `ledger` 账本 | `false` | 个人财务专用。 |
| `mail` 邮件 | `false` | 需要账户与 OAuth/SMTP 配置，含定时同步。 |
| `safe` 保险箱 | `false` | 设置主密码前没有用途。只被其他插件可选引用。 |
| `ssh` 远程连接 | `false` | 主机与凭据配置，能力面最大（165 项），定时调用点最多。 |
| `versioning` 版本与同步 | `false` | 会写 Git 历史并改变同步行为。`plugins.json` 本身是同步包含项（`plugins/versioning/src/engine/sync.ts:78`）。 |
| `mcp` MCP 管理 | `false` | 入站 `/mcp` 网关的可用性由 `mcpListener.enabled() && plugins.isEnabled("mcp")` 决定（`boot.ts:765`），外部 MCP 来源也归它。开放外部工具入口应当是用户的明确选择。CLI 接入不受影响。 |

**与 MCP 监听开关的关系（初审问题 9）。** 两个开关保持独立，都开才可用：`mcp` 插件决定 MCP 能力是否存在，监听开关（`gateway.mcp.update`）决定是否对外监听。插件关闭时开启监听仍返回 `PLUGIN_DISABLED`（`boot.ts:608`），错误自带「前往插件中心」恢复动作（`packages/contracts/src/errors.ts:90`）。停用 `mcp` 时先关监听的现有顺序（`system.ts:228`）保留。

**K2 用户确认开关。** 上表是 2026-12-06 已确认的十一项矩阵。`automations` 作为 #24 的默认开启前提，`mcp` 关闭意味着新 Vault 的 MCP 接入需要先在插件中心启用。

## D03 手动选择一律保存为用户覆盖，只有恢复默认才移除

采用 Issue 规则：用户通过插件中心、CLI 或 MCP 管理接口启用或停用插件时，即使所选值与本版清单默认相同，也写入用户覆盖，`selectionSource` 变为 `user`。只有新增的「恢复插件默认」操作（`plugins.resetToDefault`）移除覆盖。

**拒绝 DeepSeek Harness 的做法。** DSH 在选择与默认相同时移除覆盖（`packages/boot/plugin-manager/README.zh.md` L40，[reuse.md](reuse.md)）。这会让「用户明确选了开」在清单下一版改成 `false` 时被静默关闭，违背「已有覆盖的插件跨刷新、重启和升级保持选择」。

扫描、刷新、重启、启动协调、依赖阻塞和停用级联都不写偏好（[D06](#d06-依赖不绕过开关按需激活的语义)）。

## D04 偏好存储：先保存意图，再应用运行态

**存储。** 新建内核模块 `PluginPreferences`，独占 `.huhu/plugins.json`：

```json
{ "formatVersion": 1, "revision": 3, "overrides": { "homecli": { "enabled": true }, "notes": { "enabled": false } } }
```

- 读写经 `VaultFiles`（`packages/vault/src/write.ts`）：路径守卫、`assertWritable` 只读拒绝、原子写和按文件版本的 CAS。这是工具开放策略 `ExposureStore.setMany` 已在用的模式（复用顺序 ①）。
- 进程内写入串行化。外部修改（例如同步带来的新字节）由 CAS 发现，返回 `VERSION_CONFLICT`，调用方重新读取。
- 一次管理操作涉及多个插件时（启用连带依赖），所有覆盖在同一次写入中提交。
- `ExposureStore` 删除 `pluginFile` 构造参数及 `loadPlugins`、`pluginEnabled`、`setPluginEnabled`，只保留工具开放策略。这同时修复 Lead 锁定契约中的两个缺陷：旧实现用 `writeFileSync` 直接覆盖（非原子），且不检查只读。Lead 已核实 `dispatcher.ts` 的只读检查只覆盖持久操作账本，不拦截 `plugins.setEnabled`。

**顺序：persist-then-apply。** 复用 DeepSeek Harness `setPluginEnabled` 的顺序（`packages/boot/plugin-manager/src/index.ts` L974-985 @ `841f76d3`，本地已核验）：

1. 校验调用方、版本、连带确认集合与只读状态。任何一项失败都不写偏好，也不改运行态。
2. 原子写入用户意图。写入失败则返回失败，运行态不变，客户端重新读取权威状态。
3. 按新的期望状态协调运行态（启用、停用、依赖者恢复或阻塞）。
4. 返回实际结果：`desiredEnabled`、`runtimeState`、`reasonCode`。启动失败**不是**调用失败：意图已保存，结果为 `runtimeState: "failed"`、`reasonCode: "activation-failed"`，用户可以重试或关闭。现状「启动成功才写 `true`」（`system.ts:222-226`）被替换。

资源回收无法确认（`confirmStopped` 失败）时沿用现有语义：意图已保存为关闭，调用返回带 `outcome: "unknown"` 的错误，插件保持停用，下次启用前重试回收。

## D05 外部扩展：安装与启用分开，信任绑定内容

**安装事务**只包括：校验包与清单、校验授权与权限一致、名称冲突检查、复制包、写安装记录 `{ version, grants }`、写本机信任、登记清单并确认名称归属。任一步失败整体回滚，只清理本次新建的数据目录（沿用 `external.ts:366` 的 `hadData` 规则）。

**启用不属于安装事务。** 安装成功后调用同一个启动协调函数决定是否运行，与重启时的判定相同：

- 普通「安装」不写用户覆盖，期望状态取清单 `defaultEnabled`，省略即关。
- 用户在安装对话框明确选择「安装后启用」时，`plugins.install` 带 `enable: true`，写入用户覆盖 `true`。
- 安装成功但启动失败时保留安装，插件显示 `failed / activation-failed`，可重试或关闭。现状「未进入 active 就回滚」（`external.ts:372-375`）被替换。

**信任。** 本机信任仍是「版本 + 包内容哈希」（`trustKey`，`external.ts:164-173`），在用户于本机确认权限并安装时写入。信任表示「本机接受了这份内容」，与期望状态无关。

- `defaultEnabled: true` 只决定期望意图，不授予信任。同步来的包（本机无信任记录）显示 `untrusted`，内容被替换的包显示 `hash-mismatch`，二者都不运行。
- 工作台手动启用这类扩展时，`plugins.setEnabled` 必须带 `trustContent`，值等于投影中当前的 `contentDigest`。Engine 重新计算哈希，一致才写信任并启动，防止确认之后内容再被替换。非工作台调用方仍不能启停外部扩展（`system.ts:196` 规则保留）。
- 只读 Vault 中外部扩展一律不启动（`boot.ts:815`），期望开启时显示 `read-only`。安装、启停、恢复默认在只读 Vault 中都返回 `READ_ONLY_VAULT`。

**卸载**同时移除该扩展的用户覆盖，重新安装时按普通安装语义处理。数据目录仍默认保留（`ACC-PL-04`）。

DeepSeek Harness 拒绝包自标记为随产品提供（`shipped-optional-bundles.zh.md` L18-24 @ `841f76d3`），本决定与其一致：外部清单可以自称默认开启，但自称不能代替本机信任。

## D06 依赖不绕过开关；按需激活的语义

**自动协调（打开 Vault、安装后、偏好变化后）。** 按依赖拓扑顺序处理。期望开启但硬依赖缺失时，插件不运行，`reasonCode: "missing-dependency"`。硬依赖未安装以外的原因（期望关闭、被阻塞或失败）导致未运行时，`reasonCode: "dependency-disabled"`。`missingOrDisabledDeps` 列出这些依赖。不暗中启用依赖：`PluginManager.doEnable` 中递归 `enable(dep)` 的路径（`plugin-manager.ts:102-105`）删除，改为检查依赖已在运行。

**手动启用。** `plugins.setEnabled` 增加 `alsoEnabled`，作为 Lead 契约所说的依赖启用确认参数，与已有的 `alsoDisabled` 对称：

- Engine 计算期望关闭的硬依赖闭包。闭包非空而 `alsoEnabled` 未给出或不精确匹配时，返回 `INVALID_INPUT`，`details.reason = "dependency-confirmation"`，`details.alsoEnabled` 列出需要连带启用的插件。此时不写偏好、不改运行态。
- 用户确认后，目标插件与 `alsoEnabled` 中每一项在同一次写入中记为用户覆盖 `true`，再按拓扑顺序启动。每一项分别经过本机信任、权限和只读检查。某个依赖被阻塞或启动失败时，父插件显示 `dependency-disabled`，意图都已保存。
- 缺失（未安装）的依赖不能被连带启用，直接返回 `missing-dependency` 结果。
- 用户拒绝连带操作时不调用写入，偏好与运行态都不变。

**手动停用。** 继续要求 `alsoDisabled` 精确匹配会被一并停下的依赖者（现有工作台确认见 `PluginCenterModule.tsx:108-113`）。**只有目标插件的覆盖写为 `false`**。依赖者停止运行，显示 `dependency-disabled`，它们自己的意图不被改写。目标插件重新启用后，期望开启且依赖已满足的依赖者自动恢复运行。这对应 Issue「只有经确认的用户选择写入偏好，自动阻塞不篡改依赖者意图」，替换现状把级联停止的全部插件写 `false` 的做法（`system.ts:229-230`）。

**可选依赖。** `optionalDeps` 不参与启停计算。可选依赖关闭时插件照常运行，涉及该依赖的单个调用由 Dispatcher 返回 `PLUGIN_DISABLED`。

**`activation: "on-demand"`（初审问题 10）。** 现有代码中没有按需激活的实现，也没有内置插件使用它。规格定义最小语义：

- 期望开启的 `on-demand` 插件在打开 Vault 时不启动，显示 `runtimeState: "inactive"`、`reasonCode: "awaiting-activation"`。工作台照常展示它的贡献入口。
- **合法触发**只有一种：已获授权的调用方通过 Dispatcher 调用该插件已声明的能力。Dispatcher 先按声明的能力描述完成授权，再请求激活一次（并发调用合并），然后执行。
- 能力目录、工具枚举、搜索、插件列表和工作台渲染都不触发激活。
- 期望关闭的 `on-demand` 插件对任何调用都返回 `PLUGIN_DISABLED`，不会被激活。旧调用引用同样被拒绝。
- **硬依赖指向 `on-demand` 插件**：若一个 `vault-open` 父插件在 `dependsOn` 中声明了期望开启但尚未触发的 `on-demand` 硬依赖，父插件不会绕过按需语义隐式激活它，而是按依赖未运行规则等待并显示 `dependency-disabled`（`missingOrDisabledDeps` 列出该依赖），直至该 `on-demand` 依赖经合法能力调用激活后由 `reconcile` 推进父插件。若某个被硬依赖的插件自身没有单独可达的触发能力，清单作者应将其声明为 `activation: "vault-open"`（写入插件作者文档）。

## D07 `plugins.list` 统一投影与首屏不闪现

**投影。** `plugins.list` 改为输出 Engine 计算的完整投影，桌面与 Web 只消费，不自行推断：

| 字段 | 含义 |
| --- | --- |
| `defaultEnabled` | 清单默认值（省略视为 `false`） |
| `selectionSource` | `"default"` 或 `"user"` |
| `desiredEnabled` | `userOverride ?? manifest.defaultEnabled ?? false` |
| `runtimeState` | `"active"`、`"inactive"`、`"failed"`（替换原 `state` 字段，所有调用方同批修改） |
| `reasonCode` | 未运行时给出；见下 |
| `missingOrDisabledDeps` | 阻塞父插件的硬依赖 |

另带 `activation`、`optionalDeps`、外部扩展的 `contentDigest`（仅工作台调用方）等管理展示所需字段。

**原因代码。** Lead 契约锁定的 8 个共享诊断代码：`plugin-disabled`、`missing-dependency`、`dependency-disabled`、`untrusted`、`hash-mismatch`、`read-only`、`activation-failed`、`invalid-manifest`。本 Change 另定义 2 个生命周期展示代码：`awaiting-activation`（[D06](#d06-依赖不绕过开关按需激活的语义)）和 `cleanup-unconfirmed`（资源回收未确认）。跨消费方边界如下：
- **Automations（#24）**：计划调度判据统一为 `blocked / plugin-disabled`，来源详情可透传上述 8 个共享诊断代码；遇到 `cleanup-unconfirmed` 时调度层仍按来源不可用拒绝并向详情输出通用不可用说明；遇到 `awaiting-activation` 时非插件中心消费者省略未运行告警（按需插件由合法能力调用激活）。
- **工作台贡献过滤**：沿用 `runtimeState === "active" || reasonCode === "awaiting-activation"` 展示入口；`cleanup-unconfirmed` 保持隐藏。
- 多个原因同时成立时按规格中的优先级取一个（[spec.md](spec.md#原因代码与优先级)）。

**偏好状态。** 新增只读管理能力 `plugins.preferences.status`，返回 `{ state: "ready" | "missing" | "unrecognized", revision }`，供插件中心显示 [D01](#d01-未发布阶段不做兼容旧-vault-直接替换为新偏好格式) 的格式说明。`plugins.list` 保持数组形状，降低与 #21、#24 的接口摩擦。

**首屏不闪现（初审问题 12）。** Lead 已核实 Web 入口 `apps/desktop/src/web/main.tsx` 直接渲染 `WorkbenchApp`，复用同一个 `PluginFilter`。修复点只有 `ContributionRegistry`（`packages/workbench/src/contributions.ts`）：删除 `setEnabledPlugins(null)` 的「不过滤」语义，初始状态为「尚未就绪」，此时只渲染 `kernel` 贡献（宿主管理入口），首页插件卡片显示加载占位而不是「已停用」。`PluginFilter` 按 `runtimeState === "active"` 或 `reasonCode === "awaiting-activation"` 计算可见插件。#21 抽出 `packages/workbench-app` 时原样保留 `PluginFilter` 与这一语义。

## D08 UI 改动须先确认交互原型

插件中心的意图开关、「跟随默认（开/关）/ 用户已选择」、运行状态与原因展示、「恢复插件默认」按钮、启用依赖确认弹窗、外部扩展重新信任确认，以及安装对话框的「安装后预期状态」和「安装后启用」选项，都是新的可见布局与交互。[05](tasks/05-plugin-center-prototype.md) 已交付可交互原型并于 2026-12-06 签收（`9f6ebd0ae2d2`）。[06](tasks/06-plugin-center-ui.md) 按已签场景核对真实管理接口。

不受此门禁阻塞的票：[01](tasks/01-manifest-default-contract.md)–[04](tasks/04-external-install-and-trust.md)。其中 [03](tasks/03-management-projection-and-dependencies.md) 对工作台的改动仅限字段改名（`state` → `runtimeState`）和首屏过滤修复，没有新的可见布局。

UI 沿用 Issue #22 T3 设计系统（`SlideDrawer`、`<820px` 断点、`data-control-toolbar`、`appearance.density` 三档、`DataTable`、CSS `@layer` 顺序，见 [design-system.md](../../../../notes/context/design-system.md)），实施前端前执行 `zh-modern-web-guidance`。

## D09 偏好的载体与只读 Vault

- **「同一 Vault」等于该 Vault 的 `.huhu/plugins.json`。** 它随 Vault 目录移动，也随版本与同步传到其他设备（`sync.ts:78`）。外部扩展的本机信任仍在 `.huhu/local/external-trust.json`，不随同步获得，所以同步来的「用户选择开启」不能让外部扩展在另一台机器上运行（[D05](#d05-外部扩展安装与启用分开信任绑定内容)）。
- **只读打开。** `PluginPreferences` 经 `VaultFiles` 读取 Vault 根下的 `.huhu/plugins.json`，不经 `stateDir`。因此即使只读打开时 `stateDir` 被改到临时目录（`packages/vault/src/vault.ts:177`、`:190`），偏好仍来自该 Vault 本身；文件不存在或不可读时按清单默认。只读 Vault 中所有偏好写入返回 `READ_ONLY_VAULT`，打开、协调和列表都不改写文件。

## D10 测试前置条件逐个声明，不设全开兜底

改动后新 Vault 只有 `tasks`、`notes`、`automations` 开启（按 K2）。依赖其他插件的测试必须显式声明前置条件，不允许加「测试环境所有插件默认开」之类的开关，否则正是 Issue 要消除的隐含假设。

- Engine 与内核单测：在 `apps/engine/test/fixtures` 增加按 Vault 写入新格式偏好的辅助函数，用例显式列出需要开启的插件。
- E2E：沿用 `openApp` 的 `prepareVault` 钩子（`tests/e2e/helpers/launch.ts:86-92`），提供同一格式的写入辅助。
- 三处写旧格式 `plugins.json` 的夹具（`tests/e2e/ssh/independent-runtime.spec.ts:33`、`tests/e2e/workflows/acceptance.spec.ts:1826`、`apps/engine/test/web-share.test.ts:153`）同批改为新格式。

分工：[02](tasks/02-preferences-and-startup-reconcile.md) 提供辅助函数，并修好因默认值变化而失效的 Vitest 用例；[07](tasks/07-fixtures-and-e2e-regression.md) 负责 E2E spec 的前置条件和新的端到端回归。

## D11 跨 Change 接口边界（#24、#21）

按 Lead 锁定契约 1、4、6：

- **合入顺序** #25 → #24 → #21。本 Change 不依赖另两项的产物。
- **启动顺序**（`apps/engine/src/boot.ts`）：Vault 与偏好 → 插件注册 → #25 内置插件期望状态协调 → #24 内置动作注册与 `ensureBuiltin` → 私有回环监听 → #25 外部扩展协调与 #24 获准外部动作注册 → #21 公开 Host 监听与 `McpRegistries`。外部扩展登记在注册阶段完成；外部扩展会经 HTTP/IPC 回调 Engine，其激活与获准动作注册在私有回环监听之后执行。
- **Automations 词表。** 插件停用后，来源端口被撤销，计划调度判据为 `blocked / plugin-disabled`（现有机制 `plugins/automations/src/engine/periodic-plans.ts:94-99`），详情可透传 8 个共享诊断代码，到点不执行。重新启用后经 #24 的 `ensureBuiltin` 幂等恢复，不覆盖用户参数。#25 只保证「停用即撤销作用域、重新启用不叠加注册」；内置计划的幂等键归 #24。
- **工作台入口。** 基础 `packages/workbench/src/contributions.ts` 留在 `@huhu/workbench` 原包；#25 03 完成首屏隐藏与 `PluginFilter` 改动后，#21 02 仅将 `WorkbenchApp`、`PluginFilter` 与 `appearance.bindVault` 迁入 `packages/workbench-app` 并原样保留。
- **写入边界。** #25 在 `boot.ts` 只改插件注册、偏好装配、启动协调和外部扩展启动段；Automations 段和公开监听段由 #24、#21 修改。

## 上游核验边界

`deepseek-harness@841f76d3` 已在本地 `temp/sources/deepseek-harness` 核验（[reuse.md](reuse.md)）。本 Change 不复用其他上游项目。

## 2026-12-06 用户确认

用户确认 K2 实际矩阵，仅 Tasks、Notes、Automations 默认开启，其余八项含 MCP 默认关闭。K1 按现行无兼容口径说明重新配置、保全外部包和业务数据。已确认的中心原型由 05 交接 06。 [原型确认记录](prototype-review.md#用户确认)
