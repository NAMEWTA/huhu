# 07 授权语料检索与知识派生索引

在同一授权范围内减少 FTS 临时复制、重复解析与向量重建成本。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R2、R3、R6、R7；N1–N4。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 比较同主体多次查询、两个主体的交集与差集、外部修改和撤权。候选缓存要注明 corpus/授权/删除代次、释放策略、容量和是否保留正文。 |
| 验收判据 | 在不可见语料任意扩增后，对授权用户的分数、顺序、计数与摘录逐项比对；无向量扩展/模型未配置时降级结果相同；记录峰值与首/复读成本。 |

现有代码与验证入口包括 [search.ts](../../../../../../../../packages/vault/src/index/search.ts)、[recall.ts](../../../../../../../../plugins/notes/src/engine/knowledge/recall.ts)、[knowledge-hybrid.engine.test.ts](../../../../../../../../plugins/notes/test/knowledge-hybrid.engine.test.ts)、[unified-recall.spec.ts](../../../../../../../../tests/e2e/knowledge/unified-recall.spec.ts)。

执行结果和未验证项写入[同名验收报告](../evidences/07-knowledge-search.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
