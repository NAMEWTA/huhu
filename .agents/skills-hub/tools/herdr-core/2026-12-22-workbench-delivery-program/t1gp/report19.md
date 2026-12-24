# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task19.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task19.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report19.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\10-engine-vault-and-transport-hardening.md`（由 Lead 维护）
- 执行结果 — done


## A10 B1 两项复审修复

按 `t1gs/report08.md` 和 `t1gp/task19.md` 执行。起点是干净的 `wt-slot-2`，分支 `feat/a10-engine-vault-hardening`，父提交 `519fe93a81602ec526df7c2b62eff423b1ea3ea3`。追加提交 `2ec11a8ec503e1f73f8552a8fa30cd2806476585`，提交树 `bf58500fab4e7ca54a19a1362426ab6bd957c88f`。未执行 amend、rebase、合并或推送。

仅改动 `packages/vault/src/operations.ts`、`packages/vault/src/write.ts`、`packages/vault/src/vault.ts` 和对应的 `packages/vault/test/operations.test.ts`、`packages/vault/test/vault.test.ts`。vault.ts 仅调整关闭时的排空衔接。数据包的外部硬链接过滤规则、邮件、Engine、依赖、锁文件及 Change 文档均未改动。

### 1. 恢复时核实父目录

- 受影响入口为 recover、rollback、同 opId 重交、purgeRetained 和终态日志过期。沿用事务内目录移动及逆向移动映射，先核对登记的父目录存在且完整身份相符，才认可末项缺席。覆盖暂存、创建及其回滚落点、大小写中转目录和保留目录共用这一判断。创建正文的逆向检查也先核验父目录。仅预先计划、还未登记父目录的步骤没有创建权限，若此时同名条目存在仍须保留核查。
- 父目录被整体移走后，未提交事务保留步骤、业务路径、具体相对路径和原因，结论为 `needs_attention`。已结算记录维持 `committed` 或 `rolled_back` 并记录诊断。相同 opId 不覆盖，清理无法核实则拒绝，已超过 30 天也不删除日志。清理计数只取实际移除的保留目录。没有扫描库内其他路径寻找被移走的条目。
- 实测父目录移走后分别新建空目录和不重建，核对未发布创建、已提交删除、已提交大小写改名和已回滚创建。重复恢复保留原步骤与现场，拒绝清理和覆盖。原先同事务目录迁移、先移动再覆盖、逆序移回后重启的正例一并通过。

### 2. 普通写关闭前清理

- 普通覆盖、带版本覆盖和独占创建继续遵守原授权、版本和发布条件。正常关闭同步封口，拒绝继续发布，保留已受理写入的清理责任。取消定时器时取回暂存身份、目标及登记释放函数，等待在途写入和删除，放锁前复核父目录、暂存完整身份、类型、链接关系及真实写锁。已经在途的删除若在封口期间失败，也会在放锁前做最后一次安全收尾。
- 真失锁只释放内存登记。探针失败沿用永久失效，身份不符的替代条目保持原样。最后一次删除仍失败时以警告记录相对暂存路径和系统错误，保留现场。持续占用时目标可能仍有多条硬链接并被导出过滤，需要解除占用后核实处理。没有放宽导出过滤。
- Windows 上通过强制走硬链接路径构造真实双链接，第一次 rm 返回 EBUSY。正常 close 在删除挂起时仍拒绝另一写者。放行并重开后目标 nlink 为 1，导出清单含业务文件，importPackage 解包字节与原文相等。保留换主、换主同时关闭、替代文件不删和在途删除排空断言，另核对在途删除报错后再清理及持续 EBUSY 的警告。
- 三类普通写在真实 fsync 后正常关闭均拒绝发布，保留旧正文或目标缺席，目录无 .huhu-create-* 残留。换主和首次核验失败时不删除暂存，后继写者可正常写入。

### 首次失败与修复依据

