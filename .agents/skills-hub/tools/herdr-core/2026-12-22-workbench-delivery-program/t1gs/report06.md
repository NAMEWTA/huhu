# REQUEST_CHANGES

A10 终审复核。**B1、R3 未完全关闭，R1、R2、R4、R5 通过本轮静态复核。** 旧写者在多步事务出错时仍可撤回已发布正文。附件上传结果未知时，重开草稿仍可通过定时发送提交投递计划。不能签认六项全部关闭或零新缺陷。

## B1 · 阻断 · 换主后的多步事务仍可回滚正文

**可达路径。** `plugins/notes/src/engine/service.ts:45,100–102,404–420` 的复制文件操作先独占创建副本，再写 `.huhu/notes/identities.json`。`packages/vault/src/operations.ts:155–188,204–235,261–272` 将两步放入同一次 withCommit，逐步 await 写入。以下是按目标提交推导的反例，未在工树执行。

1. A 复制笔记，第一步已经发布副本，记录了文件身份和版本。令已有的 identities.json 在第二步覆盖暂存的 fsync 处挂起。沿用 `packages/vault/test/vault.test.ts:414–416` 的换主条件，B 已通过 Vault.open 获得写锁，可读到副本，暂不修改它，也不启动日志恢复。
2. A 恢复后在 `packages/vault/src/write.ts:227–234` 检出失锁，正确停止第二步发布。但 `operations.ts:271–272` 的 catch 直接进入 rollbackReserved。仅公开 rollback 入口在 449–451 行经过 guardSynchronousCommit。内部回滚在 454–480 行没有重新确认写者身份。
3. 第一步的文件身份和版本仍匹配，`operations.ts:435–445` 会把副本从目标路径移至回滚暂存。随后 479–480、352–361 行写日志并清理暂存。**B 获取写锁后读到的副本可被 A 移走。** 对已替换的旧文件，406–432 行也可移走新内容、恢复旧内容。文件仍是本事务发布的，只能证明来源，不能证明 A 仍持有租约。

**已通过部分。** `vault.ts:282–298,413–426` 同步封住新写，等待本实例 pending 排空再释放。`write.ts:130–162,180–197,208–266,280–310,342–368` 在队列恢复、事务写、暂存刷新后、重试和最终发布前复核。普通异步改名等到系统回调，带版本或前置检查的发布保留同步约束。原 `plugins/mail/test/draft-attachments-engine.test.ts:526–539` 未改，异步 EIO 故障注入仍命中，返修回执记录复跑 8/8。

**覆盖缺口与复验。** `vault.test.ts:344–376,378–443` 覆盖改名回调排空，以及关闭、换主、核验异常与排队、普通覆盖、带版本覆盖、独占创建的 3 × 4 组合。排队用例的事务是尚未执行的空 mock，其余挂起项是单次写，均没有已发布的前一步。正常关闭等待排空不能替代失锁后的写保护。建议 Lead 追加授权 `packages/vault/src/operations.ts` 和对应事务测试。对仍持锁的正常排空和已失锁的异常退出分别处理。失锁或无法确认时停止正文变更、日志覆盖和暂存清除，保留可由有效写者恢复的证据。复验前一步分别为创建、覆盖，第二步挂起换主，比较 B 接管时与 A 退出后的正文、日志及暂存，确认 C 仍被拒，并验证 B 可按原日志恢复。

## R3 · 重大 · 未核对附件时仍可定时发送

**未封住的入口。** `plugins/mail/src/ui/MailComposer.tsx:515–518,856,898–902` 用 unverified 阻止立即发送和二次确认，但 861 行传给 MailDraftPlans 的 writable 仅检查只读、忙碌、投递恢复和既有投递状态，遗漏 unverified。设上传已提交但响应为 401 unknown，同一主体重新登录并重开原草稿，当前修订与服务端一致、发件账号和收件人有效、具备计划权限。即使仍显示“附件上传结果未知”，也可展开定时发送并为当前修订创建启用计划，或重新确认已有计划。

- `plugins/mail/src/ui/MailDraftPlans.tsx:25–36,66–85,101–108` 依据当前修订和 writable 开放计划与重新确认。`plugins/mail/src/engine/automation-drafts.ts:32–50,119–148,168–185` 明确支持 Web，版本、收件人和账号满足条件时到期可调用 outbox.submit。该路径需要用户操作，没有发现自动重传。
- `plugins/mail/test/composer-attachments.test.tsx:148–220` 的上传用例传入空账号列表，检查保留、隔离、添加按钮和无取消请求，没有用可发送草稿检查计划入口。317–375 行已有禁建计划断言，触发条件是投递 TIMEOUT，未覆盖附件 unknown。
- 建议在编辑器内将待核对状态纳入定时发送的写入条件。用可发送账号和有效计划权限重挂载同主体、同草稿，确认未核对前无法追加、立即发送、建发送计划或重新确认计划，核对后恢复相应入口。测试同时验证异主体隔离、无重复上传和无取消调用。

**已通过部分。** `apps/engine/src/public-host.ts:86–90` 透传阶段回调。`plugins/mail/src/engine/web-attachments.ts:97–145` 在流结束、实际字节数匹配且读取未中止时调用，`packages/kernel/src/server/mail-attachment-http.ts:19–34` 再核对会话与请求。收取期撤权为 rejected，提交中或完成后撤权为 401、unknown、原 handle、retryable=false，见 `capability-http.ts:45–48`。核对 `packages/kernel/test/public-host-http.test.ts:241–283` 和 `plugins/mail/test/web-draft-attachments.engine.test.ts:274–322,403`，后者用独立会话回读修订与附件数。

