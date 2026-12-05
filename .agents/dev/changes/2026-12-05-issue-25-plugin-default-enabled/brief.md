# 需求简报：Issue #25 插件默认启停与按 Vault 保存的选择

本简报只整理需求，不实施。细节见 [research.md](research.md)（现状与普查）和 [reuse.md](reuse.md)（复用台账）。原始材料见 [source/issue-25.md](source/issue-25.md)。

## 用户目标

- **谁、什么情境：** Huhu 用户，在打开新 Vault 或扫描到新功能插件时。
- **遇到的问题：** 不知道有哪些功能可用，也没有决定启用哪些的机会；插件默认状态不由插件自己声明。
- **希望看到的结果：** 每个功能插件在清单中声明 `defaultEnabled: true | false`，省略即为关闭；用户明确选过之后，同一 Vault 以用户选择为准；关闭后，后台回调和外部工具调用真正停止。
- **交付到哪里：** 桌面、Web 与 Engine 共用的插件中心和生命周期。宿主内核与管理入口保持可达，全部可选功能关闭是受支持的状态。

## 来源与已有决定

| 来源 | 版本 / 时间 | 相关事实或决定 |
|---|---|---|
| [source/issue-25.md](source/issue-25.md)（GitHub Issue #25，原生 ID `I_kwDOVmq61M8AAAABla8MeA`） | 创建与更新 2026-12-05T03:46:03Z；抓取 2026-12-05 12:10（+08:00）；评论 0 条 | 行为契约表、九格规则、外部扩展安装、依赖、关掉后的可观察结果、旧 Vault 处理、五条验收 |
| AGENTS.md（未发布阶段不做兼容；复用优先） | 当前仓库规则 | 与 Issue 的旧 Vault 处理冲突，见待决 1 |
| `temp/sources/deepseek-harness` @ `841f76d3` | 固定提交 | 可复用参考，见 reuse.md |
| Issue 声明的基线 | `5eee0e9e` | 本地 HEAD 为 `b391f0a6`，两者均存在 |

- 现行行为与验收见[正式规格](spec.md)，实施切片见[实施计划](plan.md)。
- Issue 的“旧 Vault 的确定性处理”与 AGENTS 的冲突已记录在[决策记录](decisions.md)，接口和状态所有权见[设计说明](design.md)。
- 与本 Issue 相关的其它 Change：#24（Automations 重构）与 #21（Web/H5 统一宿主），耦合点见 research.md §6。

## 当前事实

- 清单没有 `defaultEnabled`（`packages/contracts/src/plugin-manifest.ts:27-46`）。
- 内置偏好写在 `.huhu/plugins.json` 的 `builtin.<id>.enabled`，缺失即开（`packages/kernel/src/exposure.ts:124-127`）。格式没有版本和来源。
- 自动启动只看偏好，不看清单（`apps/engine/src/boot.ts:695, 716`）。
- 硬依赖递归绕过开关（`plugin-manager.ts:102-105`）。但内置清单没有硬依赖。
- 外部扩展安装即写 `enabled: true` 与信任，然后启动，失败回滚（`packages/kernel/src/plugins/external.ts:370-375`）。
- 工作台开关只看 `active`（`PluginCenterModule.tsx:367`）；`plugins.list` 没有意图、默认值或原因字段（`system.ts:157-177`）。
- 桌面端在拿到列表之前，所有插件贡献可见（`contributions.ts:167-169`；`apps/desktop/src/renderer/workbench.tsx:56-61`）。
- 自动化已有 `blocked / plugin-disabled` 机制（`plugins/automations/src/engine/periodic-plans.ts:94-99`）。
- 实际有 11 个内置插件（10 个在 `plugins/*`，另有内核注册的 `mcp`），普查见 research.md §3。拟议默认值未决定。
- 大量测试和夹具假设新 Vault 中插件已开启（research.md §5）。

## 范围与非目标

**范围（沿用 Issue 的行为契约）：**

- 清单字段 `defaultEnabled: boolean`，省略为关；只接受布尔字面值，非法值给出诊断并阻止激活。内置与外部共用规则。
- 用户覆盖按 Vault 保存；只有“恢复插件默认”才移除覆盖。手动开关即使与清单值相同也保留。
- 扫描、刷新、重启不产生启动副作用，也不伪造偏好记录。
- 外部扩展可以安装成功并保持关闭；与信任、哈希、只读、名称冲突、回滚等现有规则共存。
- 依赖不绕过开关：自动启动遇到缺失或关闭的硬依赖时显示“待依赖”；用户手动启用时，经确认后一并启用依赖。
- 工作台与 Engine 的同一份投影：开关显示意图，旁边显示实际状态与原因。
- 关闭后各入口不可用，资源（监听、计时器、订阅、扩展进程、派遣）回收，重新开启不叠加。
- 受影响的测试前置条件同批更新。

**非目标：**

