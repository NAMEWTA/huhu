# 05 收件转笔记、档案与任务的领域回执

收件项只拥有原输入与目标绑定，Notes 和 Tasks 核实目标。原文、文档 ID、任务 ID、返回码及停用时机保持一致。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R2、R6、R7；N5。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 复用 InboxDeps.readTarget，Engine 装配目标的同步查询；笔记回执解析、路径和写入同属 Notes。任务读取同样回归 Tasks，删除 Vault 的专用导出。 |
| 验收判据 | 含 Markdown 和空正文的捕获分别从桌面/Web 转换，查磁盘和关联。覆盖未启用、重复请求、写目标后回复丢失、回填失败和显式撤销保留目标。 |

现有代码与验证入口包括 [service.ts](../../../../../../../../plugins/inbox/src/engine/service.ts)、[service.ts](../../../../../../../../plugins/notes/src/engine/service.ts)、[engine.test.ts](../../../../../../../../apps/engine/test/engine.test.ts)、[compact-inbox.spec.ts](../../../../../../../../tests/e2e/knowledge/compact-inbox.spec.ts)。

执行结果和未验证项写入[同名验收报告](../evidences/05-inbox-conversion.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
