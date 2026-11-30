# M5 从已授权历史得到可审核候选

让来源设置分别表达读取、留存、提取和模型用途；从受信来源增量读片段，验证引用原句，生成有根证据的候选。接入选定文档、Task 回执、外部规范化片段及授权附件。

- 规格定位为 §2 U02、§6、§10、§11.1，行为及验收定义以[正式规格](../spec.md)为准。
- M5 负责 Notes 的来源接入、准入和断点。原生历史提供方的契约与 #19 对齐。直接依赖为[M3 主体、通用文件和历史回执的授权](M03-authorization.md)。
- 对应验收为 A11、A13、A14、A15、A19、A20、A27、A63。跨入口最终签收归 M11。

## 实施入口

[scanner.ts](../../../../../plugins/agent-cli/src/engine/history/scanner.ts) · [transcript.ts](../../../../../plugins/agent-cli/src/engine/history/transcript.ts) · [ai-transport.ts](../../../../../plugins/mail/src/engine/ai-transport.ts) · [index.ts](../../../../../plugins/notes/src/engine/index.ts)

## 验收

- [ ] 用两台拥有同名会话的主机验证只读取获准原句。来源撤销或轮转时，旧游标不得在另一主机接续。可先按共享的 host/profile/session/revision 和分页夹具实现准入，真实远端联验使用 #19 交付的公共端口。[#19 历史票](../../2026-11-30-issue-19-homecli/tasks/05-native-history.md) · [协作决定](../decisions.md)
- [ ] 分别制作 Codex、Claude、Pi 合成历史，跨 4 MiB/200 条查回早期证据；在半行和轮转处重启，核对偏移、缺源状态及去重。
- [ ] 投影同源 fork、召回回声、凭据与无原句提案，核对根数、脱敏和拒绝原因。explicit_only 无后台提取；关闭用途后在途结果无法接纳。

[本票验收报告](../evidences/M05-evidence-ingestion.md)
