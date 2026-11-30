# M1 来源与共同治理

复用 Notes 的 `ensureId` 和 `.huhu/notes/identities.json` 作为笔记的来源身份，为附件、会话和外部片段补来源登记。新增 source revision（完整内容 hash）、Evidence、Claim、Scope，以及 `.huhu/knowledge/` 下的耐久记录。受管根（`Memories/`、`Evidence/`、`Wiki/`、`Memory/Core/`、`SkillDrafts/`）先做碰撞检查再纳管。Memory 用平铺 kind；Wiki 用嵌套 typed traversal，并接通树、反链、ID、搜索和编辑器路由。标签只取 YAML `tags`。

- 规格定位：§1、§2.0、§5、§6、§8.3、§19，K01–K04。行为与验收以[正式规格](../spec.md)为准。
- 责任范围：来源模型、受管根与 kind 适配。本票只写隔离夹具，不对真实 Vault 开放。直接依赖：[M0 基线、合同与复刻冻结](M00-baseline.md)。
- 对应验收：A06、A07、A67、K01、K02、K04、K17、K23（合同与索引部分）。跨入口最终签收归 M11。

## 实施入口

[service.ts](../../../../../plugins/notes/src/engine/service.ts) · [ids.ts](../../../../../packages/contracts/src/ids.ts) · [index.ts](../../../../../packages/contracts/src/kinds/index.ts) · [repository.ts](../../../../../packages/vault/src/semantic/repository.ts) · [vault-index.ts](../../../../../packages/vault/src/index/vault-index.ts) · [watcher.ts](../../../../../packages/vault/src/watch/watcher.ts) · [snapshot.ts](../../../../../packages/vault/src/watch/snapshot.ts) · [vault-path.ts](../../../../../plugins/notes/src/engine/vault-path.ts)

## 验收

- [ ] 现有笔记不搬家、不加 frontmatter，来源 ID 就是 Notes ID。改名后身份不变，两份内容相同的文件不误合并。附件和一段会话可以独立登记。
- [ ] md/txt 正文、仅文件名入索引的大文件、部分解析的 PDF、解析失败的格式分别显示不同 coverage。超长输入不能报告为完整成功。
- [ ] Vault 里已有同名 `Wiki/` 或别名目录时，预览后取消，原字节、路径和访问不变。纳管后的嵌套 Wiki 页在树、反链、ID、搜索、编辑、版本和导出中都可用。
- [ ] 外部修改受管 MD 的 scope 或批准字段、写入半截 YAML 或未来 schema：原件保留、不提权、诊断可见。正文里的 `#` 不进标签索引。
- [ ] 原文的历史修订不可用时返回 `REVISION_UNAVAILABLE`，不用现文冒充。段落移动或文本变化后，anchor 能验证或明确失效。

[本票验收报告](../evidences/M01-sources-governance.md)
