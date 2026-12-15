# 06 授权会话增量提取

2026-12-14 进行中。Windows 原件在 `temp/skills-hub/dev/2026-12-12-markdown-wiki-memory/tasks/06-extraction/`，各子目录保留 head、changes、argv、run.log 和 exit。使用隔离资料库与可核验的模型夹具。

7ca7ca36c 在既有登记、摄取、提取计划与发布机制内，以范围、来源身份、证据根和正文摘要固定工作，按偏移续读，候选与进度一起提交。55a991c33 明确证据投影与引用类型。09c97cec9 修订持久化夹具等待。7bc562802 加入真实入口的原句、伪造回复、拒绝与空跑核对。

| 定向验证 | 观察 |
| --- | --- |
| win-ingestion | 3/11。七项触发超时，一项在默认轮询期未见模型请求。 |
| win-ingestion-r1 | 10/11。覆盖 44 条用户事件续读、重开后续扫、未发布候选不可见、撤权后拒收迟到回复。任务回执一项耗时 5526 ms，超过原 5 秒限制。 |
| win-task-r2 | 仅复验任务回执 1/1。Windows 写盘夹具使用更长的功能等待时间，不充当性能通过证据。 |
| win-jobs、win-model | 分别为 3/3、10/10。 |
| win-notes-ts | 未通过。缺少 vendor 声明、工作台尚未合入，另有投影与用例类型问题。后两处已修，须在生成声明和整合后再验。 |

待核对真实分支继承的根会话归并、多机重名与归档消费，复跑整文件以及 `tests/e2e/knowledge/evidence-ingestion.spec.ts`。未签收。

2026-12-14。f7aa7883b 的 [独立复核](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d9/report01.md) 提出半行完成与同一证据根更换修订的静态缺口，待用例核实及修复。

## Windows · 同根修订与半行续读

2026-12-14。原始目录 tasks/06-extraction/。knowledge-ingestion.test.ts 的 archive counts 用例，win-reopen-red 首次重开补齐后仍不可自动提取，win-reopen-tail 修正临时半行后暴露同根修订令第五个会话消失。win-reopen-r1 在 071ea6438 加本地改动上通过 1/1，另 11 项按名称过滤。仅同库、同范围、同会话、同来源片段和相同证据根及正文的有效材料可用当前修订重新核实。只消费指定来源后再变修订，旧材料没有重复计数。其他场景仍按前述清单待验。

### Windows 整合回查 · 2026-12-15

knowledge-ingestion 12/12，knowledge-source-passages 3/3，knowledge-source-passages.engine 2/2，knowledge-model 10/10。evidence-ingestion 脱敏证据与旧引用拒绝实跑通过，F6 已复核进程退出。模型以受控响应覆盖，不计外部付费服务。

按[联合异常账](../../process_2026-12-13-seven-integrated-verification/evidences/03-acceptance.md)追到 integration/windows-1214/freeze-92ea5b2a9/08-audit/results.json 的文件和 refs，以及 mapping/rows.json 的完整标题、首次结果与复测。跨构建只沿用未受后续改动影响的断言。
