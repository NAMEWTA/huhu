# task06.md A07 二轮外科修复独立终审（`feat/a07-tasks-conflict-drafts`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gq`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gq`，`codex-review-2`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task06.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\task06.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\report06.md`
- 工作目录 — `D:\Document\code\huhu`（只读复审，严禁改写任何工作树文件）

## 复审范围与核对重点

- 实施者：`t1gn`（`wt-slot-1`，分支 `feat/a07-tasks-conflict-drafts`）
- 差异范围：`21c49f05fb474118fa5536ec263998c89bd4ea90..ee445098e13e5046cd779270769f3da09393e3ae`（4 文件，+247 / -55）
- 承接 `t1gq/report05.md`（首审 7 项原反例均关闭，仅余 R1/R2/R3/R4）与 `t1gn/report08.md`。
- 请逐项复核 R1（跨库退出守卫区分切库返回与关窗销毁，真实 `checkExitParticipants` 验证）、R2（另存动态取当前最新稿、编辑/采用/放弃清除旧提示及过时回执）、R3（已删除任务 `NOT_FOUND` 经 `ConfirmDialog` 明确确认放弃本地续办记录释放新建入口、不重发 `tasks.create`）、R4（递增 `createPlanIntentId` 桩比对实际键），并确认无新增回归或越界改动。

## 交付要求

- 给出明确首行 `APPROVE` / `REQUEST_CHANGES` 结论，原子发布 `t1gq/report06.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写源码、提交或派发子 Agent。
