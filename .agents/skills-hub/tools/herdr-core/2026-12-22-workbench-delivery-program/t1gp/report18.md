# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task18.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task18.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report18.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\10-engine-vault-and-transport-hardening.md`（由 Lead 维护）
- 执行结果 — done


## A10 B1 修复结果

- 按 `t1gt/report01.md` 和 `t1gs/report07.md` 核对。起点是干净的 `wt-slot-2` 和 `feat/a10-engine-vault-hardening`，基线 `ea841396682e87f2cbcfab6b7383afa1c51430af`。追加提交 `519fe93a81602ec526df7c2b62eff423b1ea3ea3`，树 `dd47b91fd8b8e6d8943051e9390b5f1e9b4f1539`。没有 amend、rebase、合并或推送。
- 写入限于 `packages/vault/src/{vault,write,operations}.ts` 和 `packages/vault/test/{vault,operations}.test.ts`。未改动回执登记器、提交队列、邮件、Engine、依赖、锁文件及 Change 文档。仅复用既有 worktree 和验证互斥锁，未派发子会话。
- 受影响入口包括普通条件写、普通无条件写、独占创建、事务覆盖、删除、改名、显式 rollback、启动 recover、清理和释放提交证明。输入仍是相对路径、字节、版本条件、操作编号和既有授权钩子。写前保留路径与版本检查，成功返回版本或事务记录，冲突及部分写入沿用原错误码。落盘范围包括业务条目、保留目录、精确暂存和操作日志。

### 实现与证据

1. `VaultFiles.withOperation` 把正式日志绝对路径和业务路径一起交给队列。同步操作共用路径冲突检查。离开预约即注销作用域。前进检查拒绝封口，内部补偿在原预约内复核真实持锁状态。首次核验失败永久记录首因，停止心跳和延迟删除，事务通过错误工厂返回 `WRITE_PARTIAL`、原 `details.opId` 与 `cause`。正常关闭等预约、已发出的删除和补偿完成，释放仍独立核实锁、标记和 PID。
2. 普通与事务写共用生成器。带授权钩子的创建从钩子到发布全同步，覆盖在刷新和关柄后重验。普通无条件写保持异步改名，条件写保持同步改名。仅 Windows 普通替换遇 EPERM 最多等待重试 7 次。普通清理首删与重试都查租约、父目录和条目身份。事务暂存从开始即归日志清理，已失锁实例只关柄、结清在途调用和释放内存登记。
3. 所有写步骤统一持有 `creationStage` 和 `creationStageIdentity`。先正式保存精确路径及父目录，再 wx，句柄身份与路径核对并正式保存后才写字节。保留和中转目录均先记名，建成后存身份。每次保存独占新建同目录临时稿，写、刷新、关柄、核对身份与内容，改名生效才推进内存版本。改名结果不明则比对正式记录，仍不确定时停止。遗留临时稿只单独报告。
4. 发布前保存 accepted，发布后保存 confirmed 和 done。逆序还原逐步保存 undone，支持同路径多写、目录移动及反向移动、大小写两跳和 NTFS 出生时间隧道。保留邮件子集恢复使用的显式 rollback。已提交后的清理独立于回滚。缺乏证据时保留条目，未结算事务记录 `needs_attention`、业务路径与带步骤、相对路径、原因的 diagnostics。已结算事务维持结论并报告清理异常，未清妥不准过期、重交或虚报已清理。已删除旧清理分叉、两段身份回退和旧备份递归删除。

### 六组回归对照

| 场景 | 实际断言 |
| --- | --- |
| 创建身份登记 | 有钩子同步与无钩子异步分别在真实 wx、句柄 stat 和身份临时稿写完时换主或令核验抛错。对比退场前后正式与临时日志、暂存名称、身份和字节。另测 stat 报错、换入空文件或同文不同身份文件、失锁同时关柄失败。 |
| 首步创建或覆盖，第二步覆盖 | 在 open 发起前、实际打开后回调未返回、stat 未返回、身份临时稿未改名和身份已保存时分别中断。wx 前已记录确切路径。B 不能越过原预约恢复。缺项、身份缺失、已登记匹配三类结果分别核实。重复恢复保留无关同前缀文件、硬链接、目录和替代项。 |
| 一次性核验失败 | 普通 VaultFiles 在 afterPublish 令下一次探针仅失败一次。探针只命中一次，accepted 与 done=false 不变，已发布正文保留，首因与 opId 可查，同实例后续写被拒，新实例恢复。原 rollback、journal、cleanup 三处注入保留。 |
| 原八组 | 首步创建或覆盖与第二步真实 fsync 的换主、换主并关闭、探针抛错、正常关闭组合。前三类旧写者无后续落盘，正常关闭持锁补偿，B 复核原文、清洁目录和再次恢复空结果，C 无法并发取锁。 |
| 跨边界 | 保留原 12 组排队和单写、异步改名回调排空、子进程退出、回执及延迟清理。覆盖写字节、chmod、刷新、关柄、覆盖与大小写移动各四跳、同路径逆序、终态改名前后、目录移回、清理与封口、同 opId 互斥及提交证明。硬链接回退直接拦截 linkSync 并断言实际调用次数。 |
| 邮件原测 | 未改动 `plugins/mail/test/draft-attachments-engine.test.ts:526–549`。异步对象 EIO 返回 attachment-write-failed 和原 digest，随后同步快照 EIO 返回 draft-write-failed。原草稿与已提交对象不变，未引用的新对象可回收。 |