- 首次尝试用带管道符的测试名过滤，Windows 启动器将其当作命令管道，退出 255，未取得有效用例结果。随后改为每次完整运行指定单文件。
- 只改测试时，operations.test.ts 为 90 通过、8 失败。父目录移走后两例 prepared 被误判为 rolled_back，另六例终态记录被过期逻辑删除。将父目录核验提前，清理与过期复用同一判据后 98/98。
- 只改测试时，vault.test.ts 为 73 通过、6 失败、1 跳过。seal 场景导出清单仅有 .huhu/vault.json，缺少 created。两例失败删除缺少最后收尾，三类普通写在 fsync 后正常关闭均留下暂存。改为持锁排空后 79 通过、0 失败、1 跳过。

## 验证

Windows PowerShell，工作区 `wt-slot-2`，NTFS。以下文件在同一台主机的互斥验证槽内逐个执行，表中只计最终版本，不累加复跑。每次启动前按 12 GiB 门槛检查物理内存和 C、D 两卷空间，并在运行中复查。最终单测启动时最低可用物理内存 33.28 GiB，执行期间抽检仍高于门槛。C 盘约 42.9 GiB 可用，使用率约 81.9%，D 盘约 249 GiB 可用，使用率约 73.2%。NTFS 的 df -i 无 inode 统计。

```powershell
$env:Path='D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin;'+$env:Path
$env:TEMP='D:\Document\code\huhu\temp\win-tmp'
$env:TMP=$env:TEMP
$env:GIT_CEILING_DIRECTORIES='D:\Document\code\huhu\temp'
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run <下表单个文件> --testTimeout=30000
$ts = @('packages/vault/src/vault.ts','packages/vault/src/write.ts','packages/vault/src/operations.ts','packages/vault/test/vault.test.ts','packages/vault/test/operations.test.ts')
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec oxfmt --write @ts
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec oxlint -c oxlint.json @ts
```

| 定向单测 | 通过 | 跳过 |
| --- | ---: | ---: |
| `apps/engine/test/write-boundaries.test.ts` | 2 | 0 |
| `packages/vault/test/operations.test.ts` | 98 | 0 |
| `packages/vault/test/package.test.ts` | 58 | 0 |
| `packages/vault/test/vault.test.ts` | 79 | 1 |
| `plugins/mail/test/draft-attachments-engine.test.ts` | 8 | 0 |

最终 245 项通过、0 失败、1 项平台跳过、0 在跑。唯一跳过项为 Windows 无 getuid 的数字 UID 用例。数据包、邮件附件及 Engine 写入边界均使用未修改的原测。五文件 oxfmt 成功，oxlint 零诊断。运行器有 Vitest workspace 和 Node DEP0190 弃用提示。

## 范围与交付

- 仅验证以上 Windows 场景。硬链接分支以真实文件系统链接验证，未在 Linux、macOS 实机复验。无法消除不协作进程在身份核验和系统调用之间换名的竞态，未对断电持久性作结论。
- 按要求未运行 E2E、全量单测、构建、类型检查、全仓 lint、knip、打包或截图。可由 Lead 接续 `tests/e2e/workflows/acceptance.spec.ts` 的`数据与存储：开启“关闭前提示导出数据包”后，切换资料库必须先导出并确认备份可用`。
- 单笔提交限五个授权文件，内容哈希与验证时一致，`git diff --cached --check`、`git diff HEAD^ HEAD --check`、`git diff --check` 均通过，提交后工作区干净。无本任务验证进程残留，未增建 worktree 或派发子会话。保留 Lead 管理的 wt-slot-2 供复审。
- 回执以 UTF-8 无 BOM 临时稿写入同目录，核实派发、分支、提交和工作区后无覆盖原子改名并回读。业务验收文档由 Lead 维护。

## Lead 验收

- 2026-12-23：经 `t1gs/report09.md` 独立终审 `APPROVE`，已验收双亲合入整合线。固定 ZIP E2 流式导入内存复测、`write-file-atomic` 清理及关联 E2E 纳入 Wave 1 组级门禁由 Lead 串行执行。