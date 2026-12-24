REQUEST_CHANGES

# A04 邮件独立只读审查

- 审查者 `t1gm / codex-review-1`，任务 `t1gm/task04.md`。Windows，`feat/a04-mail-richtext`，审查范围 `4c4800fe99c692d84eb3a25a090021156e1dc6cb..916f304046933e7d89ddba2380c0ab4cf09423e4`。以下行号均指后者。
- 依据为 A04 原票、spec 第一至二节、体验蓝图 B1/B2 与第二节第 8 条、对抗复审 K06、根 AGENTS.md 和实施派发约定。核对了实施回执与实际差异。
- 结论为 1 项 Blocker、4 项 Major、1 项 Minor。建议修复后复审。前三个反例经内存探针复现，其余为静态路径推演。

## Blocker

### B1　合法草稿可写出发件箱自身无法读取的投递记录

`plugins/mail/src/engine/drafts.ts:25,322-335`、`plugins/mail/src/engine/draft-content.ts:30-32,64-67,75-86`、`plugins/mail/src/engine/outbox.ts:114-123,188-199,314-342`、`plugins/mail/src/engine/outbox-storage.ts:28,67-73,148-154,200-218`。

用 `mail.drafts.save` 支持的 doc → paragraph → text，标签为 `link`，link 的 href 为 `https://example.test/` 拼接 240000 个“文”。文档 JSON 为 720156 字节，草稿校验通过。URL.href 百分号编码后，纯文本长 2160029，超过发件记录 text 上限 2097152。内存运行原渲染和回读校验，短链接对照成功，长链接在 `parseOutboxRecord` 报 `text / too_big`。

claim 将该记录直接序列化落盘，随后启动投递。读端才执行 schema 校验，导致原记录不能回查。list 及另一份新草稿 submit 都会遍历 records，遇到这条即失败。即使传输端拒绝该信，坏记录仍可阻断其他草稿发送。应在首次写入和任何传输之前保证冻结记录可回读，统一渲染与存储边界。回归应同时断言超限不能留下坏记录、后续正常邮件可发送和查询。

## Major

### M1　IMAP 满窗时把窗口外旧 UID 计入总数，漏掉窗口内大信

`plugins/mail/src/engine/imap-message.ts:39-51,67-86,93-109`、`plugins/mail/src/engine/message-cache.ts:892-897,910-940`、`plugins/mail/test/sync-engine.test.ts:230-249`。

UID 1–200 首轮同步时 150 带删除标志，故 through=200、缓存 199 条。下一轮撤销 150 的删除标志并新增 201，150 大小为 3000000 字节。旧 199 条加新增 1 条满足 rows.length=200，跳过回扫。用假 IMAP 客户端连跑两轮原 fetchImapMessages，均得到 through=201、200 条、包含 UID 1、缺少 UID 150。最新 200 封的实际序号范围为 2–201。只要数量维持满窗，150 就得不到占位。现有三封信测试只走未满窗分支。

应按当前窗口内已覆盖的序号判定缺口，保持回扫有界。补测同时恢复旧信和到达新信，确认 150 可下载、1 移出、仅新到未读 201 可触发通知。

### M2　本机跨账号收件副本将未受理地址单列为联系人

`plugins/mail/src/engine/smtp.ts:72-77`、`plugins/mail/src/engine/outbox-storage.ts:97-104`、`plugins/mail/src/engine/mail-copies.ts:8-10`、`plugins/mail/src/engine/conversations.ts:75-100,235-240,257-278`、`plugins/mail/test/conversations-engine.test.ts:332-336`。

本机 A 将 B（同库）与外部 X 同列 To。SMTP 只接受 B，B 的原始公开头仍有 A、B、X。A 的发件记录按受理结果归入 [A,B]。副本键含 accountId，B 的同 Message-ID 收件副本匹配不到 A 的投递事实，剔除本机地址后只剩 X。内存运行原归组函数实际产生 [X] 和 [A,B] 两组。单选 B 时第 273 行还会提前排除 A 的投递事实。这里的问题是 X 成为会话参与者，发件人查看逐地址失败状态本身是合理的。

在能核实发信账号、原信标识和本机收件方受理关系时，让收件副本沿用已受理公开集合，保留独立账号同 ID 的隔离。补测全库和 B 单账号两个视图，覆盖真实收件副本、部分拒收和 Bcc。现有新增用例只构造了发件记录。

### M3　未知发信关闭再打开后可再次点击发送

`plugins/mail/src/ui/MailComposer.tsx:126,235-238,328-334,359-369,426-429,446-450,749-754`、`plugins/mail/src/ui/MailModule.tsx:141-142,340-352,584-592,767,954-971`、`plugins/mail/src/engine/outbox.ts:114-123`。

先让发件列表返回空，再让 submit 已受理但响应丢失，持续阻断 list，保留草稿读写可用。首次回查失败后编辑器内正确禁发。persist 已清除 dirty，关闭即卸载仅存在于组件内的 recovery。重新打开只查 drafts.get，列表缺失或沿用空缓存都会令 previousDelivery=false。此时可再次确认发送，定时计划的 writable 也重新为真。引擎同版本命中原记录会返回原回执，已有同草稿记录也有拦截，未据此断言已发生二次实际投递。问题是 UI 放行盲目提交并失去原版本回查入口。

