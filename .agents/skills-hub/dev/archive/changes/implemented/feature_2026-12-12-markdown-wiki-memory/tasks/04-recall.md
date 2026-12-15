# 04 让 Agent 从短导航找到准确页面和原句

**待实施。** [S3](../spec.md#s3-找页读正文和核对原句) · [S4](../spec.md#s4-会话上下文与按需选择) · [工具与示例](../tools.md) · [设计](../design.md)

**直接依赖**　[01](01-local-search.md) 的本地文本匹配和无向量样本、[03](03-wiki-pages.md) 的修订读页与失效通知。本票交付从发现集合到联查、翻页、回读和追证的完整路径。可用受控授权样例起步。跨主体实测接入[05](05-governance.md)的真实逐页授权与失效规则后才能签收。固定同语料、同授权的可复现排序结果，供 09 对照。

## 实施范围

- Notes 的 `knowledge/{core-navigation,recall,search,read-section,capabilities}.ts`、`wiki/{read,store}.ts` 和 `packages/contracts/src/knowledge-read.ts` 一次切到 S3。按范围发现文档集合。先按授权和时点确定语料，再联合排名、去重和分页。明确只读引用、缺口和契约 2 内的授权历史修订读取。保留显式来源反查、受权历史和时态，更新能力描述符与输入校验。
- 生成两份导航时共用已核验的有效页面清单，向发布器提供确定性生成函数。启动按主体裁剪短导航。调用方自动补充时取至多 5 个匹配页并按引用读所需小节。用 `context.check` 使旧快照和在途派生内容失效。
- 同步 `NotesModule`、`KnowledgeSearch`、`KnowledgeAgent`、`KnowledgeMemory`、`KnowledgeWiki` 与 `SourceMemories`。移除“已回查原文”等旧提示。待审队列及徽标在桌面按 `reviewOnly=true` 取候选。受邀 Web 无审核请求。显式查看原文和选文定位仍走原有入口。
- 更新 `packages/kernel/src/mcp.ts` 的提示词、核心资源及模板，`apps/cli/examples/knowledge-context.mjs` 的 CLI 与 MCP 流程，[MCP 指南](../../../../../../../../docs/mcp.md)和 `skills/huhu-guide/references/{cli,mcp}.md`。明确原文须用户显式请求，核对引用走 `knowledge.read`，不回退旧协议。查文件和问长期结论各有示例。只读流程不自动调用 `cite`。客户端没有相应工具时只报告缺口。

## 验收

- [ ] 对齐[工作台知识区](../../feature_2026-12-12-workbench-ui-ux/tasks/04-notes.md)的布局和返回。先在原版核对首次构建停在 running、并发重建 NOT_FOUND 的[旧失败记录](../../process_2026-12-13-program-system-alignment/validation.md)，新用例继续断言原子发布、并发隔离与人工段落保全，过期改验缺口和显式追证。
- [ ] `knowledge.describe` 只返回版本 2。分别测只有原文、仅有记忆、Wiki 与记忆同中、过期和空库。默认查询不回落。传入文件后缀、时点、历史修订选项、显式集合和未知集合时按 S3 处理。原文显式查询仍可读。
- [ ] 验证繁简、别名、标签、人工小节、链接循环、同页、同根、部分同根、无根及分歧的排序与证据。第 201 页可定向命中。分页不漏项。待审项排在第 20 条之后时桌面仍能找到，外部不能读候选或用条件扩大范围。
- [ ] 测 159、160、200、201 行及 19,999、20,000、25,000、25,001 字节，包含多字节字符。预算不足整条省略。引擎在全部可见页中匹配后比较最多 200 个候选。自动补读共 0–5 页，主动打开第六页仍可用。
- [ ] 桌面、受邀 Web、CLI 和真实 MCP SDK 能读同一获准修订，按证据引用核对原句。无写权时不登记引用、不改记忆。区分预算记账和使用热度。变更主体、用途、文件或权限后旧快照、结果和游标失效。另验有写权时相同引用的意图重试。

**验证入口**　更新 `plugins/notes/test/knowledge-{recall,wiki,context-client,source-passages}.engine.test.ts`，替换 Wiki 过期自动返回两篇原文的旧断言。检查 `apps/cli/test/cli.test.ts` 和 `packages/kernel/test/mcp-sources.test.ts`。更新 `tests/e2e/knowledge/{unified-recall,knowledge-combined}.spec.ts` 的版本和行为断言，复查 `remembered-passages.spec.ts`。在 `unified-recall.spec.ts` 补“只读 CLI 和 MCP 联查 Wiki 和记忆并核对原句”，交 Lead 执行。
