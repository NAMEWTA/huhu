# task01.md 实施票 16 与 17：邮件与账本模块全面减噪、披露统一、字阶与 Vault 时间对齐

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g4`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g4`（`codex-impl-d`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g4\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g4\report01.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/16-mail.md` 与 `tasks/17-ledger.md`
- Lead 回告方式 — 外部 Lead，发布 `report01.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 票 01 已交付 `@huhu/ui` 导出的 `Disclosure`、`formatVaultInstant` 与 Orca 共享字阶

## 目标与输入

完整实施票据 `tasks/16-mail.md`（12 处披露 + 压缩排版 + 统一时间）与 `tasks/17-ledger.md`（10 处披露 + 保留业务日/来源时区 + 统一字阶）：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/16-mail.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/17-ledger.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/audit.md`（全仓 53 处披露表中的 12 处邮件与 10 处账本，以及时间/标题清单）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/design.md`（§01、§04、§05）
   - `AGENTS.md`（CSS 层/类名/颜色/作者策略，所有按钮控件从 `@huhu/ui/controls` 导入）
2. 核心交付内容：
   - **邮件（`plugins/mail/**`，12 处披露全清理 + 紧凑排版 + 统一时间）**：
     - 彻底消除 12 处原生 `<details>`：
       - D（改用 `@huhu/ui` `Disclosure`）：`mail-html.tsx:86`（正文引用，不改来信原文）、`MailAccountDialog.tsx:504`（收发服务器，自定义 IMAP 默认展开）、`MailAiSettings.tsx:75`、`MailCacheSettings.tsx:42`、`MailReader.tsx:33`（引用与签名）、`MailSubsetSettings.tsx:159`、`MailSyncSettings.tsx:29,42`。
       - P（改用锚定浮层/Popover）：`MailAccountDialog.tsx:522`（配置指南）。
       - R（结构化属性/行展开）：`MailComposer.tsx:518`（地址与主题）、`MailDraftPlans.tsx:24`（定时发送，接统一计划排期摘要）。
       - X（删技术详情）：`MailOutbox.tsx:127`（去掉技术详情折叠，保留清晰的失败原因与重试）。
     - 压缩 `MailModule.tsx` 头部与列表标题冗余字号，对齐 Orca 共享字阶；`MailPresentation.tsx` 时刻显示统一接入 `formatVaultInstant`（不改动邮件原文内容）。
     - 严禁触碰或删除邮件 IMAP INBOX（它不是收件箱插件！）。
   - **账本（`plugins/ledger/**`，10 处披露全清理 + 保留业务日/来源时区 + 统一字阶）**：
     - 彻底消除 10 处原生 `<details>`：
       - R：`Backups.tsx:265`（清晰展示第三方 CSV/HomiBook 导入来源时区，与账本业务日区分）。
       - P：`Records.tsx:480`（更多筛选用锚定浮层/Popover，按钮回显已选筛选数）。
       - D（改用 `@huhu/ui` `Disclosure`）：`Recurring.tsx:210`（期次与回执）、`ReportCharts.tsx:53,105,163,220,256,294`（6 处图表数据表与评分依据，保留键盘可读）、`Reports.tsx:225`（每日收支数据表）。
     - 收敛 `plugins/ledger/src/ui/ledger.css` 与组件中过大的标题字号，保留业务日与最小单位金额不变量。
   - **同步更新 `plugins/mail/test/` 与 `plugins/ledger/test/` 受影响单测**（如原先查找 `<details>`/`<summary>` 的断言同步更新为 `Disclosure` 按钮/aria-expanded 断言）。

## 读写范围与产物

- 可写业务范围（严格限定）：
  - `plugins/mail/**`
  - `plugins/ledger/**`
- 禁止改动：
  - **严禁触碰** `packages/**`、`plugins/homecli/**`、`plugins/tasks/**`、`plugins/ssh/**`、`plugins/notes/**`、`apps/**`。
  - **不要执行 `git commit`**，**不要运行 `vitest`/`typecheck`/`lint`/`build`**（由 Lead 串行统一执行）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g4`，完成后发布 `report01.md` 并在终端回告绝对路径与摘要后等待。
