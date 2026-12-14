# M6 混合检索验收

未验证。2026-11-30 按 Issue 新正文重排后的票据，尚未实施。实施后在此记录候选版本、输入、实际结果与未运行项。[实施票](../tasks/M06-hybrid-search.md)

## 实施记录

状态 — 实施完成，待 Lead 验收。实现提交 `c3e271e94aca92805858b02ef09247bac06d5c5e`，基于已落地的 M4 与 M7a（`825f51e8`）。

- 以当前治理、作用域、用途和已接纳修订确定候选。在允许的原文和记忆中做独立字段命中、FTS5/BM25 和余弦 KNN，按 `weight/(60+rank)` 融合。限制一条修订的分块占额，并按根证据聚合。片段保留原文字符，从校验过的正文生成。疑似凭据或指令污染的修订在进入排名和模型之前被排除。
- `knowledge.index.status` 返回代次、积压、模型配置指纹、维度、分词版本和降级原因。桌面 `knowledge.index.rebuild` 支持 scoped 重建与按运行 ID 取消。索引计划接入 M7a 的同一发生、取消和模型端口。内容或授权在构建中变化时，用新快照重做受影响的工作，切换前保留旧可用代次。
- 模型未配置、调用失败、模型空间更换或用途授权不足时可继续词法检索。原生扩展不可用时，精确余弦最多计算 524,288 个许可分量，超出预算回到词法。内存投影每代最多 4,096 个分块和 64 MiB 向量内容，重启后由已启用的索引计划或手动重建恢复。
- M8 尚未接入。已提供 Notes 服务 `knowledgeSearchIndex` 的 `purgeEntities` 接口。M8 在耐久墓碑提交后应调用该接口清理目标与受影响来源实体的派生向量和分块定位，并接入其片段级清理流程。当前查询权威检查会立即阻断已撤权或失效的修订。
- 复用来源见[台账](../../../../../../../../docs/upstream/ledger.md#18-混合检索m6)。三平台构件固定为 sqlite-vec `v0.1.10-alpha.4`，下载校验 SHA-256，按 `resources/knowledge-vector/<platform>-<arch>/vec0.<扩展名>` 放在 ASAR 外。

### 运行与指标

均在 Linux x64、Node 24.22.1 下持共享验证锁串行运行。原始日志在 `/home/wta/projects/huhu/temp/dev/2026-11-29-issue-18-knowledge-memory/M06-hybrid-search/`。

| 命令 | 实际结果 | 原始日志 |
| --- | --- | --- |
| `pnpm exec vitest run packages/vault/test/knowledge-benchmark.test.ts` | 1 项通过 | `knowledge-benchmark-baseline.log` |
| `pnpm exec vitest run packages/vault/test/knowledge-hybrid-search.test.ts` | 4 项通过 | `knowledge-hybrid-search-final.log` |
| `pnpm exec vitest run packages/contracts/test/knowledge.test.ts` | 14 项通过 | `knowledge.log` |
| `pnpm exec vitest run plugins/notes/test/knowledge-search-index.test.ts` | 3 项通过 | `knowledge-search-index-final.log` |
| `pnpm exec vitest run plugins/notes/test/knowledge-hybrid.engine.test.ts` | 1 项通过 | `knowledge-hybrid.engine.log` |
| `pnpm exec vitest run plugins/notes/test/knowledge-recall.engine.test.ts` | 2 项通过 | `knowledge-recall.engine.log` |
| `pnpm exec vitest run plugins/notes/test/knowledge-jobs.engine.test.ts` | 2 项通过 | `knowledge-jobs.engine.log` |
| `pnpm --filter @huhu/contracts run typecheck` | 0 错误 | `typecheck-contracts-final.log` |
| `pnpm --filter @huhu/plugin-notes run typecheck` | 0 错误 | `typecheck-plugin-notes-final.log` |
| `pnpm --filter @huhu/vault run typecheck` | 0 错误 | `typecheck-vault-final.log` |
| `pnpm --filter @huhu/desktop run typecheck` | 0 错误 | `typecheck-desktop-final.log` |

冻结语料使用原 20 问、@5 和 384 维确定性词项哈希夹具。原生向量查询实际装载 Linux 发布扩展。向量输入使用生产分块，测量不含外部模型服务。加入 10,000 条权限外近邻后，每路排名与小库相同，未出现越界命中。

| 检索 | Recall@5 | MRR@5 | nDCG@5 | 空答案集返回空 |
| --- | ---: | ---: | ---: | ---: |
| 冻结 BM25 | 0.9444 | 0.9444 | 0.9160 | 2/2 |
| 归一化词法 | 1.0000 | 0.9444 | 0.9590 | 2/2 |
| 向量 | 0.5000 | 0.4722 | 0.4795 | 2/2 |
| RRF | 0.9444 | 0.9167 | 0.9239 | 2/2 |

混合模式在夹具上的 nDCG 高于冻结 BM25，MRR 低于冻结 BM25。长会话题的 fork 摘录仍被选为同一证据根的代表。繁简归一化让两道题都找到两份合法修订。正式嵌入提供方的质量、时延和费用需独立实测。

| 规模 | 冷查询 p50/p95 ms | 热查询 p50/p95 ms | 词法建库 p50/p95 ms | 向量写入 ms | 向量 SQLite 页大小 | 进程峰值 RSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 冻结小库 | 0.79 / 1.88 | 0.45 / 0.83 | 3.41 / 4.88 | 1.79 | 1,613,824 B | 105,256 KiB |
| 加 10,000 条权限外向量 | 3.32 / 5.25 | 3.20 / 5.47 | 3.21 / 4.74 | 224.08 | 16,003,072 B | 182,036 KiB |

CPU 为 Intel i7-12700，8 个逻辑 CPU，约 30 GiB 内存。每问热测 12 次。夹具嵌入的查询 p95 为 0.19 / 0.20 ms，词法 SQLite 投影为 45,056 B。此处的查询时延是已准备词法与向量投影的检索时延，Engine 校验原件和模型请求的耗时独立于该表。

### Lead 待验与未运行项

- [hybrid-search.spec.ts](../../../../../../../../tests/e2e/knowledge/hybrid-search.spec.ts) 中的「M06 真实桌面向量召回限定作用域，来源修订变更后立即排除旧命中」由 Lead 运行。开发版先执行 `node scripts/fetch-knowledge-vector.mjs linux-x64`，然后 `pnpm e2e tests/e2e/knowledge/hybrid-search.spec.ts`。已有 M0 探针对实际 Electron utilityProcess 和 ASAR 外布置提供证据。
- 未运行 Playwright、全量检查或打包。Windows、macOS、release 包和三平台包内向量及离线词法冒烟标为未验证（用户自测）。正式模型质量与成本 未测试，当前使用回环夹具。Wiki 与其历史覆盖的交叉入口按 M9/M11 验收。

### 第二轮审查补充

`b2e932d6` 修复扫描／排名核查超预算时的新鲜度。返回 `unknown`、`partial / check_budget`，清空 `processedThrough`，命中与顶层保持一致。正常预算仍返回 `current`。在 Linux 持锁运行 `pnpm exec vitest run plugins/notes/test/knowledge-recall.engine.test.ts`，5 例通过。新增 1 ms 预算用例覆盖 `freshness: required`。 [审查记录](../../../../../../../../temp/skills-hub/dev/2026-11-30-program-workbench-wave/review/t245-review02.md#L60) · [M8 运行记录](M08-time-forget-restore.md)

## Lead 验收

**通过（Linux 整合候选）**（2026-12-01，Lead）`main@544b6629` 整合候选核验：混合检索与撤权 fence 单测在全量 Vitest（`c12-vitest.log`）通过，`tests/e2e/knowledge/hybrid-search.spec.ts`（`c2-e2e-knowledge-3.log`）通过。Windows/macOS 安装包内原生向量扩展与真实模型为未验证（用户自测）。
