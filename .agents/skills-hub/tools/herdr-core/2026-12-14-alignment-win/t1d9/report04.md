# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d9（Windows 本机默认 Core，HC_TERMINAL_ID、topic.md、manifest.tsv 当前 active 行与派发单一致）
- task — task04.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d9\task04.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d9\report04.md
- 业务验收报告 — 主树 D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-markdown-wiki-memory\ 下的 review.md 与 evidences\01–05、09 同名票据，由 Lead 负责
- 执行结果 — done（独立只读审查交回，建议暂缓签收此候选）

## 成果与运行指针

代码目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki。alignment/wiki 检出 HEAD 为 071ea643832305f2b89ca905b87751f582b9ae9b。按派发明确的比较端点，用 git -c core.symlinks=false rev-parse、merge-base、diff、show、grep 审查 429675fd3cbb01436078e01055377609d304f8d3...f7aa7883b9cfab15f441a2b727e968b01eb9972b，合并基点等于左端。产品行号均取右端，未把工作区、后续提交或其他分支并入结论。整合所需 UI 契约单看 alignment/ui 的 b3fd5b9e9a2a9c34205699d5372f35deb769946a。

依据主树 AGENTS.md、huhu-development-gpt、dev-review、上述 Change 的 spec S1–4、S7–8、tools、tasks 与 evidences 01–05、09 和 review.md。按主树 zh-modern-web-guidance 用已有缓存执行 search 与 retrieve，仅核对输入、反馈和可见性契约。K 指 plugins/notes/src/engine/knowledge，W 指 plugins/notes/src/engine/wiki，P 指 packages/contracts/src，G 指 packages/kernel/src，E 指 apps/cli/examples/knowledge-context.mjs。所有复现均为静态推导后建议的步骤，没有运行附件。

## 规格轴 · 按影响排序

### 1 高 · W05 遗忘可能把仍在磁盘的普通草稿记为已清理（S7，既有路径）

plugins/notes/src/engine/index.ts:451、467–469、825–851 的 notes.draft.save 在可写库直接写草稿，没有登记到知识发布清单。G/knowledge-access.ts:112、236–241 对草稿按单文件检查。K/forget.ts:291–312 找到属于目标记忆且没有生成区块的草稿后，把文件名加入 removes 和 logical。K/publication.ts:271–281 对清单外路径直接 continue。K/forget.ts:396–402、416–429 的后台只把受影响页和部分来源放进 projections，K/publication.ts:351–382 从 logical 清理历史对象仅处理知识目录前缀，未删除 .huhu/drafts 下的现行文件。未报错则 snapshot 标 cleared。左端 forget.ts:285–301 和发布器已有这一组合。本轮仍影响新目录里的记忆。

复现用临时可写库创建未锁定的普通记忆，手动保存模式留一份含合成标记的草稿，确认草稿独立存在且不在知识清单。按同一 ref 预览并应用遗忘，轮询 cleanup，再检查草稿文件是否仍含标记，重开复核。验收应同时看磁盘与状态，失败须可重试。未证实撤权后还能经产品读出该文件，也未证实备份已带出。

### 2 高 · W04 / W05 自动补读未沿用上下文用途（S3、S4、S7）

P/knowledge-read.ts:194–199 允许指定 purpose。K/recall.ts:851–861、934–947 按该用途生成及复核快照。E:149–151、175–179、197–207 却只向 selectPages 传 scope。E:94–118 重新按普通搜索和读页取数，P/knowledge-read.ts:132–151、G/knowledge-access.ts:104–108 这两步默认 recall。K/memory.ts:206 中有效记忆用途不含 model。前后快照都有效也不能证明补读引用符合另一个用途。

复现给受邀测试主体某范围的 recall，未给 model。将 knowledgeSession 的 context 设为该 scope、purpose=model，查询只在一条有效记忆出现的词。用本地记录回调替代真实模型，比较 snapshot.items 与 supplement.pages。预期用途不符时拒绝补读或返回缺口，当前代码允许按 recall 单独取得正文。此结论限定示例客户端的用途衔接，未声称普通 recall 本身越权或有真实外发。

### 3 高 · W04 自动补读可能重新带入已过滤的过期或争议结论（S3、S4）

