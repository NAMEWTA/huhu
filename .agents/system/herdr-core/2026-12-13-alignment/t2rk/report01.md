# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rk
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rk/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rk/report01.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-markdown-wiki-memory/evidences/01-local-search.md
- 执行结果 — done

## 成果与运行指针

W01 交付在 `/home/wta/projects/huhu/.agents/dev/worktree/alignment-wiki` 的 `alignment/wiki` 工作区。基线及交回时 HEAD 为 `429675fd3cbb01436078e01055377609d304f8d3`。未暂存、提交、推送或更换检出。共享工作区另有 W02、W03 的变更。以下路径均相对工作区。短观察从本终端交回，无运行附件。

- `packages/vault/src/index/knowledge-lexical.ts` 保留中文词典、单字、FTS5、放宽匹配和按根去重。精确与全文两路用修订引用排名。删除 `index/knowledge-vector.ts` 及包入口导出。
- `plugins/notes/src/engine/index.ts`、`knowledge/{recall,search,jobs,forget,capabilities}.ts`、`wiki/read.ts` 去掉嵌入准入、模型查询、向量排名、代次、重建和服务注册。删除 `knowledge/search-index.ts`。权限筛选在建表前，临时表在 finally 关闭。返回原文页前用 Vault 已计算的 SHA-256 复核该页引用，失效时无游标重读一次，有游标拒绝。扫描不完整时标明缺口。index 阶段只执行 Vault 文本重建，保留取消。遗忘清理仍保留 index，清空引用快照并按受影响路径刷新通用索引，包括共享核心目录文件。
- `packages/contracts/src/knowledge-{capabilities,read}.ts`、`plugins/notes/huhu-plugin.json`、Notes 注册和绑定移除 `knowledge.index.status`、`knowledge.index.rebuild`。按工具名静态核对 46 项注册，22 项可开放，24 项限桌面，默认开放 0 项。清单与基线一样未列仅在代码注册的 `wiki.activity`。describe 去掉模型状态，返回已记账预算。检索索引仅含 commitSeq、indexedSeq、indexing、partial、relaxed。
- `packages/kernel/src/{index,model-transport}.ts` 只构造 chat/completions，删除操作选择参数，同改 `plugins/mail/src/engine/ai-transport.ts`。Notes 的 `knowledge/{model,model-settings}.ts` 保留生成、凭据、预算和取消，严格拒绝旧设置。界面 `plugins/notes/src/ui/Knowledge{Jobs,Search,Lifecycle,Agent}.tsx` 移除专用字段、徽标和说明。没有独立的向量样式。保留输入标签、提交按钮及状态区域，未改 P7、宿主接口或产品权限。
- 替换 `packages/vault/test/knowledge-hybrid-search.test.ts`、`plugins/notes/test/knowledge-hybrid.engine.test.ts` 和 `tests/e2e/knowledge/hybrid-search.spec.ts`，删除 `plugins/notes/test/knowledge-search-index.test.ts` 及专用模拟服务。请将新增的 `packages/vault/test/knowledge-lexical.test.ts`、`plugins/notes/test/knowledge-local-search.engine.test.ts`、`tests/e2e/knowledge/local-search.spec.ts` 三个未跟踪文件随删除一起纳入。更新 `.agents/dev/changes/2026-12-08-whole-system-performance/validation.md` 的旅程链接。保留原 BM25 对照及冻结语料。
- W02 同批验包应排除 knowledge-vector 目录、sqlite-vec、vec0.so / vec0.dylib / vec0.dll、HUHU_KNOWLEDGE_VECTOR_RESOURCES 注入及专用下载与探针，保留 SQLite FTS5、knowledge-zh.json、生成传输和通用 Vault 工具。分发及生成声明由 W02 / Lead 处理，见共享根 `t2rm/report01.md`。本票已交出 `wiki/read.ts`，W03 可接手。集合、路由、契约版本切换归 W04，长期表复用与生命周期归 W09。

### 样本与静态自检

以下为测试中固定的预期响应摘录，尚未取得实跑数据。完整输入、断言和临时 Vault 创建方法见 `plugins/notes/test/knowledge-local-search.engine.test.ts` 和 `packages/vault/test/knowledge-lexical.test.ts`。

| 场景 | 预期 |
| --- | --- |
| raw，scope-first | “服务”“服務”“港”“backoff delay”命中 allowed.md，lanes 为 ["fts"]。路径 allowed.md 同时命中 ["exact","fts"]。ref 解码为 source 且修订与 hit 一致。三种模型状态比较相同引用、片段和排名，fetch 计数应为 0。 |
| web:fixture 只获 recall | 网关未选中范围时 hits 为空。选中后 limit=1，只有 allowed.md 进入排名，dropped=0。敏感文本和 other.md 均不入表。排名后撤权使在途响应及旧引用返回 NOT_FOUND，再查 hits 为空。 |
| 同根及缺口 | 受限语料 long-fork 的两条全文命中合为一个 session01 根。原文与引用该原文的记忆共享根。未构建 Wiki 时显式 wiki 的 hits 为空，freshness.state 为 missing，coverage.reason 为 no_manifest，仍可用 vault.search 和 raw 查原笔记。 |
| 变化与清理 | 排名时把“星港”同长度改成“新址”，旧词不再命中，旧修订不可读。清空通用索引后 raw 可用，重建后正文恢复。取消用受控 Promise 暂停第二次重建并核对 cancel 调用及回执。遗忘后检查通用索引中不再有该记忆路径及 index 清理结果。 |

已用 `hc server status`、`hc get t2rk`、`hostname` 和环境变量核对 wta-ubuntu 默认 Core 0.1.22、ID bf341a064d4a7cf3ad684180ce76bddb、终端 t2rk 及清单 active。使用 `git rev-parse HEAD`、`git status --short --branch`、`rg`、`sed` 及 `git diff -- <本票路径>` 阅读调用者、断言和差异。对照本地 QMD 的哈希路径，沿用 Huhu 现有全文和字节核对实现。按 Modern Web Guidance 在 /tmp 执行 search 和 retrieve，检查表单标签与搜索反馈。

### 未运行的验证

按派发单由 Lead 独占验证名额。未运行单测、E2E、类型检查、lint、构建、打包、安装、服务器或视觉取证。零模型请求、取消、权限、响应及跨端行为均待实跑。建议 Lead 按资源门槛逐项串行运行以下命令。

```sh
pnpm exec vitest run packages/vault/test/knowledge-lexical.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-local-search.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-model.test.ts
pnpm exec vitest run plugins/notes/test/domain-exposure.engine.test.ts
pnpm exec vitest run plugins/notes/test/crossfade-views.test.tsx
pnpm exec vitest run plugins/notes/test/knowledge-recall.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-forget.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-jobs.engine.test.ts
pnpm exec vitest run packages/vault/test/vault-index.test.ts -t '取消重建|首次建立索引不可取消'
pnpm exec vitest run packages/vault/test/knowledge-benchmark.test.ts
pnpm exec vitest run plugins/mail/test/ai-settings-engine.test.ts
pnpm e2e tests/e2e/knowledge/local-search.spec.ts -g '离线检索与无向量设置'
```

## 阻碍与接续

无实施阻碍。Lead 按上述指针验收，保留并整合共享检出的并行变更。业务验收由 Lead 另写。

## Lead 验收

Lead 已复核源码范围、契约调用和测试入口，派发 done。[W01](../../../../dev/changes/2026-12-12-markdown-wiki-memory/evidences/01-local-search.md) 仍待实测，读页交 W03。
