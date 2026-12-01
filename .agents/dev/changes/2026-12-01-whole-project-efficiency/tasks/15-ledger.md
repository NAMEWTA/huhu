# 15 账簿查询、导入与固定收支

在大账簿减少报表重复扫描与导入的中间数据，仍由 Ledger 决定记账、由 Automations 安排发生。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R2、R3、R5；L1。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 无前置票，可从固定提交和现有夹具开始 |
| 实施与取证 | 固定跨月、多币种、重复导入及冲销夹具。核对每次查询、事务、编号、时区边界和稳定内存。 |
| 验收判据 | 相同余额、精确金额、明细、交易时间与导入错误位置；重复受理不重复记账。大库报表与首次打开一起比较。 |

现有代码与验证入口包括 [recurring.ts](../../../../../plugins/ledger/src/engine/recurring.ts)、[reports.ts](../../../../../plugins/ledger/src/engine/reports.ts)、[recurring-engine.test.ts](../../../../../plugins/ledger/test/recurring-engine.test.ts)、[ledger.spec.ts](../../../../../tests/e2e/workflows/ledger.spec.ts)。

执行结果和未验证项写入[同名验收报告](../evidences/15-ledger.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
