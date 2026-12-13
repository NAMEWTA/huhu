# 插件期望状态与生命周期协调：设计说明

Issue #25 的结构设计。决定的理由见 [decisions.md](decisions.md)，行为契约见 [spec.md](spec.md)，实施拆分见 [plan.md](plan.md)。基线 `main@b391f0a6`。

## 问题

Huhu 已有一套能用的插件生命周期：`PluginManager` 串行启停、停用先拒新调用再释放作用域、外部扩展有内容哈希信任和安装回滚。缺的是**一个**回答「这个插件现在应不应该运行、为什么没在运行」的地方。现在这个答案分散在五处，而且互相不一致：

- 内置偏好「无记录即开」（`ExposureStore.pluginEnabled`，`packages/kernel/src/exposure.ts:124-127`）；外部偏好在另一个文件里，并与信任绑在一起（`ExternalPlugins.shouldEnable`，`packages/kernel/src/plugins/external.ts:158-162`）。
- 启动时 `enableAll` 只问偏好（`apps/engine/src/boot.ts:695, 716`），外部扩展另有一段启动循环（`boot.ts:815-821`），安装又走第三条路径（`external.ts:370-375`）。
- 硬依赖递归 `enable(dep)` 绕过所有开关（`packages/kernel/src/plugin-manager.ts:102-105`）。
- 管理写入是「先启动、成功才记」（`packages/kernel/src/capabilities/system.ts:222-226`），失败时用户的选择丢失。
- 工作台只看 `state === "active"` 推断开关（`PluginCenterModule.tsx:367`），首屏在列表到达前展示全部贡献（`contributions.ts:167-169`）。

必须遵循的约束：

