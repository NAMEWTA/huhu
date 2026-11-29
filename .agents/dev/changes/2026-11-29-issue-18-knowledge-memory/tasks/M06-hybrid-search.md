# M6 受权候选集内的混合检索

在允许的修订集合内分别做 FTS 与向量 Top-K，以排名融合；从已脱敏原件取片段，输出模型空间、版本、索引积压与降级原因。

- 规格定位为 §7、§9、§22，行为及验收定义以[正式规格](../spec.md)为准。
- 责任范围为检索与向量后端。直接依赖为[M4 从显式保存到核心快照](M04-explicit-memory.md)。
- 对应验收为 A21、A22、A23、A24、A25、A26、A27、A57、A58。跨入口最终签收归 M11。

## 实施入口

[search.ts](../../../../../packages/vault/src/index/search.ts) · [vault-index.ts](../../../../../packages/vault/src/index/vault-index.ts) · [ai-transport.ts](../../../../../plugins/mail/src/engine/ai-transport.ts) · [periodic-occurrences.ts](../../../../../plugins/automations/src/engine/periodic-occurrences.ts)

## 验收

- [ ] 大量其他作用域的近邻不能挤掉本项目合法命中。以冻结的中英文、日期、路径及无答案集比较 BM25、改进词法、向量及 RRF，记录 Recall@K、MRR/nDCG、时延和资源。
- [ ] 在 embedding 等待、重建和切模型期间撤权或删除，验证旧事务/向量不返回；取消重建保留可用代次。单独验证缺模型、原生不可用及兼容余弦超出规模时的反馈。

[本票验收报告](../evidences/M06-hybrid-search.md)
