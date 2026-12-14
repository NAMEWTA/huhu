# 12 homecli 面板、历史、输出与回收

在相同终端工作量下减少历史分页、缓冲与订阅，区分 Huhu 与共享 HC 的成本。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R2、R3、R7；H1。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 复用 1/4/8 面板工具，分别量一次打开、慢消费者、10 MiB 输出、关闭和重连。固定相同的 HC 版本、输出种子和历史。 |
| 验收判据 | 每个面板序号、终端尾内容和收到的输入一致；关闭单面板不夺取其他会话。记录 PSS/FD、数次循环后的残留与首/暖读延迟。 |

现有代码与验证入口包括 [terminal-bridge.ts](../../../../../../../../plugins/homecli/src/engine/terminal-bridge.ts)、[src](../../../../../../../../packages/herdr-client/src)、[measure-homecli-workbench.mjs](../../../../../../../../scripts/measure-homecli-workbench.mjs)、[homecli-terminal-canvas.spec.ts](../../../../../../../../tests/e2e/agents/homecli-terminal-canvas.spec.ts)。

执行结果和未验证项写入[同名验收报告](../evidences/12-homecli.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
