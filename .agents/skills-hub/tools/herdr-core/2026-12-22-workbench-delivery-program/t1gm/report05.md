REQUEST_CHANGES

# A04 返修独立只读复审

审查者 `t1gm / codex-review-1`，派发 `t1gm/task05.md`。Windows，`feat/a04-mail-richtext`，范围 `916f304046933e7d89ddba2380c0ab4cf09423e4..2fdeab776b9d44b6c3f6098530c98a9f0ff5c82d`。行号指返修提交。已对照 `t1gm/report04.md`、`t1gp/task05.md` 和 `t1gp/report05.md`。

首审 6 项中 5 项关闭。B1 阻断已解除。M2 的原例已修复，但返修引入了一个跨账号误归组场景，仍有 1 项 Major。建议修复后复审。

## M2 · Major · 未关闭

**原文解析先过滤 From 地址再判断唯一性，可能把独立同 ID 邮件归给另一封邮件的收件人。**

- `plugins/mail/src/engine/public-mail.ts:15-17,43-51` 中 ENVELOPE 用原始 From 数量判定唯一性，原文则用 `mailboxes` 的结果。后者在 `plugins/mail/src/engine/prepare-reply.ts:27-33` 已删去未通过 `draftRecipient` 的地址。因此两名发件人可以变成一个可信的 From。
- `plugins/mail/src/engine/conversations.ts:274-281,294-308` 以该 From、Message-ID 和本机接收地址匹配后，直接替换整组公开参与者。`plugins/mail/src/engine/message-cache.ts:1294-1301` 在大信下载后用原文重建公开信息，触发前后结果变化。

**可复现输入与结果**

1. 同库有 A、B。A 有一条发件记录，公开受理 B 和 `third@example.test`。在 B 收件箱放入一封独立邮件，沿用相同的合法 Message-ID，头部为 `From: a@example.test, second!tag@example.test`、`Sender: a@example.test`、`To: b@example.test, x@example.test`。这封邮件的公开头中没有 third。
2. 在 B 单账号视图，Nodemailer 解析出两个 From 邮箱。ENVELOPE 不生成唯一 from，按收件副本归组得到 `[x@example.test]`。原文路径过滤掉第二个邮箱，得到 `from=a@example.test`，同一视图改为 `[third@example.test]`。使用带引号的 `"other box"@example.test` 也能复现。对照组将第二地址改成 `second@example.test` 后，两条路径均不借用 A 的投递事实。
3. 验证使用原始头解析、归组函数及合成投递和邮箱数据。观察到的是联系人被错误替换，未观察到 Bcc 或发件人投递明细泄漏。

应在过滤地址前核实 From 头及原始邮箱数量，只有单一、可校验的发件人才能作为跨账号匹配依据。保留现有公开参与者过滤。建议在 `plugins/mail/test/conversations-engine.test.ts:333-367` 的正常跨账号用例旁加入上述反例，覆盖全库、B 单账号、下载前后与联系人搜索。B 副本不得借入 third，也不能把两封独立邮件合并。

原部分拒收场景已通过代码与内存核对。唯一公开 From、原 Message-ID、本机收件人及受理关系匹配时，B 的公开参与者为 A、B，拒收 X 被移除。副本身份仍按账号隔离，发件方保留逐地址失败明细。新增测试覆盖全库、B 视图、Bcc 和拒收地址搜索。

## 其余五项复核

| 项目 | 结论 | 复核证据 |
| --- | --- | --- |
| B1 | 关闭 | `plugins/mail/src/engine/outbox.ts:315-317,340-341` 和 `outbox-storage.ts:20-21,30,215-224` 在写入前限制双轨长度，并在序列化前调用 parseOutboxRecord。写入成功后才启动传输。内存复现原长链接，纯文本 2160029、HTML 2160047 个码元，校验拒绝。430000 个 & 仅 HTML 超限至 2150007，也被拒绝，短正文通过。`plugins/mail/test/outbox-engine.test.ts:1625-1663` 检查零连接、无文件、列表与状态无残留、后续正常投递一次且能回读、无效改写不破坏原记录。 |
| M1 | 关闭 | `plugins/mail/src/engine/imap-message.ts:39-40,79-113` 按最新窗口实际序号补缺，每页最多 25 封，保留分批追赶的新 UID。原反例在假 IMAP 客户端连续两轮均为 200 条、through=201、包含 150、排除 1。首轮 150 为占位。`message-cache.ts:932-940` 按旧水位抑制旧信新到通知。`plugins/mail/test/sync-engine.test.ts:268-296` 核对 2–201 全集、3 MiB 原文下载及唯一新增通知指向 201。 |
| M3 | 关闭 | `plugins/mail/src/ui/outbox-recovery.ts:9-37,41-65`、`MailComposer.tsx:126-127,329-365,380-400,458,786`、`MailModule.tsx:757-769,970-976` 在 submit 前写入三元身份键与值 1，无正文、地址或回执。列表失败、空、旧版本或终态未明时保留标记。重开自动回查，写信器和草稿详情均限制计划。卸载取消并丢弃晚到响应。内存模拟重建模块后原键命中，异库、异版本未命中，取消后晚到 accepted 返回 unknown。浏览器存储不可用时仅有当前页面内存保护，无法跨页面重载保留。 |
| M4 | 关闭 | `plugins/mail/src/engine/conversations.ts:259-264` 的 IMAP 所属邮箱兜底不再依赖 pendingBytes。仅有 Bcc 时，内存解析的公开参与者为空，B 视图归为 B。`plugins/mail/test/sync-engine.test.ts:298-315` 分别检查下载前、下载后和刷新后的列表与定位，并验证正文回读。 |
| T1 | 关闭 | `plugins/mail/test/composer-attachments.test.tsx:26-45,239-334` 显式抛 TIMEOUT，先证明真实计划入口可用，再核对重开禁发、禁建计划、切库取消和晚到回执无回调。`plugins/mail/test/pane-save.test.tsx:184-223` 分开覆盖取消时宽度写入成功与失败。`tests/e2e/workflows/mail.spec.ts:327-380` 阻塞原 operationId 的 status，放行前检查编辑器仍可见且发送和回查禁用，放行后核对原主题选中、收件人结果、一次提交与一次投递。此处为脚本审查，未执行 E2E。 |

## 范围与验证边界

- `git status --short --branch`、`git rev-parse HEAD`、`git merge-base`、`git diff --check` 及差异检索确认目标检出干净，单提交，16 文件，新增 453 行、删除 64 行。仅涉及 `plugins/mail/**` 和 `tests/e2e/workflows/mail.spec.ts`。未见新增兼容别名、any 类型、TODO 或范围外修改。
- 经本机互斥验证槽用 Node 24.21.0 在内存转译目标函数，使用合成草稿、假 IMAP 客户端、内存存储及投递记录。没有写入资料库、实际收发邮件、修改源码、提交或派发。验证槽启动器有 DEP0190 警告，两次探针均完成。
- 实施回执记载 5 个文件最终 43/43 通过，定向 Oxlint 通过。首次 outbox 测试清理保护密钥失败，调整临时目录和 Git 查找边界后复验通过，底层原因未确认。复审未重跑 Vitest、Oxlint、Playwright、构建或类型检查，无仍在执行的验证。

## Lead 验收

- 清单决定：`done`（B1/M1/M3/M4/T1 已关闭；采纳 M2 残留反例，已派发 `t1gp/task06.md` 做最小外科修复并补反例回归后复审）。
