# 01 纯 Markdown 真相源、可重建 SQLite 缓存与旧包袱清零

[现有 65 项能力与渠道切换](../capabilities.md)明确本票的保留行为、调用方和定向验收范围。

无前置任务。

核对 kinds/task.ts、task-dependencies.ts、task-recovery.ts。删除先检查引用和在途任务，写持久操作记录，按修订清理引用并可中断恢复。手改冲突提示；重建不复活已删除项或重派工作。

拟新增定向入口 `pnpm exec vitest run plugins/tasks/test/task-files.test.ts`。按[本地验收约定](../../2026-12-27-huhu-next-architecture-program/program.md)按需选择，不触发 CI。

规格：[spec.md](../spec.md#场景-1纯-markdown-单一真相源可重建-sqlite-缓存与原子删除) · [design.md](../design.md#存储架构markdown-单一真相源--可重建-sqlite-派生缓存彻底解决md-与-sqlite-兼容问题)
共享上下文：[plan.md](../plan.md) · 严格执行根 `AGENTS.md` 零历史兼容直接替换与总规格 4 层 `.huhu/*` 存储约定。
交付：升级 `TaskFrontmatterSchema` 至 `schema: 4` 并彻底清除 `plugins/tasks` 全部旧历史包袱；落地 `<vault>/.huhu/tasks/items/<taskId>/{task.md, thread/<uuidv7>-<kind>.md, inbox.json}` 纯文本单一真相源（`task-files.ts`）、可随时删除并 100% 确定性重建的派生缓存 `<vault>/.huhu/cache/tasks/index.sqlite`（`index-cache.ts`）、本机瞬时运行库 `<vault>/.huhu/runtime/<machineId>/tasks/runtime.sqlite`（`runtime-store.ts`）、分类树 `folders.json`、预设 `presets.json` 与核心 `task-service.ts`。
边界：写入 `packages/contracts/src/{kinds/task,dto/task,task-*}.ts`、`plugins/tasks/src/{shared,engine}/{types,dag,task-files,index-cache,runtime-store,folders-deps,presets,task-service}.ts`、`plugins/tasks/huhu-plugin.json`，删除所有旧历史文件。
当前代码指针：
- 已有待删/替换：`packages/contracts/src/kinds/task.ts`（`schema: 3`）、`packages/contracts/src/kinds/index.ts`（废弃 `KINDS["task-run"]`）、`plugins/tasks/src/engine/{dispatch*.ts,native-replies.ts,receipt-inbox.ts,task-deletion*.ts,task-recovery.ts,journal-index.ts,github-sources.ts,result-delivery.ts}`（观察于 `8a90cb28b`，2026-12-27）
- 拟新增：`plugins/tasks/src/engine/{task-files,index-cache,runtime-store,folders-deps,presets,task-service}.ts`、`plugins/tasks/src/shared/{types,dag,snooze,undo-stack}.ts`

## 实施要点
- **零兼容删旧**：彻底删除旧 10 个 `dispatch*.ts`、`native-replies.ts`、`receipt-inbox.ts`（含 `HUHU_E2E_TASK_RECEIPT_ACK_GATE`）、`task-deletion.ts`/`task-deletion-steps.ts`/`task-recovery.ts`、`journal-index.ts`、`folder-tree.json` 读写器、`github-sources.ts`、`result-delivery.ts`、死代码 `tasks.attention`/`taskActivity`/`taskRunAttention` 与废弃 `KINDS["task-run"]`。
- **升级 Schema v4 与三文件物理分离真相源（`task-files.ts`）**：
  - 任务目录固定 `<vault>/.huhu/tasks/items/<taskId>/`（改标题绝不重命名路径；删除任务即原子删除该目录并精准更新下游前置引用，彻底告别千行删除状态机）；
  - `task.md`：`schema: 4` YAML frontmatter（6 态 `triage|todo|in_progress|in_review|done|cancelled`、`priority`、`assignee`、`autoStart`、`scheduledDate`、`dueDate`、`availableAt`、`folderId`、`tags`、`prerequisiteIds`、`origin`、`dedupeKey`）+ 纯 Markdown 规格正文（绝不含 `<comments>` XML）；
  - `thread/<uuidv7>-<kind>.md`：每条评论、Agent 提问、人类回答、交付结果、外来动态、插件动作回执各为独立不可变纯追加 Markdown 文件（YAML frontmatter 含 `id/kind/actor/parentId/createdAt/actions/meta` + Markdown 正文），天然支持多端 Git 无冲突合并与外部 AI CLI 直接读取；
  - `inbox.json`：轻量收件关注态（`readAt/settledAt/archivedAt/snoozedUntil/returnedAt`），点已读/延后绝不脏污 `task.md`；
  - 同级 `<vault>/.huhu/tasks/folders.json` 与 `presets.json` 承载分类目录树与常用多机预设。
- **纯派生可重建 SQLite 缓存（`index-cache.ts`）**：
  - 位置固定 `<vault>/.huhu/cache/tasks/index.sqlite`（Node 24 `node:sqlite STRICT`，不进 Git）；
  - 落齐投影表 `tasks_index`、`task_edges`、`task_events_index`、`task_inbox_index` 与 `tasks_fts`（FTS5）及局部唯一 `dedupe_key`/查询期 Snooze 表达式索引；
  - 每次 `task-files.ts` 写入后同步增量投影；启动及收到文件变更时按 `(path, mtime/hash)` 增量扫描 `.huhu/tasks/`；**检测到 `index.sqlite` 缺失或损坏时自动从 `.huhu/tasks/` 全量确定性无损重建**。
- **单机瞬时运行库（`runtime-store.ts`）**：
  - 位置固定 `<vault>/.huhu/runtime/<machineId>/tasks/runtime.sqlite`（不进 Git），仅记录本机在途 `task_runs`（6 态、`bound_status`、`dispatchId` 幂等指纹、中间 `progress` 与心跳）并强制 `idx_task_runs_one_queued` 局部唯一索引。
- **`task-service.ts`**：实现核心 CRUD、6 态流转（铁律：禁止非人类主体直接置 `done`）、浮点 `sort_order` 与相对邻居 `{ beforeId, afterId }` 排序、DAG 环检测与 `effectiveDue` 反向推导，以及零孤儿删除。

## 验收
- [ ] 全仓 grep 旧 `receipt-inbox`、`native-replies`、`task-deletion-steps`、`github-sources`、`result-delivery`、`HUHU_E2E_TASK_RECEIPT_ACK_GATE`、`KINDS["task-run"]`、`tasks.attention` 结果全部为 0。
- [ ] 新建/编辑任务与追加消息均写入 `.huhu/tasks/items/<taskId>/{task.md, thread/<uuidv7>-<kind>.md, inbox.json}`；改标题路径不变、不含 `<comments>` XML；并发编辑 `task.md`、追加 `thread/*.md` 与修改 `inbox.json` 零覆盖冲突。
- [ ] **删库无损重建验证**：手动删除 `.huhu/cache/tasks/index.sqlite` 后重新初始化 `index-cache.ts`，全部任务、时间线消息、依赖 `effectiveDue`、收件与 Snooze 状态、FTS5 搜索结果与删库前 100% 一致；外部直接往 `thread/` 放进新 `.md`（模拟 Git Pull）后增量同步准确入库。
- [ ] 循环依赖与自依赖被原子拒绝；下游 `dueDate` 变化反向更新前置 `effectiveDue`；删除被依赖任务原子删除目录并清理下游引用与索引，零孤儿残留。

## 验证入口
- 拟新增与运行单测：`pnpm exec vitest run plugins/tasks/test/task-files.test.ts`、`plugins/tasks/test/index-cache-rebuild.test.ts`、`plugins/tasks/test/folders-deps.test.ts`。
