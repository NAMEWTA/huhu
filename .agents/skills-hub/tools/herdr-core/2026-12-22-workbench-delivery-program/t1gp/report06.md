# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task06.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task06.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report06.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\04-mail-richtext-oversized-and-outbox-recovery.md`（由 Lead 维护）
- 执行结果 — done

## 成果与运行指针

- 已核对 Windows 本机 `HC_TERMINAL_ID=t1gp`、清单 `task06.md / active` 与 `t1gm/report05.md` 的 M2 反例和验收意见。
- 工作目录 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，分支 `feat/a04-mail-richtext`，父提交 `2fdeab776b9d44b6c3f6098530c98a9f0ff5c82d`，本轮追加提交 `db49a893fa582a051fdae28d416afa2f0f7ef360`。
- 仅改动 `plugins/mail/src/engine/public-mail.ts` 和 `plugins/mail/test/conversations-engine.test.ts`。暂存清单已核对，`git diff --cached --check` 和 `git diff HEAD^ HEAD --check` 均通过，提交后 `git status --short` 为空。无推送，无运行附件。

### M2 原文发件人唯一性

- 原文先用 `headers.get("From")` 计数，空值的重复头也计入。只有一个头时，复用 Nodemailer 地址解析器保留组结构，要求解析结果仅有一个非组邮箱。该邮箱还必须通过原有 `draftRecipient` 校验，才输出供跨账号匹配的 `from`。公开参与者、显示名、IMAP ENVELOPE 及会话归组规则均保留。
- 先添加反例在原实现上运行会话测试，首轮 7 例均失败。6 个原文反例在公开地址过滤后均错误输出 `from=a@example.test`，涉及 `second!tag@example.test`、`"other box"@example.test`、重复头、空头及空组。引擎场景中，下载前的联系人断言通过，下载后按 `x@example.test` 筛选得到 0 个会话，预期为 1 个会话含 2 封邮件。
- 修复后，全库和 B 单账号视图在下载前后均能按 `x@example.test` 筛选并搜索到 B 的两封独立邮件（UID 44、45）。搜索 `third@example.test` 在全库只命中 A 的两条原发件记录，在 B 视图为 0 条。既有唯一发件人的部分拒收与密送用例通过。
- 两封大信各为 2 MiB 加 1 字节，分别与 A 的一条发件记录共用合法 Message-ID。本地 IMAP 夹具返回固定信封，测试仅在 B 刷新期间向 ImapFlow 的 `fetchAll` 结果填入这两封的多发件人 ENVELOPE，随后恢复原方法。下载走回环 IMAP 原文读取，公开头解析、缓存、会话列表和检索均走实际实现。未连接外部邮箱。

### 定向验证

Windows 上经互斥验证槽逐文件串行执行。每次启动前检查可用物理内存和 C、D 卷容量，NTFS 不提供 inode 用量。以下单测命令中的文件名按表中顺序逐一替换。

```powershell
$env:TEMP = 'D:\tmp'
$env:TMP = $env:TEMP
$env:GIT_CEILING_DIRECTORIES = 'D:\Document\code\huhu\temp'
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run plugins/mail/test/<单个文件>
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec oxlint -c oxlint.json plugins/mail/src/engine/public-mail.ts plugins/mail/test/conversations-engine.test.ts
```

| 测试文件 | 最终通过 | 覆盖内容 |
| --- | ---: | --- |
| `conversations-engine.test.ts` | 7/7 | 六组原文反例、正常跨账号受理、多发件人大信下载前后及搜索 |
| `sync-engine.test.ts` | 2/2 | IMAP 窗口、下载、通知及跨库路由 |
| `messages-engine.test.ts` | 5/5 | 账号隔离、UIDVALIDITY、未读副本、缓存异常隔离及分栏设置 |
| 合计 | 14/14 | 最终失败 0，跳过 0，运行中 0 |

两文件定向 Oxlint 退出码 0。验证槽启动器有 Node DEP0190 弃用警告，Vitest 提示 workspace 配置弃用。

## 阻碍与接续

无实施阻碍。按本轮派发范围未运行 E2E、构建、打包、全仓类型检查、全仓 lint、knip 或视觉取证。M2 交由 Lead 复审。

## Lead 验收

- 清单决定：`done`（独立复审 `t1gm/report06.md` 结论 `APPROVE`；已双亲合入整合分支 `feat/workbench-delivery-integration` `2c4dc2ced`，`wt-slot-2` 回收复用至下一票 A06）。
