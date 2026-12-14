# 19 公共写入、网关与进程生命周期

清理公共调用路径重复工作，维护授权、持久意图、单写者与只读的核心承诺。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R1–R3、R7；K1–K4、V1、V3、V4、W2。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 从 desktop/Web/CLI/MCP 比较调用一次、失联、超时、撤权、重启和重放。对照路径锁、文件替换、端点和订阅释放；审查可观测事件与错误。 |
| 验收判据 | 在一次实际故障注入后以原身份恢复；相同意图/不同主体的返回与磁盘状态正确。报告哪一层对账已完成、哪一层仍未知。 |

现有代码与验证入口包括 [dispatcher.ts](../../../../../../../../packages/kernel/src/dispatcher.ts)、[operation-receipts.ts](../../../../../../../../packages/kernel/src/operation-receipts.ts)、[commit-queue.ts](../../../../../../../../packages/vault/src/commit-queue.ts)、[write-boundaries.test.ts](../../../../../../../../apps/engine/test/write-boundaries.test.ts)。

执行结果和未验证项写入[同名验收报告](../evidences/19-kernel-vault.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
