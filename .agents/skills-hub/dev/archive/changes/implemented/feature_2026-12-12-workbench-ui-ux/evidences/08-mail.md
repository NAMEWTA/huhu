# U08 邮件

[Windows 联合结论](../evidence.md) · 下文按实施和复验顺序保留各轮结果。

[原票](../tasks/08-mail.md) · [Windows 实施回执](../../../../../../tools/herdr-core/2026-12-14-alignment-win/t1d8/report07.md)

2026-12-14。已核对派遣、提交范围和 git show --check。1499ee474 已交回会话、草稿、已读标记和投递确认，read-overrides.ts 尾部空行已单独修正。 回执中的定向单测、E2E、同视口视觉对比和独立审查均待执行，未签收。

## Windows 单文件初验

原件在 temp/skills-hub/dev/2026-12-12-workbench-ui-ux/tasks/08-mail/。win-conversations-engine 1/1、win-outbox-engine 20/20、win-motion-adoption 5/5、win-composer-attachments 1/1、win-pane-save 8/8。win-messages-engine 4/5，两个邮箱共用 UID 后重开用例 5,031 ms 超过默认 5 秒，保留所有断言，给该用例 20 秒后 win-messages-engine-r1 5/5。win-tool-exposure 2/5，静态与运行时目录比清单多 mail.messages.markUnread。ee401f0ff 同步清单和工作台专用断言，win-tool-exposure-r1 5/5。CLI、HTTP MCP 各实测可授 48 项、始终关闭 10 项、重放 18 项。七个文件共 45 项，待整合与 E2E。

2026-12-14。主线 27415998a 加本轮修改，原件 tasks/08-mail/win-contact 6/6，联系人筛选、页窗和选中项在重挂后保持一致。 真实交互与整仓验收待执行。

### Windows P7 操作复核

620535ef8 和 b846a126e 同模块构建。win-p7-domains-r2 本地隔离收取、往来、草稿和取消通过。 取证原件在本成员临时目录 tasks/17-integration/，保留首次结果。视觉对照与整合验收另列于 [U17](17-integration.md)。
