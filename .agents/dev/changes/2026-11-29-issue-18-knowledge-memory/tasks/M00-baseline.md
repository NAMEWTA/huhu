# M0 冻结接口、评测样本与宿主选择

确认 memory ID、发布代次、授权主体、预算窗口、错误与回执字段。按 R01–R15 记录源路径、固定 SHA、依赖与许可，各项注明移植或行为参照。

- 规格定位为 §3、§5–§9、§12、§16、§22，行为及验收定义以[正式规格](../spec.md)为准。
- 责任范围为契约与评测基线。直接依赖为无，可先开展调查。
- 对应验收为 A57、A58、A59。跨入口最终签收归 M11。

## 实施入口

[search.ts](../../../../../packages/vault/src/index/search.ts) · [engine-supervisor.ts](../../../../../apps/desktop/src/main/engine-supervisor.ts) · [electron-builder.yml](../../../../../apps/desktop/electron-builder.yml) · [ledger.md](../../../../../docs/upstream/ledger.md)

## 验收

- [ ] 在隔离 Vault 固定标注集与冷热条件，保留原始 BM25 对照。在实际 utilityProcess 尝试加载冻结扩展并做已知向量查询，记录打包路径与兼容后端。
- [ ] 对含同一路径多个修订、重命名、无关文件与 pending 的临时影子库试验清除及中断恢复；给出能验证的选择。留存平台证据矩阵、未实测平台与 M11 复核项。

[本票验收报告](../evidences/M00-baseline.md)
