# task06.md A04 M2 外科修复独立复审（`feat/a04-mail-richtext`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gm`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gm`，`codex-review-1`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task06.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\task06.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report06.md`
- 工作目录 — `D:\Document\code\huhu`（只读复审，严禁改写任何工作树文件）

## 复审范围与核对重点

- 实施者：`t1gp`（`wt-slot-2`，分支 `feat/a04-mail-richtext`）
- 差异范围：`2fdeab776b9d44b6c3f6098530c98a9f0ff5c82d..db49a893fa582a051fdae28d416afa2f0f7ef360`（2 文件，+74 / -1）
- 承接 `t1gm/report05.md`（仅余 M2）与 `t1gp/report06.md`。
- 请核实 `plugins/mail/src/engine/public-mail.ts` 是否在 `draftRecipient` 过滤前严格校验 `From` 头数量与原始邮箱数量（含 `second!tag@example.test`、引号邮箱、重复头、空头、空组），并检查 `conversations-engine.test.ts` 反例覆盖与无新引入问题。

## 交付要求

- 给出明确首行 `APPROVE` / `REQUEST_CHANGES` 结论，原子发布 `t1gm/report06.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写源码、提交或派发子 Agent。
