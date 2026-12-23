# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task04.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task04.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report04.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\04-mail-richtext-oversized-and-outbox-recovery.md`（由 Lead 维护）
- 执行结果 — done

## 成果与运行指针

- 已核对本机 `HC_TERMINAL_ID=t1gp`、`manifest.tsv` 的 `task04.md / active` 和上轮 `report03.md` 的 Lead 验收。Windows 工作目录 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，分支 `feat/a04-mail-richtext`，父提交 `4c4800fe99c692d84eb3a25a090021156e1dc6cb`，本轮提交 `916f304046933e7d89ddba2380c0ab4cf09423e4`。
- 变更仅在 `plugins/mail/**` 和 `tests/e2e/workflows/mail.spec.ts`。已核对暂存清单，`git diff --cached --check` 与提交后 `git diff HEAD^ HEAD --check` 均通过，`git status --short` 为空。无推送、无运行附件。未修改内核、锁文件、业务验收目录、1.5 秒轮询或 A21 的模块拆解。
- 实施前按 `zh-modern-web-guidance` 搜索 HTML 清理、表单安全、链接校验，取回 `sanitize-untrusted-html,forms,security,validate-origins`。核对离线原型和现有编辑器、发信与 IMAP 路径，沿用 Tiptap 文档、Nodemailer、ImapFlow、邮件缓存和发件箱回执。全部发送和同步验证均使用测试夹具。

### 行为与边界

1. B1 从冻结草稿一次生成 HTML 与纯文本。文本与属性转义，按白名单映射节点和标记，链接只接收 HTTP、HTTPS、mailto，纯文本补出自定义链接目标。忽略外部图片和任意编辑器属性，沿用禁止文件和 URL 读取的 MIME 配置。SMTP 的密送地址仅入信封，Graph 的密送地址进入提交的 MIME。保留回复线程头、附件和重试冻结语义。Message-ID 采用发件人邮箱域名，并同步调整回执及投影校验。
2. B2 对未缓存或大小变化且未删除的大信保存公开信封摘要和 `pendingBytes`，列表标出待下载。本地原文与正文读取返回 `download-required`，不会自动下载或把空占位当作正文。新增仅工作台可用的 `mail.messages.downloadSource`，按账号、文件夹和原消息定位串行只读抓取，核对账号版本、UIDVALIDITY、UID、删除标志和完整字节数，版本化写回。失败保留摘要，阅读器提供离线说明和重试。已下载的同一内容可直接回读。
3. IMAP 自动同步保留最近 200 封窗口和 18 MiB 正文预算（24 MiB Base64 字符）。预算不足时仅把可重抓的正文降为占位，保留消息标识、读信状态与同步进度。单封主动下载本身超过预算时允许额外保留这一封，下一次主动下载可将它降回占位，因此磁盘和内存用量会随该信大小增加。草稿、发件记录不参与回收。回扫限定当前窗口，旧 UID 不触发新到通知。全为本机账号的公开往来按本机参与地址归组，保留密送与未受理收件人的隔离。
4. K06 在网络中断、超时未知或缺少操作标识时保留写信内容，禁用再次提交和定时发送。按原 `draftId + revision` 先从 `mail.outbox.list` 筛出唯一原始记录，再以 `operationId` 调 `mail.outbox.status` 复核身份。已接受转入原记录，部分接受只提示未达地址，明确未投递才按发件箱的可重试集合进入人工重试。记录缺失、版本不符、仍在发送或仍未知均仅允许回查。未向普通能力传 `intentKey`。
5. 离开守卫在保存草稿前先核对分栏写入和取消信号，退出前再收齐期间新增的宽度保存。取消时保留编辑内容、栏宽和重试入口。工作区及时间线两处反馈改归 `mail`。
6. 六个根文件迁至 `src/shared/`，已更新包导出和直接导入。全仓核对外部产品调用均沿用包导出。无旧路径转发，`plugins/mail/src/` 根下仅 `engine/`、`shared/`、`ui/`。

