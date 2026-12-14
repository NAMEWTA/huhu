# Issue #25 源码现状调查（research）

- 观察基线：`b391f0a6993dc616db1ba985c9532411cac8a6f2`（本地 `main` HEAD，2026-12-05）。Issue 正文引用的基线为 `5eee0e9e`，两者均存在；本文行号以 `b391f0a6` 重新读取为准。
- 执行：t2cc（task01，只读调查）。未修改源码、测试、配置或依赖；未运行构建、单测、E2E 或类型检查；未派发子 Agent。
- 原始材料：[source/issue-25.md](source/issue-25.md)。需求简报：[brief.md](brief.md)；复用台账：[reuse.md](reuse.md)。
- 路径相对仓库根；符号行号均来自本次读取。

## 1. 结论摘要

1. **清单没有 `defaultEnabled`。** `PluginManifestSchema`（`packages/contracts/src/plugin-manifest.ts:27-46`）只有 `activation`（`vault-open` / `on-demand`）。它是非 strict 的 `z.object`，清单里写的未知字段会被 `parse` 静默剔除；`external.ts` 的 `safeParse`（L248）同样如此。新字段必须同时加在 schema 中，否则不会生效。
2. **内置偏好是“无记录即开”。** `ExposureStore.pluginEnabled` 返回 `enabled !== false`（`packages/kernel/src/exposure.ts:124-127`），数据在 `<stateDir>/plugins.json` 的 `builtin.<id>.enabled`，没有来源、版本或“跟随默认”的表示。
3. **自动启动只看偏好，不看清单。** `plugins.shouldEnable` 对内置用 `exposure.pluginEnabled`，对外部用 `external.shouldEnable`（`apps/engine/src/boot.ts:695`），由 `enableAll()`（`boot.ts:716`；`plugin-manager.ts:221-223`）执行。
4. **硬依赖递归绕过开关。** `doEnable` 对 `dependsOn` 直接 `this.enable(dep)`（`plugin-manager.ts:102-105`），不经 `shouldEnable`。但 10 个内置清单的 `dependsOn` 全部为空，这一路径目前只会被外部扩展触发。
5. **外部安装无条件写 `enabled: true` 并信任。** `ExternalPlugins.install` 写记录（`packages/kernel/src/plugins/external.ts:370`）、写信任（L371）、`activateInstall` 启动（L372），失败时回滚（L375）。
6. **管理写入的时机。** 启用成功后才写 `true`（`packages/kernel/src/capabilities/system.ts:222-226`）；停用时把级联停止的全部插件写 `false`（L229-230）。启动路径不写任何偏好。
7. **工作台开关只显示 `active`。** `PluginCenterModule.tsx:367`；`plugins.list` 也不返回意图、默认值或原因（`system.ts:157-177`）。桌面端在拿到列表前贡献全部可见（`packages/workbench/src/contributions.ts:167-169`；`apps/desktop/src/renderer/workbench.tsx:56-61`）。
8. **自动化的 `plugin-disabled` 机制已存在。** 来源端口缺失或中止时，计划 `availability` 为 `blocked / plugin-disabled`（`plugins/automations/src/engine/periodic-plans.ts:94-99`），扫描按 `source.signal.aborted` 跳过（L473）。
9. **测试隐含“默认开启”。** 已核对的 `plugins.json` 写入均为 `false`，没有写 `true` 的夹具；大量集成用例假设新 Vault 中插件已开启（§5）。
10. **与 AGENTS 有两处冲突。** 仓库存在 `v0.0.3` 发布提交与标签，而 AGENTS 写“尚未正式发布”；Issue 的“旧 Vault 的确定性处理”要求迁移与保留旧记录，与“未发布阶段不做兼容”相反（§7）。

## 2. 当前事实（按模块）

### 2.1 清单契约（`packages/contracts/src/plugin-manifest.ts`）

