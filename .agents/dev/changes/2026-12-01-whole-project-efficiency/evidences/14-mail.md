# 14 邮件首读、复读与同步的验收记录

有证据的保留。保留原缓存发布实现。候选在 24 条、8,402,088 B 的本地 IMAP 缓存上省一次完整 JSON 序列化，但同步耗时变化在 A/A 波动范围内，且在写队列等待期间多持有整份 JSON。Lead 已在阶段二候选复测，见文末。

- A/A 同步中位数 129.857 / 125.098 ms，A/B 中位数 121.017 / 116.064 ms。A/B 范围 109.355–154.354 / 108.153–209.454 ms。暖读的 A/B 中位数 69.630 / 67.934 ms。每侧 9 个样本。字节、版本、事件与正文散列相等，每次已读更新只有一次 FLAGS 查询。
- 改动 `plugins/mail/test/messages-engine.test.ts`。同显示名不同账号、相同 UID、跨账号拒读、正文和原文、重开及 UIDVALIDITY 换代有定向覆盖。`messages-engine.test.ts` 在试验和保留版本上各通过 5 项。
- 原件位于 `/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t298/`，文件为 `mail-aa-retry.json`、`mail-ab.json`、`mail-trial.patch`。真实大缓存中若序列化达到可区分的关键路径成本，并可在排队情况下验证峰值，再重新评估。
- 未验证桌面和 Web 的全链路首读、换文件夹、附件、自动同步及停止后回收。暖读和 IMAP 模拟结果仅适用于本地夹具。
- 基线为候选 5 `d9b3eb9a`。本票被测源码与候选 4 `dd60c31b` 相同，后者可用于重放局部对照。

[实施票](../tasks/14-mail.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

## Lead 阶段二候选复测（2026-12-04）

生产路径保留原实现，新增用例在候选的完整 Vitest 中通过。[21 结算](21-integration.md)
