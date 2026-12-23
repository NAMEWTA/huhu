# task05.md A04 返修独立只读复审（`feat/a04-mail-richtext`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gm`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gm`，`codex-review-1`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task05.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\task05.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report05.md`
- 工作目录 — `D:\Document\code\huhu`（只读复审，严禁改写任何工作树文件）

## 复审范围与核对重点

- 实施者：`t1gp`（`wt-slot-2`，分支 `feat/a04-mail-richtext`）
- 返修差异范围：`916f304046933e7d89ddba2380c0ab4cf09423e4..2fdeab776b9d44b6c3f6098530c98a9f0ff5c82d`
- 承接首审报告 `t1gm/report04.md` 与实施返修回执 `t1gp/report05.md`。
- 请逐项复核首审全部 6 项问题是否彻底关闭且无新引入回归：
  1. **B1（Blocker）**：超长 URL 百分号编码后纯文本与 HTML 均在首次落盘/传输前校验并走 `parseOutboxRecord`，拒单不残留坏记录，不阻断后续正常发信与查询。
  2. **M1（Major）**：IMAP 满窗按实际最新 200 封序号范围判定缺口并有界回扫，UID 150 恢复可见且可下载、UID 1 移出、仅新到未读 201 触发通知。
  3. **M2（Major）**：本机跨账号收件副本仅在核实发信账号、唯一公开 From、原 Message-ID 与本机收件方公开受理关系后沿用已受理公开参与者，剔除未受理外部地址 `X`，不破坏独立账号同 ID 隔离与密送保密。
  4. **M3（Major）**：`(vaultId, draftId, revision)` 持久保存未决标记（不含正文/地址/回执），关闭重开在列表失败/空/过期下仍禁发禁定时并继续回查，卸载/切库取消请求并忽略晚到响应。
  5. **M4（Major）**：无有效公开地址大信下载前后与刷新后均沿用所属账号兜底，可列出、定位与回读，不泄漏密送。
  6. **T1（Minor）**：`TIMEOUT`、晚到响应、真实定时计划入口、分栏取消成功/失败分离与 E2E 状态阻塞断言均有效到位。
  7. **范围与规范**：仅改动 `plugins/mail/**` 与 `tests/e2e/workflows/mail.spec.ts`；无兼容别名、无新增 `any`/TODO、无越界改动。

## 交付要求

- 给出明确首行 `APPROVE` / `REQUEST_CHANGES` 结论，逐项确认 B1/M1/M2/M3/M4/T1 状态及是否发现新问题。
- 原子发布 `t1gm/report05.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写任何源码、提交或派发子 Agent。
