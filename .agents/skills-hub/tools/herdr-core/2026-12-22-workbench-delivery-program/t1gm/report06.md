APPROVE

# A04 M2 独立只读复审

M2 已关闭。上轮两种多发件人反例在下载前后均保持独立归组。此次差异未发现新的 Blocker、Major 或 Minor。B1、M1、M3、M4、T1 沿用上轮关闭结论。

- 审查者为 `t1gm / codex-review-1`，已核对 `task06.md / active`、`t1gm/report05.md` 与 `t1gp/report06.md`。
- Windows，`wt-slot-2`，`feat/a04-mail-richtext`。范围 `2fdeab776b9d44b6c3f6098530c98a9f0ff5c82d..db49a893fa582a051fdae28d416afa2f0f7ef360`。下列行号指目标提交。

## 实现与反例

1. `plugins/mail/src/engine/public-mail.ts:44-55` 先以 `headers.get("From").length` 计头，重复空头仍计入。仅一个头时，用未展开组的 Nodemailer 地址解析结果检查条目数为一且有非空 address。组没有 address，空组和仅含单个成员的组都不能充当唯一邮箱。随后才调用 `plugins/mail/src/engine/prepare-reply.ts:27-34` 的 mailboxes 执行 draftRecipient 过滤。两个条件同时成立才输出用于跨账号匹配的 from，公开参与者与显示名仍沿用原过滤规则。
2. `plugins/mail/src/engine/public-mail.ts:16-18` 的 ENVELOPE 路径仍按原始发件人数判定。`plugins/mail/src/engine/conversations.ts:294-308` 在缺少唯一 from 时不会借入本机发件记录的参与者。相同 Message-ID 下，第二邮箱分别为 `second!tag@example.test` 和 `"other box"@example.test` 时，原文和信封在全库都保留 B 的 x 会话与 A 的 third 会话，B 单账号仅有 x。正常单发件人仍能沿用已受理公开集合。
3. `plugins/mail/test/conversations-engine.test.ts:20-31` 的六组输入同时断言公开参与者仍有 A 且不输出 from。同文件第 384–435 行 构造两封超过 2 MiB 的同 ID 独立收件副本。夹具仅在刷新时给 UID 44、45 补入对应的多发件人信封，finally 恢复 fetchAll。测试在下载前后均检查全库与 B 视图的联系人、来源账号、UID、占位字节和搜索结果。全库搜索 third 必须恰好命中 A 的两个原操作，B 视图为零。原有唯一发件人、部分拒收和密送断言仍保留。

## 独立验证与边界

- 通过 `git status --short --branch`、`git rev-parse`、`git diff --numstat` 和 `git diff --check` 核实父子提交和干净目标检出，仅上述实现与测试两个文件，+74 / -1，未见越界修改、新增 any、TODO 或兼容入口。
- 经串行验证槽运行 `node -`，在内存中转译目标解析与归组函数，使用项目已安装的邮件头和地址解析器、合成邮件及模拟账号和投递记录。最终 15/15 通过，含上轮两例、重复头、空头、空组、单成员组、折行、大小写及正常单一邮箱对照。首次探针原地排序改变了全库对照数组，导致顺序断言失败。改用 toSorted 保留原顺序后完整重跑通过，未修改仓库源码。验证槽启动器提示 DEP0190。
- 实施回执记录修复前会话测试 7 例均失败，修复后会话 7/7、同步 2/2、消息 5/5，定向 Oxlint 通过。本次独立复审未重跑 Vitest、Oxlint、E2E、构建或全仓类型检查。未实际收发邮件、写入资料库、提交或派发，无仍在执行的验证。

## Lead 验收

- 清单决定：`done`（独立复审 `APPROVE`，M2 全部反例与 15 组内存探针通过；A04 已双亲合入整合分支 `feat/workbench-delivery-integration`，合并提交 `2c4dc2cedd47b2c9cb6d9ca82797b68fe67fd74e`）。