- L27 `PluginManifestSchema = z.object({...})`，非 strict。
- L32 `origin`；L33 `dependsOn` 默认 `[]`；L34 `optionalDeps` 默认 `[]`；L35 `permissions`；L36 `activation` 默认 `vault-open`；L37 起 `contributes`。
- L52 `findDependencyCycle` 只检测环，不判断依赖是否启用。
- `optionalDeps` 只出现在 schema、清单 JSON 和 `packages/kernel/src/mcp-sources/index.ts:134`。内核与 `PluginManager` 都不读取它：“可选依赖关闭时其它功能继续运行”目前只是默认行为，不是机制。
- `activation: "on-demand"` 只在 schema 中出现。`enableAll` 只处理 `vault-open`（`plugin-manager.ts:222`），没有任何代码按需启用插件。Issue 中的“按需触发”没有现成实现。

### 2.2 偏好存储与读取（`packages/kernel/src/exposure.ts`）

- `ExposureStore` 同时负责工具开放（`.huhu/gateway/tool-access.json`，L6）和内置插件偏好（构造参数 `pluginFile`，L48-51）。
- 偏好文件 `<stateDir>/plugins.json`，结构 `{ "builtin": { "<id>": { "enabled": boolean } } }`（L129-135 写入）。无版本号，无来源字段，无法区分“用户选择”和“跟随默认”。
- `loadPlugins` 读失败返回 `{}`（L115-121）。
- `setPluginEnabled` 读取整文件后用 `writeFileSync` 整体写回（L129-135）：不经 `VaultFiles.write`，不检查 `assertWritable`，也不是临时文件加替换。
- 装配：`apps/engine/src/boot.ts:328`。
- `stateDir` 默认为 `<root>/.huhu`（`packages/vault/src/vault.ts:113`）。只读打开且 `.huhu` 不可写时，运行状态改放临时目录（`vault.ts:177`、`:190`），此时偏好不来自该 Vault 的 `.huhu`。
- `plugins.json` 是版本与同步的包含项（`plugins/versioning/src/engine/sync.ts:78`），偏好会随同步传到其它设备。
- 只读保护：`plugins.setEnabled` 与 `ExposureStore.setPluginEnabled` 本身都不检查只读。是否由 Dispatcher 拦截未核对（`dispatcher.ts:37` 有 `readOnly` 字段，L243 仅对账本能力判断）。

### 2.3 生命周期（`packages/kernel/src/plugin-manager.ts`）

- `register`（L35-42）登记为 `disabled`，检查依赖环，调用 `onRegister`。
- `activateInstall`（L45-51）先登记（`pendingInstall`），再 `enable`，成功后调用 `onInstallConfirmed`。
- `isEnabled`（L74-76）：`kernel` 恒为真，其它要求 `active`。
- `enable`（L83-90）按 id 去重；`doEnable`（L92-134）先等待进行中的停用，再处理依赖（L102-105），再在 `ctx.plugin` 作用域中 `apply`，失败则 `dispose` 并 `fail`（L125-127）。没有清单默认值参与，也没有原因代码，只有 `error` 文本。
- `disable`（L137-143）与 `doDisable`（L145-167）：先停依赖者（L150-152，级联），再把状态置为 `disabled`、`dispose`，最后 `confirmStopped`。
- `markFailed`（L183-191）：运行期故障。`unregister`（L194-206）。
- `shouldEnable`（L218）默认 `() => true`，只被 `enableAll`（L221-223）使用。
- `PluginState` 为 `active | disabled | failed`（L5）。

### 2.4 管理能力（`packages/kernel/src/capabilities/system.ts`）

