# 派发回执

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task05.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task05.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report05.md`
- 业务验收报告 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\evidences\04-mail-richtext-oversized-and-outbox-recovery.md`（由 Lead 维护）
- 执行结果 — done

## 成果与运行指针

- 已核对 Windows 本机 `HC_TERMINAL_ID=t1gp`、清单 `task05.md / active`、`t1gm/report04.md` 的六项返修及 Lead 采纳意见。
- 工作目录 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，分支 `feat/a04-mail-richtext`。父提交 `916f304046933e7d89ddba2380c0ab4cf09423e4`，追加提交 `2fdeab776b9d44b6c3f6098530c98a9f0ff5c82d`。
- 核对过暂存清单，仅修改 `plugins/mail/**` 与 `tests/e2e/workflows/mail.spec.ts` 下的 16 个文件。`git diff --cached --check`、`git diff HEAD^ HEAD --check` 均通过，提交后 `git status --short` 为空。无内核、锁文件或业务验收目录修改，未推送，无运行附件。
- 实施前按 `zh-modern-web-guidance` 搜索浏览器状态保存与请求取消，取回 `js,dark-mode-toggle,security`。沿用现有草稿渲染、发件箱读写校验、ImapFlow、公开头解析、会话投影与写信器回查路径。仅使用测试夹具。

### 逐项返修与回归

| 审查项 | 改动和验证依据 |
| --- | --- |
| B1 | 纯文本与 HTML 分别按 2,097,152 个 UTF-16 码元的上限校验，纯文本和回读使用同一约束。所有写入先走 `parseOutboxRecord`，首次写入成功后才启动传输。测试将 `https://example.test/` 后接 240,000 个“文”，另用 430,000 个 & 验证 HTML 转义超限。两者均明确返回 `INVALID_INPUT / rendered-body-too-large`，SMTP 连接为 0，文件、列表与状态均无残留。后续正常草稿受理、只发生一次 DATA 且可查询，篡改版本的写入被拒绝且原记录完整。 |
| M1 | 按最新 200 封实际序号检查覆盖，只回扫有缺口的页，每页 25 封。沿用原水位通知判断。首轮 1–200 中 150 标记删除，次轮恢复为 3 MiB 并新增未读 201。核对两页 UID 恰为 2–201，150 有占位且下载原文一致，只有 201 新增通知。 |
| M2 | 核实有效的本机发件账号、唯一公开 From、原 Message-ID 和本机收件方公开受理关系，只有匹配唯一时才沿用已受理公开参与者。保留账号独立的副本标识。真实 IMAP 夹具收件副本在全库与 B 单账号均归入 A、B，外部拒收地址不参与归组，B 搜索无命中，密送不公开，发件方仍有逐地址失败明细。 |
| M3 | 以 `(vaultId, draftId, revision)` 保存未决标记，重开自动按原版本回查。列表失败、为空、过期或状态未查实期间禁止发送和新增计划。写信器及草稿详情均检查未决状态。切库或卸载取消请求并忽略晚到结果。浏览器存储只写身份键和标记，不保存正文、地址或回执。存储不可用时由内存保护当前页面内的重开，无法跨页面重载保留。 |
| M4 | 无有效公开地址时，IMAP 占位和下载后统一按所属邮箱定位。空 ENVELOPE、仅含密送地址的大信下载前、下载后和再刷新后均可列出、定位，正文可回读。 |
| T1 | 写信器使用真实定时计划入口，显式触发 TIMEOUT，关闭重开、换账号、切库晚到、不同版本和恢复路径共一次 submit、零次新增计划，定位原操作。分栏保存成功和失败分别覆盖取消离开。Playwright 用例阻塞原操作的 status，放行前检查编辑器可见且禁发，放行后核对选中的原主题、收件人结果、一次提交、一次投递及 MIME。E2E 仅修改脚本。 |

### 定向验证

Windows 上在本次提交对应的工作区差异逐文件串行运行。每次检查物理内存与 C、D 卷余量，NTFS 不提供 inode 用量。使用同一个互斥验证槽，命令中的单测文件依下表逐一替换。Oxlint 的 `$files` 为本次改动的 16 个 .ts / .tsx 文件。下列取文件命令在提交前运行，在已提交版本上复现时将 `HEAD` 换为 `HEAD^ HEAD`。

```powershell
$env:TEMP = 'D:\tmp'
$env:TMP = $env:TEMP
$env:GIT_CEILING_DIRECTORIES = 'D:\Document\code\huhu\temp'
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run plugins/mail/test/<单个文件>
$files = @(git diff --name-only --diff-filter=AM HEAD -- 'plugins/mail/*.ts' 'plugins/mail/*.tsx' 'tests/e2e/workflows/mail.spec.ts')
node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec oxlint -c oxlint.json @files
```

| 文件 | 最终通过 | 本轮核对重点 |
| --- | ---: | --- |
| `outbox-engine.test.ts` | 21/21 | 冻结记录、超限拒绝、后续受理和查询 |
| `sync-engine.test.ts` | 2/2 | 满窗回扫、旧信通知隔离、无公开地址大信 |
| `conversations-engine.test.ts` | 1/1 | 本机跨账号副本、部分受理和密送 |
| `composer-attachments.test.tsx` | 9/9 | TIMEOUT、重开、真实计划入口、取消和晚到回执 |
| `pane-save.test.tsx` | 10/10 | 取消离开与分栏写入成功、失败两分支 |
| 合计 | 43/43 | 最终失败 0，跳过 0，运行中 0 |

定向 Oxlint 通过，退出码 0。验证槽启动器提示 Node DEP0190 弃用警告。首轮 `outbox-engine.test.ts` 为 20/21，新增超限回归通过。原有「Engine 对两个来路只认领一次，冻结内容、密送信封和附件后只发一次 DATA」在投递断言完成后清理测试保护密钥时，`outbox-engine.test.ts:110` 的 `removed` 为 false。参考上一轮 Windows 临时路径问题，将进程临时目录由 `D:\Document\code\huhu\temp\win-tmp` 缩短到 `D:\tmp` 并设置上述 Git 查找边界后，整文件复验 21/21。未改清理断言或凭据逻辑，首次清理失败的底层原因未确认。

## 阻碍与接续

无待解实施阻碍。未运行 E2E、构建、打包、全仓类型检查、全仓 lint、knip 或视觉取证。请 Lead 在整合版本上按资源和桌面隔离规定串行验收以下两例。

```powershell
pnpm e2e tests/e2e/workflows/mail.spec.ts -g '富文本发信已受理但响应丢失时保留草稿，按原版本回查且只投递一次'
pnpm e2e tests/e2e/workflows/mail.spec.ts -g 'IMAP 大信仅缓存摘要，断网保留占位并可重试下载完整正文'
```

## Lead 验收

- 清单决定：复审 [t1gm/report05.md](../t1gm/report05.md) 确认 B1/M1/M3/M4/T1 五项关闭，仅 M2 在多发件人过滤前唯一性判定存在 1 项 Major。现派发 `t1gp/task06.md` 最小外科修复并补回归测试后复审。
