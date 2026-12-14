# 03 知识快照构造与前缀枚举

降低 Notes 在来源、记忆和 Wiki 枚举清单时的中间分配，保持同一发布视图。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R2、R3、R6、R8；P5。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 直接使用现有 Map 和发布顺序。保留重复逻辑路径拒绝、字符串前缀、空结果、顺序和读时校验。 |
| 验收判据 | 在真实 KnowledgeSnapshot 上做逐元素差分、重复输入拒绝和代码变体反例；A/A 与 A/B 在 2k/20k 夹具上返回相同数量与顺序，检查发布/恢复的既有用例。 |

现有代码与验证入口包括 [publication.ts](../../../../../../../../plugins/notes/src/engine/knowledge/publication.ts)、[knowledge-publication.test.ts](../../../../../../../../plugins/notes/test/knowledge-publication.test.ts)。

执行结果和未验证项写入[同名验收报告](../evidences/03-knowledge-snapshot.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
