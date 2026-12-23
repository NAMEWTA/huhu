# 派发任务（A10 B1 按顾问定案一次彻底闭环）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task18.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report18.md`
- 顾问定案（权威执行依据） — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gt\report01.md`（请逐字完整阅读并严格落地）
- 前次复核报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report07.md`
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a10-engine-vault-hardening`，当前 HEAD `ea841396682e87f2cbcfab6b7383afa1c51430af`）

## Lead 授权与严格写入范围

严格按 `t1gt/report01.md`「最小授权与删除项」，仅允许修改以下 5 个文件：
1. `packages/vault/src/vault.ts`
2. `packages/vault/src/write.ts`
3. `packages/vault/src/operations.ts`
4. `packages/vault/test/vault.test.ts`
5. `packages/vault/test/operations.test.ts`

严禁修改 `receipts.ts`、`commit-queue.ts`、`plugins/mail/**`、`apps/engine/**`、依赖清单、锁文件或任何 Change 文档。

## 必须完整落地的核心架构与删除项（逐条对照 `t1gt/report01.md`）

1. **统一预约作用域与不可逆首次失效契约（`vault.ts` + `write.ts`）**：
   - 在 `VaultFiles` 定义受类型约束的内部预约作用域 `withOperation(opId, logPath, paths, work)`（含 `forward()`、`compensate()` 及受限事务写入上下文；把正式日志绝对路径也纳入底层预约与同步检查）；基类提供 `protected get draining()` 与 `protected verifyHeld()`，由 `WriterFiles` 显式覆写为封口状态与原写者持有探针（彻底删除 `rollingBack` WeakSet 与运行时方法名探测）。
   - 第一次租约探针否定或抛错立即在 `VaultFiles` 实例上永久记录首因，统一由事务错误工厂抛出 `OperationLeaseLost(WRITE_PARTIAL, details.opId, cause)`；所有 `catch`/`finally`/重试先检失效标记，绝不靠第二次探针成功掩盖首次核验失败；心跳失效同样写入此永久状态；失锁后 A 只关已取句柄、结清在途调用、释放内存登记和预约，绝不写日志、动正文、删暂存或安排延迟删除；普通新写遇只读或封口仍报 `READ_ONLY_VAULT`。
   - 保留 `vault.ts` 已有 R1 锁身份、进程启动标记、心跳、PID 与可重试关闭语义。
2. **统一暂存流程与零兼容删除（`write.ts` + `operations.ts`）**：
   - `write.ts`：删除公开 `WriteOptions` 的 `creationStage`/`publishReplacement`/`retainStage` 死分支，合并 `createExclusive` 与 `createExclusiveSync` 为同一生成器驱动的暂存流程，删除 `ownsStage`/`journaled` 清理分叉；普通写自身清理、首次 `rm` 与每轮 `retryStageCleanup` 均先核验租约与文件身份（封口取消后台重试并等已发出删除结束）；**完整保留** `plugins/mail/test/draft-attachments-engine.test.ts:526–549` 的无条件普通写异步 `rename`（锁与预约保持到回调）与草稿快照同步 `renameSync` 及 Windows 普通替换重试语义（事务发布不重试，EIO 不重试）。
   - `operations.ts`：统一用 `creationStage` / `creationStageIdentity` 记录所有写步骤（含创建与覆盖）的暂存；在 `open`/`wx` 之前就将唯一、库内、同卷暂存路径写入正式 `prepared` 日志，取句柄 `fstat` 身份后再写正式日志，发布前落盘 `accepted`（含保留目录/中转目录先记名并记身份），发布后落盘 `confirmed`/`done=true`，每步逆序补偿后先保存 `undone=true` 再处理更早一步；保留 `apps/engine/test/write-boundaries.test.ts:110` 断言读取的字段；删除 `pendingReplacement`、`retained.replacement`、整段重复 `replace`、`ownsEntry` 两段身份回退及旧 `backups` 路径递归删除；每次 `save` 用候选副本独占临时稿写盘并核对身份后改名，改名成功才更新内存最后正式版本；保留显式业务 `rollback`。
   - `recover()` 回收判据：`phase=prepared` 绝不跳过暂存核对；仅按日志登记精确路径+父目录身份+条目完整身份/类型/链接数/版本删除单项；缺身份却存在文件（如 `wx` 后、`fstat` 身份落盘前中断）或存在替代文件/目录、越界、意外硬链接、读失败时**保留现场并报 `needs_attention`**（含具体相对路径与原因，绝不按前缀盲删，重复 `recover()` 不再移动）。
3. **完整落地 `t1gt/report01.md`「必验清单」全部 6 组回归**：
   - `report07` 第 1 条（无钩子异步与有钩子同步事务创建在 `wx` 后、`stat`/`fstat` 前后、身份 `save` 写完临时稿至改名前换主/核验抛错、`stat` 自身失败、换入等长空文件或同文异身份文件）。
   - `report07` 第 2 条（首步创建/覆盖 + 第二步覆盖将挂起点前移至 `open` 前、`open` 后未交还句柄、`stat` 未返回、身份未保存；验证 `wx` 前正式日志已含路径、缺身份有文件保留并报 `needs_attention`、夹入同前缀无关文件/链接/替代目录两次恢复均不碰）。
   - `report07` 第 3 条（普通 `VaultFiles` 在 `afterPublish` 后一次性 `assertWritable` 抛错，断言 `WRITE_PARTIAL` + `opId` + 首因 `cause`、无第二探针挽救或回滚、同实例再写拒、新实例可恢复，含关柄同时失败）。
   - 原 8 组 `vault.test.ts:378–475` + 原 12 组排队/单写 + 异步改名回调排空 + 跨边界（写入/权限/刷新/关柄/移动/回滚两跳/同路径逆序/终态改名前后中断，及拦截实际 `linkSync` 验证硬链接回退）。

## 验证与提交

- 在互斥锁内串行逐文件运行（前置 `TEMP`/`TMP=D:\Document\code\huhu\temp\win-tmp`、`GIT_CEILING_DIRECTORIES=D:\Document\code\huhu\temp`、`PATH` 前置 `D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin`）：
  - `packages/vault/test/vault.test.ts`
  - `packages/vault/test/operations.test.ts`
  - `packages/vault/test/repository.test.ts`
  - `plugins/mail/test/draft-attachments-engine.test.ts`（必须 8/8 全过，零修改此文件）
  - `apps/engine/test/write-boundaries.test.ts`
  - `apps/engine/test/boot-rollback.test.ts`
- 对全部 5 个改动 TS 文件执行定向 `oxfmt --write` 与 `oxlint -c oxlint.json`（0 诊断）。
- 严禁运行 E2E、全量测试、构建、typecheck、knip。
- 在 `wt-slot-2` 追加新 commit（不 amend/rebase），确保工作区干净、`git diff --check` 通过。
- 原子写入回执到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report18.md`，末尾保留空的 `## Lead 验收`。
