# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1d8
- task — task07.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\task07.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1d8\report07.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-12-workbench-ui-ux\evidences\08-mail.md（预定位置，留给 Lead 维护）
- 执行结果 — done（U08 实施与用例已交回，待 Lead 整合、验证和验收）

## 成果与运行指针

Windows 本机 Core，HC_TERMINAL_ID=t1d8。核对 topic.md、manifest.tsv 的 active 行和 task07.md。检出 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，分支 alignment/ui。基准 a12de5aa34a6a0da2569f5d251b06b70ce7da732，本票提交 1499ee4744d4ce648057502ed58717400572d1c9。按指定环境变量工作，使用 git -c core.symlinks=false commit --only 逐路径提交。提交后本票 16 个路径无未提交改动。未合并、推送或清理，未动其他分工、业务报告和 .claude。无附件。

依据主树 tasks/08-mail.md、J09、B10–B11、D20、M04–M05、J18–J20、覆盖表 screens.md 及 P7 的 mail.js、modules.css。实现前按 zh-modern-web-guidance 完成 Modern Web Guidance 的 search 和 retrieve，查阅表单校验、焦点、对话框、键盘与输入法、容器布局及动效指南。沿用共享 SearchBox、Select、ActionMenu、DialogPresence、MasterDetailPane 及现有邮件缓存、账号、草稿和投递服务。

| 范围 | 变更文件及交付内容 |
| --- | --- |
| 功能栏 | packages/workbench-app/src/workbench.tsx 在邮件、账号、邮箱及缓存变化时刷新同一份邮箱摘要。复用功能栏圆点、提示和无障碍描述，未知数量仍不推测。 |
| 联系人 | plugins/mail/src/engine/conversations.ts 在分页前按公开参与者地址筛选，不搜索密送名单。现有跨邮箱正文和主题搜索、按时间筛选和原件定位继续独立工作。 |
| 已读与未读 | plugins/mail/src/engine/message-cache.ts、plugins/mail/src/engine/read-overrides.ts 增加工作台专用 mail.messages.markUnread，按账户、目录和本机消息标识更新缓存及投影，移除该信的已读覆盖，发布变化。plugins/mail/src/engine/accounts.ts、plugins/mail/src/engine/imap-message.ts 复用邮箱锁、UIDVALIDITY 和 UID 校验，增删 Seen 后回读确认。 |
| 工作区 | plugins/mail/src/ui/MailModule.tsx、plugins/mail/src/ui/MailPresentation.tsx、plugins/mail/src/ui/mail.css 调整可收缩搜索、固定写信、时间筛选、联系人层次、气泡、未读文字与圆点。加入逐封操作菜单、回复、地址复制及单栏读信时的写信和搜索入口。回复编辑器的呈现方式在打开时确定，切换联系人不会因内联与弹窗互换而重建。 |
| 读信和写信 | plugins/mail/src/ui/MailReader.tsx、plugins/mail/src/ui/MailComposer.tsx 提供手动切换、未获服务器确认时的本机提示和 IMAP 重试，避免当前正文可见时立即自动改回已读。发送按钮和正文快捷键共用收件人及主题校验，纯分隔符按空地址处理。确认页列出发件人、各组收件人、主题及附件数，初始焦点为取消发送。取消和 Esc 不触发提交。保留继续编辑、保存并关闭和明确丢弃。 |
| 引擎用例 | plugins/mail/test/fixtures/imap.ts、plugins/mail/test/messages-engine.test.ts、plugins/mail/test/conversations-engine.test.ts 覆盖回环 IMAP 加减标志、只读拒绝、旧定位、服务器未确认、刷新后未读摘要、账号隔离、跨页筛选和密送隔离。 |
| 工作流用例 | tests/e2e/workflows/mail-ux10.spec.ts 覆盖最后一封未读、圆点及提示、菜单 Esc、跨会话回复、切换文件夹后重开草稿和 390 像素触屏读信。tests/e2e/workflows/mail.spec.ts 补充本机 Graph 取消、无效地址、确认后单次投递、重试去重及带收件人和正文的附件草稿。 |

## 阻碍与接续

- 无需额外共享点。未接触真实邮箱，未启动测试服务或向外发信。用例使用回环 IMAP、Graph 和合成地址。Lead 仅用隔离夹具验收。已有账号步骤、认证、仅接收、计划、审批、重试和逐收件人结果沿用实际服务判断。
- IMAP 仅在回读确认后报告远端同步。未获确认及 Gmail、Graph 原生通道的手动未读保留在当前本机缓存，清除缓存后按服务端状态重新获取。未增加外部工具写权限。时间线没有为折叠邮件额外拉取正文来仿造预览，附件仍依原有阅读与草稿能力呈现。
- 待 Lead 在同一候选版本对照 P7 邮件十个桌面片段与 phone-mail，核对四主题浅暗、系统跟随、字号放大、默认与紧凑和触摸密度、减少动效、键盘与输入法、读屏名称、24/44 像素命中及九点遮挡。特别检查分隔条最窄处、699/700 和 920 像素断点、短屏、弹层焦点归还、网络中断、撤权、定时与审批。未作视觉或运行验收。

## 未运行的验证

按 task07 的 Lead 独占约定，本终端未运行单测、E2E、类型检查、lint、视觉取证、安装、构建、打包及其他验证。以下命令供 Lead 在满足资源门槛的整合检出中逐项串行执行，均未判定通过。

~~~powershell
pnpm exec vitest run plugins/mail/test/messages-engine.test.ts
pnpm exec vitest run plugins/mail/test/conversations-engine.test.ts
pnpm exec vitest run plugins/mail/test/tool-exposure.test.ts
pnpm exec vitest run plugins/mail/test/outbox-engine.test.ts
pnpm exec vitest run plugins/mail/test/motion-adoption.test.tsx
pnpm exec vitest run plugins/mail/test/composer-attachments.test.tsx
pnpm exec vitest run plugins/mail/test/pane-save.test.tsx
pnpm e2e tests/e2e/workflows/mail-ux10.spec.ts -g '邮件自动识别服务商，自动验证本机邮箱并在手机返回选中的往来'
pnpm e2e tests/e2e/workflows/mail.spec.ts -g '邮件无账户时显示单一空态|添加邮箱三步流程|邮箱账号行独立刷新与管理两个账号|邮件阅读按单封放行图片|工作台命令从首页打开邮件缓存搜索'
pnpm e2e tests/e2e/workflows/mail.spec.ts -g '写信拦截无效地址|Graph 发件箱在只接收期间停用重试|工作台手动同步触发 Graph 降权|Web 邮件往来按接受者分组'
pnpm e2e tests/e2e/workflows/mail.spec.ts -g '邮件草稿保存失败|桌面邮件用原生选择结果导入受管附件|窄屏 Web 工作台流式上传'
pnpm typecheck
~~~

## Lead 验收
Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/08-mail.md)。
