# 07 授权语料检索与知识派生索引的验收记录

已验证优化。每次授权全文查询一次提交临时 FTS5 语料，10k 语料下首次 117.794 → 47.790 ms，重复 116.609 → 47.176 ms。逐项比对得分、同分顺序和更新／撤权结果一致。Lead 已在阶段二候选复测，见文末。

[实施票](../tasks/07-knowledge-search.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

改动 [`packages/vault/src/index/search.ts`](../../../../../../../../packages/vault/src/index/search.ts) 与 [`packages/vault/test/search.test.ts`](../../../../../../../../packages/vault/test/search.test.ts)。保留逐路径实时授权，临时语料仍随查询关闭。旧版每条可见记录自动提交，候选将 5,000 条独立提交合为一次。A/A 与 A/B 各 12 对，A/A 使用源码等价的 `dd60c31b`，A/B 使用正式基线 `d9b3eb9a`。首查 A/B 范围为 104.530–201.275 / 43.566–53.021 ms，首查 A/A 成对差范围 −20.047 至 +28.046 ms。另一个主体的宽松查询 114.511 → 43.584 ms。全拒绝查询 20.093 → 20.389 ms。首查诊断的临时 SQLite 逻辑页 1,224,704 → 1,191,936 B，RSS 采样没有显示下降。派生词法路径的建库与两次查询合计 238.804 → 245.336 ms，成对差跨零。该路径仍使用现行独立授权和模型降级。[样本与探针](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t295)

统一在仓库根使用 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <文件>`。`packages/vault/test/search.test.ts` 8/8，`packages/vault/test/knowledge-hybrid-search.test.ts` 4/4，`plugins/notes/test/knowledge-hybrid.engine.test.ts` 1/1，`plugins/notes/test/knowledge-authorization.engine.test.ts` 2/2，`packages/kernel/test/knowledge-access.test.ts` 3/3。已覆盖 `vault.search` 的真实能力入口、授权异常、更新、撤权、等分、模型未配置和无原生向量扩展的 exact-cosine 回退。整机内存峰值、安装包的原生向量扩展与桌面／Web／MCP E2E 待 Lead。只有实测显示临时插入或派生重建仍主导等待，并能核对授权、内容、删除代次及释放时，才重查跨查询复用。

## Lead 阶段二候选复测（2026-12-04）

同一探针在候选检出复测：10k 授权语料全文查询中位 97.0 → 38.8 ms（2.50×），访问条数、命中与词法索引耗时相同。[21 结算](21-integration.md)