- 不设“所有内置默认开”的兜底。
- 不引入 DSH 的 profile YAML、HMR 或包管理器流程。
- 不以 #23 为前置条件；#24 的注册接口只约束接口，不在本 Change 实现。
- 不设计新的按需激活机制。`on-demand` 目前没有运行代码，它的语义交给规格阶段定义（待决 10）。
- 按根目录项目指令直接切换偏好格式。
- 本 Change 当前阶段不改任何代码。

## 成功条件

用户已明确的可观察结果，来自 [source/issue-25.md](source/issue-25.md) 的“关掉后，用户应能观察到什么”表和“实施顺序与验收”六条：

1. 清单九格规则、非法值、清单升级；显式 `false` 不被清单 `true` 覆盖；两个 Vault 设置相反、反复扫描、重启、恢复默认的结果符合预期。
2. 新 Vault 中扫描三个样例（true、false、未声明）：三者都在插件中心可见；只有满足启动条件的 true 样例执行一次。全部关闭时，可从管理入口重新开启。
3. 默认关闭的外部包可以安装并保持登记；重启不拉起进程；手动开启后可用。覆盖未信任、哈希变化、只读、按需激活、名称冲突、安装失败回滚，以及启用失败后的重试或关闭。
4. 依赖：默认开启的插件依赖一个关闭的插件时不偷偷启动；明确启用依赖、拒绝连带操作、缺失依赖、可选依赖各有用例；快速开关、并发调用或启用失败后关闭，最终偏好、资源数和 UI 一致。
5. 端到端：样例同时贡献命令、页面或 Widget，以及一个可计数的后台回调。开→关→开，核对注册、调用计数和资源回收；桌面与 Web 刷新、旧 CLI 与 MCP 调用均不能绕过关闭；关闭期间 Task 提醒或 HomeCLI 派遣投递数为零。
6. 用旧 Vault 样本验证旧偏好不产生覆盖、初次和只读打开保全原件、扩展包及授权，显式重新选择后才写新偏好。

进入正式规格时，这些条目由 dev-spec 写入同一 Change 的 `spec.md`，并改写为可观察的 Given / When / Then。

## 待决问题

以下为收集 Issue 时记录的问题，现行决定见[决策索引](decisions.md#待决问题与决定的对应)。实施前仅需按 K1 核对升级说明、按 K2 确认默认矩阵。

1. **旧 Vault 的切换规则已定。** 仓库有 `v0.0.3` 标签。原 Issue 的历史选择迁移要求依根目录项目指令由 P42 的直接替换验收取代。K1 仅确认重新配置说明的措辞。[D01](decisions.md#d01-未发布阶段不做兼容旧-vault-直接替换为新偏好格式)
2. **各内置插件的 `defaultEnabled` 取值。** research.md §3 给出拟议：`tasks`、`notes`、`automations` 为 true；其余 false；`mcp` 待定。阻塞：清单取值、夹具改动范围、首次体验。解决：产品确认（dev-grill 或直接确认）。
3. **手动设置与清单值相同时是否保留覆盖。** Issue 要求保留；DSH 相反（README L40 移除与默认相同的覆盖）。阻塞：偏好格式与“恢复默认”语义。解决：架构决策，写入 decisions.md。
4. **启用失败后是否保存意图。** Issue 要求显示“已选择、未运行”和原因；现状是失败时不写偏好（`system.ts:222-226`）。阻塞：投影字段与 UI 状态。解决：决策与规格。
5. **安装时是否写信任。** 现状是安装即信任（`external.ts:371`）。Issue 要求安装后可保持关闭，并要求复制或替换的包不能靠声明取得信任。阻塞：安装事务与“启用授权”的边界。解决：架构决策。
6. **外部清单的 `defaultEnabled: true` 的效力边界。** 建议只影响期望启动意图，不改变信任绑定（`trustKey`）。阻塞：安装对话框文案与验收。解决：规格。
7. **依赖启用的确认交互。** 工作台目前只有停用时的依赖确认（`PluginCenterModule.tsx:108-113`），没有启用依赖的确认，`plugins.setEnabled` 也没有对应参数。阻塞：UI 与能力参数。解决：规格；若涉及可见布局，按 dev-intake 规则先由 dev-prototype 确认原型。
8. **只读 Vault 的偏好来源。** 只读打开且 `.huhu` 不可写时偏好读自临时目录（`vault.ts:177、190`）。是否接受？阻塞：只读验收。解决：规格。
9. **`mcp` 的默认值与 MCP 监听开关的关系。** 阻塞：`mcp` 的清单值（boot.ts:351、605-608）。解决：核对后决定。
10. **`on-demand` 的语义。** 目前没有运行代码，schema 中存在。阻塞：`on-demand` 与 `defaultEnabled: true` 组合的意义。解决：规格。
11. **测试夹具的改造范围。** 约 128 行 `plugins.setEnabled`，以及隐含默认开启的夹具（research.md §5）。选择集中写偏好（如 `openApp` 的 `prepareVault`），还是逐个调整。阻塞：开发验证计划。解决：plan 阶段统计后决定。
12. **Web 入口是否复用 `PluginFilter`。** 未核对（research.md §8）。阻塞：首次加载不闪现的验收。解决：架构阶段读取 `apps/desktop/src/web`。
