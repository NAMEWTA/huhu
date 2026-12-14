# M5 历史与异步准入

通过 `knowledge.sources.list/configure/ingest` 列出来源、调整用途、摄入已授权的规范化片段，让来源设置分别表达读取、留存、提取和模型用途。从受信来源增量读取片段，验证引用原句，生成带根证据的候选。实现 `knowledge.sessions.search/read` 的五种形态（发现、滚动、会话内搜索、读取、浏览），不调用模型。接入选定文档、Task 回执、外部规范化片段与授权附件；更多文档 adapter 按支持声明扩展。

- 规格定位：§2 U02、§6.2、§10、§11.1.1 A/B。行为与验收以[正式规格](../spec.md)为准。
- 责任范围：Notes 的来源接入、准入与断点；原生历史读端由 #19 提供。直接依赖：[M4 统一读与手动记忆](M04-unified-read-memory.md)。真实两机联调等 [#19 05](../../feature_2026-11-30-issue-19-homecli/tasks/05-native-history.md) 合入，之前用分页合同夹具。
- 对应验收：A11、A13、A14、A15、A19、A20、A27、A63、K22（历史身份部分）。跨入口最终签收归 M11。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#知识库)

## 实施入口

[scanner.ts](../../../../../../../../plugins/homecli/src/engine/history/scanner.ts) · [transcript.ts](../../../../../../../../plugins/homecli/src/engine/history/transcript.ts) · [ai-transport.ts](../../../../../../../../plugins/mail/src/engine/ai-transport.ts) · [index.ts](../../../../../../../../plugins/notes/src/engine/index.ts)

## 验收

- [x] 两台 HC machine 上有同一 session ID 的会话，身份不碰撞，只读取获准的原句；撤销一条来源后不再读取。来源撤销或轮转时，旧游标不能在另一台机器接续。
- [x] 分别制作 Codex、Claude、Pi 合成历史，超过 4 MiB/200 条仍能查回早期证据；在半行、追加、轮转、截断处重启，偏移、缺源状态与去重正确。
- [x] 投入同源 fork、召回回声、凭据和无原句的提案，核对根证据数、脱敏和拒绝原因。`explicit_only` 时没有后台提取；关闭用途后在途结果无法接纳。
- [x] 随 #19 10 核对正式 `homecli` 能力和 `NATIVE_HISTORY_SERVICE`。

[本票验收报告](../evidences/M05-evidence-ingestion.md)
