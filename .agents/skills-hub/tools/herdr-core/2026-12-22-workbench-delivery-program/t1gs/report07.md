# REQUEST_CHANGES

A10 最终复核。**R3 已关闭。B1 已修复 report06 的原反例，仍未满足失锁后不清暂存、由新写者完整恢复的要求。** 8 组回归挂起时，第二步覆盖暂存的身份已经持久化。把挂起点前移到独占创建成功、身份尚未写入正式日志时，创建与覆盖分别存在下列问题。以下均为目标提交的静态推演，未执行故障注入。

## B1 未关闭项

### 1. 失锁后，事务创建仍会按原路径删除未完成登记的暂存

- `packages/vault/src/operations.ts:220,250–269` 先在日志中记录创建暂存路径，委托 `write.ts` 创建，再通过 recordIdentity 保存身份。真实入口包括 `plugins/notes/src/engine/service.ts:404–415` 的复制笔记，首步独占创建且没有 beforePublish。
- `packages/vault/src/write.ts:280–291,312–328` 在 open 成功后置 ownsStage，再 await file.stat。此时若锁已换主，284 行的核验会抛错。若登记回调内的日志核验失败，289 行也会抛错。两者都会留下 ownsStage 为真、journaled 为假。315–317 行直接执行 rm，既不复核租约，也不比对当前路径的文件身份。同步创建在登记回调抛错时有同类分支，见 342–352、371–386 行。
- 因而 B 接管时仍在的暂存可以在 A 恢复执行后消失。如果同路径条目已被替换，旧实例也会删除替代文件。外层 `operations.ts:320–323,560–561` 能阻止后续正文回滚，无法撤销这一删除。这是既有委托路径的剩余缺口，未发现本轮 8 组场景中已发布正文仍被 A 回滚。

建议 Lead 将 `write.ts` 的事务创建清理纳入授权。失锁或无法核验时停止路径删除，正常持锁清理也要核对文件身份。复验在真实 open 成功后、file.stat 返回前换主，以及 recordIdentity 保存时核验失败，两种情况都应比较 A 退出前后的日志、暂存身份与字节，并覆盖同路径替代文件。

### 2. 新增的事务覆盖在身份落盘前失锁，会留下无法由 B 定位的暂存

- `operations.ts:215–240,342–369` 的初始 prepared 记录没有覆盖暂存路径。replace 临时生成随机名，先 await open 和 file.stat，第 353 行才把路径与身份写到内存对象，第 355 行才保存日志。若 A 打开第二步暂存后、file.stat 返回前由 B 接管，第 354 行核验失败，finally 仅关闭句柄。真实 WriterFiles 已停写，内部回滚的租约复核也会失败，A 不再补写日志。
- B 读取的正式日志没有该步 pendingReplacement。第 566 行跳过 prepared 步骤，448–461、587–588、630–645 行只能按已登记的条目清理。B 可以恢复第一步正文并将日志结算为 rolled_back，但第二步的空 `.huhu-create-*` 会残留，再次 recover 也找不到它。若 file.stat 本身抛错，甚至在仍持锁的业务回滚中也可能缺少此记录。`receipts.ts:11–18` 的临时登记仅在内存中，不能供 B 恢复。
- 影响限于这一阶段尚未写入正文的暂存文件。建议让创建和覆盖在登记前中断时都具备可安全核对的恢复依据，无法证明归属时明确保留并报告，避免按前缀盲删。沿用现有两种首步，把第二步暂停点前移到 open 之后、首次身份登记之前，再测核验异常及换主，核对两次恢复后的完整目录清单。

### 3. 缺少 assertHeld 时，一次性核验异常仍有被当作业务错误的路径

`operations.ts:136–145,303,320–323,560–561`。assertLease 会把核验异常封装成 OperationLeaseLost，但 afterPublish 后直接调用 files.assertWritable。沿用 `operations.test.ts:423–486` 的普通 VaultFiles 与一次性异常探针，在 afterPublish 返回前令下一次核验抛错。第 303 行的原始异常进入普通回滚分支，再次核验已成功，仍会移动正文、保存 rolled_back 并清理暂存。当前 journal 用例将异常安排在写完日志临时文件之后，命中的是第 160 行的封装检查。

该反例针对任务指定的无 assertHeld 回退路径。真实 WriterFiles 的 owns 核验失败会持续停写，不能据此认定它也会恢复写入。建议区分可确认仍持锁的正常关闭与无法确认租约的异常，补充上述一次性失败断言，确认不靠第二次成功掩盖首次核验失败。

## B1 已通过部分

