# 04 邮件富文本双轨发信、大信占位按需拉取与 K06 未知发信回查

规格：[spec.md](../spec.md) 第一、二节（写入回执状态机与 K06）、[plugin-experience-blueprint.md](../plugin-experience-blueprint.md) 第一节 B1/B2 与第二节第 8 条、[adversarial-review-codex-r2.md](../adversarial-review-codex-r2.md) K06 邮件路径。
共享上下文：[plan.md](../plan.md) 共享上下文（`AGENTS.md` 写入结果未知按原业务标识回查，严禁换键重发）。
影响关系：修复邮件发送丢富文本标记/链接、IMAP 跳过 >2 MiB 大信、自发自收会话消失三大已证缺陷，并锁定发信未知态回查协议；直接消费者为邮件写信器、收件箱/会话列表与 outbox 引擎；同步更新邮件插件单测与 Playwright spec。
交付：同一结构化草稿双轨输出安全 HTML + 可读纯文本（含 `href` 链接回退）并保持 SMTP/Graph 各自 Bcc 与附件语义；IMAP 遇缓存大小不匹配且未删除的 >2 MiB 大信先入元数据占位并支持按需下载与失败重试；修复自发自收与多本机账号归组且旧信回扫不误报新未读；改 Message-ID 为发件人域名；实现发信响应丢失时按原 `draftId + revision` 经 `mail.outbox.list` → `mail.outbox.status` 找回 `operationId`（禁止向普通能力传 `intentKey` 或盲目重发）；同步将 `plugins/mail` 6 个游离根文件按 `engine/` 与 `ui/` 归属归位至规范目录并更新全部引用。
直接依赖：无（完全独立于其他 Wave 1 切片，可立即并行开发）。
边界：唯一写入者覆盖 `plugins/mail/src/**` 与 `plugins/mail/test/**`（含对应 E2E spec 编写）；**严禁**修改 `packages/kernel/src/dispatcher.ts` 对普通能力拒绝 `intentKey` 的安全校验；本票暂不拆解 `MailModule.tsx` 巨石与事件化去轮询（归 `21`）。
体验依据（UI 交互参考）：离线原型 SHA-256 `32a9bf4df833071f688711a08a8be862de0bc1465cc7a1dffd575562f0be9edd`（`views-ops.js` `renderMailView`、`app.js` `mail-*`，见 [prototype-review.md](../prototype-review.md)）。
当前代码指针：`plugins/mail/src/ui/MailComposer.tsx:433,603-613`、`plugins/mail/src/engine/draft-content.ts:50-60`、`plugins/mail/src/engine/drafts.ts:441-473`、`plugins/mail/src/engine/outbox.ts:116-123,163-165,272-286,319-367`、`plugins/mail/src/engine/smtp.ts:22-33,70-72,115`、`plugins/mail/src/engine/graph-send.ts:5-25`、`plugins/mail/src/engine/imap-message.ts:4,83-108`、`plugins/mail/src/engine/conversations.ts:70-98,238`、`plugins/mail/src/engine/message-cache.ts:51-93,626-638`；实施前复核行号。

## 实施要点
- HTML 轨仅序列化白名单标记，严格转义文本并校验 URL 协议（拒 `javascript:`/`data:` 等），两路均禁止读取本地文件或发外网请求；保持 `smtp.ts` 仅信封携 Bcc 与 `graph-send.ts` MIME 携 Bcc 的语义。
- >2 MiB 大信协调 `message-cache.ts` 预算，明确区分可重抓远端正文与不可丢草稿/发件事实/同步进度；离线或下载失败时保留占位与重试入口。
- 发信响应丢失时 UI 保留草稿并禁用盲目重发，经原 `draftId + revision` 查询 `mail.outbox.list` → `mail.outbox.status` 区分 `committed`、`partial`（仅展示未送达收件人）、`not_sent`（解锁重试）与仍 `unknown`。

## 验收
- [x] 发送含粗体、自定义 `href` 超链接、Bcc 与附件的邮件，单测证实 SMTP 与 Graph 双通道均同时包含转义安全 HTML 轨与含可见 URL 的纯文本轨，不丢失 `href` 且阻断非法协议；由 `plugins/mail` 定向单测验证。
- [x] 同步遇到未缓存或尺寸变化、未删除且 >2 MiB 邮件时，列表出现占位条目并可按需下载/失败重试，不静默跳过；自发自收与多本机账号归组正常且回扫不触发假未读；由 `plugins/mail` 单测验证。
- [x] 模拟发信已受理但响应丢失，按原 `draftId + revision` 经 `mail.outbox.list`/`status` 找回 `operationId`：已确认投递不重复发送，部分成功仅展示未达者，证实未投递才允许重试；由单测及拟新增 Playwright spec 验证（E2E 由 Lead 执行）。
- [x] 保持草稿与分栏宽同时未决时的离开守卫取消后原状不丢，修复错域 `useWorkbenchFeedback("reminders")`。

## 验证入口
- 实施者逐文件运行 `pnpm exec vitest run plugins/mail/test/<测试文件>`；编写对应 E2E spec 并在回执中列名供 Lead 串行执行 `pnpm e2e <spec> -g '<用例>'`。
