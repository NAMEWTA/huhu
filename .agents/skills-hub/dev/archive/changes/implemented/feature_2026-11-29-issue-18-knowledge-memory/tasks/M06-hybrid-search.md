# M6 混合检索

提供 `knowledge.index.status/rebuild` 的代次、积压、取消与失败结果。在授权后的修订集合内分别做 FTS 与向量 Top-K，按排名做 RRF；从脱敏原件取片段，输出模型空间、版本、索引积压和降级原因。M4 之后可独立推进，不阻塞首条 Wiki 闭环。

- 规格定位：§7、§9、§22。行为与验收以[正式规格](../spec.md)为准。
- 责任范围：检索与向量后端。直接依赖：[M4 统一读与手动记忆](M04-unified-read-memory.md)，并使用 M0 的向量探针结论。若在 M8 之后合入，chunk 与向量须接入 M8 的遗忘清理。
- 对应验收：A21、A22、A23、A24、A25、A26、A27、A57、A58。跨入口最终签收归 M11。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#知识库)

## 实施入口

[search.ts](../../../../../../../../packages/vault/src/index/search.ts) · [vault-index.ts](../../../../../../../../packages/vault/src/index/vault-index.ts) · [ai-transport.ts](../../../../../../../../plugins/mail/src/engine/ai-transport.ts) · [periodic-occurrences.ts](../../../../../../../../plugins/automations/src/engine/periodic-occurrences.ts)

## 验收

- [x] 大量其他作用域的近邻不能挤掉本项目的合法命中。用冻结的中英文、日期、路径和无答案集比较 BM25、改进词法、向量与 RRF，记录 Recall@K、MRR/nDCG、时延和资源。
- [x] 在 embedding 等待、重建和切换模型期间撤权或删除，旧事务和向量不返回；取消重建保留可用代次。单独验证缺模型、原生扩展不可用、精确余弦超出规模时的反馈。

[本票验收报告](../evidences/M06-hybrid-search.md)
