# 19 公共写入、网关与进程生命周期的验收记录

**有证据保留**。真实 HTTP 写入、丢回复后查询、重启恢复和不同主体拒绝已有定向证据。保留路径预留、发布前版本与授权重验，以及持久意图的受理和结果两次追加。准备和发布之间存在实际异步间隙，合并会改变外部写入、撤权和仅已受理状态的处理。Lead 已在阶段二候选复测，见文末。

[实施票](../tasks/19-kernel-vault.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

- `apps/engine/test/write-boundaries.test.ts` 通过 2 项，覆盖桌面和获邀 Web 的真实响应丢失后按原主体查询，以及 HTTP 原主体重启后区分未受理、已提交和未知。持久 intent 和实际 Vault 附件以各自身份核对。
- `packages/vault/test/operations.test.ts` 通过 46 项，包括三个发布后进程退出的用例、外部同名复写、父子路径冲突和恢复。CLI 和 MCP 的委托重放与撤权由 `apps/engine/test/external-plugins.test.ts` 同一文件的 19 项覆盖，整合候选四入口同步测试仍待 Lead。
- 本票生产代码未改。A 侧行为原件在 `/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t297/` 的 `write-boundaries.log`、`vault-operations.log`、`external-plugins.log`。保留决定未引入 B。下一轮先在大回执库及高冲突路径压力下定位 CPU/读写热点，再对照跨主体、关闭、取消、超时、崩溃及提交结果。
- 正式基线 `d9b3eb9a` 的 7 份新 Vault 实测，每次写入 1 次受理与 1 次完成，原意图重放及重启后合计增加 0 条，任务始终 1 份。新写 50.89 ms（33.13–92.27），重放 9.10 ms（7.81–14.92），重开后查询 54.24 ms（30.36–127.51），按七次取中位数与范围。原件 `engine-receipts.log`，夹具 SHA-256 `a33520af500819497136ff84927a679d19ad6472b8c5a3d2602f82c52b915ebf`。超时后的晚提交、跨进程写者及订阅 FD 待验。

## Lead 阶段二候选复测（2026-12-04）

保留原写入路径；`VaultFiles.read(file, "sha256")` 随 17 合入。候选完整套件与网关、凭据包内验收通过。[21 结算](21-integration.md)
