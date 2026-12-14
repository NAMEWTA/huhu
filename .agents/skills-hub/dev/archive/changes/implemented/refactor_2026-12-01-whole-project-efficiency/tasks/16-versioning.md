# 16 Git 历史及备份的工作量与保真

避免重复的 Git/文件快照，保留同步、冲突、知识策略和导出恢复的时序。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R2–R5、R7；G1、V4。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 同内容重写、可见修改、外部修改、冲突及中断恢复分别计量。确认定时同步通过计划，已接纳历史写入的收尾依旧能运行。 |
| 验收判据 | 恢复字节、提交身份、冲突行与用户选择一致；中止不污染原 Vault。报告压缩、读取、临时磁盘与 Git 子进程。 |

现有代码与验证入口包括 [pending-history.ts](../../../../../../../../plugins/versioning/src/engine/pending-history.ts)、[sync-plans.ts](../../../../../../../../plugins/versioning/src/engine/sync-plans.ts)、[knowledge-history-probe.test.ts](../../../../../../../../plugins/versioning/test/knowledge-history-probe.test.ts)、[write-and-restore.spec.ts](../../../../../../../../tests/e2e/workflows/write-and-restore.spec.ts)。

执行结果和未验证项写入[同名验收报告](../evidences/16-versioning.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
