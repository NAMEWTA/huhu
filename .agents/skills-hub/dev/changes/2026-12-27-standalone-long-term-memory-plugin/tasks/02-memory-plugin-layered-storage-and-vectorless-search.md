# 02 新建 `plugins/memory` 分层存储与双层混合检索

直接依赖为 [C3.01](../../2026-12-27-standalone-long-term-memory-plugin/tasks/01-remove-legacy-knowledge-wiki-memory-from-notes-and-core.md)。

memory.db、USER.md、MEMORY.md、people、daily 与 wiki 逐一标明所有者。事实库不是缓存。无向量时词检索可用，禁用 HomeCLI 仍可手工新增，越权内容不入候选。

拟新增定向入口 `pnpm exec vitest run plugins/memory/test/search-engine.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-3外置-cli-双层检索无向量优雅降级与项目隔离) · [design.md](../design.md#形态)
共享上下文：[plan.md](../plan.md) · 参考源码 `D:\Document\code\alma` (`df7b74cbd`) `server-go/internal/memories/{embed_cache,words,project,search,retrieve,g404_rewriterest}.go`、`electron/{memory-chronology,dailyNotes}.ts`
交付：创建独立内置插件 `plugins/memory`（`@huhu/plugin-memory`），落齐 `.huhu/memory/` 人类可读层、`memory.db`（Node 24 `node:sqlite STRICT`）、扁平 `Float32Array` 精确余弦内存缓存、Alma 式三档 Embedding（独立 `worker_threads` 本地 `q8` Worker + 可选远程 `/embeddings` + `words-rank` 无向量降级）、四维隔离与项目加权、原文无损 `grep` 与 Prompt-Cache 友好 `context`。
边界：独占写入 `plugins/memory/src/{shared,engine}/{types,chronology,memory-db,file-layers,embed-cache,words-rank,search-engine}.ts`、`plugins/memory/{package.json,huhu-plugin.json}`、`packages/contracts/src/builtin-plugin-meta.ts`、`apps/engine/src/builtin-engine-registry.ts`。
当前代码指针：
- 已有：`packages/contracts/src/builtin-plugin-meta.ts`、`apps/engine/src/builtin-engine-registry.ts`、`plugins/automations/src/engine/plan-database.ts`（`node:sqlite` `DatabaseSync` 参考范式）（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`plugins/memory/*`

## 实施要点
- `memory-db.ts`：使用 `node:sqlite` `DatabaseSync` 建齐 7 张 `STRICT` 表 + `memories_fts`；明确分离 UI 分页查询 `listMemories(limit, cursor)`（严格按 `created_at_ms DESC, id DESC`，防 `updated_at` 霸榜）与全量导出接口 `exportAllMemories()`（无默认 100 条上限，防 PM-505）。
- `file-layers.ts`：管理 `.huhu/memory/{USER.md,MEMORY.md,daily/YYYY-MM-DD.md,people/<name>.md,wiki/<slug>.md}`；`daily` 注入时按换行边界尾部截断（今天 12,000 字、昨天 6,000 字）并带省略提示；解析 `people/*.md` YAML frontmatter 提取跨平台 `linkedUserIDs`。
- `embed-cache.ts` + `local-embed-worker.ts`：
  - SQLite BLOB 存向量 + 进程内扁平 `Float32Array` 精确余弦扫描 + 三重水位线校验（`writeGen` + `PRAGMA data_version` + `COUNT/MAX(rowid)`）；
  - 参考 Alma `local-embedding-service.ts` / `embedding.worker.ts` 实现独立 `worker_threads` 本地 `q8` 模型推理（`worker.unref()`、LRU=2、3 分钟空闲卸载释放堆内存、可用内存 `< 1200 MB` 低内存熔断、主线程代理与自定义 CA 透传）；
  - 同时支持可选远程 `/embeddings`（OpenAI 兼容 / Gemini `:embedContent` / Ollama，显式探测网关模型列表绝不盲猜默认名，防 PM-526）；首次写入或模型切换按真实首条向量 `.length` 动态重建维度（防 PM-024），后台 `fillVectors` 每次最多补填 200 条/限时 30s/连败 2 次退避 10m。
- `words-rank.ts` + `search-engine.ts`：完整移植 Alma `words.go`（CJK bigram 权重 1.0 + 含停用字 0.5 + 单字 0.3 + 拉丁去尾 s + IDF + 过滤 `user`/`用户`）；混合检索支持项目作用域 4 倍初召与 `+0.05 / -0.15` 加权标注、Query Rewrite `1.5s` 硬预算与 3 次超时 30 分钟熔断、命中结果统一附带时间锚点警告与“仅切片非全量”声明；`grep` 无损扫描归档会话、每日笔记与 Wiki 原文。

## 验收
- [ ] 未配置任何 Embedding 端点时，写入 150 条中英混合记忆全部成功落库；`search` 经 `words-rank` + FTS5 准确命中；`list` 严格按 `created_at DESC` 排；`exportAllMemories` 返回精确 150 条（PM-505 回归）。
- [ ] 本地 Embedding Worker 单测验证：`dtype: "q8"` 隔离在子线程不阻塞主线程、3 分钟空闲触发卸载、可用内存 `< 1200 MB` 时拒绝加载并优雅退回 `words-rank`；远程聚合网关不盲猜厂商默认名（PM-526 回归）。
- [ ] 配置模拟 Embedding 后，维度从 384 切到 1536 自动重建向量表零报错（PM-024 回归）；`embed_cache` 在外部事务写入后经 `PRAGMA data_version` 自动刷新。
- [ ] 项目加权单测验证同项目记忆获得 `+0.05` 与 `(this project)` 标签，兄弟项目记忆降权 `-0.15` 并附 `(from another project: ...)` 警告；跨平台 `people/*.md` 链接 ID 正确合并命名空间。
- [ ] `context` 对超过 20,000 字的今日笔记精确按行边界保留最新 12,000 字尾部；Query Rewrite 连续 3 次超时后自动熔断 30 分钟直接用原话检索。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run plugins/memory/test/memory-db.test.ts`、`plugins/memory/test/search-engine.test.ts`、`plugins/memory/test/file-layers.test.ts`。
