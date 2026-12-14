# 02 受限全文搜索与并发调用

[内核基线已测](../evidences/02-scoped-search.md)，待实施及复测。缩短受限主体等待，同时保住按其可见语料计算的命中、排序与返回。

**直接依赖**　[01 基线与不变量](01-baseline-and-invariants.md) 提供冻结的夹具、真实入口、资源预算、正确性对照与采样规则。跨 Change 的实际写入归属见[协调约定](../coordination.md)。

**责任与边界**　Vault 检索拥有者负责本票。授权变化由 Kernel 和 Notes 核对。07 沿同一次调用观察审计。Notes 面向用户的知识检索另验。

**接手资料**　[研究取舍](../breakthrough.md) · [12 月 12 日样本](../research/2026-12-12.md) · [行为规格](../spec.md) · [验收协议](../validation.md) · [交接表](../coordination.md)

**当前判断**　单核、半可见、前缀判权的历史闭环为 16.34 次/秒。要承接 24 次/秒，平均服务成本至少要降约 32%。即使点取额外成本为零，少搬一半字段也要求该阶段原占比超过约 64%。实际守卫还会查别名、规则和内容版本。

**实现与验证入口**　`apps/cli/src/commands/call.ts`、`packages/kernel/src/server/mcp-http.ts`、`packages/kernel/src/capabilities/vault.ts`、`packages/kernel/src/knowledge-access.ts`、`plugins/notes/src/engine/knowledge/access.ts`、`packages/vault/src/index/search.ts`。对照 `packages/vault/test/search.test.ts`、`packages/vault/test/search-large.test.ts`、`packages/kernel/test/knowledge-access.test.ts`。

## 可观察的交付与验收

- [ ] 核对工具是否显式开放、实际主体和授权快照。分开策略拒绝、合法空结果、`active` 且 `deniesBulk`、有守卫全允许与未走受限路径。相同可见率改变规则数，分开统计别名键相同与不同的路径，记录规则比较、文件校验、SQL 行与字节、临时库、排序、投影、审计及客户端总耗时。
- [ ] 若取字段足以改变结果，比较 path→rowid 判权后仅取允许行的同语料实验。若授权或建库主导，分别验证同次请求内缩小规则集合、按可见语料取统计的可行性。优先用宽词击穿假设。额外索引的驻留、更新和撤权均计入，不采用全库打分后过滤前 K 条。
- [ ] 0/1/10/50/100% 可见下，以独立可见语料对照中英文、前缀短语、宽词、无命中、并列、kind 和 limit。逐项比对分数、顺序、字段和错误。隐藏内容改变、改名、硬链接、同大小替换、两主体并发和途中撤权后重验。
- [ ] 复用原 10k 夹具 8/24 次每秒的历史点作方法参照。另以真实 CLI/MCP 和工作台分档测预定到达、排队、响应、错误、排空、正确吞吐和全树资源。穿插 Web 保存，见 [07](07-external-audit.md) 的阶段记录。
- [ ] 按实际服务时间重算容量缺口，并列窄、宽授权下的收益和反例。稠密场景确定退化、任何越权、顺序变化或资源上涨均拒绝。若知识方案已合入，先重取现行契约与夹具。

实际执行后的正式结论归 `evidences/02-scoped-search.md`，逐次样本、追踪及故障夹具置于项目根 `temp/skills-hub/dev/2026-12-08-whole-system-performance/`。记录实测与未验证范围。