- `plugins.list`（L157-177）输出 `id, title, description, version, origin, state, error?, dependsOn, permissions, contributes`。没有默认值、用户覆盖、期望状态或原因代码。
- `plugins.setEnabled`（L178-237）：
  - 非工作台调用方只能改内置（L196）；必须带 `expectedVersion`（L197）；计算受影响集合，要求 `alsoDisabled` 精确匹配（L198-213）；涉及非内置则拒绝（L209）。
  - 启用：`plugins.enable(id)` → `confirmCleanup`（L216-221）→ 仅当 `state === "active"` 时写 `true`（L222-226）。失败时不写偏好。
  - 停用：`mcp` 特判（L228）→ `plugins.disable(id)` → 对 `stopped` 中每一项写 `false`（L229-230）→ 返回 `alsoDisabled`（L232）。
- 启用路径不检查依赖的启用状态；依赖确认只在工作台停用时出现（见 2.8）。
- `plugin-disabled` 的文案在 L53，`availabilityOf` 的映射在 L95。

### 2.5 外部扩展（`packages/kernel/src/plugins/external.ts`）

- 路径：记录 `<stateDir>/plugins/external.json`（L120-122）；信任 `<stateDir>/local/external-trust.json`（L123-125）；包 `<stateDir>/plugins/external/<id>/<version>`（L126-131）；数据 `<stateDir>/plugins/data/<id>`（L132-134）。
- 记录结构 `{ version, enabled, grants }`（`records()`，L142-144）。写入为临时文件加 `rename`（L145-149）。
- `shouldEnable`（L158-162）：记录存在、`enabled` 为真、信任表中有该 id 且 `trustKey` 与当前包内容哈希一致。每次调用都遍历包目录计算哈希（L164-173）。
- `setEnabled`（L175-183）：只对已有记录生效；启用时同时写信任（L182）。
- `declare`（L207）登记命令与能力。`inspect`（约 L224-303）校验 zip 与目录、清单 `safeParse`（L248-249）、`origin` 必须为 `external`（L251）、id 与内置冲突（L253）、未知权限（L255）、`main` 路径（L258-259）。
- `install`（L357-382）：校验授权与权限一致（L361-362）；名称冲突（L364）；复制包（L369）；写记录 `enabled: true`（L370）；写信任（L371）；`activateInstall`（L372）；失败 `rollback`（L375）。
- `load`（L329-339）启动时登记所有记录，不拉起进程。`entry.apply`（L341-355）才 `spawnHost`，清理经 `ctx.effect`（L349）。

### 2.6 装配与启动顺序（`apps/engine/src/boot.ts`）

- 内置清单导入 `@huhu/plugin-<id>/manifest`（L54-64），由各包 `package.json` 的 `"./manifest": "./huhu-plugin.json"` 映射（如 `plugins/tasks/package.json:11`）。
- 注册：`tasks / notes / inbox / ledger / mail / safe / homecli` 在 L371-414；`automations` 在 L628-657；`versioning` 在 L659-672；`ssh` 在 L673-683。
- **第 11 个内置插件 `mcp`**：`plugins.register(createMcpSourcePlugin(...))` 位于 `boot.ts:351`，清单内联在 `packages/kernel/src/mcp-sources/index.ts:127` 起，`origin: builtin`、`activation: vault-open`、无依赖。Issue 只列了 `plugins/*` 下的 10 个，本表补入它。
- 启动顺序：L695 设置 `plugins.shouldEnable`；L709 Dispatcher 的 `isPluginEnabled`；L716 `plugins.enableAll()`（此时外部扩展尚未登记）；L813 `external.load(...)`；L815-821 只读 Vault 跳过，否则只对 `external.shouldEnable` 为真的外部扩展调用 `plugins.enable`；L822 `exposure.initialize`。
- 管理接口装配：L593 `setPluginEnabled: external.has(id) ? external.setEnabled : exposure.setPluginEnabled`。
- 其它：Home 的 `deadlineAvailable` 依赖 `plugins.isEnabled("automations")`（L581）；MCP 状态 `enabled && plugins.isEnabled("mcp")`（L605），启用时未运行则 `pluginDisabled`（L608）。

