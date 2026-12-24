# t1gw · A12 第三轮修复

本机 Windows，复用 `gpt-6.3-astra` Standard xhigh，唯一写入者。先核对本目录 `../topic.md`、`../manifest.tsv`、自身身份及 `git status --short --branch`。工作树 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-1`，`feat/a12-restricted-search-and-read-models`，从 `da184713ca6325f52ef6516c17bd8b3bb3e24ecc` 追加提交。原票 `.agents/skills-hub/dev/changes/2026-12-22-product-perfection-overhaul/tasks/12-restricted-search-bm25-and-read-models.md`。沿用 task01、02 的产品约束与两轮证据。完整阅读 `../t1gy/report02.md` 与 `../t1h0/report01.md`（末段不要漏读）。已完成只读升级，按真实实现核对方案，优先最小可证的统一机制，不照抄伪码。

1. 先以实际监听、写前 hook、双副本和原删除记录复现 B1/M1。核盘边界涵盖 no-op、单写重试、带前置新建、预留 ID、晚到冲突、清边事务与原键恢复，保留回滚、正常热读和版本语义。
2. B2 与手动清除新回归：未核实/待清、恢复和内存投影分离。持锁、空集、不同集合、读失败、确认失败、取消、重开、原 cleanupId 重试均用独立 SQL 读回。手动清除确认前不切内存、不改管理版本，持久故障抛可重试脱敏业务错误，只有重建忙返回 false。
3. B3 全体评分输入绑定入库源；评分前与交付再核对，含非命中和 limit 外。动态授权与弱身份不靠 stat，旧字节绝不借新授权进入 MATCH；拒绝不泄密，正常刷新后与纯库等价，静态热路径不做不必要全文 I/O。覆盖顾问各节反例，明确实跑与未跑。不得削弱断言。

仅改 `packages/vault/src/{index,semantic}/**`、`packages/kernel/src/{knowledge-access,capabilities/vault}.ts`、`plugins/tasks/src/engine/{task-dependencies,service,task-deletion}.ts`、`plugins/notes/src/engine/knowledge/{access,document-policy}.ts` 及所需直接定向测试（vault、kernel 检索/授权、tasks、notes 引擎、apps/engine/test/storage-recovery-matrix.test.ts）。不改 A13、workbench、WS、E2E、perf 探针、原票或证据文档，需扩围先交回。根 AGENTS 及 dev-build/dev-tdd，零兼容，不外发，不派发，不切分支、不合并、不推送。已核实预留现有会话和工作树各一，另有 A13；Lead 复测 RAM 34 GiB，C/D 可用 42/247 GiB，NTFS 无 inode。每次单测复查资源，按 topic 重定向 TEMP/TMP，必须通过同一 `with-verify-slot.mjs` 串行 `pnpm exec vitest run <单文件>`，范围见顾问各节。禁止全套、全仓检查、性能、构建、E2E 或截图。受影响文件 oxfmt，核对暂存和 diff --check 后提交。

在主检出同目录 `D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program/t1gw/report03.md` 原子发布回执，列首败、依据、文件、提交、复验命令和通过/失败/跳过/未运行、剩余风险；日志放主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A12-r3/`，回告绝对路径。遇阻保全现场，勿自派。