- **租约与排空。** `vault.ts:200–213,264–268,282–298,414–426` 与 `write.ts:130–162` 仍同步封写、等待已受理工作。公开 rollback 在 `operations.ts:555–557` 保留路径互斥。已持有预约的内部回滚通过 rollingBack 标识调用 assertHeld，仅当该探针存在且是函数时使用，缺失时 assertLease 调用 assertWritable。实际失锁会停止写入。OperationLeaseLost 带 WRITE_PARTIAL、opId 和原始 cause。
- **移动、日志和清理。** `operations.ts:148–162,277–300,391–424,512–550,592–609` 在日志写入和改名、撤回创建、移走替换件、恢复原件及大小写改名每次移动前复核。448–490、560–589、630–641 行保护日志内已登记暂存及过期证据清理，租约异常穿透普通冲突处理。提交已持久化后清理失锁保留成功结果，余项留给下一持锁者。
- **覆盖语义。** `operations.ts:342–425` 保留 wx 独占、原 mode、条件 chown、chmod、fsync、发布前授权钩子、版本与真实目标复核、暂存身份、发布回执登记及失败撤销。与父提交的 `write.ts:208–266` 对照，事务发布原本也不重放 Windows 重试。除上文登记窗口外，未发现权限、回执或版本冲突处理退化。原 publishReplacement 接口仍在 write.ts，本轮没有其他生产调用方。
- **回归质量。** `vault.test.ts:378–475` 的创建或覆盖首步分别组合换主、换主同时关闭、核验异常及正常关闭。第二步真实 fsync 后暂停，比较目录与日志的名称、身份、内容，断言 WRITE_PARTIAL 和 opId、B 恢复原文并清空暂存、再次恢复为空、C 被拒。正常关闭由 A 持锁回滚。`operations.test.ts:423–486` 在移走替换件后、日志临时写后和首次清理后分别注入失败，检查停止位置、保留原件、正式日志与新实例恢复。上述断言支持原反例关闭，未覆盖前述更早的中断点。

## R3 已关闭

- `plugins/mail/src/ui/MailComposer.tsx:861` 唯一生产差异为 MailDraftPlans 的 writable 加入 !unverified。结合 136–137、268、315–360、515–518、665–682、784、856、898–902 行，待核对状态同时阻止追加、立即发送及确认发送。`MailDraftPlans.tsx:64–84,101–108` 将 writable 传给计划操作和重确认按钮，待核对时不呈现新计划编辑与提交入口。
- `plugins/mail/test/composer-attachments.test.tsx:70–80,154–221,223–290` 使用可发送账号、有效收件人、计划权限和暂停计划。401 unknown 与不可解码两例均验证冻结先于读信封、原 handle 和 r1 保留，异主体无提示且入口可用，同主体重开 d1/r2 后禁用添加、发送、原计划重确认，不能预览或保存新计划，未产生计划写请求。
- 核对后添加、发送及重确认恢复。实际输入时间、预览、保存与重确认，模拟接口各收到一次新建和重确认，绑定 d1/r2，原计划预期修订为 p1。断言仅一次登记、一次上传、零取消、零实际投递。明确拒绝和成功两例仍在。

## 范围、回退与验证边界

- Windows PowerShell，`temp/skills-hub/worktree/wt-slot-2`，`feat/a10-engine-vault-hardening`，工树干净。直接父提交 `a04fadb7ec91f2a7cb9fed759176e9e60ec9f433`，目标 `ea841396682e87f2cbcfab6b7383afa1c51430af`，树 `f1790b5de68e0b38a79198a5e391e230e00658e0`。对照 task07、report06 及 Lead 验收、t1gp/task17、t1gp/report17。
- 增量 1 笔，新增 408 行、删除 65 行。与授权清单双向比对差集为空，仅修改 `packages/vault/src/operations.ts`、`packages/vault/test/operations.test.ts`、`packages/vault/test/vault.test.ts`、`plugins/mail/src/ui/MailComposer.tsx`、`plugins/mail/test/composer-attachments.test.tsx`。从 `83c8832e432aff0ca6c101c7c446ea95808c3f34` 起整支 4 笔、82 文件，新增 3853 行、删除 680 行。
- R1 的进程与锁身份、R2 的目录清理、R4 的导出筛选、R5 的 Windows 重试实现均未改动。邮件服务端阶段分界、401 处理、普通写异步 rename 和原附件故障测试不变。M1、M2、M5、N1、N2、S1–S3、S7–S8、K10/K12 既有修复未直接改写。依赖清单和锁文件无改动，上轮 write-file-atomic 清理仍留给 Lead。除 B1 所列路径外，未发现其他明确回退，不能签认零缺陷。
- 本轮只读执行 git status、log、rev-parse、rev-list、diff、show、grep 和路径清单比对。增量与整支 git diff --check 均退出 0。未运行单测、E2E、构建、类型检查、lint 或 knip，无本轮实测失败、跳过或在跑项。未改源码、测试、文档和依赖，未提交、合并或派发子 Agent。
- 实施者回执记录 Windows x64、Node v24.21.0 对最终暂存树逐文件串行 Vitest。operations 52、vault 50、composer-attachments 13、draft-attachments-engine 8，共 123 通过、0 失败、1 跳过（Windows 无 getuid）、0 未选、0 在跑。旧实现首轮编辑器 2 例失败、Vault 4 例失败，中间版 Vault 6 例失败，涉及暂存提前删除与正常关闭回滚受阻。最终指定用例通过，定向格式及 lint 退出 0。上述结果来自回执，未据此推定跨平台、真实浏览器撤权或实际发信通过。

## Lead 验收

- 2026-12-23：确认 R3 已关闭；B1 连续多轮在 `vault.ts`/`write.ts`/`operations.ts` 交界处暴露更早中断窗口（创建暂存未登记前 `rm`、覆盖暂存路径未先落盘日志、无 `assertHeld` 路径一次核验失败未被封装）。严格执行“同缺陷两次修复未果先停写交只读顾问”规则，暂停 `t1gp` 动手，新启只读顾问统一设计 `vault.ts` + `write.ts` + `operations.ts` 的无漏洞暂存/租约闭环后再一次实施。