### 2.7 Dispatcher 与能力目录（`packages/kernel/src/dispatcher.ts`）

- `isPluginEnabled` 为注入函数（L28），boot 中传入 `plugins.isEnabled`（L709）。
- 能力目录过滤（L85-87）；调用入口拒绝未启用插件（L187）；`pluginDisabled` 返回于 L295、L373-376。
- 关闭中（`closing`）只保留读能力（L87）。
- `errors.pluginDisabled`（`packages/contracts/src/errors.ts:90`）带“前往插件中心”的恢复动作。

### 2.8 工作台（`packages/workbench`、`apps/desktop`）

- `PluginCenterModule.tsx`：`plugins.list`（L34）；列表过滤按 `state`（L55）；`setEnabled` 调用 `plugins.setEnabled`（L61-66）；`toggle`：启用直接调用，停用先计算依赖者并弹确认（L108-113）；详情开关 `checked = state === "active"`（L367）；依赖只显示 `dependsOn` 文本（L338、L462）。没有启用依赖的确认，没有“期望 / 原因”展示。
- `contributions.ts`：`setEnabledPlugins(ids | null)`（L153-156）；`visible` 在 `enabled === null` 时全部可见（L167-169）；快照过滤（L184-189）；`removePlugin`（L159-165）。
- `apps/desktop/src/renderer/workbench.tsx`：`PluginFilter` 仅在 `plugins.data` 到达后调用 `setEnabledPlugins`（L56-61），且只在 `endpoint` 存在时挂载（L357）。列表返回之前，全部插件贡献可见。
- 其它 `plugins.list` 消费者：`packages/workbench/src/home/HomeModule.tsx:45`、`packages/workbench/src/shell/ShellBars.tsx:40`、`plugins/ledger/src/ui/FinancialNotes.tsx:22`、`plugins/ssh/src/ui/SshStartup.tsx:9`。
- Web 入口是否复用同一 `PluginFilter` 未核对：grep 只在 `apps/desktop/src/renderer/workbench.tsx` 发现调用。

### 2.9 Automations 的可用性（`plugins/automations/src/engine/periodic-plans.ts`）

- `availability(plan)`（L94-100）：只读 → `read-only`；他人实例 → `foreign-owner`；来源缺失或已中止 → `plugin-disabled`（L97-98）；否则交给来源端口 `source.availability?.(plan)`。
- `summary`（L102 起）：不可用时 `nextAt` 为 `null`（L134 条件）。
- `sweep`（L466 起）：只为 `intent === "enabled"`、有来源、未中止、由本实例拥有的计划排期（L473）；到点前再检查 `availability.state === "ready"`。
- 其它产生 `plugin-disabled` 的位置：`plugins/automations/src/engine/task-reminder-plans.ts:82`、`follow-ups.ts:312`、`observations.ts:121`、`focus-deadline.ts:23`、`plans.ts:278`。枚举在 `packages/contracts/src/automation-plan.ts:49`。
- 结论：“插件停用后计划显示 `blocked / plugin-disabled`、到点不执行”的机制已存在，前提是来源端口被撤销（`signal.aborted`）。

### 2.10 定时与后台回调的源码粗计

仅统计 `plugins/*/src` 中的调用点，粗计，未逐个判断是否为插件定时回调；`ctx.effect` 为资源释放注册数。

| 插件 | setInterval | setTimeout | ctx.effect |
|---|---|---|---|
| automations | 2 | 2 | 4 |
| homecli | 2 | 8 | 4 |
| inbox | 0 | 0 | 0 |
| ledger | 0 | 0 | 1 |
| mail | 0 | 3 | 1 |
| notes | 1 | 3 | 1 |
| safe | 0 | 0 | 1 |
| ssh | 0 | 28 | 1 |
| tasks | 0 | 5 | 1 |
| versioning | 0 | 3 | 1 |

