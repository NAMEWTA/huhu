# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task16.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task16.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report16.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\10-engine-vault-and-transport-hardening.md`（由 Lead 维护）
- 执行结果 — done

## 成果与运行指针

- 对照 `task16.md` 与 `../t1gs/report05.md` 完成 A10 第二轮 6 项返修。在 `wt-slot-2` 的 `feat/a10-engine-vault-hardening` 上追加一笔提交 `a04fadb7ec91f2a7cb9fed759176e9e60ec9f433`，直接父提交 `167d85e53b78907238fa09b90d186a185f28cdb1`，树 `64cb6ffad15ab8e50086777865ac0216ddd3fc14`。未改写历史、合并或推送。
- 增量仅任务清单内的 8 个源码及 5 个单测文件。未改其他模块、依赖清单、锁文件、Change、既有 E2E、K10 数据库策略或 K12 插件隔离。邮件单测仅改 `composer-attachments.test.tsx` 和 `web-draft-attachments.engine.test.ts`。此前已关闭的事项没有另做改动。
- 输入包括已受理写、现有租约和 PID、暂存目录、导出筛选与覆盖条目、当前 Web 会话及原上传句柄。保留版本冲突、独占创建、自写回执、只读拒写、目标不覆盖及附件草稿条件写。撤权后没有自动重试上传。

### 逐项实现与证据

1. **B1**　`vault.ts` 的 `WriterFiles.shutdown` 同步封住新写，等待本实例已受理的提交全部结束后放锁。`write.ts` 的 `reserve` 在队列恢复后复核，事务交出的写函数也进 `writeChecked`。普通写入和带版本覆盖共用暂存路径，刷新关文件、等待重试及实际发布前复核租约。带前置检查的发布保持同步，普通改名从调用到系统回调都持有写锁。独占创建在移动或硬链接前复核。生命周期测试在排队和三类写的 fsync 处挂起，分别触发关闭、换主、核验异常，12 组断言旧正文不变或目标未创建、B 可写、A 退场、C 被拒。另有已发出改名但回调未返回时的关闭排空测试。
2. **R1**　停写后不可恢复写入。关闭时独立复核原锁目录、随机租约和本实例已发布的 PID 身份及内容。PID 发布前也可安全回滚，关闭核验抛错后可再关闭。租约保存 PID 与进程启动标记。Windows 查进程创建时间，Linux 查 boot ID 和启动时钟，macOS 查固定时区的进程启动时间。只有确认原进程消失或 PID 已复用、心跳过期且复核仍成立才回收。探测无结论时拒绝抢锁。覆盖同目录 lstat、utimes、关闭及 PID 发布异常，模拟同 PID 不同启动标记，实跑独立 Node 子进程持锁、拒绝第二写者、强制终止、回收重开。活写者即使心跳迟到且独立 PID 文件丢失也不能被抢占。
3. **R2**　`stagedDirectory` 在创建锁和恢复目录后记录设备号、文件号、出生时间与目录类型。恢复逐文件、回调、重试、最终移动以及异常和取消清理前均核验。身份不符或无法核验时保留并输出不含路径的诊断。用带文件的替代目录覆盖锁发布失败、恢复校验失败、取消、Windows 等待后失败和等待中取消，回读替代文件原文。
4. **R3**　公开 Host 将提交阶段回调传到邮件上传服务。流读到 EOF 且实际字节数等于登记大小、会话仍有效时标记提交。收取正文阶段撤权返回 401 和 `rejected`，进入提交或已提交时撤权返回 401、`unknown`、原句柄和 `retryable: false`。真实 HTTP 上传后用独立会话回读，分别确认原修订无附件和新修订有附件。提交中断也查验句柄。编辑器收到 401 即解除本次传输的中止转发，冻结会话，再用 `CapabilityResultSchema` 读取证据。未知或不可解码的回执提示先刷新核对，未核对前禁用追加附件和发送，不发送取消请求。只在当前页内存和 `sessionStorage` 中按 Vault、草稿主体作用域、原草稿 ID 保留句柄和原修订，不存正文或文件内容。重开同一草稿仍提示，其他主体隔离，核对后可清除。组件覆盖明确拒绝、未知、非 JSON 与成功。
5. **R4**　导出先筛出计算条目并保留其覆盖关系。源文件经覆盖和 `includeFile` 筛选才进入 `packageKey`、去重和预算，打包仅从入选计算条目取字节。Windows 用真实尾点文件验证排除时包与清单无该路径、入选时拒绝且无成品。排除的非法计算名和合计超过 8 MiB 目录预算的计算条目不影响导出，入选计算条目仅覆盖一次并回读内容。
6. **R5**　`rename.ts` 保留底层 `details.systemCode`，目录独占移动仅在 Windows 错误 5、EPERM、EACCES 时按 25、50 ms 最多再试两次，重试前核对目标和暂存。系统码 1、17、50、87、183 以及 EINVAL、EXDEV、EEXIST、无系统码的 INVALID_INPUT 均只调用一次，不支持、跨卷与目标冲突不覆盖。

## 验证与运行记录

Windows x64，Node v24.21.0。对父提交到本次提交形成过程中的工作区差异运行定向单测，每次先检查可用物理内存及 C、D 卷，再经同一互斥槽逐文件串行运行。运行期间复测可用内存约 33 GiB，C 约 43 GiB 可用、使用率约 82%，D 约 249 GiB 可用、使用率约 73%。NTFS 不提供 inode 用量。

