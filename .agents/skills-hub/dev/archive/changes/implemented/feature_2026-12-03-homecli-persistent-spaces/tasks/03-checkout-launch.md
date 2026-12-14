# 03 在所选工作树可靠地启动 Agent CLI 或 Shell

已交付，Linux 最终候选验收通过（[验收报告](../evidences/03-checkout-launch.md)）。

从项目或空工作树打开「新建会话」，核对机器和目录，在新标签或指定方向的分栏启动会话。已有启动探测、环境授权和回执继续使用。该票同时交付受管进程与发起 Space、启动检出的可核对关系，供会话归属和窗格定位复用。[规格 §3](../spec.md#3-在-space-里启动和操作终端)

**直接依赖**　[02 项目与工作树](02-project-worktrees.md) 提供目标机核实的 Space、检出根及选择入口。普通目录沿用 Space 根。

**实施边界**　负责本机和目标机的探测、启动意图、回执与第一次落位。Engine 核对目标，保留现有 CLI 支持的模型、推理强度、追加参数、快速模式、模板及启动环境授权。启用范围沿用目标机及 provider 的真实能力。原型 v5 的「启动第一个会话」和「新建分栏」用于核对目标抬头、程序选项和取消反馈。选择器的具体版式以已确认的原型 v5 为准。[启动表单 `launchForm`](../prototype/actions.js) · [确认范围](../prototype-review.md#用户确认)

## 验收条件

- [ ] 在主树启动 Shell，在关联检出启动可用的 Agent。两次独立请求得到两个 HC 进程。用目标机 `hc get`、Shell 的 `pwd` 或对应进程信息核对目录、地址、代次和发起 Space。另机同名路径不会接到这次启动。
- [ ] 对同一请求双击或重试，在已创建而布局写入冲突、响应超时两种情况下取回原回执。可核实时定位原进程或提供重新落位，无法核实时显示「待核对」。重试和切回界面都不再创建进程。
- [ ] 默认 Shell 与可用 Agent 从同一选择器启动。模板产物能回到发起 Space。目标机程序或目录缺失时能看到原因。取消受保护环境的授权，比较 HC 清单确认零新增。

对应 A2 的启动、A7 的重试与失败、A8 的模板。实施后对照两机 HC 清单及原请求回执，记录首次落位和冲突结果。[本机启动绑定](../../../../../../../../plugins/homecli/src/engine/launch-binding.ts) · [目标机 launch](../../../../../../../../plugins/homecli/src/engine/target-workspaces.ts) · [回执恢复用例](../../../../../../../../plugins/homecli/test/launch-reconcile.test.ts) · [受保护启动用例](../../../../../../../../plugins/homecli/test/protected-launch.test.ts)

[本票验收报告](../evidences/03-checkout-launch.md)
