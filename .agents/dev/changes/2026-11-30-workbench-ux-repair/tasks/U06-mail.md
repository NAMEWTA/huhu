# U06 邮件界面按 one-mail 迁移

把邮件首页换成 one-mail 的三栏邮箱工作区，写信、搜索、账户添加沿用其交互，Engine 能力不变。

- **规格范围**　规格 §6，审计 M1，决定 U-5、Q1。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　U00 的原型确认；U01。
- **实施范围**　`plugins/mail/src/ui` 界面层；删除被替代的页签式首页与相关样式。

当前实现与参考：[MailModule](../../../../../plugins/mail/src/ui/MailModule.tsx#L45) · [one-mail 邮箱工作区](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/features/mailbox/mailbox-workspace/mailbox-workspace-view.tsx)。

## 验收

- [ ] 无邮箱、一个 IMAP 邮箱、两个邮箱三种状态与 one-mail 同状态截图逐区对照，偏差逐条有理由。
- [ ] 收信、阅读、回复、写信、搜索、草稿、发件箱的既有能力在新界面中均可达；one-mail 有而 Engine 不支持的入口不出现。
- [ ] 按 Q1 裁定直接移植 one-mail 组件，改为 Huhu 命名、样式层与能力调用，在复用台账登记来源文件与固定提交。

## 验证入口

定向单测；邮件 E2E 由 Lead 运行。不做兼容：被替换的旧实现、样式与测试在同一提交删除。

[本票验收报告](../evidences/U06-mail.md)