```powershell
$env:Path='D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin;'+$env:Path
$env:TEMP='D:\Document\code\huhu\temp\win-tmp'
$env:TMP=$env:TEMP
$env:GIT_CEILING_DIRECTORIES='D:\Document\code\huhu\temp'
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run <下表单个文件> --testTimeout=30000
```

- 同一互斥入口运行 `exec oxfmt --write @ts`、`exec oxlint -c oxlint.json @ts`。@ts 为本提交全部 13 个 TS/TSX，各退出 0，Oxlint 无诊断。Vitest workspace 弃用提示与启动器 Node DEP0190 提示仍在。
- 共 20 个文件，按各文件最后一轮计 417 通过、0 失败、6 跳过、0 未选、0 在跑。表内不重复累计复验。Windows 跳过数字 UID、区分大小写目录项、文件符号链接权限、两项 Linux 监听及一项非 Windows 自写回声。未启用 P03 独立测量模式，不作性能结论。
- **首轮失败**　`plugins/mail/test/draft-attachments-engine.test.ts:539` 首跑 7 通过、1 失败。普通覆盖最初改用同步改名，绕过附件异步 rename 的 EIO 注入，实收 draft-write-failed，预期为 attachment-write-failed。恢复普通写入在租约复核后调用异步 rename 并等待系统回调，保留带版本及授权检查的同步发布。补测关闭等回执。该邮件测试文件未改，整文件复跑 8 通过。其他文件没有首轮失败。
- 最后调整后复跑 Vault 生命周期、数据包、事务、语义仓库、自写回执、附件故障、公开 Host、实际 Web 上传、启动回滚、浏览器数据包和知识导出，另跑邮件面板。其他文件按本轮原工作区结果列示。

| 单测文件 | 通过 | 跳过 |
| --- | ---: | ---: |
| `apps/engine/test/boot-rollback.test.ts` | 9 | 0 |
| `apps/engine/test/knowledge-package.test.ts` | 1 | 0 |
| `packages/kernel/test/browser-package.test.ts` | 1 | 0 |
| `packages/kernel/test/kernel-exposure.test.ts` | 102 | 0 |
| `packages/kernel/test/package-digest.test.ts` | 2 | 0 |
| `packages/kernel/test/public-host-http.test.ts` | 12 | 0 |
| `packages/kernel/test/transfer-http.test.ts` | 7 | 0 |
| `packages/vault/test/operations.test.ts` | 49 | 0 |
| `packages/vault/test/package.test.ts` | 58 | 0 |
| `packages/vault/test/repository.test.ts` | 20 | 1 |
| `packages/vault/test/vault-index.test.ts` | 28 | 1 |
| `packages/vault/test/vault.test.ts` | 42 | 1 |
| `packages/vault/test/watch-receipts-perf.test.ts` | 9 | 0 |
| `packages/vault/test/watcher.test.ts` | 16 | 3 |
| `plugins/mail/test/composer-attachments.test.tsx` | 13 | 0 |
| `plugins/mail/test/draft-attachments-engine.test.ts` | 8 | 0 |
| `plugins/mail/test/drafts-engine.test.ts` | 2 | 0 |
| `plugins/mail/test/outbox-engine.test.ts` | 21 | 0 |
| `plugins/mail/test/pane-save.test.tsx` | 10 | 0 |
| `plugins/mail/test/web-draft-attachments.engine.test.ts` | 7 | 0 |

## 边界与接续

- `git diff --cached --check`、`git diff HEAD^ HEAD --check`、`git diff --check` 通过，提交后 `git status --short` 为空。未留本任务的子写者或验证进程。复用 Lead 管理的 wt-slot-2，保留供复审。回执采用同目录 UTF-8 临时文件，复核身份、提交及工作树后无覆盖原子改名，回读比对。
- **依赖清单待 Lead 处理**　原 `write-file-atomic` 无覆盖前租约检查钩子，已由可复验的暂存发布路径替换。检索 Vault 源码已无引用，`packages/vault/package.json` 中的运行依赖及 `@types/write-file-atomic` 仍在。清单和锁文件均不在授权范围，未修改。`proper-lockfile` 另有两处生产使用。
- 仅在 Windows 实跑，未验证 Linux、macOS 进程身份探测或原生监听。PID 复用场景采用存活 PID 和不同启动标记构造，子进程强杀为实测。前端按 Modern Web Guidance 完成 search 和 retrieve，已清理本轮指南临时文件。组件重挂载与会话切换通过 jsdom 验证，未做实际浏览器撤权取证。浏览器禁用 sessionStorage 时仅内存保留未知结果，整页重载后不能保证提示仍在。
- 按任务未运行 E2E、全量套件、构建、打包、类型检查、全仓 lint、knip 或截图。建议 Lead 在 `tests/e2e/workflows/mail.spec.ts` 定向运行“窄屏 Web 工作台流式上传 9 MiB 邮件附件，重开草稿验证哈希并可取消”和“桌面邮件用原生选择结果导入受管附件，重开草稿后可移除”。现有用例不能替代提交前后撤权验证。

## Lead 验收
