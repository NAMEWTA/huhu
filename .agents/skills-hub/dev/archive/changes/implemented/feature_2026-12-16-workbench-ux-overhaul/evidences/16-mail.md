# 16 邮件阅读、发信与账户配置减噪

[原票](../tasks/16-mail.md) · [t1g4/report01.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g4/report01.md) · [整合记录与 CI](../evidence.md#ci)

账户对话框在 356 未收集到用例，411 重跑通过。CI 的邮件工具与恢复用例遇到 SSH 首次保存需要独立口令，未证明整体恢复成功。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [account-dialog.test.tsx](../../../../../../../../plugins/mail/test/account-dialog.test.tsx)　23/23 passed，步骤 411
