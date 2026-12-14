# M2 提交与恢复

实现共同 Writer：内容、治理、工作意图和 publication 清单在一次可恢复的提交中生效。包括 CAS、dirty/outbox、租约 fence 和崩溃恢复。复用 Vault 的条件写、路径队列和 OperationLog，SQLite 只是投影。

- 规格定位：§5、§8、§14.4、§16.3。行为与验收以[正式规格](../spec.md)为准。
- 责任范围：可恢复发布与工作意图。本票实现生产逻辑，仅在隔离 Vault 夹具上验证写入。直接依赖：[M1 来源与共同治理](M01-sources-governance.md)。
- 对应验收：A02、A03、A04、A05、A08、A09、A10、K13、K20。跨入口最终签收归 M11。

## 实施入口

[write.ts](../../../../../../../../packages/vault/src/write.ts) · [commit-queue.ts](../../../../../../../../packages/vault/src/commit-queue.ts) · [operations.ts](../../../../../../../../packages/vault/src/operations.ts) · [dispatcher.ts](../../../../../../../../packages/kernel/src/dispatcher.ts)

## 验收

- [x] 在 prepare、写 MD、写治理、换清单、记 committed、完成回执、索引追平各处中断并重开。读取只见已接纳的代次，同一意图只产生一次副作用。
- [x] 两个写者更正同一修订，只有一个成功。只读 Vault 拒绝写入。删除全部 SQLite 并清掉过期操作日志后，仍能从权威集合重建记录与待办。
- [x] watcher 漏事件、重启、文件半写、系统回收站还原，都经持久待办和统一 reconcile 恢复。严格读取带核对范围，最新状态未知时不报 current。
- [x] 来源、Claim、页面、导航和引用读取固定在同一 publication。回滚是一次新发布，旧 attempt 不能覆盖。

[本票验收报告](../evidences/M02-publication.md)
