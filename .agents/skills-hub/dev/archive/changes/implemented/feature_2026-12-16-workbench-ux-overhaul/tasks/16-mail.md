# 16 邮件阅读、发信与账户配置减噪

**已确认，待实施。** 阅读引用、写信、定时发送和设置邮件账户时按需展开，失败仍能找到下一步。

- 对照[规格 V](../spec.md#v)及[决定 D09、D13](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 直接依赖[01](01-surface.md) 交付的共享时间、按钮披露和浮层。先按前票验收入口复核实际产物。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S16 字阶与变更](../prototype/index.html#S16)。S16 仅供字阶与密度对照，本模块未单独模拟，按审计逐项回到真实模块验收。
- 见[设计 `01、05`](../design.md)与[terminal.js](../prototype/js/terminal.js)、[shell.css](../prototype/css/shell.css) 的 rightPanel。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 plugins/mail/src/ui/ 的 MailAccountDialog、MailComposer、MailPresentation、MailDraftPlans、MailOutbox 等，逐项见审计。 [审计](../audit.md)记录了当前差距和调用方。

覆盖邮件的全部披露和时间。收发服务器自定义时展开并定位错误；指南用浮层。邮件正文引用保留原文，发件失败直接给原因和重试。定时发送仍走原调度契约。

按审计表的分类负责 `mail-html.tsx:86`、`MailAccountDialog.tsx:504`、`MailAccountDialog.tsx:522`、`MailAiSettings.tsx:75`、`MailCacheSettings.tsx:42`、`MailComposer.tsx:518`、`MailDraftPlans.tsx:24`、`MailOutbox.tsx:127`、`MailReader.tsx:33`、`MailSubsetSettings.tsx:159`、`MailSyncSettings.tsx:29`、`MailSyncSettings.tsx:42`。行号取自基线，合入前按符号复核。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/workbench.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 用离线夹具配置、自定义校验、收起展开引用、改草稿和进入定时发送，焦点与输入保留；设备英文下列表时间按库。
- [ ] 不向真实地址发信。用失败夹具核对发件箱可恢复，凭据不泄漏。删除 Inbox 后邮件收件夹及引用均可用。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run plugins/mail/test/account-dialog.test.tsx
pnpm exec vitest run plugins/mail/test/outbox-engine.test.ts
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/mail-ux10.spec.ts -g '邮件高级设置与失败发送保留输入'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