W/read.ts:261–285 对 auto 筛选有效且无争议的事实。W/store.ts:358–372 却在同一页保留所有条目，W/read.ts:292–326 按引用读完整修订或完整小节。E:106–132 只检查引用、种类和 historical，省略 section 时把返回正文交给模型。页面当前有效不代表其中每条事实都有效。显式读整页保留分歧本身符合查证需要。

复现同主题同页放一条有效结论与一条已过期或标为争议的短结论，分别用不同标记。仅搜有效词，确认自动命中不带第二条 claimId，再用足够预算调用示例 forModel，检查回调收到的正文。应只补入当前可用结论，保留显式查证入口。另验同一页先取小节甲再取乙，E:108、206 只按 ref 去重，第二个未注入的小节也会被跳过，截断首段亦同。

### 4 中 · W04 审核队列遇到单项超限会中断，后续正常记录不可达（S3，分页分支沿用左端）

P/knowledge-capabilities.ts:90–99、P/kinds/knowledge.ts:20 对 condition 只要求非空，K/memory.ts:335–341 单独限制 statement。K/recall.ts:457、191–204、753–762 将整段条件纳入单条预算。P/knowledge.ts:204 固定 8000 字符。某页首项已超上限时 hits 为空、more 为 false，782 行不发游标。左端 recall.ts:767 已有该停止条件。UI 的 plugins/notes/src/ui/KnowledgeMemory.tsx:187–195、373–380、627–641 在零命中加预算超限时徽标也会显示 0。

复现用三个不同短正文的候选，其中一个附超过 8000 字符的正常自然语言条件。按 K/search.ts:66–69 的稳定 ID 顺序准备至少一个排在超长项之后的正常候选，桌面用 view=memory、query="*"、reviewOnly=true、limit=1 翻页。观察 budgetExceeded、dropped、nextCursor 与徽标。预期整条省略并保留抵达后项的路径，或保存前明确拒绝不可返回的记录。普通第 21 条候选的权限测试不能覆盖这条路径。

### 5 中 · W03 / W04 一个无关来源变化会令整个 Wiki 集合退出自动检索（S3、S7）

W/read.ts:84–89、232–247 先按页取可见集合，再按整份 build 检查新鲜度，非 current 时跳过所有页。W/read.ts:102–114、W/store.ts:246–303 的签名包含集合所有成员实时哈希、未登记文本路径以及全局治理代次。单页授权检查不能隔离这一步。K/recall.ts:706–716 交付前同样按集合复核。

复现同集合以独立来源 A、B 生成互不依赖、无互链的两个主题，确认 A 可搜。暂停观察通知，等长改写 B，重复搜仅 A 有的词。比较 A 的实际文件、依赖哈希、wiki.pages、auto 命中与 coverage。应先拒绝 B 并说明缺口，独立且仍可核实的 A 不应被一并挡住。若整份构建另有不可切分依赖，需以构建记录证明。未发现自动退回 raw。

### 6 中 · W09 热查询仍在权限检查中全量解析正文（S1.1）

K/recall.ts:501–509、522、689–700 逐页调用 allowPath。G/knowledge-access.ts:156–159、178–196 经 K/access.ts:64、95 调 K/document-policy.ts:48–54、74–115。每次顶层检查重新创建 visited，读取字节、算哈希后仍执行 parseFrontmatter、stripCode、parseWikiLinks。K/lexical.ts:24–49 缓存的字段没有覆盖这一步。plugins/notes/test/knowledge-lexical-reuse.engine.test.ts:38–54 计的是 documentFields 与索引 add 等，不能证明整条链没有重复解析。

复现保持数百页、权限和修订不变连续换词，分别统计 documentFields、底层 parseFrontmatter、parseWikiLinks、哈希、索引 add/remove 和端到端耗时。再改一页对照。应保留实时字节与授权复核，复用相同哈希的解析结果。静态不能推断耗时退化幅度。

### 7 中 · W09 同一代次对知识索引进度的报告不一致（S1.1）

K/recall.ts:248–256 在 Vault 就绪且无异常时直接把 indexedSeq 设为 commitSeq。describe 在 625–629 行另取热表进度，K/lexical.ts:102–105 对未建或已到期表返回 0。read 的 846 行和 context 的 914–925 行仍沿用前者。K/lexical.ts:187–204 对超容量表返回本次结果后关闭，下一次 describe 仍可能报告落后。

