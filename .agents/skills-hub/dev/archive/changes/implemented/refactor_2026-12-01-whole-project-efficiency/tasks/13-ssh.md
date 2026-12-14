# 13 SSH 连接、可视输出、文件与监控

复用已存在连接及有界缓冲，保留独立 SSH 生命周期和业务监控计划。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R2、R3、R5、R7；H2。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 观察慢读、直连/跳板夹具、文件分页、大文件分段与多个视图。分开测网络等待和本地复制；监控排期查 Automations 来源。 |
| 验收判据 | 同一数据散列与顺序，原有信任/授权提示、取消、断线重连和关闭收尾相同；报告闭合后的 FD、峰值与重复传输。 |

现有代码与验证入口包括 [terminal-bridge.ts](../../../../../../../../plugins/ssh/src/engine/terminal-bridge.ts)、[monitors.ts](../../../../../../../../plugins/ssh/src/engine/monitors.ts)、[measure-ssh-workbench.mjs](../../../../../../../../scripts/measure-ssh-workbench.mjs)、[lifecycle.spec.ts](../../../../../../../../tests/e2e/ssh/lifecycle.spec.ts)。

在同一连接同时使用持久监控面板和有租约的临时面板，暂停持久计划后核对原发生日志、面板历史、临时采样、最后一个观察者关闭与正在执行的取消。

执行结果和未验证项写入[同名验收报告](../evidences/13-ssh.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
