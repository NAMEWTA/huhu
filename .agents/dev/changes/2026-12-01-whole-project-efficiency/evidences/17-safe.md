# 17 保险箱与凭据生命周期的验收记录

已验证优化。备份登记在 66 个密文与元数据文件上复用 Vault 的完整 SHA-256，等价校验通过，每次省一次覆盖 788,066 B 的散列遍历。草稿，待 Lead 在同一候选复测。

- 本票依赖 ef19 的 `VaultFiles.read(file, "sha256")`，需同批合入。两个对照使用同一份 Vault 实现。
- 每个快照成员少算一次同字节 SHA-256。密文信封、当前版本、打包实际成员散列独立校验仍有效。Git 快照仍消费原字节。
- 改动为 `plugins/safe/src/engine/store.ts`、`plugins/safe/test/safe.test.ts`。覆盖锁定时重复读取备份清单、原密文散列和损坏信封。
- `safe.test.ts` 22 通过，`safe.engine.test.ts` 3 通过。A/B 备份登记中位数 15.989 / 15.490 ms（每侧 15 次），导出 77.551 / 60.555 ms（每侧 7 次），范围重叠。生产参数解锁中位 410.600 ms，7 次锁定后旧代均拒绝，计时器归零。A/A 两段中位数为 11.480 / 11.786 ms 和 69.093 / 61.324 ms。原件为 `safe-probe.json` 与 `safe-aa.json`。未验证系统 Secret Service 实机、跨主体重放、打包后恢复。进程 PSS 无法证明密钥清零。
- 原件目录为 `/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t298/`。
- 基线为候选 5 `d9b3eb9a`。本票被测源码与候选 4 `dd60c31b` 相同，后者可用于重放局部对照。

[实施票](../tasks/17-safe.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)
