# 02 受限全文搜索与并发调用

待实施。缩短受限主体等待，同时保住按其可见语料计算的命中、排序与返回。

**直接依赖**　[01 基线与不变量](01-baseline-and-invariants.md) 提供冻结的夹具、真实入口、资源预算、正确性对照与采样规则。跨 Change 的实际写入归属见[协调约定](../coordination.md)。

**责任与边界**　Vault 检索拥有者负责本票。Kernel 权限接口如需变化，先对齐拥有者；Notes 知识检索只作独立对照。

**接手资料**　[行为规格](../spec.md) · [验证与计量](../validation.md) · [前次实验与边界](../source/assessment.md) · [全局变更协调](../coordination.md)

**实现与验证入口**　`packages/kernel/src/capabilities/vault.ts` 中 `vault.search`，`packages/kernel/src/knowledge-access.ts` 和 `packages/vault/src/index/search.ts`。已有 `packages/vault/test/search.test.ts`、`packages/vault/test/search-large.test.ts`、`packages/kernel/test/knowledge-access.test.ts`。 启动时核对实际分支上的名称、调用方和已有覆盖。功能改动须同时验证真实使用入口与持久化副作用。

## 可观察的交付与验收

- [ ] 以原路径与行号映射先逐条授权、再读取允许的行作为候选。记录调用授权的次数、SQL 取行量及字段字节，使用相同临时语料排名。预建语料实验的额外驻留和撤权成本必须另计。
- [ ] 在 0/1/10/50/100% 可见数据上，比较中英文、词组、宽词、无命中、并列分数、limit 和越权路径。逐字段核对结果、分数、顺序、错误。隐藏内容改变、文档替换、授权撤销、两主体并发后再次比对。
- [ ] 在相同真实 CLI/MCP 能力入口逐阶送入请求。固定 10k 夹具并保留前次 8/24 次每秒回放作方法级参照，另报集成服务时延、错误、积压、排空、吞吐和全进程树内存。
- [ ] 窄授权收益和宽授权成本分别报告。若稠密可见场景退化、撤权失效或预算超出，则舍弃相应候选，保留可复核的失败输入。

实际执行后的正式结论归 `evidences/02-scoped-search.md`，逐次样本、追踪及故障夹具置于项目根 `temp/dev/<本 Change 目录名>/`。记录实测与未验证范围。