（`mcp` 未统计。）

## 3. 十一个内置插件的普查

“贡献”列为 模块 / 设置页 / 首页卡片 / 命令 / 能力 / 文件类型 的数量，来自 `huhu-plugin.json`（`mcp` 来自 `mcp-sources/index.ts`，能力由 `mcpSourceDescriptors` 声明，未计数）。

“拟议 defaultEnabled”是**拟议，不是决定**，需产品确认（见 brief.md 待决 2）。

| 插件 (id) | 版本 | activation | dependsOn | optionalDeps | permissions | 贡献 | 拟议 defaultEnabled | 依据与理由 |
|---|---|---|---|---|---|---|---|---|
| tasks 任务 | 0.0.3 | vault-open | 无 | homecli, automations, mail | homecli.runs.taskInput | 1/0/1/1/59/1 | **true** | 核心待办与首页卡片；inbox、automations、homecli 的常见目标。 |
| notes 知识库 | 0.0.3 | vault-open | 无 | 无 | tasks.read | 1/0/1/2/87/2 | **true** | 核心笔记与首页最近笔记；多数夹具假设其可用。 |
| automations 自动化 | 0.0.3 | vault-open | 无 | tasks, homecli, safe | tasks.read, tasks.write, homecli.sessions.terminal | 1/1/1/0/41/2 | **true（待决）** | Task 提醒（`task-reminder-plans.ts`）与 Issue #24 的内置计划都挂在它下面；关闭后二者显示 `plugin-disabled`。含 2 个 setInterval、2 个 setTimeout。默认扫描每 15 分钟（#24 原文）。需与 #24 共同决定。 |
| homecli 工作台（hc） | 0.0.3 | vault-open | 无 | safe, tasks | tasks.write, tasks.comment.system, tasks.receipt-consume | 1/1/1/5/110/0 | false | 依赖本机 hc / Herdr Core 运行时与 Agent 终端，能力面大，有派遣入口。 |
| inbox 收件箱 | 0.0.3 | vault-open | 无 | tasks, notes | tasks.write, notes.write, archives.write, archives.read | 1/0/1/1/8/1 | false | 辅助捕获；转换目标均为可选插件；关闭不影响其它功能。 |
| ledger 账本 | 0.0.3 | vault-open | 未写（默认空） | automations, notes | 无 | 1/0/0/1/74/0 | false | 个人财务专用；循环记账在 `plugins/ledger/src/engine/recurring.ts:179,282` 依赖 automations。 |
| mail 邮件 | 0.0.3 | vault-open | 未写（默认空） | 未写 | 无 | 1/0/0/1/56/0 | false | 需账户与 OAuth/SMTP 配置；`sync-schedule` 含定时同步。 |
| safe 保险箱 | 0.0.3 | vault-open | 无 | 无 | 无 | 1/1/0/1/20/0 | false | 需设置主密码，未设置前无用；被 automations、homecli、versioning 可选引用。 |
| ssh 远程连接 | 0.0.3 | vault-open | 无 | 未写（默认空） | 无 | 1/1/1/0/165/0 | false | 主机、凭据与独立 ssh2 执行层；能力面最大（165），定时调用点最多（28 个 setTimeout）。 |
| versioning 版本与同步 | 0.0.3 | vault-open | 无 | automations, safe | 无 | 1/1/1/0/22/0 | false | 写 Git、历史与同步；`plugins.json` 是同步包含项（sync.ts:78），默认开启会改变同步行为。 |
| mcp MCP 管理（内核注册） | 0.0.2-rc.1 | vault-open | 无 | 无 | 无 | 0/0/0/0/（未计数）/0 | **待决（倾向 false）** | 对外入口。`isEnabled("mcp")` 与 MCP 监听开关共同决定可用性（boot.ts:605-608）。注册于 boot.ts:351。 |

