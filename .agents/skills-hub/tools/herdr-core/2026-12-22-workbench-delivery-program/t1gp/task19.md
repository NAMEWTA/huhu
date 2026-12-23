# 派发任务（A10 B1 最后两项边界精准收口）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task19.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report19.md`
- 终审报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report08.md`（请完整阅读两项发现）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a10-engine-vault-hardening`，当前 HEAD `519fe93a81602ec526df7c2b62eff423b1ea3ea3`）

## 严格写入范围

仅允许修改以下文件（均在原顾问定案 5 文件内）：
1. `packages/vault/src/operations.ts`
2. `packages/vault/src/write.ts`
3. `packages/vault/src/vault.ts`（仅如需配合关闭前排空普通写清理）
4. `packages/vault/test/operations.test.ts`
5. `packages/vault/test/vault.test.ts`

严禁修改上述以外的任何文件、`package.ts` 外部硬链接过滤规则、邮件/Engine 源码或测试、锁文件或 Change 文档。

## 两项精准修复要求

1. **发现 1 — `operations.ts` 恢复核对缺席前先核验父目录身份**：
   - 在 `operations.ts:722–776` 的 `locate`（及所有待结算已登记路径缺席判断）：先按目录移动映射找到预期父目录并**核验预期父目录存在且文件身份与登记的 `parentIdentity` 一致**，只有父目录身份吻合时才认可末项缺席；
   - 若预期父目录缺失或身份不符（例如 `child` 被整体移走为 `elsewhere`，无论原位是否新建空 `child`），绝不判为“已清理/缺席”：保留原记录和具体相对路径原因，未提交事务标记为 `needs_attention`，已结算事务维持结论并阻止虚报清除、覆盖重交和过期清理（不扫描全库、不删除被移走的文件）。
   - 在 `operations.test.ts` 补测：父目录被整体移走且原位新建空目录、父目录被整体移走且未重建两种情况，验证重复 `recover()` 不动现场、无法误报清除或覆盖，同时保留同事务合法目录迁移的正例。
2. **发现 2 — 正常持锁关闭时区分“持锁排空”与“真实失锁”，收尾普通写暂存并杜绝硬链接残留导致导出漏文件**：
   - 在 `write.ts:448–531`（及 `vault.ts` 关闭排空衔接）：严格区分“正常 `close()` 持锁排空（`draining === true` 且未失锁）”与“真实失锁（`loss` 已置位）”：
     - 正常 `close()` 释放锁前，已受理的普通写（含普通覆盖、条件覆盖、独占创建）若在 `fsync` 后被 `draining` 拒绝发布，或硬链接发布成功后首次 `rm` 暂时失败正处于 `retryStageCleanup` 后台等待期，取消后台定时器的同时**在放锁前凭 `verifyHeld()` + 父目录与条目身份核验执行一次安全收尾删除**（并确保 `close()` 等待本次收尾完成后再放锁）；
     - 仅在真实失锁或身份不符时绝不删除；若关闭前的最后收尾删除仍因系统错误失败（如持续 EBUSY/EPERM），不静默吞错掩盖，保留清晰可诊断信息（如写警告/保持不可导出或记清状态）；绝不放宽 `package.ts` 对外部硬链接的跳过规则。
   - 在 `vault.test.ts` 补测：
     - 硬链接发布后首次 `rm` 暂失败、正常 `close()` 放行安全收尾后重开并调用 `exportPackage` + `importPackage`，验证目标 `nlink === 1`、业务文件完整入包且解包字节一致；
     - 普通覆盖、条件覆盖、独占创建在真实 `fsync` 后正常 `close()`，验证目录中零残留 `.huhu-create-*` 暂存文件；
     - 完整保留换主/失锁不删、替代文件不删、在途删除排空的原有断言。

## 验证与提交

- 互斥锁内串行逐文件运行：
  - `packages/vault/test/operations.test.ts`
  - `packages/vault/test/vault.test.ts`
  - `packages/vault/test/package.test.ts`
  - `plugins/mail/test/draft-attachments-engine.test.ts`（必须 8/8 全过，零修改此文件）
  - `apps/engine/test/write-boundaries.test.ts`
- 定向 `oxfmt --write` 与 `oxlint -c oxlint.json`（0 诊断）。
- 严禁运行 E2E、全量测试、构建、typecheck、knip。
- 在 `wt-slot-2` 追加新 commit（不 amend/rebase），确保 `git status --short` 为空、`git diff --check` 通过。
- 原子写入回执到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report19.md`，末尾保留空的 `## Lead 验收`。
