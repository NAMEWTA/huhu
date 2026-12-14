# 16 Git 历史及备份的工作量与保真的验收记录

已验证优化。以 `d9b3eb9a` 为基线，320 条受管版本顺序选首替代全量排序，读取、校验与重复写入判定相同。比较次数从 2,235 降至 319，近最后一次读取的强制 GC 堆增量中位数从 26.67 MiB 降至 0.22 MiB。Lead 已在阶段二候选复测，见文末。

[实施票](../tasks/16-versioning.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

改动位于 `plugins/versioning/src/engine/managed-history.ts` 及 `plugins/versioning/test/history.test.ts`。持共享锁运行 `plugins/versioning/test/history.test.ts` 15 项通过，覆盖同一时间按 ID 选首项、字节一致时跳过写入及较旧对象损坏时拒绝。`plugins/versioning/test/pending-history.engine.test.ts` 2 项通过，覆盖退出、停用及写后回执的重开恢复。测量脚本为 `temp/dev/2026-12-01-whole-project-efficiency/t296/versioning.mjs`，涵盖受管历史、影子 Git 与备份导出恢复。真实应用恢复与冲突交互尚未复测。

原始 A/A 与 A/B 在 `temp/dev/2026-12-01-whole-project-efficiency/t296/versioning-{aa,ab}.out`。受管路径每侧 9 次，p50 从 85.594 降至 76.551 ms，p95 从 90.713 至 92.137 ms。两侧均读 321 个文件共 28,109,927 字节，写入 0。5 对堆取样与延迟采样独立。影子 Git 同内容、编辑和外部写入合计仍用原 22 个 Git 子进程。备份校验了 18 个条目及中止清理，正式入口的策略端口及整机水位仍待复测。

## Lead 阶段二候选复测（2026-12-04）

同一探针在候选检出复测：受管读取 95.7 → 95.0 ms（1.01×），影子与打包 1.00× / 1.03×。比较次数下降的收益不改变整段耗时。[21 结算](21-integration.md)
