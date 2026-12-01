# 06 Vault 建索引、增量刷新与内存峰值的验收记录

已消除每个被索引文本的第二次 splitDocument。余下扫描与重建峰值为待验证机会。

[实施票](../tasks/06-vault-index.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

定向命令 `pnpm exec vitest run packages/vault/test/vault-index.test.ts`，22/22 通过。覆盖同批文件增长、10 MiB 上限、改名、增量树、正文/反链/标签、监听启动缺口、取消及重建中发生修改。P6 说明所有正常文本输入的正文等价。每个到达正文分支的文件少一次拆分；整库冷启动和内存收益待成对实测。