应按资料库、draftId 与原 revision 保留未决状态，重开后继续回查，缺记录、列表错误或旧缓存均不能解除未决状态。补测关闭重开、账号切换、回查失败再恢复，断言只有一次 submit、无法新增定时发送、最终定位原回执。

### M4　无有效公开地址的大信下载成功后从会话消失

`plugins/mail/src/engine/public-mail.ts:9-23,36-44`、`plugins/mail/src/engine/message-cache.ts:283-288,1294-1302`、`plugins/mail/src/engine/conversations.ts:95-100,259-261`、`plugins/mail/src/ui/MailModule.tsx:313-315,1181,1557`。

给一封超过 2 MiB 的邮件提供空 ENVELOPE，原文含 Subject 和正文但无可解析的 From、To、Cc。占位阶段使用所属邮箱兜底，可打开下载。写回后 participants 仍为空，pendingBytes 被删除，兜底条件失效。mail-message 触发刷新后，归组第 95 行直接丢弃该条，用户无法再从会话打开已下载的信。应在没有公开地址时保持可定位的所属账号兜底，避免使用 Bcc。补测下载前后及刷新后的列表、定位、正文回读。

## Minor

### T1　回查与取消测试存在未隔离的条件

`plugins/mail/test/composer-attachments.test.tsx:17-42,53,157-210` 将定时计划替换为空组件，sending 使用 INTERNAL 加 unknown 详情，未实际覆盖 TIMEOUT；同一实例内的断言不会发现 M3。`plugins/mail/test/pane-save.test.tsx:207-218` 同时取消和返回宽度写入失败，去掉取消判断仍可因失败拒绝离开。应独立覆盖取消后宽度写入成功、超时码、回查晚到和计划入口。

`tests/e2e/workflows/mail.spec.ts:330-364` 能验证真实 submit 后丢响应、最终结果、单次投递和 MIME；list 和 status 的统计覆盖整页，后台刷新与打开投递详情也能贡献请求。建议单独阻塞恢复阶段的 status，断言复核前编辑器仍在且禁发，再放行。大信用例第 370–432 行核对了失败重试、正文附件、原文字节及抓取次数。两条 E2E 均未在本次审查中运行。

## 其余核对

- **B1**　`plugins/mail/src/engine/draft-content.ts:48-99` 仅输出白名单标签、转义文本和属性，链接限 http、https、mailto，不传任意节点属性。`smtp.ts:72-77` 密送仅入信封，`graph-send.ts:6-13` 保留 MIME Bcc，两端禁用文件和 URL 读取。`outbox.ts:295-320,355-370` 使用冻结内容、附件及回复头。域名来自发件地址，`account-definition.ts:21` 与 `outbox-storage.ts:14-17` 校验邮箱和标识，缺域或无效地址不能正常入库。未见生产代码残留固定域。
- **B2**　`plugins/mail/huhu-plugin.json:46`、`plugins/mail/src/engine/registration.ts:59,117`、`message-cache.ts:451-462,1197-1198,1233-1237,1271-1307`、`imap-message.ts:122-142` 对应下载声明、注册、仅工作台、禁止外授、占位读取、串行重读、账号版本及 UIDVALIDITY、UID、删除与尺寸校验。旧 UID 通知受第 937 行水位限制。`message-cache.ts:61-77` 只清可重抓正文，保留摘要和游标，未触及草稿或发件事实。18 MiB 是自动预算，单封主动下载超限时可额外保留一封，未见该单封独立上限，需留意峰值内存和磁盘。
- **K06**　`plugins/mail/src/ui/outbox-recovery.ts:9-38` 未传 intentKey。list 当前返回完整集合，无分页截断。严格筛唯一同版本原记录并复核 status 身份。已受理、部分失败、明确未达与未知分流，部分仅列未达，人工重试入口检查可重试集合。查询异常保留 unknown。`MailModule.tsx:132,211-219` 按库重建，忙时守卫拒绝离开。回查未显式传递取消信号或在 await 后校验当前实例，未实测强制切库晚到，未认定跨库写入。
- **守卫与规范**　`plugins/mail/src/ui/MailModule.tsx:201,211-219,1534` 在草稿检查前后等待分栏保存并检查取消，两处反馈均属 mail。六个文件均直接移至 shared，`plugins/mail/package.json:9` 同步桌面附件导出，外部消费者使用包入口。src 根无遗留 ts/tsx、旧路径转发或 engine/shared 引入 @huhu/ui。44 个差异文件均在指定范围，未见新增 any 类型、TODO、兼容分支或内核修改。下载后解析失败沿用旧公开摘要，回查错误按未知处理，未把错误当作送达证据。

## 验证范围

Windows 上执行 git status、git diff --check、差异与调用方检索，检查目标 HEAD 和工作区。使用串行验证槽以 Node 24.21.0 从该提交对应的干净检出读取 TypeScript，内存转译相关函数，输入合成草稿、候选副本与假 IMAP 响应。首次探针的错误打印假定存在嵌套 Zod 错误而中止，改为打印实际 issue 后三项反例均复现。无实际发信、联网抓信、资料库写入、源码修改或提交。未运行 Vitest、Playwright、构建、类型检查或 lint。实施者回执记载 9 文件 69 例最终通过，未作为独立运行结果。无仍在执行的验证。

## Lead 验收

- 清单决定：`done`（采纳全部审查结论：B1 Blocker + M1/M2/M3/M4 Major + T1 Minor；已派发 `t1gp/task05.md` 在 `feat/a04-mail-richtext` 逐项修复并补回归测试，完成后复审）。
