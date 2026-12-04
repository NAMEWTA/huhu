# 11 任务列表与派遣回执的验收记录

已验证优化。以 `d9b3eb9a` 为基线，1,000 项列表的正文解析由每次 2,000 次降至 1,000 次，逐项快照一致。两类列表的耗时中位数下降，成对差中位数仍处于 A/A 波动范围内。Lead 已在阶段二候选复测，见文末。

[实施票](../tasks/11-tasks.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

改动位于 `plugins/tasks/src/engine/{service,task-dependencies}.ts` 和 `plugins/tasks/test/service.test.ts`。持共享锁运行 `plugins/tasks/test/service.test.ts` 61 项通过，覆盖列表与详情、代码块与评论、外部 CRLF 编辑及坏结构。`plugins/tasks/test/persistence-http.test.ts` 以“旧派遣重传保持原身份”“重复收件仅保留原评论”“同 dispatchId 仍重交原记录”筛出的 3 项通过。测量脚本为 `temp/dev/2026-12-01-whole-project-efficiency/t296/tasks.mjs`，统计接下来、分类筛选、评论、人工状态、派遣重交及最近摘要。滚动、连续帧、关系图及与 Notes 改名的共同事务尚待实机或独立证明。

原始 A/A 与 A/B 在 `temp/dev/2026-12-01-whole-project-efficiency/t296/tasks-{aa,ab}.out`。每侧 9 次，接下来 p50/p95 从 452.859/610.849 ms 降至 431.885/527.906 ms，分类筛选从 449.872/546.997 ms 降至 435.625/512.420 ms。每次均读 1,000 个任务文件共 1,062,527 字节，写入 0 次。解析计数通过同一生产函数的 V8 精确调用计数复核。候选临时保留本次正文解析结果，5 对堆观测离散，整机内存影响尚未证实。

## Lead 阶段二候选复测（2026-12-04）

同一探针在候选检出复测：1,000 项「接下来」457.6 → 432.0 ms（1.06×），分类列表 414.7 → 395.4 ms（1.05×），评论、人工状态与派遣重交在 0.95–0.99× 之间，均在 A/A 波动范围内。Tasks 不变量 T2/T3 在候选通过。[21 结算](21-integration.md)
