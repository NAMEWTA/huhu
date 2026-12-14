# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1db（Windows 本机默认 Core，HC_TERMINAL_ID、topic.md、manifest.tsv 的 active 行与派发单一致）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1db\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1db\report01.md
- 业务验收报告 — 主树 D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-markdown-wiki-memory\evidences\ 下的 04-recall.md、05-governance.md、09-lexical-reuse.md，留给 Lead 更新
- 执行结果 — done（分工内代码与用例已提交，未运行验证。第 2、3 项有跨目录缺口，建议接续后再签收）

## 成果与运行指针

目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，分支 alignment/wiki。派发基准 d56aab4c472b8bf244feec2f284248ee95258e81，交回时 HEAD 为 fdcbfdca8df8f9020139eb959a0a52976779a01f，工作区无待提交文件。按主树规格和同主题 t1d9/report04.md 的七项发现核对代码路径。观察由终端和本回执交回，无附件。前端相关用例先按主树 zh-modern-web-guidance 用缓存执行 search 与 retrieve。

以下按原发现编号列出本任务的七笔本地提交。按提交顺序取用时为 1、3、4、5、6、7、2。第 5、6 项之间另有 096baa086be5a09135cc8ec16bb8a6d2ec3534ce，属其他工作，未计入本次交付。未改 UI、jobs、maintenance、archive、调度测试、kernel、共享契约、CLI 示例或业务报告。未合并、推送或清理。

路径前缀 K 为 plugins/notes/src/engine/knowledge，W 为 plugins/notes/src/engine/wiki，T 为 plugins/notes/test，E 为 tests/e2e/knowledge。

1. W05 遗忘草稿 · 4d4b26f8dd3d643314c88656a84c8bc5f236ccef
   - K/forget.ts、T/knowledge-forget.engine.test.ts、E/memory-lifecycle.spec.ts
   - 普通编辑器草稿未登记在知识发布清单，原清理会跳过磁盘文件。清理意图现记录路径与内容哈希。墓碑生效后在同步提交保护下复核现场、文件类型、链接和哈希，匹配才删除。遇到替换或错误保留文件并记为失败，避免误报 cleared。生成区草稿保留人工部分。
   - 用例覆盖替换保护、恢复原内容后重开重试、旁侧文件及清理完成时的磁盘状态。冲突文件需先处理，重试不会强删不同内容。

2. W04/W05 补读用途 · fdcbfdca8df8f9020139eb959a0a52976779a01f（部分修复）
   - K/recall.ts、T/knowledge-context-client.engine.test.ts、E/unified-recall.spec.ts
   - 指定 scopeId、没有该用途可见文档且对该范围无用途授权时，context.get 返回 NOT_FOUND，阻止用空快照启动原复现中的补读。用例覆盖仅授 recall 的 SDK 主体请求 model 时模型回调不得启动，以及 CLI、MCP 拒绝响应。其余场景见下方接续。

3. W04 自动 Wiki 读页 · 8fc0406b62d41ff8012797b719175572466eeab5
   - K/recall.ts、W/read.ts、W/store.ts、T/knowledge-wiki.engine.test.ts、E/unified-recall.spec.ts
   - 自动查询筛掉部分事实或存在有效期截止点时，用现有 KnowledgeRef 的 fragmentId 绑定当前修订中合格事实的 ID 摘要。读页和引用时重算，拒绝失效或伪造的片段。复用生成逻辑输出合格的摘要、结论和证据，保留人工区，避免复制含已过滤事实的原始页头及关联问题。显式整页查证仍可看过期和争议内容。
   - 补充同页有效、过期、冲突结论及补读断言。客户端按小节去重仍待接入。

4. W04 审核分页 · 63bfe3100f62e47eaf71a2e9769fa866912e5bd9
   - K/recall.ts、T/knowledge-recall.engine.test.ts
   - 保留桌面 reviewOnly。空页首条独自超限时整条略过并推进位置，报告 budgetExceeded 和 dropped，继续寻找可返回的候选。已有命中时允许下一页重新计预算。补充超长条件排在普通项之前的查询和星号列表用例。若全部超限，UI 仍应区分预算不足与真实零条。

5. W04 无关来源变动 · 290091cf01f5591e82bf2fa72e32f8cac3ab6ba0
   - K/recall.ts、W/read.ts、T/knowledge-wiki.engine.test.ts、E/wiki-first-build.spec.ts
   - 集合过期时，仅对有成功构建依据、删除代次一致且可独立核对的页面逐页检查构建输入、来源修订、范围、权限、实时内容和证据依赖。页面列表、检索、交付复核及读页共用判定。不能证明独立的页面继续受限，集合仍报告覆盖缺口。补充无关来源等长外改与新增未登记文件的断言。

