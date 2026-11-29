# M1 启用旧 Vault 与接纳 Markdown

在隔离 Vault 实现五类根的盘点与纳管登记、平铺 memory kind、治理记录格式及外部编辑接纳。保留未来 schema 和未知字段。

- 规格定位为 §5、§6、§8.3、§19.1，行为及验收定义以[正式规格](../spec.md)为准。
- 责任范围为语义文件与迁移。直接依赖为[M0 冻结接口、评测样本与宿主选择](M00-baseline.md)。
- 对应验收为 A06、A07、A67。跨入口最终签收归 M11。

## 实施入口

[ids.ts](../../../../../packages/contracts/src/ids.ts) · [common.ts](../../../../../packages/contracts/src/kinds/common.ts) · [index.ts](../../../../../packages/contracts/src/kinds/index.ts) · [repository.ts](../../../../../packages/vault/src/semantic/repository.ts) · [vault-path.ts](../../../../../plugins/notes/src/engine/vault-path.ts)

## 验收

- [ ] 在已有同名 Wiki、别名或重复 ID 的 Vault 做 dry-run 并取消，比对原字节、路径与访问。合格样本按规范 ID 和文件名往返读取、改名。
- [ ] 编辑受管 MD 的内容或 scope 字段、写入半截 YAML 或未来 schema，原件保留，可信修订及最大授权不被覆盖。A67 的停用后通用读取交 M3 联验。

[本票验收报告](../evidences/M01-semantic-files.md)
