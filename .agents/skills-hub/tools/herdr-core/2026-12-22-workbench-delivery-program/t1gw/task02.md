# Task A12 Round 2 — 逐项修复独立审查 `t1gy/report01.md` 全部 Blocker / Major / Minor

- **审查报告**：请完整阅读 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gy\report01.md`
- **工作树与分支**：`D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支 `feat/a12-restricted-search-and-read-models`（在 `c2bd9a9a12ee67a418af39b042877930c98d8ee6` 上追加干净修复提交）
- **回执输出**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gw\report02.md`

## 必须逐项彻底解决的 9 项问题（3 Blocker + 5 Major + 1 Minor）

1. **B1（Blocker · F07 事务中途 `beforeFinalize` 读到写前旧快照）**：
   - 在 `packages/vault/src/semantic/repository.ts` + `packages/vault/src/operations.ts`（如需挂钩操作事务阶段）+ `apps/engine/src/boot-vault.ts`（如需）：为事务中的 `list`/`read`/`problemList` 或 `operations.run` 的写入前、发布后 `beforeFinalize`、回滚与完成全生命周期提供精准失效 / 强制核盘机制（且事务中途读到的临时状态绝不能成为回滚后的干净缓存！）。
   - 用真实 Engine/监听模式复验 `plugins/tasks/test/persistence-http.test.ts`（特别是 `tasks.batch.reorder` / `tasks.batch.move` 首次成功、顺序回读与旧版本冲突），并补充跨分类移动、未写邻项外改与回滚回读单测。
2. **B2（Blocker · K09 遗忘删除随重建取消回滚 & 持久化失败仍报清理完成）**：
   - 使必须清除的墓碑/遗忘路径独立于可取消的重建事务：要么先终止并回滚重建再在独立事务删除并核对，要么在提交与回滚两条出口均重放待清清单并确认磁盘已删。
   - 持久化删除/打开/提交失败时，向调用方（`refreshPaths` / `invalidateVisibility` / `clearIndex`）显式暴露持久化未清理失败状态，不再在磁盘残留时静默上报清理完成；重开时按墓碑补偿清理。
   - 补交错测试：重建中撤回后取消（独立 SQLite 连接回读确认 0 残留）、清理时锁忙/磁盘满上报待重试、原记录重试后清除及重启验证。
3. **B3（Blocker · K01/F05 非命中行在途失权仍交付旧 BM25 分数）**：
   - 在排序结果页内部附带实际参与评分的完整有序可见集合/代次证明（或重新复核函数/代次），`dispatcher.ts` / `knowledge-access.ts` 返回交付前对**参与评分的完整可见集合**（不仅是 `hits`！）按当前主体、用途、动态回调（`current()`、`externalRestricted()`、`permits()`、`allowUnregistered`）与文件身份复核；任一参与评分的文档（含非命中、截断外和命中行）可见性变化时拒绝整页或按新集合重新评分！
   - 补 4 种不改静态 `revision`/`policyEpoch` 的动态变化测试（`current()`、`externalRestricted()`、`permits()`、`allowUnregistered`），覆盖非命中行、截断外行与命中行。
4. **M1（Major · F07 系统删除成功后被旧缓存误判 `uncertain`）**：
   - 在 `apps/engine/src/boot-vault.ts` 同步订阅 `vault.files.receipts.onRemoval`（并在 `defer` 中注销）立即失效 `SemanticRepository` 受影响路径；确保删除回执核对读取最新同 ID 文件与诊断。
   - 用监听模式复验 `plugins/tasks/test/service.test.ts` 对应删除场景（成功、永久删除确认、同 ID 在别处复现、真实回执丢失）。
5. **M2（Major · K10 `plan-scheduler` 合并读取单条坏 `frozen_input` 导致整批停摆）**：
   - 保持合并只读事务读取原始行，但把 `journalEntry` 解码与校验移到逐项处理边界：坏行按原 `occurrenceId` 诊断隔离、不重发不确定动作、不吞噬同批好计划！连接级错误仍整批失败。
   - 补坏行位于首/中/尾及仅 1 空位测试，证明好行正常推进且只执行一次、坏行可诊断、后续批次不饥饿。
6. **M3（Major · K01 撤回再恢复改变同分 BM25 顺序）**：
   - 保持同一文件快照的稳定语料顺序（策略撤回只影响成员资格，不因删后重插把 `a.md` 排到 `b.md` 后面；绝不为保序保留已遗忘正文，可在恢复时按稳定路径顺序维护/重建并原子切换）。
   - 补撤回首行 `a.md` 后恢复的测试（覆盖不同 `limit`、部分可见与全可见，与现建纯可见库完整数组 `toStrictEqual`）。
7. **M4（Major · 补强五类存储 × 七种故障矩阵证据）**：
   - 按 `t1gy/report01.md` M4 清单补齐：
     - 账本矩阵增加含附件、贷款、重复意图与切日场景，写成功后投影失败仍可按原 JSON 核对附件/借贷/转账；
     - 回执矩阵在只读分支接入真实 Dispatcher + ledger，补受理后掉线、同库重开查询、跨实例隔离及只读不触发外部重写断言；
     - 邮件矩阵补原 `operationId` 恢复调用与实际发送次数断言（验证绝不重复发送）及远端已删/超预算/重抓离线/水位去重断言（或显式映射同提交已有实跑通过用例）；
     - 计划与全文矩阵纳入 B1/B2/M1/M2 的交错用例。
8. **N1（Major · K12 展示缓存参与 `gateway.policy.update` 写前 `catalogRevision` 核对）**：
   - 将展示层 `describeSchema` 缓存与写前授权目录指纹彻底隔离：`gateway.policy.update` / `setMany` 等写前核对使用实时 `toJsonSchema`（或绕过展示缓存的 fresh 导出），绝不依赖展示缓存做写前版本证明。
   - 补单测：同一 Zod schema 对象通过 `globalRegistry.add` 变更元数据后，持旧 `catalogRevision` 提交被拒绝、正常写入回读成功。
9. **N2（Minor · `display-cache.test.ts` 测试顺序）**：
   - 调整 `packages/kernel/test/display-cache.test.ts` 使外改后先直接调 `list()` 验证展示缓存失效与读次数递增，再测独立 `selection()`。

## 约束与范围
- 仅在 `wt-slot-1`（`feat/a12-restricted-search-and-read-models`）修改 A12 授权及本次修复必需文件（允许涉及 `packages/vault/src/operations.ts`、`packages/kernel/src/capabilities/vault.ts` 用于 B1/B2/B3 最小精确接入，仍严禁触碰 A13 独占文件）。
- 逐文件运行所有新增及受影响定向单测（含 `plugins/tasks/test/persistence-http.test.ts` 与 `plugins/tasks/test/service.test.ts` 相关用例），`pnpm exec oxfmt <改动文件>` 保持 120 列格式，`git commit` 形成新提交并写清 `t1gw/report02.md`。
- 严禁运行全量套件、`pnpm build`、`pnpm typecheck`、`pnpm knip` 或 Playwright E2E，禁止派发子代理。
