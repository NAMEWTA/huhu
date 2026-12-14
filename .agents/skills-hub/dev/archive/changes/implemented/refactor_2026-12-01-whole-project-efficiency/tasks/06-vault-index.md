# 06 Vault 建索引、增量刷新与内存峰值

同一文件只做必要的解析与读盘，在首树可用时机、全文检索、反链、标签和取消重建语义下减少工作。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R1–R3、R8；V2。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 从 parseFrontmatter 返回的 doc 复用正文。对照已有快照、Watcher 启动窗口、dirty 重放；实际测到热点后处理 scanKind/重建双份驻留。 |
| 验收判据 | 空库、10k 库、改名/删除/重建中编辑测首树、索引完成、读次数和新旧索引叠加峰值。旧索引需在取消后可用，磁盘改动需最终可查。 |

现有代码与验证入口包括 [vault-index.ts](../../../../../../../../packages/vault/src/index/vault-index.ts)、[frontmatter.ts](../../../../../../../../packages/vault/src/semantic/frontmatter.ts)、[vault-index.test.ts](../../../../../../../../packages/vault/test/vault-index.test.ts)、[scale-vault.ts](../../../../../../../../tests/perf/scale-vault.ts)。

执行结果和未验证项写入[同名验收报告](../evidences/06-vault-index.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