`MailComposer.tsx:19–41,135–138,267–269,311–361,665–682,783–786` 对 401 先解除本次传输的中止转发并关闭取消分支，再冻结会话、解码结构化信封。unknown 或无法解码时按 Vault、draftScopeId、草稿 ID 保留原句柄和修订，显示核对提示并阻止追加。`packages/kernel/src/server/public-web-session-http.ts:114–116` 的作用域包含库实例与主体。禁用 sessionStorage 时只有页内存保留，整页重载不保证恢复。

## 其余四项

| 项目 | 判定与证据 |
| --- | --- |
| R1 | 通过。`packages/vault/src/vault.ts:79–125,149–189,195–277,419–426` 分离停写和清理。保护性停写后复核锁目录、随机租约、已发布 PID 文件身份与内容，核验抛错后清空关闭 Promise 允许重试。Windows 取进程创建时间，Linux 取 boot ID 与进程启动时钟，macOS 在固定语言和时区下取 ps 启动时间。带标记的锁要求进程已消失或启动标记不同、心跳过期并再次核验，探测无结论拒绝接管。`vault.test.ts:83–117,142–189,231–343` 覆盖独立子进程强杀、活写者心跳迟到及 PID 文件缺失、模拟复用、瞬态异常和重复关闭。macOS 标记为秒级，未实测极短间隔 PID 复用。 |
| R2 | 通过。`package/publish-directory.ts:6–26,37–48` 记录目录类型、设备号、文件号和出生时间，清理重新查验，无法确认时保留并输出固定诊断。`vault.ts:174–192` 与 `package/package.ts:243–301` 覆盖锁发布、逐文件恢复、回调前后、重试、最终移动和异常或取消的清理。`vault.test.ts:191–209`、`package.test.ts:433–469` 回读替代目录文件，含 Windows 等待中取消。诊断文本由源码核对，测试仅断言调用次数。 |
| R4 | 通过。`package/package.ts:86–117,147–156` 先筛计算条目，仅入选者占用规范键和预算。源文件先排除覆盖项及未入选项，再校验、去重、计数。读取字节也只用 selected。对照 `packages/kernel/src/capabilities/package.ts:127–137` 的外部筛选。`package.test.ts:124–153` 覆盖尾点文件排除及入选、非法计算名、超预算排除、覆盖仅一份且内容正确。 |
| R5 | 通过。`rename.ts:38–51` 保留冲突分类与其他系统错误的 details.systemCode。`package/publish-directory.ts:29–48` 仅 Windows 的 5、EPERM、EACCES 可在 25、50 ms 后重试，复核目标与暂存，最多三次调用。`vault.test.ts:119–141`、`package.test.ts:393–469` 覆盖暂时拒绝、取消、竞占与九类不重试输入。无系统码的真实 HuhuError 分支由源码核对，测试中的 INVALID_INPUT 为普通 Error 附 code。 |

## 范围、回退与依赖

- Windows PowerShell，`temp/skills-hub/worktree/wt-slot-2`，`feat/a10-engine-vault-hardening`，被审工树干净。父提交 `167d85e53b78907238fa09b90d186a185f28cdb1`，目标 `a04fadb7ec91f2a7cb9fed759176e9e60ec9f433`，树 `64cb6ffad15ab8e50086777865ac0216ddd3fc14`。对照 task06、report05、t1gp/task16 和 t1gp/report16。行号均指目标提交。
- 增量一笔，新增 784 行、删除 139 行。逐路径比对授权，Vault 5 源码和 2 测试、Kernel 1 源码和 1 测试、邮件 2 源码和 2 测试，共 13 文件，无越界。自 `83c8832e432aff0ca6c101c7c446ea95808c3f34` 起整支 80 文件，新增 3466 行、删除 636 行。
- M1、M2 原清单、M5、N1、N2、S1–S3、S7–S8 的既有修复未被直接改写。复核共享写入的临时文件登记、自写回执、数据包导出及恢复入口，K10 的 DELETE 模式与本地数据库排除仍在，K12 的权限与隔离实现未改。除上述 B1、R3 外，本轮未发现其他明确回退。
- 全仓源码检索无 write-file-atomic 调用。`packages/vault/package.json:21,27` 与 `pnpm-lock.yaml:1187,1200` 仍有运行和类型依赖，另有传递依赖版本。按任务交 Lead 合并清理时处理，未见由此导致的编译或运行阻断。`proper-lockfile` 仍由 `device-dispatch-budget.ts:48` 和 `host-maintenance.ts:13` 调用。

## 验证边界

- 本次只读核对使用 git status、rev-parse、log、diff、show、grep，增量与整支 git diff --check 均退出 0。两项发现均为静态调用链反例。本轮未运行单测、E2E、类型检查、构建、打包、lint 或 knip，无本轮运行失败、跳过或在跑项。未改源码、测试、文档或依赖，未提交、合并或派发子 Agent。
- `../t1gp/report16.md` 记录 Windows x64、Node v24.21.0，逐文件定向 Vitest 最后一轮合计 20 文件、417 通过、0 失败、6 跳过、0 未选、0 在跑。首次附件故障测试 7/8，同步改名绕过 EIO 注入，恢复异步改名后 8/8。回执为形成提交期间的工作区结果，部分文件未在最后调整后重跑。未据此推断 Linux、macOS、真实浏览器撤权或全量验证通过。

## Lead 验收

- 2026-12-23：采纳两项复核意见（B1 `operations.ts` 失锁后内部回滚保护、R3 `MailComposer.tsx:861` 定时发送入口纳入 `unverified` 门控）；确认 R1、R2、R4、R5 全部通过。已通过 `t1gp/task17.md` 追加授权 `packages/vault/src/operations.ts` 及对应单测一次性闭环收口。