要点：
- 内置插件之间**没有硬依赖**；可选依赖只写在清单中，不参与任何启停计算。
- 拟议只把 3 个设为 true。Issue 的原则是“确需开箱即用的逐个在清单写 true 并在 PR 说明理由；其余留空或写 false”。
- 默认值改变会直接改变新 Vault 的首次体验，也会影响 §5 中的夹具。

## 4. Issue 声明与现状核对

| # | Issue 声明 | 结果 | 依据 |
|---|---|---|---|
| 1 | 清单无 `defaultEnabled`，需增加布尔字段 | 属实 | plugin-manifest.ts:27-46 |
| 2 | 内置偏好读取 `enabled !== false`，无记录即开 | 属实 | exposure.ts:124-127 |
| 3 | 外部安装固定写 `enabled: true`、记录信任、立即启动，失败回滚 | 属实 | external.ts:370-375 |
| 4 | 启动扫描只登记清单，不拉起进程 | 属实 | external.ts:329-339；boot.ts:813 |
| 5 | 硬依赖递归直接 `enable(dep)`，绕过开关 | 属实（机制），内置目前无硬依赖 | plugin-manager.ts:102-105；10 个清单 dependsOn 为空 |
| 6 | 管理写入仅在启动成功时记 `true`，仅对实际停下的列表记 `false` | 基本属实，表述需修正：写 `true` 发生在用户启用成功时（不是启动时）；写 `false` 对 `disable` 返回的实际停止列表（含级联依赖者，仅状态真正变化的）。 | system.ts:222-226、229-230；plugin-manager.ts:153-165 |
| 7 | 插件详情按 `state === "active"` 画开关 | 属实 | PluginCenterModule.tsx:367 |
| 8 | 启用名单未到达时，贡献注册表展示所有插件贡献 | 属实 | contributions.ts:167-169；desktop workbench.tsx:56-61 |
| 9 | 自动化计划有 `blocked / plugin-disabled` 机制 | 属实 | periodic-plans.ts:94-99 |
| 10 | 测试中隐含“所有内置默认开启” | 属实（机制），夹具未逐个统计 | 见 §5 |
| 11 | DeepSeek 的 `listedByDefault` 只影响展示 | 属实 | DeepSeek `packages/boot/plugin-manager/README.zh.md` L44（固定提交） |
| 12 | 旧版外部安装无条件写 `enabled: true`，该字段不能证明用户意图 | 属实 | external.ts:370；setEnabled 才写显式值（L180） |
| 13 | 基线 `5eee0e9e`，HEAD 为 `b391f0a6` | 两者存在。两个提交之间的差异未逐项对账；本文行号以 `b391f0a6` 为准 | git |

## 5. 测试前置假设盘点

