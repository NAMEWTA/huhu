# M8 双时态、遗忘与备份恢复

以当前治理读取历史时点；先提交墓碑与派生失效，再清理允许管理的副本。接入包快照和暂存恢复，验证影子对象、pending、缓存与旧版本。

- 规格定位为 §5、§8、§12、§19，行为及验收定义以[正式规格](../spec.md)为准。
- 责任范围为领域治理、备份与影子历史。直接依赖为[M6 受权候选集内的混合检索](M06-hybrid-search.md)、[M7 整理计划、手动发生与重试](M07-automation.md)。
- 对应验收为 A09、A10、A29、A30、A32、A33、A34、A35、A36、A61、A70。跨入口最终签收归 M11。

## 实施入口

[history.ts](../../../../../plugins/versioning/src/engine/history.ts) · [pending-history.ts](../../../../../plugins/versioning/src/engine/pending-history.ts) · [package.ts](../../../../../packages/vault/src/package/package.ts) · [package.ts](../../../../../packages/kernel/src/capabilities/package.ts) · [boot.ts](../../../../../apps/engine/src/boot.ts)

## 验收

- [ ] 用迟到更正分别查询 validAt/knownAt，再遗忘共享证据的一段。新读取立即失效，旧工作者与改 ID 重提不能写回，无关证据和历史可恢复。
- [ ] 对比备份与用途受限导出的文件清单，恢复到新 Vault。旧备份缺新墓碑显示隔离；清理中断重试后核查影子对象、pending 和旧路径，并区分外部副本。派生 Wiki/Skills 由 M9/M10 联验。

- [ ] 按 2026-11-30 对接决定，删除受管文件后从操作系统回收站把它还原到原路径：文件监听触发墓碑检查，已遗忘内容保持阻断并显示原因，未遗忘的文件按外部编辑接纳。[对接决定](../decisions.md#2026-11-30-与-homecli界面修复的对接)

[本票验收报告](../evidences/M08-time-forget-restore.md)
