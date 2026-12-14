# M0 基线、合同与复刻冻结

把本规格与 11/30 决定落成可编码的合同：Source/Revision/Evidence/Claim/Scope/Publication，统一读 DTO，`knowledge.*`、`memory.*`、`wiki.*` 的实际能力名，`ref@revision` 编码，错误 reason，freshness 与 coverage 字段，支持格式与覆盖状态，§11.1.1 的初值。把 Anthropic knowledge-wiki@4a4224bd 的 schema、三份 prompt、notebook 常量和 utilities 函数登记进台账，并标出目标文件。另做两个技术探针：utilityProcess 载入向量扩展，影子历史按路径清除。

从[批次调度](../../feature_2026-11-30-program-workbench-wave/program.md)领票。[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#知识库)已提供冻结源码和上游版本。基线票负责核对采用部分、Huhu 落点及真实测量条件。

- 规格定位：§0、§3、§5、§9.3、§11.1.1、§12.2 第 11 条、§16、§19、§20 M0、§22。行为与验收以[正式规格](../spec.md)为准。
- 责任范围：合同、复刻台账、评测基线与两个探针。直接依赖：无，可先开展。
- 对应验收：A57、A58（探针部分）、A59、K24（冻结语料与对照口径）。跨入口最终签收归 M11。

## 实施入口

[search.ts](../../../../../../../../packages/vault/src/index/search.ts) · [define.ts](../../../../../../../../packages/kernel/src/capabilities/define.ts) · [ledger.md](../../../../../../../../docs/upstream/ledger.md) · [engine-supervisor.ts](../../../../../../../../apps/desktop/src/main/engine-supervisor.ts) · [electron-builder.yml](../../../../../../../../apps/desktop/electron-builder.yml)

## 验收

- [x] 合同列出每个拟增能力的名称、输入/输出 schema、`ref@revision` 编码及往返样例、错误 reason、freshness/coverage 字段。旧稿的 `memory.search/read/context`、`wiki.search/read` 不再出现。
- [x] 台账逐项记录 R16-a 至 R16-i 的源文件或 cell、固定 SHA、目标 TS 文件和删改原因。三份 prompt 与 cell12 常量先按原文复制进 `prompts/`，再在后续提交中适配，差异可查。
- [x] 冻结语料覆盖 §22.2 列出的情形，保留原始 BM25 对照。在实际 utilityProcess 载入候选向量扩展并查回已知向量，记录打包路径与后端。
- [x] 在含同一路径多个修订、改名、无关文件与 pending 写入的临时影子库中，比较 §12.2 第 11 条的两种清除方式及中断恢复，定案并留测试。

[本票验收报告](../evidences/M00-baseline.md)