6. W09 权限链复用 · 11911f735abf15b82ca1f82d3c51302fc2a83fd8
   - K/access.ts、K/document-policy.ts、K/lexical.ts、K/recall.ts、T/knowledge-lexical-reuse.engine.test.ts
   - 宿主授权回调通过当前库的文件对象关联已有词法表，按文档标识与实时字节哈希复用解析出的链接目标，区分目标与显示别名。沿用 4 表及 32 MiB 限额，保留实时读字节、授权、墓碑和引用复核。用例增加 parseFrontmatter、stripCode、parseWikiLinks 调用观察与链接目标变更场景。没有实测耗时结论。

7. W09 索引进度 · 2d70803b4e07d130361fc1f78a05571bd61c3b42
   - K/recall.ts、T/knowledge-lexical-reuse.engine.test.ts、E/local-search.spec.ts
   - describe、context.get 对有可见知识文档的范围使用对应自动检索表进度。read 无独立范围参数，采用所读条目的完整范围对应的自动检索表。search 按本次视图、范围及集合取进度。超容量扫描可返回本次结果，同时标明驻留索引仍落后。普通 Vault 原文查询保留自身进度。用例覆盖冷查、热查、修订、模拟超容量及逐出。

## 阻碍与接续

- 第 2 项仍需 Lead 协调客户端。apps/cli/examples/knowledge-context.mjs 的 forModel 只把 scope 传给 selectPages。packages/contracts/src/knowledge-read.ts 的 search、read 没有传递用途和快照的字段，kernel 也无法从独立调用推断用途。未指定范围、混合授权、范围允许 model 但个别页面不允许时，仍可能按 recall 补入正文。建议先在客户端对非 recall 用途的自动补读明确返回缺口，在任何搜索、读页和取证调用前阻断。若要完整支持这些用途，需给补读链传入 purpose 和 snapshotId，在 kernel 和引擎复核主体、范围、用途、修订及策略和删除代次，证据另核 evidence 授权。保留普通 recall 和桌面 reviewOnly。补测混合授权、无范围、单页用途及撤权，不向真实模型发送内容。
- 第 3 项的客户端 injected 仍只按 ref 去重。需按 ref 与 section 区分完整注入的内容，截断读取不能标为全页已完成。建议在 apps/cli/test/knowledge-context.test.ts 增加同页先甲后乙、低预算截断后再读及混合事实的回调断言。自动片段使用现有引用结构，调用方须原样传递。
- 第 4 项全超限时的徽标留给主树 UI。第 6 项待 Lead 在相同库上对比连续换词和单页改写时的解析次数、哈希、索引增删与耗时。

### 未运行项

Lead 独占验证额度。本次未运行任何单测、E2E、性能测量、类型检查、lint、视觉取证、安装、构建、打包或真实模型验证。以上为代码核对与用例设计，不构成运行通过记录。

### 待 Lead 验证命令

在整合版本按主树资源门槛检查后逐条串行执行，E2E 使用匹配候选的 CLI 和桌面产物，单 worker。

~~~powershell
pnpm exec vitest run plugins/notes/test/knowledge-forget.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-context-client.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-wiki.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-recall.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-authorization.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-lexical-reuse.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-local-search.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-search.test.ts
pnpm exec vitest run apps/cli/test/knowledge-context.test.ts
pnpm exec vitest run packages/kernel/test/knowledge-access.test.ts
pnpm exec vitest run packages/contracts/test/knowledge.test.ts
pnpm exec vitest run packages/vault/test/knowledge-lexical.test.ts
pnpm e2e tests/e2e/knowledge/memory-lifecycle.spec.ts -g '遗忘清理完成时磁盘上的普通记忆草稿已经移除'
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g 'W04 只读 CLI 和 MCP 联查 Wiki 和记忆并核对原句'
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g 'M04 知识库保存记忆并在审核队列拒绝候选'
pnpm e2e tests/e2e/knowledge/wiki-first-build.spec.ts -g 'M09a Wiki 构建可查看准确来源并保留并发编辑草稿'
pnpm e2e tests/e2e/knowledge/local-search.spec.ts -g 'W09 连续查知识时单页更新生效且撤权阻断旧结果'
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-markdown-wiki-memory/evidences/04-recall.md)。
