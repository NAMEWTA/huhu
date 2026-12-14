# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task06.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task06.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report06.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-markdown-wiki-memory\evidences\09-lexical-reuse.md（预定位置，留给 Lead 维护）
- 执行结果 — done（W09 实施和验证用例已交回，性能、正确性及容量验收待 Lead 执行）

## 成果与运行指针

Windows 本机 Core，HC_TERMINAL_ID=t1d8，已核对 topic.md、manifest.tsv 的 active 行与 task06.md。检出 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，分支 alignment/wiki，基准 7bc562802ed1aedbcbbcb3cc3ec1f275afce8cab。按主树 09-lexical-reuse、S1.1、D6 及 design.md 实施。改代码前已确认 D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-markdown-wiki-memory\tasks\04-recall\win-search\exit 存在，同目录 head 与派发基准一致。

用 git -c core.symlinks=false commit --only 逐个列名提交。两次提交共 13 个文件，提交后这些路径无剩余改动。其他人的任务调度、维护和测试文件未纳入提交。未改治理与发布协议、归档、导航、UI、业务报告或 .claude。未再派发、合并、推送或清理，无附件。

### 64fc62c9362de2b38130f4b105a19c93fa8cccc1 复用与生命周期

- packages/vault/src/index/knowledge-lexical.ts 暴露已有 removePath。packages/vault/src/index/search.ts 仅为建虚表失败补关库路径。沿用现有分词、全文 SQL、BM25 权重、放宽匹配和 storageBytes。普通 vault.search 与 stage=index 的行为不变。
- plugins/notes/src/engine/knowledge/lexical.ts 新增每个 Notes 实例独立的有限表集合。plugins/notes/src/engine/knowledge/search.ts 将词法匹配接入既有精确命中、所有者优先、前 200 项局部比较、证据去重和稳定 ID 排序。每次按本次可见成员全量比对，先移除旧路径，再写入新行，支持互换路径。未变化的行保留原词项。摘要和证据从当次核验的记录生成。
- plugins/notes/src/engine/knowledge/recall.ts 按库、主体、调用方、用途、授权指纹、策略与删除代次、完整规范化 scope、集合、视图和匹配版本分表。普通发布由现有订阅跟踪进度，查询时按实际成员、修订、路径、内容摘要和时间核对。查询词、游标和返回预算不参与表键。历史、待审、来源反查、原文及允许过期的检索使用请求内投影，列举不建全文表。重查权限、页字节、来源和时间边界，失效时重选或拒绝旧游标。失败关闭受污染的表，返回部分覆盖与进度。
- plugins/notes/src/engine/knowledge/memory.ts、plugins/notes/src/engine/wiki/read.ts、plugins/notes/src/engine/wiki/store.ts 只在读页和检索路径接入词法字段及时间边界。用实际核验的哈希复用标题、标签、链接与正文偏移。记忆头还需与当次记录的对应字段一致，引用来自新读记录。无有效生成事实的 Wiki 页仍要求人工段落命中。未改发布写路径。
- plugins/notes/src/engine/index.ts 连接现有生命周期、策略事件和发布订阅。撤权与遗忘清表，Notes 停用时退订并关库。重开只从已发布状态按需构建。

### 719e6cc629bb150d38d197d83e1f1d60ee939cf9 差分、失效与性能用例

- packages/vault/test/knowledge-lexical.test.ts 用独立可见表比较改名、删除 250 项干扰资料后的分数、命中和放宽匹配。
- plugins/notes/test/knowledge-search.test.ts 加入可见子集和 300 项干扰、精确路径与别名、繁简、单字、英文、宽词、空命中、换序、删除与重新接纳。检查逐出、空闲、超限、更新故障、取消、关闭和句柄释放。320 页同语料测试交替 6 轮，分别记录首查、热查、单页更新的分位数与范围，断言热查新增表和重复文档分词为 0、改单页只删写一行。
- plugins/notes/test/knowledge-lexical-reuse.engine.test.ts 用真实引擎记录读取字节、哈希输入、字段解析与行更新，覆盖引用热度、修订更正、独立特殊查询、遗忘、同大小外改与保留时间戳、过期、失败重建、发布后尚未查询即关闭、切库、重开、受限主体及返回前撤权。
- tests/e2e/knowledge/local-search.spec.ts 追加 W09 连续查知识时单页更新生效且撤权阻断旧结果。桌面、真实 CLI 和 MCP SDK 交替顺序 6 轮，以其他授权范围逐出原表，分别记录冷查、换词热查和改页后的耗时，最后核对撤权和旧引用。未新增产品管理开关。

## 阻碍与接续

1. Lead 的原始样本 win-search/exit 为 1。同目录 run.log 记录 knowledge-search.test.ts 第 34 行失败。第 201 页单独增加“深水航道”标签后，查“夜間接駁”时 BM25 长度归一使它排在第 205 位。保留全部原断言，新增原始不等长样本排末断言，随后给其他页面等长且不命中的标签，再按原断言核对真正并列时的稳定 ID 和倒序输入。未修改 BM25 参数迁就样本。新样本仍待复跑。
2. 初始驻留上限为每库 4 表合计 32 MiB，空闲 120 秒回收。取现有一次知识扫描的 32 MiB 为总预算，表数按三个当前视图加一个受限范围分配。计量包含 SQLite 逻辑页、派生字段和行开销估算。超大表只服务本次请求并关闭。这些是起始参数，尚无本机实测结论。逻辑字节不能代表进程 RSS 或请求内临时峰值。请以容量样本、句柄数和进程峰值校准。
3. 热查仍执行授权、可见成员扫描、实际字节与来源核对，Wiki 还需复核目录新鲜度。320 页对照测词法阶段，真实引擎用例单列读写及解析工作量，端到端样本规模较小。请 Lead 在同一授权、同一 MD 语料上和基准交替至少 5 轮，另测数百页真实 Engine、CLI/MCP、普通 vault.search 的 p50、p95、各轮范围、错误、截断与峰值内存。排除失败、空跑、旧结果和预算耗尽的样本。未获得实测前不宣称提速。需同 W07 联验发布后未更新索引即中断、重开与归档不重放，另核对 Notes 实际停用回收。

## 未运行的验证

按 task06 的独占要求，本终端未运行任何测试、性能采样、类型检查、lint、构建、安装、打包、截图或其他验证。上述原始失败来自 Lead 的既有日志。以下均为待 Lead 满足资源条件后逐项串行执行的命令，未记为通过。

~~~powershell
pnpm exec vitest run plugins/notes/test/knowledge-search.test.ts --reporter=verbose
pnpm exec vitest run packages/vault/test/knowledge-lexical.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-lexical-reuse.engine.test.ts --reporter=verbose
pnpm exec vitest run plugins/notes/test/knowledge-local-search.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-recall.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-wiki.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-source-passages.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-forget.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-publication.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-maintenance.engine.test.ts
pnpm exec vitest run packages/vault/test/knowledge-benchmark.test.ts --reporter=verbose
pnpm exec vitest run packages/vault/test/search.test.ts
pnpm exec vitest run packages/vault/test/search-large.test.ts
pnpm e2e tests/e2e/knowledge/local-search.spec.ts -g 'W09 连续查知识时单页更新生效且撤权阻断旧结果|离线检索与无向量设置'
pnpm e2e tests/e2e/knowledge/unified-recall.spec.ts -g 'M04 CLI 与真实 MCP SDK|W04 只读 CLI 和 MCP'
pnpm typecheck
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-markdown-wiki-memory/evidences/09-lexical-reuse.md)。
