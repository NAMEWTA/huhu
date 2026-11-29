# M2 一次提交和崩溃后恢复

向领域提交器交付带前继的内容、治理、工作意图和最后的 publication。复用 Vault 队列与 OperationLog；对成功后未落回执的窗口提供可对账结果。

- 规格定位为 §5、§8、§16.1，行为及验收定义以[正式规格](../spec.md)为准。
- 责任范围为可恢复发布与工作意图。直接依赖为[M1 启用旧 Vault 与接纳 Markdown](M01-semantic-files.md)。
- 对应验收为 A02、A03、A04、A05、A08、A09、A10。跨入口最终签收归 M11。

## 实施入口

[write.ts](../../../../../packages/vault/src/write.ts) · [commit-queue.ts](../../../../../packages/vault/src/commit-queue.ts) · [operations.ts](../../../../../packages/vault/src/operations.ts) · [dispatcher.ts](../../../../../packages/kernel/src/dispatcher.ts)

## 验收

- [ ] 在 prepare、写 MD、写治理、换清单、记 committed、完成回执和索引追平处分别中断并重开。读取只见已接纳代次，重复意图仅一次副作用。
- [ ] 两个写者更正同一修订只有一个成功；只读打开拒绝写入。移除投影并清理过期操作日志仍能读取权威记录与待办。将全链备份恢复交 M8。

[本票验收报告](../evidences/M02-publication.md)