## 验证

Windows PowerShell，工作区 `wt-slot-2`，NTFS。以下文件在同一台主机的互斥验证槽内逐个执行，表中只计最终版本，不累加复跑。每次启动前按 12 GiB 门槛检查物理内存和 C、D 两卷空间，并在运行中复查。最终单测启动时最低可用物理内存 33.40 GiB，执行期间抽检仍高于门槛。C 盘约 42.9 GiB 可用，使用率约 81.9%，D 盘约 249 GiB 可用，使用率约 73.2%。NTFS 的 df -i 无 inode 统计。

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
| `apps/engine/test/boot-rollback.test.ts` | 9 | 0 |
| `apps/engine/test/write-boundaries.test.ts` | 2 | 0 |
| `packages/vault/test/operations.test.ts` | 90 | 0 |
| `packages/vault/test/repository.test.ts` | 20 | 1 |
| `packages/vault/test/vault.test.ts` | 75 | 1 |
| `plugins/mail/test/draft-attachments-engine.test.ts` | 8 | 0 |

最终 204 项通过、0 失败、2 项跳过、0 在跑。跳过项为 vault.test.ts 的数字 UID 用例（Windows 无 getuid）与 repository.test.ts 的区分大小写占位文件用例（当前卷大小写不敏感）。五文件 oxfmt 成功、oxlint 零诊断。运行器仍有 Vitest workspace 弃用和 Node DEP0190 提示。故障注入预期触发未发布稿与清理延后等诊断。

### 首次失败和修复

- operations.test.ts 首跑 50 通过、2 失败。同步与异步独占创建在首次删除失败后都留下暂存。检查发现延迟删除向 rm 传入暂存记录对象，改传经身份核验的绝对路径后两例均通过。进一步补上重试排程前的租约复核、封口取消及已发出删除的排空测试。
- 首次定向 oxlint 指出 operations.ts 的 no-useless-spread。改为先筛出受目录移动影响的后代版本再更新，避免边遍历边插入新键，复验无诊断。
- 代码复核补入目录反向移动后的暂存定位，以及正式身份写入前的同名替换。核对 `plugins/mail/test/fixtures/vault-write.ts` 后，将共用生成器驱动放在 `writeChecked`，普通和事务写都在预约内经过该入口。该调整后再次逐文件复验两份 Vault 单测，并核对其余四份测试所用源码哈希一致。

## 边界与接续

- 证据覆盖协作租约、可观察到的换主、进程中断和已发出 I/O 的排空。无法撤回已发给操作系统的 I/O，独立的核验与路径调用之间仍可能被不协作进程插入改名。跨进程强拆活锁时需排除旧请求仍会落地。没有据文件刷新声称断电持久。无身份有条目的场景需要人工核实，日志临时稿不参与恢复。
- 按范围未运行 E2E、全量单测、构建、类型检查、全仓 lint、knip 或其他平台套件。未额外运行发件箱整文件。可由 Lead 接续 `tests/e2e/workflows/p7-knowledge.spec.ts` 的“P7 U04 新建笔记、文件夹和模板的取消与落盘”和“P7 U04 旅行书单编辑、阅读、源码与写回”。未修改邮件或 Engine 的测试。
- 核对五文件暂存清单、内容哈希和提交树，`git diff --cached --check`、`git diff HEAD^ HEAD --check` 与 `git diff --check` 均通过。提交后工作区干净，无本任务验证进程残留。保留 Lead 管理的 wt-slot-2 供复审。
- 回执在共享 t1gp 目录用 UTF-8 无 BOM 临时稿写入，复核派发状态、分支、提交和工作区，无覆盖原子改名后回读比对。业务验收文档由 Lead 维护。

## Lead 验收