# 03 知识快照构造与前缀枚举的验收记录

已实施并定向验证。发布单测 7 项通过，65 种清单顺序 × 8 个前缀做了差分。原始 A/A、A/B 和归纳边界见测量与不变量文件。

[实施票](../tasks/03-knowledge-snapshot.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

定向命令 `pnpm exec vitest run plugins/notes/test/knowledge-publication.test.ts`，7/7 通过，覆盖发布、回执、修订、只读和重开。2k 清单中位 0.875 → 0.417 ms，20k 为 7.784 → 6.401 ms，核对五个结果数组的完整顺序。完成的是构造加五个枚举的局部耗时。整机内存、I/O 与完整知识发布的收益待测。[15 对原始数值](../bench/measured-samples.json)
