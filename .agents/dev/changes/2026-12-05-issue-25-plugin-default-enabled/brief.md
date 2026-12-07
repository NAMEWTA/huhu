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
| [source/issue-25.md](source/issue-25.md)（GitHub Issue #25，原生 ID `I_kwDOVmq61M8AAAABla8MeA`） | 创建与更新 2026-12-05T03:46:03Z；抓取 2026-12-05 12:10（+08:00）；评论 0 条 | 行为契约表、九格规则、外部扩展安装、依赖、关掉后的可观察结果、旧 Vault 处理、六条验收 |
| AGENTS.md（未发布阶段不做兼容；复用优先） | 当前仓库规则 | 旧 Vault 处理依 D01 直接替换 |
| `temp/sources/deepseek-harness` @ `841f76d3` | 固定提交 | 可复用参考，见 reuse.md |
| Issue 声明的基线 | `5eee0e9e` | 初审 HEAD 为 `b391f0a6`，两者均存在 |

- 现行行为与验收见[正式规格](spec.md)，实施切片见[实施计划](plan.md)。
- Issue 的“旧 Vault 的确定性处理”与 AGENTS 的冲突已记录在[决策记录](decisions.md)，接口和状态所有权见[设计说明](design.md)。
- 与本 Issue 相关的其它 Change：#24（Automations 重构）与 #21（Web/H5 统一宿主），耦合点见 research.md §6。

## 首次调研基线（`b391f0a6`）

- 清单没有 `defaultEnabled`（`packages/contracts/src/plugin-manifest.ts:27-46`）。
- 内置偏好写在 `.huhu/plugins.json` 的 `builtin.<id>.enabled`，缺失即开（`packages/kernel/src/exposure.ts:124-127`）。格式没有版本和来源。
- 自动启动只看偏好，不看清单（`apps/engine/src/boot.ts:695, 716`）。
- 硬依赖递归绕过开关（`plugin-manager.ts:102-105`）。但内置清单没有硬依赖。
- 外部扩展安装即写 `enabled: true` 与信任，然后启动，失败回滚（`packages/kernel/src/plugins/external.ts:370-375`）。
- 工作台开关只看 `active`（`PluginCenterModule.tsx:367`）；`plugins.list` 没有意图、默认值或原因字段（`system.ts:157-177`）。
- 桌面端在拿到列表之前，所有插件贡献可见（`contributions.ts:167-169`；`apps/desktop/src/renderer/workbench.tsx:56-61`）。
- 自动化已有 `blocked / plugin-disabled` 机制（`plugins/automations/src/engine/periodic-plans.ts:94-99`）。
- 实际有 11 个内置插件（10 个在 `plugins/*`，另有内核注册的 `mcp`），普查见 research.md §3。K2 已于 12 月 6 日确认三开八关。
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
- #24 负责动作注册接口。本 Change 负责用启停状态约束发现、调用和作用域回收。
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

P01–P42 覆盖原 Issue 的六项验收。实施时按分票区分已入代码、已取得的分票证据和待跑的冻结候选检查。[正式规格](spec.md) · [实施进展](plan.md)

## 已决事项

[初次调查的问题与原编号](https://github.com/NAMEWTA/huhu/blob/18aa6bea6be8d15c80997ef41e80649ad5c7f8d8/.agents/dev/changes/2026-12-05-issue-25-plugin-default-enabled/brief.md#待决问题)

K1、K2 与插件中心原型均已于 12 月 6 日签收。旧偏好直接替换，业务数据和已安装包按 D01 保全。新 Vault 默认开启 `tasks`、`notes`、`automations`，含 `mcp` 在内的其余八项默认关闭。显式选择保存为用户覆盖，即使启动失败也展示该意图及实际原因。本机信任、权限和用户启停分别检查。只读来源、按需激活、依赖确认、首屏过滤及夹具范围的十二项调查均有对应决定。[决策索引](decisions.md#待决问题与决定的对应) · [原型签收](prototype-review.md#用户确认)
