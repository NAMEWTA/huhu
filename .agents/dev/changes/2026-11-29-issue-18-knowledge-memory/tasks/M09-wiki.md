# M9 增量 Wiki 与 Git 同步

按来源和页依赖维护 claims、导航、人工区与机器区，三方比较人工 override。发布前复核来源、授权及 pageRevision；同步前检查受管内容的导出许可。

- 规格定位为 §12.2、§14、§18、U06/U07，行为及验收定义以[正式规格](../spec.md)为准。
- 责任范围为Wiki 编译与同步策略。直接依赖为[M8 双时态、遗忘与备份恢复](M08-time-forget-restore.md)。
- 对应验收为 A45、A46、A47、A48、A49、A66、A72。跨入口最终签收归 M11。

## 实施入口

[service.ts](../../../../../plugins/notes/src/engine/service.ts) · [vault-index.ts](../../../../../packages/vault/src/index/vault-index.ts) · [sync.ts](../../../../../plugins/versioning/src/engine/sync.ts) · [history.ts](../../../../../plugins/versioning/src/engine/history.ts)

## 验收

- [ ] 变更三个来源之一，核对仅受影响页面及必要导航有新修订；未改输入不重算。迟到编译、恢复旧页、人工编辑与撤权交错时保留人工块，拒发过期结论。
- [ ] 在隔离 Git 远端验证默认 Wiki、显式排除、既有待推历史和拉取后重新接纳；用唯一标记区分本机清理、远端最新版本和既已推送的旧提交。

[本票验收报告](../evidences/M09-wiki.md)
