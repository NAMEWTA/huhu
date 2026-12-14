# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task04.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task04.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report04.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-markdown-wiki-memory\evidences\04-recall.md（预定位置，留给 Lead 维护）
- 执行结果 — done（W04 后端实施及用例交回，待 Lead 验证与验收）

## 成果与运行指针

Windows 本机 Core，HC_TERMINAL_ID=t1d8，已核对 topic.md、manifest.tsv 的 active 行和任务文件。检出 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，分支 alignment/wiki，派发基准 831d9cc7ade57068aca11c6eeade052628500b16。先交同目录 interface04.md。确认 D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-markdown-wiki-memory\tasks\03-wiki-pages\win-joined\exit 已存在且内容为 0 后开始改代码。该退出码属于前置任务。

本轮按具体文件分六批 git -c core.symlinks=false commit --only。共享分支另有 Lead 的 40c12fd63、8c0ba00f6，不列作本端成果。交回前 git status 无待提交项。源码观察随终端及此回执交回，无附件。

| 本端提交 | 文件和变更 |
| --- | --- |
| c87883f95baacf98b3ace8b2c948e7f3712bcd45 | packages/contracts/src/knowledge-read.ts，plugins/notes/src/engine/knowledge/capabilities.ts。读取契约 2、历史标识、路由、集合和待审输入约束。 |
| 6ab1b4e97289080cfe1d09c3edaaf84de13e05be | plugins/notes/src/engine/knowledge/{core-navigation,maintenance-policy,memory}.ts、plugins/notes/src/engine/wiki/store.ts、plugins/notes/test/{knowledge-navigation.test,knowledge-forget.engine.test}.ts。共用目录和短导航生成函数，分离记忆标题、用途和正文，覆盖 UTF-8 与行数边界及遗忘。 |
| 8bdb44c40de478d557e92fa2bbea09f66db5a080 | plugins/notes/src/engine/knowledge/{access,core-navigation,memory,read-section,recall,search}.ts、plugins/notes/src/engine/wiki/read.ts。按完整范围发现集合，以可见修订联查、排序、去重、分页。旧修订另核依赖，快照和引用登记复核主体与时效。 |
| dac62257c630e0dfc0da582cd81cc281f3f387db | plugins/notes/test/knowledge-{ingestion,search}.test.ts 和 knowledge-{local-search,maintenance,recall,source-passages,wiki}.engine.test.ts。补 201 页、同根与分歧、受邀 Web、时点、预算、过期缺口及显式原文等用例。保留原子发布、并发、人工段落和两篇原件的断言。 |
| f47500b991a6045d0cad6e91fe3df16c67745392 | tests/e2e/knowledge/{unified-recall,knowledge-combined}.spec.ts 中的协议用例。保留原写入场景，新增只读 CLI 和真实 MCP SDK 联查、跨端同修订与原句核对。未改 UI 操作、选择器或 UI 断言。 |
| 2fe66e44efca4ad9681e2cec7f81fe75a79e9f17 | plugins/notes/src/engine/knowledge/{maintenance-policy,recall}.ts、plugins/notes/test/knowledge-navigation.test.ts、plugins/notes/test/knowledge-{recall,wiki}.engine.test.ts。区分可见集合视图错误，限定桌面审核，纳入 Wiki 新鲜度与已核多根核心条目，补混合导航及快照失效用例。 |

## 阻碍与接续

无实施阻碍。auto 缺覆盖时仍可返回有效记忆，原件须显式 raw。短标题优先安全的人工标题，缺标题时使用类型和部分首行或短 ID，用途按记忆类型生成。固定语料的顺序断言放在 knowledge-search.test.ts，供 09 对照。自动选页只重排前 200 个相关页，显式查询仍可继续翻页。每问累计 0–5 页由接入方控制。

- Lead 负责 CLI、MCP、客户端、指南和整合验证。UI 与 UI 测试由对应写者同步，尤其留意组合用例里的工作台状态文案。
- 跨主体逐页权限、撤权竞态和旧修订需结合 05 实测。04 提供 navigationProjection，同一份核验清单可生成目录、短导航、压缩提示和省略计数。两份导航同批落盘和消费回执归 07。当前按次构建可见词法索引，热索引和性能对照归 09。
- 仅按任务分工修改代码及用例。未编辑原业务报告、.claude、CLI、内核 MCP、指定客户端测试、前端或其他人的文件。未再派发、合并、推送或清理。

## 未运行的验证

本轮由 Lead 独占验证额度。未执行任何单测、E2E、类型检查、lint、格式检查、构建、打包、安装或截图，以下均待验。请 Lead 在资源条件满足后按仓库规则逐项串行，单测每次一个文件。CLI 和桌面产物由 Lead 按相同候选版本准备，Playwright 单 worker。

~~~powershell
pnpm exec vitest run plugins/notes/test/knowledge-navigation.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-search.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-recall.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-local-search.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-source-passages.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-wiki.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-forget.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-maintenance.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-maintenance.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-ingestion.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-context-client.engine.test.ts
pnpm exec vitest run apps/cli/test/knowledge-context.test.ts
pnpm exec vitest run apps/cli/test/cli.test.ts
pnpm exec vitest run packages/kernel/test/mcp-sources.test.ts
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g 'M04 CLI 与真实 MCP SDK|W04 只读 CLI 和 MCP 联查 Wiki 和记忆并核对原句'
pnpm e2e tests/e2e/knowledge/knowledge-combined.spec.ts -g 'M11 组合 2'
pnpm e2e tests/e2e/knowledge/remembered-passages.spec.ts -g 'M11 已记住原句'
~~~

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-markdown-wiki-memory/evidences/04-recall.md)。
