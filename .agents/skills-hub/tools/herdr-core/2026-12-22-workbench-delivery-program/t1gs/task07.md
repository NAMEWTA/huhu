# 独立差异复审任务（A10 最终复核 — B1 与 R3 收口）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gs`（`codex-review-2`，只读审查角色）
- task — `task07.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report07.md`
- 被审工树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a10-engine-vault-hardening`）
- 复核增量 — `a04fadb7ec91f2a7cb9fed759176e9e60ec9f433..ea841396682e87f2cbcfab6b7383afa1c51430af`
- 前次复审报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report06.md`
- 返修回执 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report17.md`

## 严格只读约束

- 严禁修改任何源码、测试或文档，严禁提交、合并或派发子 Agent。

## 复核要点

1. 核实增量严格限于 5 个授权文件（`packages/vault/src/operations.ts`、`plugins/mail/src/ui/MailComposer.tsx`、`packages/vault/test/operations.test.ts`、`packages/vault/test/vault.test.ts`、`plugins/mail/test/composer-attachments.test.tsx`）。
2. **B1**：核实 `operations.ts` 在撤回创建、移走替换件、恢复原件、大小写改名、日志写与改名、暂存及过期证据清理前均复核写者租约（含 `assertHeld` 排空期探针与缺失时保守退回 `assertWritable`）；失锁或核验异常立即停止且不改写已发布正文/日志/暂存（保留 `WRITE_PARTIAL` 与可由 B 恢复的完整证据）；核实 `OperationLog.replace` 独占暂存与登记逻辑无权限/回执/版本冲突退化；核实 `vault.test.ts` 8 组场景与 `operations.test.ts` 回滚中途异常注入均严密。
3. **R3**：核实 `MailComposer.tsx:861` 将 `!unverified` 纳入 `<MailDraftPlans>` 的 `writable` 条件，核实 `composer-attachments.test.tsx` 覆盖 401 `unknown` 与不可解码态下重开同主体草稿禁用追加/立即发送/建计划/重确认计划、异主体隔离、核对后恢复并验证单次上传与零取消。
4. 确认前轮已通过的所有事项零回退。

## 输出要求

- 原子写入审查报告至 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report07.md`，顶部明确 `APPROVE` 或 `REQUEST_CHANGES`，末尾保留空的 `## Lead 验收`。
