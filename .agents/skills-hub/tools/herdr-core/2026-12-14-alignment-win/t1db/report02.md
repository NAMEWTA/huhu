# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1db（Windows 本机默认 Core，HC_TERMINAL_ID、topic.md、manifest.tsv 的 active 行与派发单一致）
- task — task02.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1db\task02.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1db\report02.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-markdown-wiki-memory\evidences\04-recall.md、同目录 05-governance.md，留给 Lead 更新
- 执行结果 — done（W04 / W05 上轮第 2、3 项的跨目录实现及用例已交回，未运行验证，待 Lead 验收）

## 成果与运行指针

工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，分支 alignment/wiki。派发基准 fdcbfdca8df8f9020139eb959a0a52976779a01f。本次本地提交 bca68c3e13a742d0dea4b20775ea6b038aa88ab0，父提交即派发基准，交回时工作区无待提交文件。观察通过终端和回执交回，无附件。未合并、推送、清理或改业务报告。

### 第 2 项 · 用途与补读链路

- 沿用契约 2、现有 KnowledgePurpose 及引擎短期快照和查询记录。自动补读调用 knowledge.search 时保持原 scope、view=auto、limit=5，新增可选对象 supplement。对象内必须传 snapshotId、原 purpose（默认 recall）、policyEpoch、deletionEpoch。knowledge.read 对同一对象再加 queryId，按命中的完整修订 ref 读页或小节。供普通显式查询、读页、历史与桌面审核的入口仍可独立调用。
- 补读检索在排序前核对快照、调用端与主体、范围筛选、用途、代次、到期和可见文档修订，按用途过滤记忆、Wiki、依赖来源及词法表，交付前重新核对。补读页限同一快照下本次命中的引用，不能用显式整页引用替换自动筛选后的片段。补读取证只接受本次实际读出的正文所附的来源引用，并核对来源修订、准入、原用途和独立 evidence 权限。未授权或过期不会按普通 recall 重试。
- 保留桌面所有者本地审核与历史读取，其他用途仍受文档声明限制。未向现有记忆或 Wiki 扩授 model。范围有 model 授权、页面无此用途时不返回该页。用例同时覆盖仅有 export 的可读页面、evidence 用途的 Wiki、混合范围、无范围、伪造代次、跨主体和跨快照、策略变更、遗忘及独立证据授权。
- packages/kernel/src/knowledge-access.ts 仅修改顶层 bindKnowledgeResources 的用途选择。未触碰 KnowledgeAccessGate.guard 内路径匹配或主线的 knowledge-access.test.ts。新增独立 knowledge-supplement.test.ts。同步更新 MCP 引导和能力描述，未改 UI、jobs、maintenance、archive 或调度。

### 第 3 项 · 分节、截断与查证

- CLI 示例把原用途和两项代次带到检索、读页与原句核对。按修订引用和所读小节记完整注入。已读甲节不会挡住乙节或整页，完整页可覆盖其小节。截断内容不登记为已完成，后续提高预算可以重读。显式取证仍重新取得本次所读页面的证据。
- 单测覆盖小节切换、同节复用、先截断后完整读取、整页复用及读页过程中代次变化。Wiki 用例覆盖有效、争议和过期事实同页，拒绝改换完整页和读取被过滤的证据。Playwright 用例覆盖 CLI 与 MCP 不同主体、用途不一致、同修订两个小节、自动片段和显式整页查证。
- 按主树 Modern Web Guidance 使用缓存完成 search、retrieve，按用途限制资料使用，未增加浏览器存储或外发路径。

### 提交文件

- apps/cli/examples/knowledge-context.mjs
- apps/cli/test/knowledge-context.test.ts
- packages/contracts/src/knowledge-read.ts
- packages/contracts/test/knowledge.test.ts
- packages/kernel/src/knowledge-access.ts
- packages/kernel/src/mcp.ts
- packages/kernel/test/knowledge-supplement.test.ts
- plugins/notes/src/engine/knowledge/capabilities.ts
- plugins/notes/src/engine/knowledge/document-policy.ts
- plugins/notes/src/engine/knowledge/memory.ts
- plugins/notes/src/engine/knowledge/recall.ts
- plugins/notes/src/engine/wiki/read.ts
- plugins/notes/test/knowledge-recall.engine.test.ts
- plugins/notes/test/knowledge-wiki.engine.test.ts
- tests/e2e/knowledge/unified-recall.spec.ts

## 阻碍与接续

分工内无已知实施阻碍。补读凭据依赖引擎内的短期记录，失效、断线、切换主体或重启后需重新取快照和检索。外部接入方使用自动补读时须按上述契约传 supplement，独立显式调用仍按自身授权处理。源代码核对不能替代整合后的实际授权、预算、时序及性能验证。请在合入主线 guard 变更后重点复测独立来源、凭据切换与撤权。

### 未运行项

按 task02 的独占额度约定，未运行任何验证，包括单测、E2E、类型检查、lint、性能测量、视觉取证、真实模型及成品验证。未安装、构建或打包。以下命令均待 Lead 执行。

### 待 Lead 验证命令

在统一候选版本按主树资源门槛准备后逐条串行运行。E2E 使用对应候选的 CLI 与桌面产物，固定 1 个 worker。

~~~powershell
pnpm exec vitest run packages/contracts/test/knowledge.test.ts
pnpm exec vitest run packages/kernel/test/knowledge-supplement.test.ts
pnpm exec vitest run packages/kernel/test/knowledge-access.test.ts
pnpm exec vitest run packages/kernel/test/mcp-sources.test.ts
pnpm exec vitest run apps/cli/test/knowledge-context.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-context-client.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-recall.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-wiki.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-authorization.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-vault-purpose.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-lexical-reuse.engine.test.ts
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g 'W04 只读 CLI 和 MCP 联查 Wiki 和记忆并核对原句'
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g 'M04 CLI 与真实 MCP SDK 共用记忆修订和原文证据'
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g 'M04 知识库保存记忆并在审核队列拒绝候选'
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-markdown-wiki-memory/evidences/04-recall.md)。