### 定向验证

在上述基线的 A04 工作区逐文件验证，改动后复跑相应用例。Windows 每次启动前检查可用物理内存、C 和 D 卷，均满足门槛。Git for Windows 的 `df -i` 对 NTFS 显示 `-`，无 inode 使用率。使用共享互斥锁，以下命令的文件参数每次只代入一个路径。

```powershell
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run <单个测试文件>
```

| 单个测试文件 | 通过 | 主要场景 |
| --- | ---: | --- |
| `plugins/mail/test/outbox-engine.test.ts` | 20 | SMTP 实际 MIME、链接与非法协议、附件、密送、线程、并发防重及明确拒收后的选择性重试 |
| `plugins/mail/test/oauth-engine.test.ts` | 16 | Graph 实际 MIME、附件、密送、响应丢失、OAuth 与同步恢复 |
| `plugins/mail/test/sync-engine.test.ts` | 2 | 大信、删除、旧信回扫、断网重试、完整字节回读、大小变化、换代和通知 |
| `plugins/mail/test/conversations-engine.test.ts` | 1 | 自发自收、多个本机账号、密送隔离、分页、搜索及原始定位 |
| `plugins/mail/test/messages-engine.test.ts` | 5 | 双账号同 UID、已读状态、重开、换代和目录缓存隔离 |
| `plugins/mail/test/tool-exposure.test.ts` | 5 | 静态描述符、下载能力禁止外授、CLI 与 HTTP MCP 开放撤销和整库包恢复 |
| `plugins/mail/test/composer-attachments.test.tsx` | 8 | 附件行为与已接受、部分、未投递、缺记录、未知、超时发送中、标识或版本不符的回查 |
| `plugins/mail/test/pane-save.test.tsx` | 9 | 守卫取消、编辑与宽度同时未决、反馈域和恢复 |
| `plugins/mail/test/search-dialog.test.tsx` | 3 | 阅读器离线占位、重试回读、搜索与引用 |
| 合计 | 69 | 最终失败 0，跳过 0，仍在执行 0 |

首轮失败与复验依据如下。

- `sync-engine.test.ts` 新用例与原用例的 `pending` 同名，收集失败。改名为 `placeholder` 后 2/2 通过。
- `pane-save.test.tsx` 初次 8/9，反馈监测误挂到 `@huhu/workbench`。核对组件实际从 `@huhu/ui` 引入后修正监测，9/9 通过。
- `tool-exposure.test.ts` 初次 2/5。能力名预期顺序未与排序后的目录一致，已修正。另两例在长临时路径的恢复副本上执行 `ssh.hosts.unlock` 返回 `SSH_AUTH_FAILED / credential-storage-failed`。仅把本次测试进程的 `TEMP` 和 `TMP` 从 `D:\Document\code\huhu\temp\win-tmp` 改到 `D:\tmp` 后整文件 5/5 通过，未改 SSH 实现及权限校验。建议 Windows 验收沿用短临时目录。未单独定位长路径下的底层系统错误。

## 阻碍与接续

无待解业务阻碍。按实施者范围，未运行 E2E、构建、打包、全仓类型检查、lint、knip 或视觉取证。下列新增 Playwright 用例仅编写，由 Lead 在整合版本上按资源和桌面隔离规则串行验收。

```powershell
pnpm e2e tests/e2e/workflows/mail.spec.ts -g '富文本发信已受理但响应丢失时保留草稿，按原版本回查且只投递一次'
pnpm e2e tests/e2e/workflows/mail.spec.ts -g 'IMAP 大信仅缓存摘要，断网保留占位并可重试下载完整正文'
```

## Lead 验收

- 清单决定：已核对提交 `916f30404` 与独立审查报告 [t1gm/report04.md](../t1gm/report04.md)（`REQUEST_CHANGES`：1 Blocker + 4 Major + 1 Minor）。暂不合入整合分支，现派发 `t1gp/task05.md` 逐项返修并补齐回归测试后复审。
