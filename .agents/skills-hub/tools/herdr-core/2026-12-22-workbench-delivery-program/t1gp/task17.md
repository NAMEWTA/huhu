# 派发任务（A10 最终精准收口：B1 事务回滚守卫 + R3 定时发送门控）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task17.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report17.md`
- 复核报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report06.md`（请完整阅读 B1 与 R3 节）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a10-engine-vault-hardening`，当前 HEAD `a04fadb7ec91f2a7cb9fed759176e9e60ec9f433`）

## 追加授权与严格写入范围

仅允许修改以下 5 个文件：
1. `packages/vault/src/operations.ts`（Lead 正式追加授权）
2. `plugins/mail/src/ui/MailComposer.tsx`
3. `packages/vault/test/operations.test.ts`
4. `packages/vault/test/vault.test.ts`
5. `plugins/mail/test/composer-attachments.test.tsx`

严禁修改上述以外的任何文件、依赖清单、锁文件或 Change 文档。

## 两项最终精准修复

1. **B1（`packages/vault/src/operations.ts` 多步事务失锁后绝不回滚已发布正文/覆写日志/清暂存）**：
   - 在 `operations.ts` 的 `rollbackReserved`（及所有内部回滚、日志覆写与暂存清理步骤前）严格复核当前写者租约所有权（`guardSynchronousCommit` / 写锁租约校验），区分“仍持锁的正常排空/普通业务回滚”与“已失锁/无法确认归属的异常退场”；
   - 一旦检测到失锁或无法确认归属，**立即中止回滚**，绝不移动/恢复已发布目标正文、绝不覆写操作日志、绝不清除暂存，保留完整原始日志与暂存证据供新有效写者 B 正常 `recover()`。
   - 在 `vault.test.ts` / `operations.test.ts` 补齐两类回归（前一步分别为独占创建与覆盖旧文件，第二步挂起于 fsync 时 B 接管写锁）：比较 B 接管时与 A 退出后的目标正文、操作日志及暂存均未被 A 篡改，C 仍被拒绝，且新写者 B 能按原日志完整恢复。
2. **R3（`plugins/mail/src/ui/MailComposer.tsx:861` 定时发送入口纳入 `unverified` 门控）**：
   - 将附件待核对状态 `unverified` 纳入传给 `<MailDraftPlans>` 的 `writable` 条件，确保附件上传结果未知时同步禁用创建定时发送计划与重新确认已有计划；
   - 在 `plugins/mail/test/composer-attachments.test.tsx` 使用可发送账号和有效计划权限重挂载同主体同草稿，断言未核对前无法追加附件、无法立即发送、无法创建定时发送计划、无法重新确认已有计划；核对后恢复各入口，且异主体隔离、零重复上传、零取消调用。

## 验证与提交

- 互斥锁内串行逐文件运行：
  - `packages/vault/test/operations.test.ts`
  - `packages/vault/test/vault.test.ts`
  - `plugins/mail/test/composer-attachments.test.tsx`
  - `plugins/mail/test/draft-attachments-engine.test.ts`（复核零回归）
- 对改动文件执行定向 `oxfmt --write` 与 `oxlint -c oxlint.json`（0 诊断）。
- 严禁运行 E2E、全量测试、构建、typecheck、knip。
- 在 `wt-slot-2` 追加新 commit（不 amend/rebase），确保 `git status --short` 为空、`git diff --check` 通过。
- 原子写入回执到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report17.md`，末尾保留空的 `## Lead 验收`。
