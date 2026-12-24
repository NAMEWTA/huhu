# task06.md A04 复审最小外科修复（关闭 M2 原文多发件人唯一性边界）

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gp`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gp`，`codex-impl-2`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task06.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task06.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report06.md`
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（当前分支 `feat/a04-mail-richtext`，父提交 `2fdeab776b9d44b6c3f6098530c98a9f0ff5c82d`）
- 接续依据 — 承接独立复审报告 `t1gm/report05.md`（仅余 M2 一项 Major）。

## 目标与修复要点

请阅读 `t1gm/report05.md` 中 M2 章节，做最小精准修复并追加干净提交：

1. **修复 `plugins/mail/src/engine/public-mail.ts`（及必要辅助）**：
   - 在 `draftRecipient` 过滤地址**之前**核实原始 `From` 头数量与原始解析邮箱数量（含被 `draftRecipient` 过滤掉的合法/带特殊字符或引号的第二个邮箱，如 `From: a@example.test, second!tag@example.test` 或 `"other box"@example.test`，以及多个 `From` 头或空组等情形）；仅当原始 `From` 头与原始邮箱数量严格唯一且该唯一地址通过校验时，才输出跨账号匹配所用的 `from`。
   - 保持既有公开参与者过滤与 ENVELOPE 路径一致，不破坏已通过的 B1/M1/M3/M4/T1。
2. **补齐 M2 多发件人反例回归测试**：
   - 在 `plugins/mail/test/conversations-engine.test.ts` 的正常跨账号用例旁新增反例：同库 A、B，A 发件记录公开受理 B 和 `third@example.test`，B 收件箱存在同合法 `Message-ID` 的独立邮件（`From: a@example.test, second!tag@example.test`、`Sender: a@example.test`、`To: b@example.test, x@example.test`，以及引号邮箱对照），验证全库视图、B 单账号视图、大信下载前后（ENVELOPE 与原文路径一致）及联系人搜索下，B 副本均不得借入 `third@example.test` 且不得与 A 发件合并。

## 读写范围与产物

- 可写范围 — 仅限 `wt-slot-2` 内的 `plugins/mail/src/engine/public-mail.ts`（及紧邻必要辅助）与 `plugins/mail/test/conversations-engine.test.ts`（如需也可在 `sync-engine.test.ts` 补下载前后对照）。
- 预期产物 — 在 `feat/a04-mail-richtext` 追加干净提交（以 `2fdeab776b9d44b6c3f6098530c98a9f0ff5c82d` 为父提交，`git status --short` 为空），原子发布 `t1gp/report06.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。

## 验收与验证

- 经互斥锁逐文件串行运行 `conversations-engine.test.ts`、`sync-engine.test.ts`、`messages-engine.test.ts` 及本次改动文件的定向 Oxlint。
