# U06 邮件界面按 one-mail 迁移

把邮件首页换成 one-mail 的三栏邮箱工作区，写信、搜索、账户添加沿用其交互，Engine 能力不变。

- **规格范围**　规格 §6，审计 M1，决定 U-5、Q1。[规格](../spec.md) · [审计](../audit.md) · [决定](../decisions.md)
- **直接依赖**　[U01 的共享骨架](U01-shared-layout.md)。U00 的本页版本已确认。
- **实施范围**　`plugins/mail/src/ui` 界面层；删除被替代的页签式首页与相关样式。

当前实现与参考：[MailModule](../../../../../../../../plugins/mail/src/ui/MailModule.tsx#L45) · [one-mail 邮箱工作区](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/features/mailbox/mailbox-workspace/mailbox-workspace-view.tsx)。

[复刻源码与绝对路径](../../feature_2026-11-30-program-workbench-wave/sources.md#工作台界面)

## 验收

- [ ] 无邮箱、一个 IMAP 邮箱、两个邮箱三种状态与 one-mail 同状态截图逐区对照，偏差逐条有理由。
- [x] 收信、阅读、回复、写信、搜索、草稿、发件箱的既有能力在新界面中均可达；one-mail 有而 Engine 不支持的入口不出现。
- [x] 按 Q1 裁定直接移植 one-mail 组件，改为 Huhu 命名、样式层与能力调用，在复用台账登记来源文件与固定提交。

## 验证入口

实施者逐文件运行受影响的定向单测，现有入口为[邮件分栏保存](../../../../../../../../plugins/mail/test/pane-save.test.tsx)。Lead 串行运行[两个账号与窄屏返回焦点](../../../../../../../../tests/e2e/workflows/mail.spec.ts)。在同一封邮件走完阅读、回复草稿、重开与焦点恢复。

[本票验收报告](../evidences/U06-mail.md)
