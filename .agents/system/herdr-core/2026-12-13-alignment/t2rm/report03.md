# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment
- terminal_address — t2rm
- task — task03.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rm/task03.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-13-alignment/t2rm/report03.md
- 业务验收报告 — /home/wta/projects/huhu/.agents/dev/changes/2026-12-12-markdown-wiki-memory/evidences/01-local-search.md
- 执行结果 — done

## 成果与运行指针

工作目录 `/home/wta/projects/huhu/.agents/dev/worktree/alignment-wiki`，分支 `alignment/wiki`。开工时 HEAD 为 `eb7a359f08c0fd4327e808a854707d04fe60a0c9`，已含 W01、W02，W03 由 Lead 暂存。交回时 HEAD 为其子提交 `cd83dd2759913247ff5a4d18e9f8cba2505a0b82`，已含 W03。本轮仅交以下七个文件的未暂存差异。未操作暂存区、分支、提交或推送，未改 P7、权限、派发清单和业务验收报告。观察通过本终端和回执交回，无运行附件。

按 `hostname`、`HC_TERMINAL_ID`、`hc server status`、`hc get t2rm`、topic 和 manifest 核对 wta-ubuntu 默认 Core 0.1.22，ID `bf341a064d4a7cf3ad684180ce76bddb`，派发为 t2rm / task03.md / active。用 `git rev-parse HEAD`、`git log -1`、`git status --short`、`rg`、`sed` 和分路径 `git diff` 阅读 W01 原票、规格、整体计划、t2s9/report02.md、调用链、原断言和本轮差异。

### W01 四项修复

1. `packages/vault/src/index/vault-index.ts` 在更新前驱逐旧全文、标签和反链。主动刷新核对目录、文件身份、大小、修改与状态变更时间，识别短读和读取时文件被替换，返回本批无法确认的路径集合。保留已确认删除、大小写改名、超限文件只索引名称和重建期间补刷。按当前索引分别记录清空与失败路径，取消时保留原状态。`plugins/notes/src/engine/knowledge/forget.ts` 遇到刷新失败将 index 标为 failed，沿用 memory.cleanup.retry 重新核对。
2. `plugins/notes/src/engine/knowledge/recall.ts` 在分页计数之前复核参与评分的所有 raw 文档的当前访问权和内容哈希，包括页外、未命中和同根文档。变化时首次查询最多重选一次，游标绑定所选修订，过期拒绝续页。复核耗尽时限时返回空页和 check_budget 缺口。复核会增加原文读取量，尚未测量耗时。
3. 同文件将全文清空和未补齐的读取失败计入 index.partial。显式 raw 仍从原文检索。`plugins/notes/src/ui/KnowledgeAgent.tsx` 只改现有状态文本，显示正在重建、覆盖不完整或未在重建。在 /tmp 用 Modern Web Guidance 执行 `pnpx modern-web-guidance@latest search "announce status updates" --skill-version 2026_12_03-43a3eefc` 和 `pnpx modern-web-guidance@latest retrieve "accessibility"`，沿用可见的 role=status。
4. describe 对 Vault 和 Wiki 集合统一按整个集合的 JSON 计费，沿用既有 UTF-8 字节、字符和会话预算逻辑。

### 回归用例

- `packages/vault/test/vault-index.test.ts` 覆盖打开、文件状态与目录读取故障，提前 EOF、等长文件替换、旧投影移除、按路径恢复、清空后取消和部分重建。
- `plugins/notes/test/knowledge-forget.engine.test.ts` 在共享 MEMORY.md 进入全文后，仅对该文件的清理刷新注入一次 EIO，断言旧 ID 不再命中、清理项失败、重试成功且独立批注恢复可搜。保留 W03 的技能、历史与备份断言。
- `plugins/notes/test/knowledge-local-search.engine.test.ts` 隔离 a.md 和 b.md，首轮评分期间等长改写页外 b.md，对比新查询的排序、丢弃数与游标并拒绝旧游标。补充清空、恢复、取消后的 describe 诊断，以及 5 字节、多字节范围差 1 字节与恰好容纳的预算断言。

### 未运行及 Lead 复验

按派发约定，Lead 独占验证名额。本轮只读差异自检，未运行单测、E2E、类型检查、lint、构建、打包、安装、服务器、截图或 CI。故障注入和运行行为待实测。E2E 沿用 W01 已交付的指定用例，未改范围外的 spec。建议按资源限制逐项串行执行。

~~~sh
pnpm exec vitest run packages/vault/test/vault-index.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-forget.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-local-search.engine.test.ts
pnpm exec vitest run plugins/notes/test/knowledge-recall.engine.test.ts
pnpm exec vitest run packages/vault/test/knowledge-lexical.test.ts
pnpm exec vitest run plugins/notes/test/crossfade-views.test.tsx
pnpm e2e tests/e2e/knowledge/local-search.spec.ts -g '离线检索与无向量设置' --workers=1 --retries=0
~~~

## 阻碍与接续

无实施阻碍。待 Lead 整合并验证上述差异，业务验收由 Lead 记录。

## Lead 验收


已回读清空、驱逐、失效与分页复核，暂存七份修订。待 Lead 故障注入和性能回归，见 [W01](../../../../dev/changes/2026-12-12-markdown-wiki-memory/evidences/01-local-search.md)。
