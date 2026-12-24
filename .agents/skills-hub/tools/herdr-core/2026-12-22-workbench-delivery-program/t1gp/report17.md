# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task17.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task17.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report17.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\10-engine-vault-and-transport-hardening.md`（由 Lead 维护）
- 执行结果 — done

## 成果与运行指针

- 按 `task17.md` 和 `../t1gs/report06.md` 的 B1、R3 在 `wt-slot-2` 实施。分支 `feat/a10-engine-vault-hardening`，直接父提交 `a04fadb7ec91f2a7cb9fed759176e9e60ec9f433`，追加提交 `ea841396682e87f2cbcfab6b7383afa1c51430af`，树 `f1790b5de68e0b38a79198a5e391e230e00658e0`。只改派发单列出的 5 个文件。未更改 `write.ts`、`vault.ts`、依赖清单、锁文件、Change 或 E2E，未改写历史、合并或推送。
- **B1**　`packages/vault/src/operations.ts` 的公共回滚保留同步路径互斥检查，已持有 `withCommit` 预约的内部回滚直接复核写者租约，避免同一事务与自身冲突。撤回创建、移走替换件、恢复原件、大小写改名的每次移动、日志临时写入和改名、暂存与过期证据删除前均复核。失锁或核验抛错时停止，不把租约异常当成普通条目冲突后改写日志。未完成的操作返回带 opId 的 WRITE_PARTIAL。若提交已持久化而清理时失锁，则停止清理，保留成功结果，由下次恢复清理。
- **B1 适配边界**　普通覆盖在发布回调之前就会自行清理失败的暂存。为让 B 取得第二步在途证据，事务覆盖在 `OperationLog.replace` 内独占创建暂存，写入前登记路径和文件身份，沿用原版本、授权、文件权限、回执与原件保留检查。正常排空只对已受理事务的内部回滚使用 WriterFiles 现有的 `assertHeld` 租约探针，拒绝新写。该探针是包内实现细节，通过运行时检查使用，缺失时退回 `assertWritable` 并保守停写。没有放宽公共入口。当前覆盖暂存部分与普通写入的权限及刷新逻辑分开维护，清单外的 `write.ts` 保留了原发布回调接口，后续如调整写入接口，需同步核对。
- **B1 复现**　`vault.test.ts` 两种首步分别独占创建和覆盖旧文件。第二步写入已有 identities.json，在真实 fsync 后暂停，覆盖换主、换主并关闭、同目录核验异常、持锁正常关闭，共 8 组。逐项比对接管时与 A 退出后的正文、日志及暂存名称、文件身份和内容。失锁后 B 读取原 prepared 日志，恢复副本或旧正文，清理暂存，再次恢复为空，C 仍不能进入。正常关闭在持锁期间完成回滚。换主为测试目录改名后重新调用 Vault.open。`operations.test.ts` 另在回滚两次移动之间、日志写完尚未发布和清理过程中注入一次核验异常，逐一确认停止点及新实例恢复。
- **R3**　`MailComposer.tsx:861` 仅在传给 MailDraftPlans 的 writable 条件加入 `!unverified`。`composer-attachments.test.tsx` 用可发送账号、有效收件人、计划权限及暂停计划，覆盖 401 unknown 和不可解码两种待核对状态。同主体重开同草稿，新修订 r2 仍不能追加、立即发送、创建或重新确认计划。异主体不继承该限制。核对后添加与发送按钮恢复，填写发送时间、预览、保存并重新确认，模拟接口分别收到一次 createUser 和 reconfirmSchedule，均绑定 d1 和 r2，原计划修订 p1 保留。每例仅发起一次上传、零取消、零实际投递。

## 验证与运行记录

Windows x64，Node v24.21.0。最终暂存树的 5 个 TS/TSX 文件先执行定向 `exec oxfmt --write @ts` 及 `exec oxlint -c oxlint.json @ts`，均退出 0，Oxlint 零诊断。随后按下表顺序在相同工作区逐文件复跑，均使用同一互斥槽。每次启动前检查物理内存、C 和 D 写入卷，运行期间复测，可用内存约 33 GiB，C 约 43 GiB 可用、约 82% 已用，D 约 249 GiB 可用、约 73% 已用。NTFS 的 df -i 未提供 inode 用量。

```powershell
$env:Path='D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin;'+$env:Path
$env:TEMP='D:\Document\code\huhu\temp\win-tmp'
$env:TMP=$env:TEMP
$env:GIT_CEILING_DIRECTORIES='D:\Document\code\huhu\temp'
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run <下表单个文件> --testTimeout=30000
```

| 单测文件 | 通过 | 跳过 |
| --- | ---: | ---: |
| `packages/vault/test/operations.test.ts` | 52 | 0 |
| `packages/vault/test/vault.test.ts` | 50 | 1 |
| `plugins/mail/test/composer-attachments.test.tsx` | 13 | 0 |
| `plugins/mail/test/draft-attachments-engine.test.ts` | 8 | 0 |

最后一轮 123 通过，0 失败，1 跳过，0 未选，0 在跑。跳过项为 Windows 无 getuid 的数字 UID 用例。未重复累计复跑。启动器的 Node DEP0190 和 Vitest workspace 弃用提示仍在。

### 首次失败与处理

- 编辑器新增断言先在旧实现运行，11 通过、2 失败。unknown 与不可解码两例的原计划确认按钮没有禁用。补上 writable 的条件后 13 通过，进一步加入实际日期输入和计划请求断言，最终 13 通过。
- Vault 新增用例在旧实现首跑 44 通过、4 失败、1 跳过。两种首步在换主和核验异常时均由旧实例把 prepared 日志改写成 rolled_back。只加写入检查的中间版本 42 通过、6 失败、1 跳过，4 例发现第二步覆盖暂存被提前删除，2 例正常关闭被封写状态阻断回滚。改为事务自行登记暂存、排空期独立复核租约后 48 通过、1 跳过。再补两种换主同时关闭场景，最终 50 通过、1 跳过。事务及附件引擎首跑无失败。

## 边界与接续

- 最终暂存文件逐一核对，`git diff --cached --check`、`git diff HEAD^ HEAD --check`、`git diff --check` 均通过。提交后 `git status --short` 为空。未发现本任务的验证进程或子写者残留。复用 Lead 管理的 wt-slot-2 供复审。
- 前端按 Modern Web Guidance 完成 search、retrieve 并清理本轮临时指南。组件使用 jsdom、模拟会话和接口。未做真实发信、实际浏览器撤权或 Linux、macOS 复验。按派发约束未运行 E2E、全量套件、构建、打包、类型检查、全仓 lint、knip 或视觉取证。
- 可由 Lead 定向执行 `tests/e2e/workflows/automation-mail-chain.spec.ts` 的“从邮件草稿往返同一计划，修改发送窗口后保留原草稿版本”和 `tests/e2e/workflows/mail.spec.ts` 的“窄屏 Web 工作台流式上传 9 MiB 邮件附件，重开草稿验证哈希并可取消”。本次待核对状态的直接证据为组件回归。
- 同目录写入 UTF-8 临时稿，核对派发、分支、提交与工作区后无覆盖原子改名，回读比对。业务验收报告留给 Lead 维护。

## Lead 验收
