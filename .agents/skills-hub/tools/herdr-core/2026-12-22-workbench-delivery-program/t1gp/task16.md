# 派发任务（A10 第 2 轮精准收口）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task16.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report16.md`
- 复审报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report05.md`（请逐条完整阅读）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a10-engine-vault-hardening`，当前 HEAD `167d85e53b78907238fa09b90d186a185f28cdb1`）

## 目标与追加授权

一次性精准关闭 `t1gs/report05.md` 仅剩的 **B1、R1、R2、R3、R4、R5**，零改动前轮已关闭的 M1、M2、M5、N1、N2、S1–S3、S7–S8 与 K10/K12 红线。

### 追加授权与严格写入范围（本轮仅允许改动以下文件）
1. `packages/vault/src/{vault.ts,write.ts,rename.ts,package/package.ts,package/publish-directory.ts}` 及 `packages/vault/test/{vault.test.ts,package.test.ts}`
2. `packages/kernel/src/server/mail-attachment-http.ts` 及 `packages/kernel/test/public-host-http.test.ts`
3. `plugins/mail/src/ui/MailComposer.tsx`、`plugins/mail/src/engine/web-attachments.ts`（及对应邮件单测，仅限修复 R3 提交前后撤权分界与 401 结构化错误/会话冻结/`unknown` 保留）

严禁修改上述以外的任何文件、锁文件或 Change 文档。

## 六项精准修复要求

1. **B1（K09 退场封堵已排队及在途暂存写入）**：
   - 在 `packages/vault/src/vault.ts` 与 `packages/vault/src/write.ts`：
     - `close()` 放锁前先封住新写入并排空/安全取消本实例尚未发布的写队列工作；
     - 在 `write.ts` 的 `CommitQueue` 恢复执行后、异步写暂存/刷新/重试后、**实际最终发布（rename/覆盖目标）前**均必须复验当前实例写锁租约仍有效（不再仅靠入队前 `assertWritable`）。
   - 补齐回归：让 A 的写入分别停在队列等待中与最终发布前两处，触发正常关闭、换主与核验失败，断言 B 获锁后 A 无法修改任何目标正文、C 仍被拒绝。
2. **R1（瞬态核验异常可恢复清理自身锁 + 进程身份防 PID 复用卡锁）**：
   - 在 `packages/vault/src/vault.ts`：
     - 将“停止写入”与“安全清理自己残留”分开：若因瞬态 `lstat`/`utimes` 失败触发保护性停写，后续 `close()` 重新确认原锁目录、本实例租约文件和本实例 PID 仍属自己时，仍允许安全清理自己的 PID 与空锁目录，不永久卡死同库重开；
     - 在租约文件/PID 记录中补充可核验的进程身份或存活证据（例如租约元数据含 pid/启动标记/刷新时间，清晰区分已死进程被无关长寿进程复用 PID 与活写者心跳滞后，绝不盲抢活锁、也不因 PID 复用永久死锁）。
   - 补齐回归：同目录瞬态 `lstat`/`utimes` 异常后正常关闭重开、PID 复用场景、以及受控的进程异常退出回收测试。
3. **R2（暂存清理严格核验目录身份，不误删替代目录）**：
   - 在 `packages/vault/src/vault.ts`、`package.ts` 与 `publish-directory.ts`：创建暂存目录时记录文件身份，异常回滚和取消清理（含 `finally`）前必须核验目标路径仍为本实例创建的暂存目录身份；若已被替换为其他目录，绝不递归删除，仅保留并报告；等待期间取消也不跳过身份校验。
   - 补齐回归：`vault.test.ts` 与 `package.test.ts` 覆盖暂存自身被替换且其中已有文件时，正常失败与取消均 100% 保全替代目录及其内容。
4. **R3（邮件附件 401 结构化解码、提交阶段分界与 `unknown` 提示保留）**：
   - 服务端 `packages/kernel/src/server/mail-attachment-http.ts` 与 `plugins/mail/src/engine/web-attachments.ts`：细化委托期阶段——仅收取附件正文尚未进入草稿提交前撤权返回明确 `rejected`，进入草稿提交阶段/提交后撤权返回 `401` + `unknown` + 原句柄且 `retryable: false`。
   - 客户端 `plugins/mail/src/ui/MailComposer.tsx`：遇 401 不再丢弃响应，复用结构化错误解码并立即触发会话冻结；对 `unknown` 结果保留清晰“结果未知、请先刷新核对草稿附件状态，勿盲目重传”的提示与原草稿信息，不伪报明确失败，不错误取消已提交附件。
   - 补齐服务端与界面端提交前后撤权单测。
5. **R4（`exportPackage` 先按 `includeFile` 筛选再做路径规范与预算校验）**：
   - 在 `packages/vault/src/package/package.ts:89–114`：先按原筛选规则（`includeFile`）与计算条目覆盖关系确定最终入选清单，再对入选项执行 `packageKey` 规范校验、去重与预算计数，确保未入选的源卷合法文件或未入选计算条目不会中断导出，且错误消息绝不泄漏未授权/未入选路径。
   - 补齐三组验证：未入选非法名文件放行导出、未入选计算条目超预算放行导出、同一非法名文件改为入选时正确拒绝。
6. **R5（`publish-directory.ts` 仅对 Windows 系统错误 5 / EACCES / EPERM 重试）**：
   - 在 `packages/vault/src/rename.ts` 保留可判别的原生错误原因/码，使 `publish-directory.ts` 仅对明确 Windows 瞬态拒绝访问（错误 5 / `EPERM` / `EACCES`）执行有限重试；非错误 5（如不支持、跨卷、目标已存在等）仅调用一次即失败并补测覆盖。

## 验证与提交

- 互斥锁内串行逐文件运行全部受影响单测文件（`packages/vault/test/{vault.test.ts,package.test.ts}`、`packages/kernel/test/public-host-http.test.ts`、`plugins/mail/test/` 受影响单测、`apps/engine/test/boot-rollback.test.ts` 等）。
- 定向 `oxfmt --write` 与 `oxlint -c oxlint.json`（0 诊断）。
- 严禁运行 E2E、全量测试、构建、typecheck、knip。
- 在 `wt-slot-2` 追加新 commit（不 amend/rebase），确保工作区干净、`git diff --check` 通过。
- 原子写入回执到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report16.md`，末尾保留空的 `## Lead 验收`。