| 位置 | 隐含前提 | 若默认改为“清单决定、未声明即关”的影响 |
|---|---|---|
| `tests/e2e/shell.spec.ts:1268-1300` | 新 Vault 中“知识库”即可见，无需显式开启；停用后 `.huhu/plugins.json` 中 `notes` 为 `{enabled:false}`（L1281） | 若 notes 不是 true，需在夹具中显式开启 |
| `tests/e2e/workflows/web-share.spec.ts:86-141` | homecli 在桌面、Web、CLI、MCP 中初始可用，L132 才停用 | homecli 若为 false，需显式启用 |
| `apps/cli/test/cli.test.ts:387-399` | 同上；L394 停用后 CLI 返回 `PLUGIN_DISABLED`（L395） | 同上 |
| `apps/engine/test/tool-access.test.ts:300-332` | ledger 等插件初始可用；L326-327 停用后工具 `plugin-disabled` | 同上 |
| `apps/engine/test/external-plugins.test.ts:83-100`（ACC-PL-03） | 安装 quick-clip 后可直接运行其命令 | 示例清单若未写 true，需显式启用 |
| `apps/engine/test/external-plugins.test.ts:157-205` | 安装成功后即可进入“版本穿越”“内容替换”等校验；替换后不自动运行（L157） | 安装后默认状态变化，断言需改为显式 |
| `apps/engine/test/external-plugins.test.ts:288` | 重启后保持启用；同步来的未信任扩展以停用状态加载 | 与“跟随默认”组合时要拆成两类来源断言 |
| `tests/e2e/workflows/automation-center.spec.ts:571-578、729-733` | tasks、versioning 初始开启，测试先关后开 | 默认值变化时需确认 |
| `plugins.setEnabled` 调用点（tests、apps、packages、plugins 合计 128 行） | 大多假设插件开启后再关闭 | 需逐个确认初始状态 |
| 写入 `plugins.json` 的夹具：`tests/e2e/ssh/independent-runtime.spec.ts:33`、`tests/e2e/workflows/acceptance.spec.ts:1826`、`apps/engine/test/web-share.test.ts:153` | 写入值均为 `false`，没有写 `true` 的 | 说明测试依赖“未记录即开” |
| `tests/e2e/helpers/launch.ts:86-92` | `openApp` 提供 `prepareVault` 钩子，可集中写偏好 | 可作为统一改造的入口 |
| `apps/desktop/test/settings-pages.test.ts:42-44` | `setEnabledPlugins` 的 `null` 语义 | 与“首次加载不闪现”的修正需同步更新 |

先例：`apps/engine/test/tool-access.test.ts:47`（“两个 Vault 分开保存工具选择，重启保持版本，未配置的新工具关闭，损坏时失败关闭”）是同一类默认值的测试模板。注意 `tool-access.test.ts:265` 的“L11 账本默认关闭”是**工具开放**，不是插件启停，名称相近，不要混用。

未穷举：`packages/kernel/test/plugin-manager.test.ts`、`packages/kernel/test/kernel-exposure.test.ts`、`apps/engine/test/fixtures`、`packages/workbench/test` 中的插件用例只做了 grep，没有逐条阅读。

## 6. 与 #24、#21 的耦合点

**#24（Automations 重构，`.agents/dev/changes/2026-12-05-issue-24-automations-refactor/source/issue-24.md`）**

- #24 L42：Tasks 的默认扫描被列为内置计划，每 15 分钟运行。若 automations 默认关闭，该内置计划显示 `plugin-disabled`（periodic-plans.ts:94-99）。这要求 #25 的 automations 默认值与 #24 一起决定。
- #24 L57：`ensureBuiltin` 在对象创建与插件恢复时幂等补齐。#25 要求“重新开启不能叠加监听或重复派送”（issue-25 验收第 2、3 条）。两者的幂等键需一致。
- #24 L28、L124：停用插件时显示“来源不可用”。#25 的原因代码需与之使用同一词表（现有 `plugin-disabled` 文案见 system.ts:53、plugins/automations/src/ui/plan-presentation.ts:16）。
- #24 L143：“插件停用/恢复时计划状态准确，相同对象反复注册不新增”，与 #25 的“重启、反复扫描不产生副作用”是同一条生命周期要求。
- #24 的 `BuiltinPlanDefinition` 在插件 `apply` 时登记，因此 #25 的“关闭→不得 apply”也决定了内置计划何时存在。

**#21（Web/H5 统一宿主，`.agents/dev/changes/2026-12-05-issue-21-web-h5-unified-host/source/issue-21.md`）**

- #21 L157：“MCP 开关与现有插件管理仍是唯一事实源”。#25 的 `plugins.list` 投影必须是桌面与 Web 的同一份。
- #21 L270：一个 Engine 只装配一次业务插件与 Automations，桌面 attach 复用公开 Host。#25 的启停路径不能因第二入口而重复 apply。
- #21 L107-114：计划把 `WorkbenchApp` 迁入 `packages/workbench-app`。当前 `PluginFilter` 位于 `apps/desktop/src/renderer/workbench.tsx:56`，迁移时需一并移动，保留“只在拿到列表后过滤”的修正。
- #21 L531（C07）：页面启停、工具开放、MCP 开关后，工作台、HTTP、MCP 的能力与状态一致。与 #25 的验收同向，宜作为同一组端到端用例。
- #21 与 #25 都会改 `plugins.setEnabled` 的调用方和 Web 入口，合并顺序需要在批次阶段决定。

