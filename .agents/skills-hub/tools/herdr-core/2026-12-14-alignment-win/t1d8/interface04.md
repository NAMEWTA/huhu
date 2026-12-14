# W04 后端联调约定

t1d8 · alignment/wiki · task04.md。按主树 S3、S4 一次切换，工具名与 ref 格式不变。

- knowledge.describe 仅 contractVersion=2。vault 仅 raw。文档集合 ID 复用 documents.collectionId(vaultId, scope)，按完整范围合并，views 只列能发现的 wiki、memory 及 auto。auto 未限集合时联合查询，禁止传 vault。未建 Wiki 仍能发现有效记忆。
- knowledge.search 仍默认 auto、freshness=required、limit=20。query="*" 只接受 wiki 或 memory。sourcePath 仅用于 memory。新增 reviewOnly?: true，仅桌面 memory，可配 "*"，不能同时传 sourcePath、validAt、knownAt 或 allow_stale。候选不在普通结果内。保留 queryId、hits[].ref/contentKind/sourceRefs/evidence、budget、dropped、nextCursor。route.reason 只取 mixed_match、wiki_match、memory_match、no_match、explicit_view。route.used 跨页稳定，auto 永不取 raw。coverage.state=partial 时关注 no_manifest、pending_sources 等原因。缺口请提示用户显式查原文。
- 时点命中及历史读取用 historical?: true 标记。旧页须完整带修订的 ref 及 freshness="allow_stale"，不进入自动上下文。按命中 ref 读正文或 section，按返回的证据 ref 另读原句。只读无需 cite。
- knowledge.context.get 保留 items[].title、summary、ref、sourceRefs 等结构，标题、用途不含记忆全文。context.check 保留 snapshotId、policyEpoch、deletionEpoch，支持可选 purpose、scope 进行复用条件核对。每问自动补读一次 auto limit=5，按剩余预算读 0–5 个未注入页。显式搜索可继续翻页。
- 按派发分工，MCP、CLI、knowledge-context-client.engine.test.ts、UI 和 UI 测试由 Lead 或对应写者处理。此文件供提前联调，不代表验证通过。