- 清单是 `PluginManifestSchema`（`packages/contracts/src/plugin-manifest.ts:27`），非 strict，新字段必须显式加入 schema 才会保留。
- 停用顺序「先置非活动让 Dispatcher 拒绝新调用，再 `dispose`，再 `confirmStopped`」不能被破坏（`plugin-manager.ts:153-161`）。
- 外部扩展会经 HTTP 回调 Engine，必须在私有回环监听之后启动（`boot.ts:812`）。
- Lead 锁定的启动顺序和词表（[decisions.md D11](decisions.md#d11-跨-change-接口边界2421)）。
- 未发布阶段直接替换，不写兼容分支（[D01](decisions.md#d01-未发布阶段不做兼容旧-vault-直接替换为新偏好格式)）。

## 用法（调用者视角）

### 1. Engine 启动协调（`apps/engine/src/boot.ts`）

```ts
const preferences = new PluginPreferences(vault.files);          // 读 .huhu/plugins.json
const plugins = new PluginManager(root, facade, events, {
  selection: (id) => preferences.selection(id),                   // { source: "default" } | { source: "user", enabled }
  admission: (id) => (external.has(id) ? external.admission(id) : null), // 外部：untrusted / hash-mismatch / read-only
});
plugins.register(createMcpSourcePlugin(...));                    // 11 个内置插件登记，不执行 apply
// ...其余内置插件 register
external.load(builtinIds);                                       // 外部扩展只登记，不拉进程
await plugins.reconcile({ origin: "builtin" });                  // 期望开启且条件满足才 apply
// #24 动作注册与内置计划确保
// 私有回环监听启动
await plugins.reconcile({ origin: "external" });                 // 与安装后、偏好变化后是同一个函数
```

调用者不需要知道依赖、信任、只读或 `activation` 的规则。`reconcile` 不写偏好，可以反复调用：已在运行的不会再次 `apply`。

### 2. 管理能力（`plugins.setEnabled` / `plugins.resetToDefault`）

```ts
// 工作台：启用一个依赖未开的插件
await engine.call("plugins.setEnabled", { id: "report", enabled: true }, { write: true });
// → INVALID_INPUT { reason: "dependency-confirmation", alsoEnabled: ["ledger"] }，未写入任何东西
await engine.call("plugins.setEnabled", { id: "report", enabled: true, alsoEnabled: ["ledger"] }, { write: true });
// → { desiredEnabled: true, runtimeState: "failed", reasonCode: "activation-failed", alsoEnabled: ["ledger"], alsoDisabled: [] }
//   意图已保存；用户可重试或关闭

// CLI / MCP（只能管理内置插件，必须带清单版本）
await call("plugins.resetToDefault", { id: "notes", expectedVersion: "0.0.3" });
// → { desiredEnabled: true, selectionSource: "default", runtimeState: "active", ... }
```

### 3. 工作台消费投影（`PluginFilter`、插件中心）

```tsx
const list = useCapability<PluginStatus[]>("plugins.list", {});
// PluginFilter：只在列表到达后放出插件贡献
useEffect(() => { if (list.data) registry.setEnabledPlugins(list.data.filter(isContributing).map((p) => p.id)); }, [list.data]);
// 插件中心：开关绑定意图，旁边显示实际状态与原因
<ChoiceSwitch checked={p.desiredEnabled} ... />
<Badge>{t.plugins.runtime[p.runtimeState]}</Badge> {p.reasonCode && t.plugins.reasons[p.reasonCode]}
```

桌面与 Web 共用这段代码（Web 入口 `apps/desktop/src/web/main.tsx` 直接渲染 `WorkbenchApp`），都不自行推断状态。

## 形态

### 数据

```ts
// packages/contracts/src/plugin-manifest.ts（扩展）
defaultEnabled: z.boolean().optional()   // 只接受布尔字面值；"false"、1、null 都是清单错误

// packages/contracts/src/plugin-status.ts（新增，工作台与 Engine 共用）
export type PluginSelection = { source: "default" } | { source: "user"; enabled: boolean };
export type PluginRuntimeState = "active" | "inactive" | "failed";
export type PluginReasonCode =
  | "plugin-disabled" | "missing-dependency" | "dependency-disabled" | "untrusted"
  | "hash-mismatch" | "read-only" | "activation-failed" | "invalid-manifest"   // Lead 锁定的 8 个共享代码
  | "awaiting-activation" | "cleanup-unconfirmed";                             // 仅插件中心使用
export interface PluginStatus {
  id: string; title: string; description: string; version: string; origin: "builtin" | "external";
  activation: "vault-open" | "on-demand"; dependsOn: string[]; optionalDeps: string[]; permissions: string[];
  contributes: { modules: string[]; settingsPages: string[]; capabilities: string[] };
  defaultEnabled: boolean; selectionSource: "default" | "user"; desiredEnabled: boolean;
  runtimeState: PluginRuntimeState; reasonCode?: PluginReasonCode; missingOrDisabledDeps: string[];
  error?: string; contentDigest?: string;   // 仅工作台调用方
}

/** 唯一的期望状态公式。纯函数，九格测试直接覆盖。 */
export function desiredEnabled(manifest: { defaultEnabled?: boolean }, selection: PluginSelection): boolean {
  return selection.source === "user" ? selection.enabled : (manifest.defaultEnabled ?? false);
}
```

```ts
// packages/kernel/src/plugin-preferences.ts（新增）
// 文件：.huhu/plugins.json = { formatVersion: 1, revision: number, overrides: Record<id, { enabled: boolean }> }
export class PluginPreferences {
  constructor(files: VaultFiles);
  status(): { state: "ready" | "missing" | "unrecognized"; revision: number };
  selection(id: string): PluginSelection;           // 文件缺失或无法识别 → { source: "default" }
  /** 一次原子写入多项变更；null 表示移除覆盖。串行化；VaultFiles CAS；只读抛 READ_ONLY_VAULT。 */
  update(changes: ReadonlyMap<string, boolean | null>): Promise<{ revision: number }>;
}
```

### 状态所有权

| 状态 | 唯一所有者 | 其他模块如何访问 |
| --- | --- | --- |
| 用户意图（覆盖） | `PluginPreferences` | `selection(id)` 只读；只有管理能力和外部安装/卸载调用 `update` |
| 清单默认值 | 清单（`PluginManifest.defaultEnabled`） | 注册时随清单进入 `PluginManager` |
| 外部扩展安装记录、授权、本机信任 | `ExternalPlugins` | `admission(id)` 只读，返回阻塞原因或 `null` |
| 运行态、依赖阻塞、错误 | `PluginManager` | `status(id)` / `list()` 投影；`isEnabled(id)` 给 Dispatcher |

`ExposureStore` 不再持有插件偏好；`ExternalPlugins.setEnabled` 和记录中的 `enabled` 字段删除。

### `PluginManager` 的接口变化

```ts
interface PluginPolicy {
  selection(id: string): PluginSelection;
  admission(id: string): Extract<PluginReasonCode, "untrusted" | "hash-mismatch" | "read-only"> | null;
}
class PluginManager {
  constructor(root, facade, events, policy: PluginPolicy);
  register(entry, pendingInstall?): void;                     // 不变：登记 + 依赖环检查
  reconcile(scope?: { origin?: "builtin" | "external"; ids?: readonly string[] }): Promise<void>;
  activateOnDemand(id: string): Promise<PluginRuntimeState>;  // 仅 Dispatcher 调用
  disable(id: string): Promise<string[]>;                     // 不变：先拒调用再 dispose；不写偏好
  status(id: string): PluginStatus; list(): PluginStatus[];   // 投影
  isEnabled(id: string): boolean;                             // 不变：kernel 恒真，其他要求 active
}
```

删除：`shouldEnable`、`enableAll`、`activateInstall`、`onInstallConfirmed` 回调（安装确认改由 `ExternalPlugins` 在登记成功后直接调用注册表）、`doEnable` 中的依赖递归。

**`reconcile` 的规则**（按依赖拓扑顺序处理范围内的插件）：

```text
desired = desiredEnabled(manifest, policy.selection(id))
desired = false                          → 若在运行则 disable(id)；原因 plugin-disabled
硬依赖未安装                             → 不运行；missing-dependency
硬依赖未在运行                           → 不运行（若在运行则停用）；dependency-disabled
policy.admission(id) 非空                → 不运行；untrusted / hash-mismatch / read-only
activation = "on-demand" 且未被触发      → 不运行；awaiting-activation
已在运行                                 → 不动作（幂等，不会第二次 apply）
否则                                     → apply；失败则 dispose 回滚，failed / activation-failed
```

原因在投影时由同一组条件计算，不另存一份，避免运行态与原因不同步。

**停用顺序不变**：`rt.state = "inactive"`（Dispatcher 立即拒绝新调用）→ `dispose`（作用域内的监听、计时器、订阅、扩展 Host 释放）→ `confirmStopped`。依赖者由 `reconcile` 计算为 `dependency-disabled` 后按同一顺序停下，偏好不变。

### 管理能力的事务形状

`plugins.setEnabled` 与 `plugins.resetToDefault` 共用一个内部函数 `changeSelection(id, next: boolean | null, confirm)`，沿用 `system.ts:189` 的 `pluginChanges` 串行链：

```text
1 校验：调用方规则（非工作台仅内置、expectedVersion 必填）、只读 → READ_ONLY_VAULT、
        外部扩展 untrusted/hash-mismatch 时 trustContent 必须等于当前 contentDigest、
        alsoEnabled / alsoDisabled 精确匹配 Engine 计算的集合
2 写入：preferences.update({ id: next, ...alsoEnabled: true })   ← 失败即返回，运行态不变
3 应用：必要时 external.trust(id)；mcp 停用先关监听；plugins.reconcile({ ids: 目标 + 依赖 + 依赖者 })
4 返回：目标插件的投影 + alsoEnabled + alsoDisabled；回收未确认则抛 outcome: "unknown"
```

### 外部扩展

```text
install(source, grants, { enable? }):
  inspect → 授权一致 → 名称冲突 → 复制包 → 写 { version, grants } → 写信任 → register(pendingInstall)
  → confirmPluginInstall → enable 时 preferences.update({ id: true })
  任一步失败：rollback（注销、删包、删记录与信任、删本次覆盖、只删本次新建的数据目录）
  事务成功后：plugins.reconcile({ ids: [id] })   ← 启动失败不回滚，返回 failed / activation-failed
load(builtinIds):     登记全部记录；清单无效的包放入诊断表，以 invalid-manifest 出现在投影中并保留名称
admission(id):        只读 → read-only；无信任 → untrusted；trustKey 不符 → hash-mismatch；否则 null
uninstall(id):        现有流程 + preferences.update({ id: null })
```

### 按需激活

Dispatcher 在 `run()` 找不到能力处理函数时（`dispatcher.ts:370-375`），若所属插件的投影为 `awaiting-activation`，先按已声明的能力描述授权，再调用 `plugins.activateOnDemand(owner)`（同一插件的并发请求合并），成功后重新查找处理函数并执行。`discover`、能力目录、搜索、`plugins.list` 都不触发激活。

### 工作台首屏

`ContributionRegistry` 的 `enabled` 从 `ReadonlySet | null`（null = 全部可见）改为 `ReadonlySet | "pending"`。`pending` 时快照只含 `kernel` 贡献，首页卡片目录返回加载状态而不是 `disabled`。`PluginFilter` 收到第一份 `plugins.list` 后才放出插件贡献。

### 接口深度

`PluginManager` 对外只多了 `reconcile` 和 `status`，却吸收了期望状态、依赖阻塞、信任与只读门禁、按需激活、原因计算五类规则。`boot.ts` 的两段启动循环、`external.install` 的启动与回滚、`system.ts` 的偏好写入时机都收敛为调用这两个方法。调用方仍需知道的只有：管理写入要先确认连带集合，外部重新信任要带内容摘要。这两点是用户授权的一部分，不能隐藏。

## 综合决策

以「单一偏好存储 + `PluginManager` 内的协调函数」为基础。DeepSeek Harness 提供了 persist-then-apply 顺序和「已选择、未运行」的展示方式；Huhu 自己的 `VaultFiles` CAS 写入、`alsoDisabled` 确认模式和停用顺序原样复用。拒绝了 DSH 的同值覆盖移除、profile 层级和 HMR（[decisions.md D03](decisions.md#d03-手动选择一律保存为用户覆盖只有恢复默认才移除)、[reuse.md](reuse.md#不复用的部分)）。

## 接受的权衡

- 我们接受「启动失败不是调用失败」，以换取用户意图不再因一次失败而丢失。调用方必须读返回的 `runtimeState`，不能只看调用是否成功。
- 我们接受删除 `ExternalPlugins` 记录中的 `enabled`，让偏好只有一个存放位置，以换取内置与外部规则完全一致。代价是外部扩展的意图会随 `plugins.json` 同步到其他设备；信任仍是本机的，所以这不会让扩展在别处自行运行。
- 我们接受停用级联不再写依赖者的偏好，以换取依赖恢复后依赖者自动回到用户原本的选择。依赖者在停用期间显示「待依赖」而不是「已停用」，这是有意的。
- v0.0.x 升级后按清单默认运行。用户重新选择时才写入新格式覆盖。
- 我们接受 `awaiting-activation` 和 `cleanup-unconfirmed` 两个仅插件中心使用的原因代码，而不扩大 Lead 锁定的共享词表。
- 我们接受 `plugins.list` 保持数组、偏好格式状态另设 `plugins.preferences.status`，以换取与 #21、#24 的接口稳定。

## 考虑过的替代方案

**A. 双偏好文件 + 统一策略层。** 内置偏好留在 `plugins.json`，外部意图留在 `external.json`，上面再加一层把两者映射为 `PluginSelection`。调用方看到的接口与推荐方案相同，但策略层要同时理解两种存储、两种写入路径和两种原子性保证；一次「启用外部扩展连带启用内置依赖」需要跨两个文件提交，无法原子完成。接口同样浅，复杂度只是换了位置，因此不选。

**B. apply-then-persist（保留现状顺序）。** 先启动，成功再记。调用方看起来简单（失败就是失败），但用户意图在启动失败、Engine 崩溃或依赖阻塞时丢失，无法实现 Issue 要求的「已选择、未运行」与重试。工作台必须自己记住用户刚才想做什么，等于把状态复制到前端。不选。

**C. 把期望状态做成 `PluginManager` 之外的独立协调器。** 新建 `PluginLifecycleCoordinator` 持有偏好、依赖与门禁，`PluginManager` 只做 apply/dispose。这会让「依赖是否在运行」「是否正在启停」两个问题跨两个模块回答，串行化也要在两处保持，出现两个写入运行态的模块。`PluginManager` 已经拥有依赖拓扑和串行化，把协调放进去更深。不选。

## 开放问题与风险

- K1 仅核对升级说明中重新配置的对象与措辞。02、04、07 用旧 Vault 样本验证原文件、授权与包的保全，以及新偏好生效的时点。[D01](decisions.md#d01-未发布阶段不做兼容旧-vault-直接替换为新偏好格式)
- K2：`automations` 与 `mcp` 的默认值是否按推荐？前者需与 #24 共同确认。
- 风险：默认值变化会让大量依赖「插件默认开」的测试失效。[D10](decisions.md#d10-测试前置条件逐个声明不设全开兜底) 要求逐个声明前置条件，02 与 07 承担；在两者都完成之前，整合分支上的全量套件不能作为验收依据。
- 风险：内置插件 `apply` 是否都把监听、计时器和订阅挂在作用域上，研究阶段未逐个核对（[research.md §8](research.md#8-未核对与未运行)）。03 与 07 用资源计数回归覆盖「开→关→开不叠加」，发现泄漏时在对应插件内修复。
- 风险：同步带来的新 `plugins.json` 字节会让本机下一次写入 CAS 失败。返回 `VERSION_CONFLICT` 并让工作台重新读取是预期行为，不自动合并。

## 下一步实现

先做 [01](tasks/01-manifest-default-contract.md)：在 contracts 加 `defaultEnabled` 与 `desiredEnabled` 纯函数、`PluginStatus` 类型，11 个内置清单按 K2 声明，九格与非法值单测先行。
