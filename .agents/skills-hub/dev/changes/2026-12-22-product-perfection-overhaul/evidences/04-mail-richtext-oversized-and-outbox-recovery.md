# A04 邮件富文本双轨发信、大信占位按需拉取与 K06 未知发信回查验收报告

- **原票**：[04-mail-richtext-oversized-and-outbox-recovery.md](../tasks/04-mail-richtext-oversized-and-outbox-recovery.md)
- **分支与提交链**：
  - 实施分支 `feat/a04-mail-richtext`（父分支 `feat/workbench-delivery-integration` 基线 `4c4800fe99c692d84eb3a25a090021156e1dc6cb`）：`916f304046933e7d89ddba2380c0ab4cf09423e4`（首版交付）→ `2fdeab776b9d44b6c3f6098530c98a9f0ff5c82d`（首审 6 项返修）→ 终提交 `db49a893fa582a051fdae28d416afa2f0f7ef360`（M2 原文多发件人唯一性修复）
  - 整合双亲合并提交：`2c4dc2cedd47b2c9cb6d9ca82797b68fe67fd74e`（`parents = be6249b42 db49a893f`，验证树 `b7db7855275a90f886f867d5c82d30e5a3a486e5`）
- **实施与独立审查回执**：
  - 实施（`t1gp` / `gpt-6.3-astra` `xhigh`）：[report04.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gp/report04.md) · [report05.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gp/report05.md) · [report06.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gp/report06.md)
  - 独立审查（`t1gm` / `gpt-6.3-astra` `high`）：首审 [report04.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report04.md)（`REQUEST_CHANGES`：B1 Blocker + M1–M4 Major + T1 Minor）→ 二审 [report05.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report05.md)（`REQUEST_CHANGES`：5 项关闭，仅余 M2 原文多发件人反例）→ 终审 [report06.md](../../../../tools/herdr-core/2026-12-22-workbench-delivery-program/t1gm/report06.md)（**`APPROVE`**，15 组独立内存反例全部通过，0 新问题）
- **平台与环境**：Windows 11 x64，Node `v24.21.0`，pnpm `12.10.1`，Vitest `3.2.7`，空闲 RAM `34.0+ GiB`。

## 交付与实测结果

1. **B1 富文本安全 HTML + 可读纯文本双轨发信**：
   - `plugins/mail/src/engine/draft-content.ts` 从冻结草稿一次生成白名单转义安全 HTML（协议限 `http`/`https`/`mailto`，忽略外图与任意属性，禁用本地文件与外网读取）及保留自定义 `href` 的可读纯文本；`Message-ID` 使用发件人邮箱域名。
   - 保持 `smtp.ts` 信封 Bcc 与 `graph-send.ts` MIME Bcc 各自语义及附件/回复线程头；`outbox.ts` / `outbox-storage.ts` 在落盘与传输前统一按 `2,097,152` UTF-16 码元上限及 `parseOutboxRecord` 校验，阻断超长 URL 百分号编码或 HTML 实体膨胀破坏发件箱（超限拒单零残留，后续正常草稿不受阻）。
2. **B2 >2 MiB 大信占位按需拉取与跨账号/自发自收归组**：
   - `imap-message.ts` / `message-cache.ts` 对未缓存或尺寸变化的 >2 MiB 大信保存公开摘要与 `pendingBytes` 占位；本地读返回 `download-required`；新增仅工作台可用、禁止外授（`exposable: false`）的 `mail.messages.downloadSource` 按需串行抓取并校验账号版本、UIDVALIDITY、UID、删除标志与字节数；满窗 200 封按实际窗口序号补缺回扫（每页 25 封），旧 UID 受水位限制不误报新到通知；18 MiB 正文预算仅回收可重抓正文，不删草稿与发件事实。
   - `conversations.ts` / `public-mail.ts` / `mail-copies.ts` 修复自发自收与本机跨账号公开往来归组：仅在原始 `From` 头与原始邮箱数量严格唯一且校验通过、匹配原 `Message-ID` 与本机收件受理关系时沿用已受理公开参与者（不带出未受理外部联系人，不破坏多发件人同 ID 独立归组，不泄漏密送）；无有效公开地址大信在下载前后与刷新后均沿用所属账号兜底可见。
3. **K06 未知发信状态回查、离开守卫与游离文件归位**：
   - `plugins/mail/src/ui/outbox-recovery.ts` / `MailComposer.tsx` / `MailModule.tsx` 在断网、`TIMEOUT` 或缺 `operationId` 时按 `(vaultId, draftId, revision)` 持久保留未决标记（不含正文/地址/回执），不向普通能力传 `intentKey`；关闭重开在列表失败/为空/过期下仍禁发与禁建定时计划（`MailDraftPlans`），按原版本经 `mail.outbox.list` → `mail.outbox.status` 复核身份并区分 `committed`、`partial`（仅列未达地址）、明确未投递与仍未知；卸载/切库取消并丢弃晚到响应。
   - 离开守卫在草稿保存前后核对分栏宽度保存与取消信号，取消时保留草稿与栏宽；两处错域反馈修正为 `useWorkbenchFeedback("mail")`。
   - 6 个游离根文件零兼容迁入 `plugins/mail/src/shared/`（`desktop-attachments.ts`、`mail-ai.ts`、`mail-calendar.ts`、`mail-folder-visibility.ts`、`mail-html-tree.ts`、`mail-subset-limit.ts`），`plugins/mail/src/` 根下仅保留 `engine/`、`shared/`、`ui/`。
