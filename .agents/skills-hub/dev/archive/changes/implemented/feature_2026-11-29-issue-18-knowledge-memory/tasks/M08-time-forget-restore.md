# M8 时序、遗忘与恢复完善

以当前治理读取历史时点：validAt/knownAt，半开区间，迟到证据另起记录版本。遗忘先提交墓碑与派生失效，再清理全部派生副本：Claim/Source 正文、旧 publication、staging 与规范化缓存、L0 锚点、chunks/vectors、查询缓存、Wiki 生成块、影子历史与 pending、操作备份。接入包快照与恢复。M6 若已合入，向量与 chunk 一并进入清理；若晚于本票，由 M6 接入同一清理管线。

- 规格定位：§5、§8、§12、§19。行为与验收以[正式规格](../spec.md)为准。
- 责任范围：双时态、遗忘、影子历史与备份恢复。系统回收站真实还原联验另需 [U03](../../bug-fix_2026-11-30-workbench-ux-repair/tasks/U03-knowledge.md) 的删除通道与外部还原通知。直接依赖：[M7b 持续整理](M07b-consolidation.md)、[M9a 首条 Wiki 闭环](M09a-first-wiki.md)。
- 对应验收：A09、A10、A29、A30、A32、A33、A34、A35、A36、A61、A70、K19。跨入口最终签收归 M11。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#知识库)

## 实施入口

[history.ts](../../../../../../../../plugins/versioning/src/engine/history.ts) · [pending-history.ts](../../../../../../../../plugins/versioning/src/engine/pending-history.ts) · [package.ts](../../../../../../../../packages/vault/src/package/package.ts) · [package.ts](../../../../../../../../packages/kernel/src/capabilities/package.ts) · [boot.ts](../../../../../../../../apps/engine/src/boot.ts)

## 验收

- [x] 用迟到更正分别查 validAt 和 knownAt；再遗忘一段共享证据：新读取立即失效，旧 worker 和换 ID 重提都不能写回，无关证据与历史可恢复。
- [x] 用唯一标记核验 Claim/Source 正文、旧 publication、staging/规范化缓存、影子对象、pending 与旧路径均已清理；清理中断后重试幂等，状态可查。
- [x] 比较备份与用途受限导出的文件清单，恢复到新 Vault；旧备份缺最新墓碑时隔离并提示无法证明保留了后续删除。外部副本与模型日志单列，不宣称已擦除。
- [x] 删除受管文件后从操作系统回收站还原到原路径：文件监听触发墓碑检查，已遗忘内容保持阻断并显示原因，未遗忘的文件按外部编辑接纳。

[本票验收报告](../evidences/M08-time-forget-restore.md)
