# 03 知识快照构造与前缀枚举的验收记录

有证据保留。撤回了发布写入时复用快照 Map 的候选。20k 条时拷贝占原发布中位耗时约 2.9%，两轮测量的局部收益不同，完整发布与回执未显示提速。Lead 已在阶段二候选复测，见文末。

[实施票](../tasks/03-knowledge-snapshot.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

阶段二正式基线为 `d9b3eb9a7551c2053fb0cbd8175a3572578951b6`。此处样本在 `dd60c31b` 采集，两提交在 Notes、Vault、Engine 与依赖上没有差异。真实 `KnowledgeWriter.commit`，2k 和 20k 各 12 对，核对前缀枚举、清单逐项顺序／散列、新旧字节和同一意图回执。20k 的 Map 拷贝中位 4.110 → 2.703 ms，整次发布 143.786 → 146.568 ms，整次成对差的范围 −11.048 至 +24.339 ms。独立复测 20k 的 A/A 拷贝成对中位差 −0.142 ms，A/B 为 −0.167 ms。移除映射对数组带来的局部差异不足以支持增加一条 Map 拷贝接口。

定向命令 `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run plugins/notes/test/knowledge-publication.test.ts`，候选 8/8 通过，还原后 7/7 通过。逆序拷贝的故障变体在顺序断言失败。临时补丁可在取证目录重放。整机 PSS、真实知识界面的 E2E 与当前整合候选验收待 Lead。发布端剖析若显示清单复制成为显著时间或分配开销，再量更大量级与写入组合。[样本与探针](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t295)

### 前期证据

已实施并定向验证。发布单测 7 项通过，65 种清单顺序 × 8 个前缀做了差分。原始 A/A、A/B 和归纳边界见测量与不变量文件。

定向命令 `pnpm exec vitest run plugins/notes/test/knowledge-publication.test.ts`，7/7 通过，覆盖发布、回执、修订、只读和重开。2k 清单中位 0.875 → 0.417 ms，20k 为 7.784 → 6.401 ms，核对五个结果数组的完整顺序。完成的是构造加五个枚举的局部耗时。整机内存、I/O 与完整知识发布的收益待测。[15 对原始数值](../bench/measured-samples.json)

## Lead 阶段二候选复测（2026-12-04）

本票没有保留产品改动。候选 `7ce75818` 的完整 Vitest 与 Playwright 通过，知识发布与检索路径沿原实现。[21 结算](21-integration.md)