4. **验证结果与待办边界**：
   - 实施者定向单测累计：首版 9 文件 **69/69 通过**；首审返修 5 文件 **43/43 通过** + 16 文件定向 Oxlint 通过；M2 外科修复 3 文件 **14/14 通过** + 2 文件定向 Oxlint 通过（0 失败，0 跳过；备注：`tool-exposure.test.ts` 与 `outbox-engine.test.ts` 在 Windows 深层临时路径曾遇 SSH 凭据存储/测试密钥清理失败，使用短临时目录 `D:\tmp` + `GIT_CEILING_DIRECTORIES` 后全绿）。
   - Lead 整合树 `wt-integration` @ `2c4dc2ced` 实跑核验：`node scripts/check-lint-rules.mjs`（91/91 + 规则删除反证通过）、`node scripts/check-css-classes.mjs`（1,738 类 / 55 例外通过）、`node scripts/check-css-duplicates.mjs`（27/27 通过）。
   - 新增 2 条 Playwright E2E 用例留待 Lead 在 Wave 1 组级门禁与 A24 串行执行：
     - `tests/e2e/workflows/mail.spec.ts`：`富文本发信已受理但响应丢失时保留草稿，按原版本回查且只投递一次`
     - `tests/e2e/workflows/mail.spec.ts`：`IMAP 大信仅缓存摘要，断网保留占位并可重试下载完整正文`

## 原实施分支结论

A04 全部交付与三轮独立审查闭环（终审 `APPROVE`），已双亲合入 `feat/workbench-delivery-integration`（`2c4dc2ced`），**验收通过**。

### Windows 整合复核 · 2026-12-23

首批 `wave1-e2e/a04-a10-mail.out.log` 运行 24 条，7 成功，17 失败。7 条缺少浏览器，在已有 Playwright 浏览器位置上以 `fix-mail-graph-web.out.log` 单独重跑 7/7，含原版本发信回查、Graph 停用与恢复。其余 10 条中 8 条在桌面创建 IMAP 账户时 `mail.accounts.save` 未返回成功，另 2 条等界面关闭失败。原实施分支的通过记录不能替代整合版验收。
12:42–12:45 在 `a9b99ddd4336aa48c5e1a9257b77fdc0a808abcb`（仅另有本批资料）重建版用 Win32 独立桌面、单 worker，在 `tests/e2e/workflows/mail.spec.ts` 中按 10 个用例前缀定向复跑，0 成功、10 失败、0 跳过。8 条在 `mail.accounts.save` 返回失败，2 条弹窗未关闭，后者的 error-context 均提示保存失败、检查本机凭据存储。完整选择器、输出、上下文均保留在主检出总编排临时目录 w1-mail-ten-01.json 和本批 A 临时目录 w1-mail-ten-01。尚未验证保存后的行为。引擎 account-setup.ts 的兜底消息会覆盖多种异常，不能由消息推断具体配额。需隔离核对测试适配器，并在干净 Windows 验证这些场景。
12:45:49 单槽、同一 Win32 独立桌面启动器和整合构建依赖，在仅有文档增量的 `5f879b47e` 以 `mail-local-storage-check.cjs` 核对引擎使用的 @napi-rs/keyring Entry。新建独立随机测试服务名，仅检查全新标记位并尝试写入 32 B 公开测试数据。初始空位检查通过，单次创建失败，返回 GenericFailure、Windows error code 8。未读写已有用户条目，没有成功写入的测试项。原件 `w1-mail-storage-01/out.log`。确认本机同接口存在写入失败，不把错误码或条目数当作配额证明。等待隔离的正常宿主或 Windows CI 原生用例，不下调断言。
## 2026-12-24 17:41 真实 Windows 复验（同产品范围，W1仍开）

[官方复验 attempt2](https://github.com/NAMEWTA/huhu/actions/runs/51554529426/attempts/2) source619、QA da500，Windows native 完整 mail.spec 22/24、0 skip。行1451分栏权限/离场保存/迟到读取8881ms失败，行1674草稿保存失败/重试/原草稿33809ms失败；原认证/投递等22项真实过，旧0/10不算当前。公开报告无原始断言或敏感内容，不能猜根因、需要同真实宿主查证两条。见[总交接](../../2026-12-22-workbench-delivery-program/handoff.md)。
