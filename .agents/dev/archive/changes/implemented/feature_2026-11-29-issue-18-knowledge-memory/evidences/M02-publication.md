# M2 提交与恢复验收

未验证。2026-11-30 按 Issue 新正文重排后的票据，尚未实施。实施后在此记录候选版本、输入、实际结果与未运行项。[实施票](../tasks/M02-publication.md)

## 实施记录

状态 — 实施完成，待 Lead 验收。

- 实现提交 — 34db2db524e358c7be738e60c1412a2df8dad93d
- KnowledgeWriter 用既有 Vault 写锁、条件写和 OperationLog 发布 Markdown、不可变治理记录、待办、意图回执和指针。读取固定清单并校验 hash 与提交凭据，旧清单不会返回后来改写的文件正文。业务回执使用稳定意图和指纹；确认凭据固化后原操作日志可按既有保留期回收。
- 最终发布时重核租约回调和清单版本。跨实例并发只产生一个成功更新。失败后保留用户已有文件；以旧治理数据恢复时产生新代次。
- 来源登记走同一 writer。启动和文件事件调用对账，对漏事件、半写和路径变化生成可恢复待办。读路径在对账或接纳前拒绝不符原 hash 的字节。夹具验证相同变化待办去重，清空旧投影后重新建立。真实系统回收站恢复由 U03/M8 联验。
- 中断夹具在 prepare、写 MD、写治理和指针置换后留下真实 prepared 日志，再重新打开 Vault 恢复。另验证 committed 后回执丢失、日志保留期、只读、租约撤销和投影重建。中断由控制点注入，实际进程断电及跨平台 flush 未验证。

验证均持 `/home/wta/projects/huhu/temp/dev/verify.lock`，日志位于 `temp/dev/2026-11-29-issue-18-knowledge-memory/M01-sources-governance/`。

- `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-publication.test.ts` — 7 通过。
- `volta run --node 24.22.1 pnpm exec vitest run plugins/notes/test/knowledge-catalog.test.ts` — 4 通过。
- `volta run --node 24.22.1 pnpm exec vitest run packages/vault/test/operations.test.ts` — 47 通过。
- `volta run --node 24.22.1 pnpm --filter <包名> run typecheck` — `@huhu/contracts`、`@huhu/vault`、`@huhu/plugin-notes` 均通过。
- 真实入口的发布回执、系统回收站还原及 UI 冲突交互留待后续联验。Windows/macOS、release、真实 SSH/密钥及远程 HC 未验证（用户自测）。

## Lead 验收

**通过**（2026-11-30，Lead t23z）整合检出 main@261f75b9 复核了提交与定向单测记录；本票无单独 E2E，跨入口签收归 M11。
