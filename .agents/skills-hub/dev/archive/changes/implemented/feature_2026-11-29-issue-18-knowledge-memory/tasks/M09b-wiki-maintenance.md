# M9b Wiki 规模与维护

在首条闭环之上扩展到全库规模：更细的新主题路由与依赖优化、批量 finalize、缺口与冲突面板、版本历史与 `wiki.restore` 的新发布、full rebuild 的 shadow generation。Wiki 默认参与 Vault Git 同步，按导出许可剔除或阻止受限托管块（§12.2 第 12 条）。块级依赖按实际收益加入。

- 规格定位：§12.2 第 11–12 条、§14.3–§14.6、§18。行为与验收以[正式规格](../spec.md)为准。
- 责任范围：Wiki 规模、维护与同步。直接依赖：[M8 时序、遗忘与恢复完善](M08-time-forget-restore.md)、[M9a 首条 Wiki 闭环](M09a-first-wiki.md)。
- 对应验收：A45（规模）、A48（回滚）、A66、A72，回归 K10、K11。跨入口最终签收归 M11。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#知识库)

## 实施入口

[service.ts](../../../../../../../../plugins/notes/src/engine/service.ts) · [vault-index.ts](../../../../../../../../packages/vault/src/index/vault-index.ts) · [sync.ts](../../../../../../../../plugins/versioning/src/engine/sync.ts) · [history.ts](../../../../../../../../plugins/versioning/src/engine/history.ts)

## 验收

- [x] 在较大的混合格式库上，部分覆盖如实显示，只重算必要单元，连续变更下不谎报 latest；记录首次与增量成本、积压和更新时延。
- [x] rebuild 在固定来源集合上构建 shadow generation，失败时保留前一合法代次；rollback 是新发布，不恢复已撤权的事实。
- [x] 用隔离 Git 远端验证：`Wiki/` 默认同步，私密受管目录默认排除；未获导出许可的块不进新提交和待推祖先；遗忘后重编，下次同步清理最新树，并报告远端旧提交无法撤回的边界。

[本票验收报告](../evidences/M09b-wiki-maintenance.md)
