# 15 账簿查询、导入与固定收支的验收记录

已验证优化。真实报表日期索引对 12,000 行三币种账簿少访问 24,000 至 36,000 行，完整 DTO 逐项相同。整段报表耗时仍在噪声范围内。草稿，待 Lead 在同一候选复测。

- 没有匹配贷款或全账无还款时每币种少扫描一遍全账。匹配贷款的顺序、还款业务日、精确金额、平账及账户检查点依原逻辑保留。
- 改动为 `plugins/ledger/src/engine/reports.ts`、`plugins/ledger/test/reports-engine.test.ts`。新增结束日之后贷款不计入负债的断言。
- `reports-engine.test.ts` 4 通过，`import-engine.test.ts` 4 通过，`recurring-engine.test.ts` 3 通过。台北跨月夹具含平账、已还和未还贷款。每侧 15 个样本，未还款 A/B 中位数为 1340.877 / 1310.445 ms，已还款为 1655.985 / 1665.652 ms。原件为 `ledger-aa.json`、`ledger-ab.json`、`ledger-work.json`。未验证应用的大库首次打开或整树内存。
- 原件目录为 `/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t298/`。
- 基线为候选 5 `d9b3eb9a`。本票被测源码与候选 4 `dd60c31b` 相同，后者可用于重放局部对照。

[实施票](../tasks/15-ledger.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)