复现普通 Vault 索引就绪，发布有效记忆后还未执行 auto，在同一主体和范围依次 describe、context.get、按已知 ref 读页，核对 commitSeq、indexedSeq、indexLag。再热查、改一页及逐出后重复。应区分本次扫描完成与驻留表追平，不能用普通索引就绪证明知识表已更新。

## 规范轴与已核对边界

- **W01、W02**　指定差异删除专用向量脚本、探针和打包入口。.github/workflows/preview-platforms.yml:83–87 从预览标签构建，apps/desktop/scripts/before-pack.cjs:4–7 保留 CLI 技能，electron-builder.yml:29–34 去掉向量资源。apps/server/scripts/package.mjs:24–29、45–49 和 deploy/Dockerfile.dockerignore:11–16 不再复制或放行专用目录。旧工具名在产品检索范围仅见否定测试。未执行实际清单计数、离线安装或成品核验。
- **自动查询与审核**　K/recall.ts:483–485、562–578、647、653–657 和 G/mcp.ts:71 没有默认检索原文的回退。K/recall.ts:420–425、404–412、312–326、701–703 会为来源修订和证据核验读取原件，并未把原件作为自动搜索候选。若验收要求连原件字节都不能读取，此实现达不到该更强条件。P/knowledge-read.ts:147–151、K/recall.ts:51、463、514、647、K/capabilities.ts:9、49 限定候选筛选及审核。UI 端 NotesModule.tsx:112–116、KnowledgeMemory.tsx:187–195、317–318、373–379、KnowledgeSearch.tsx:16–22、195–201 已与新路由和 reviewOnly 契约对齐。task02 对 UI 单分支的旧引擎不匹配不沿记为整合缺陷。
- **修订、撤权和复用**　K/publication.ts:78–91、K/documents.ts:227–273、K/memory.ts:94–132、W/store.ts:202–213 读取当前字节、核对哈希及隔离冲突。K/recall.ts:129–161、229–245、719–739 按主体、代次与结果签游标并复核。K/lexical.ts:73、92–123、153–207 限 4 表及 32 MiB 估算量，先移除旧路径、再加新项并关闭未留存索引。K/forget.ts:397–404 及 plugins/notes/src/engine/index.ts:540、557、572 有清表和失败处理。上述机制不能替代在途撤权、跨时点、同大小外改和重启测试。
- 本轮未发现可另行确认的兼容别名、旧向量双轨或新增外部写入路径。规范轴的主要测试证据缺口见第 6 项。主树 evidences 中不同提交的历史运行结果未计入本次验证。

## 阻碍与接续

只读审查结束。未运行任何测试、类型检查、lint、性能或视觉验证、安装、构建、打包、真实模型和发布。未编辑工作树或业务报告。以下仅供 Lead 在指定隔离资源、临时库与统一验证额度下逐条串行执行。特殊复现须补夹具或断言。另按 W02 验收清单检查干净与含旧缓存输入的桌面资源、Server 归档、Node 与容器上下文。

```powershell
pnpm exec vitest run packages/contracts/test/knowledge.test.ts
pnpm exec vitest run apps/desktop/test/engine-supervisor.test.ts
pnpm exec vitest run packages/kernel/test/knowledge-access.test.ts
pnpm exec vitest run packages/vault/test/knowledge-lexical.test.ts
pnpm exec vitest run apps/cli/test/knowledge-context.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-local-search.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-wiki.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-recall.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-context-client.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-authorization.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-forget.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-lexical-reuse.engine.test.ts
pnpm e2e tests/e2e/knowledge/local-search.spec.ts
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts
pnpm e2e tests/e2e/knowledge/governance.spec.ts
pnpm e2e tests/e2e/knowledge/memory-lifecycle.spec.ts
pnpm e2e tests/e2e/knowledge/wiki-first-build.spec.ts
pnpm e2e tests/e2e/workflows/linux-server-package.spec.ts
```

## Lead 验收

Lead 已核实派发与交回，移交[复核记录](../../../../dev/changes/2026-12-12-markdown-wiki-memory/review.md)。