## 7. AGENTS 冲突与客观事实

### 7.1 “尚未正式发布”与仓库的发布记录

- AGENTS.md L3-5：“Huhu 尚未正式发布。所有 Change、Issue 和日常修改都按‘没有旧用户、没有旧数据要照顾’处理。”
- `git tag --list`：`v0.0.1`、`v0.0.2`、`v0.0.3`。
- `5eee0e9e docs(release): 记录 v0.0.3 正式发布与资产校验`（2026-12-05 10:05 +0800）。
- 标签证明有过发行记录。本批次的升级处理适用根目录项目指令，旧版使用者重新配置插件选择。

### 7.2 Issue 的“旧 Vault 的确定性处理”

- Issue 要求：保留明确的 `false`；保留有可靠来源的手动 `true`；无法区分来源的 `true` 回到清单默认，并一次性提示；迁移幂等；只读打开不改偏好。
- AGENTS 要求：不写旧格式读取器、迁移器、过渡开关或“保留旧版以防万一”的分支；规格中出现“迁移旧数据、保留旧入口”等要求时，以 AGENTS 为准，并在决策记录中注明。
- 本 Change 采用根规则。P42 验证旧格式拒读、原件保全与显式重新配置。[D01](decisions.md#d01-未发布阶段不做兼容旧-vault-直接替换为新偏好格式)

### 7.3 旧数据的客观事实（供决策，不代表结论）

- 内置 `plugins.json`：只由 `plugins.setEnabled` 的用户动作写入（`system.ts:225`、`:230`，后者包括用户确认的级联）；启动路径不写。因此现有内置记录的值来自用户动作（手动操作，或经用户确认的级联关闭），没有启动路径写入的值。
- 外部 `external.json`：安装时无条件写 `enabled: true`（external.ts:370）；`setEnabled` 写显式值（L180）。所以外部记录中的 `true` 确实不能证明用户意图，与 Issue 判断一致。
- 只读打开且 `.huhu` 不可写时，偏好读自临时目录（vault.ts:177、:190）。
- `plugins.json` 随版本与同步传播（sync.ts:78）。

### 7.4 “按 Vault 保留选择”的载体

- 偏好位于 `<root>/.huhu/plugins.json`。`vault.ts:100` 的注释把 `stateDir` 定义为运行状态，“不属于 Vault 内容”。Issue 的“同一 Vault”语义需要在 decisions.md 中明确：是否等同于 `.huhu` 目录（包括同步）。

## 8. 未核对与未运行

- 未运行任何构建、单测、E2E、类型检查（按 task01 与 AGENTS 的验证规则）。
- 未逐条读完：`packages/kernel/test/plugin-manager.test.ts`、`packages/kernel/test/kernel-exposure.test.ts`、`apps/engine/test/fixtures`、`packages/workbench/test` 中的插件用例。
- 未核对 Web 入口（`apps/desktop/src/web`）的插件过滤路径。
- 未核对 versioning 同步对 `plugins.json` 的合并策略（只读到包含清单，sync.ts:78）。
- 未核对 `mcp` 插件与 MCP 监听开关的完整关系（只读到 boot.ts:351、605-608）。
- 未核对 Dispatcher 只读路径是否拦截 `plugins.setEnabled`。
- 未逐个打开 10 个内置插件的 `apply` 实现，检查启动副作用。§3 的拟议值只依据清单、依赖与源码计数。
- 未检索外部实现（按 task01 只读 `temp/sources` 与仓库）。
