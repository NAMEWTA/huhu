# task05.md A04 审查返修（关闭 B1 Blocker、M1–M4 Major 与 T1 Minor）

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gp`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gp`，`codex-impl-2`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task05.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task05.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report05.md`
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（当前分支 `feat/a04-mail-richtext`，基线为上轮提交 `916f304046933e7d89ddba2380c0ab4cf09423e4`）
- 接续依据 — 承接独立审查报告 `t1gm/report04.md`（`REQUEST_CHANGES`）。

## 目标与修复清单（全部关闭并补回归测试）

请逐项阅读 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report04.md`，在 `feat/a04-mail-richtext` 上追加干净提交完整修复以下 6 项：

1. **B1（Blocker）— 冻结发件记录写入/发送前统一校验与可回读保证**：
   - 在任何发件箱记录写入磁盘或启动传输之前，强制按 `parseOutboxRecord` 同一边界/schema 校验渲染后的冻结记录（含 URL 百分号编码后纯文本与 HTML 长度上限），超限时明确拒绝且**绝不落盘坏记录、不阻断后续正常草稿的发送与列表查询**。
   - 补回归单测：构造 `https://example.test/` + 超长多字节字符链接触发百分号编码超限草稿，验证提交明确拒绝、发件箱未残留坏记录、后续正常草稿可正常发送和查询。
2. **M1（Major）— IMAP 满窗回扫按当前窗口覆盖判定缺口**：
   - 修复 `imap-message.ts` / `message-cache.ts` 将窗口外旧 UID（如 UID 1）计入满窗数量导致跳过回扫的问题，改为按当前最新窗口实际覆盖序号判定缺口，同时保持回扫有界且旧 UID 不触发新到通知。
   - 补回归单测：模拟 1–200 首轮同步（UID 150 带 `\Deleted`）→ 次轮撤销 150 删除标志（且大小为 3 MiB）并新增未读 UID 201，验证最新窗口为 2–201、UID 150 获得占位且可下载、UID 1 移出、仅新到未读 201 触发通知。
3. **M2（Major）— 本机跨账号收件副本不把未受理外部地址列为会话联系人**：
   - 修复 `conversations.ts` / `mail-copies.ts`：当可核实同库发信账号、原 `Message-ID` 与本机收件方受理关系时，收件副本沿用已受理公开参与者集合（剔除外部未受理地址 `X`，仍保留独立账号同 ID 隔离及发件人逐地址失败明细、不泄漏密送）。
   - 补回归单测：覆盖真实收件副本、全库视图与收件方 B 单账号视图、部分拒收与 Bcc，断言 `X` 不成为会话参与者。
4. **M3（Major）— 未知发信状态按 `(vaultId, draftId, revision)` 持久保留，关闭重开仍禁发并继续回查**：
   - 修复 `MailComposer.tsx` / `MailModule.tsx` / `outbox-recovery.ts`：未决发信状态不得仅保存在可卸载组件 state 内，改为按 `(vaultId, draftId, revision)` 保持（含取消信号/切库或卸载后丢弃晚到回查响应）；关闭再打开同一草稿且 `list` 失败、为空或仍为旧缓存时，仍维持未决回查态，禁用发送与定时发送（`MailDraftPlans` `writable=false`），直到真正查实状态。
   - 补回归单测：覆盖关闭重开、切换账号/库、回查失败后再恢复，断言仅发生 1 次 `mail.outbox.submit`、无法新增定时发送、最终定位原回执。
5. **M4（Major）— 无有效公开地址的大信下载后仍保留可定位会话**：
   - 修复 `conversations.ts` / `public-mail.ts`：当下载完的大信无任何可解析公开 From/To/Cc 时，继续沿用所属账号兜底（绝不使用 Bcc），不从会话列表消失。
   - 补回归单测：空 `ENVELOPE` 且无公开头的大信下载前后及刷新后均在会话列表可见、可定位并可回读正文。
6. **T1（Minor）— 补强测试隔离与 E2E 断言**：
   - `composer-attachments.test.tsx` 显式覆盖 `TIMEOUT` 错误码、晚到回查响应与真实定时计划入口禁用态；
   - `pane-save.test.tsx` 独立覆盖“取消离开且宽度写入成功”分支（不再与宽度写入失败混测）；
   - `tests/e2e/workflows/mail.spec.ts` 在未知发信回查用例中先阻塞恢复阶段 `mail.outbox.status`，断言复核前编辑器仍打开且发送按钮禁用，放行后再断言定位原回执与单次投递。

## 读写范围与产物

- 可写范围 — 仅限 `wt-slot-2` 内的 `plugins/mail/**` 与 `tests/e2e/workflows/mail.spec.ts`。
- 禁止改动 — 同 `task04.md`（不改内核、不改锁文件、不改 `.agents/skills-hub/dev/changes/**`、不跑 E2E/构建/全仓检查、不派发子 Agent）。
- 预期产物 — 在 `feat/a04-mail-richtext` 上追加干净提交（以 `916f304046933e7d89ddba2380c0ab4cf09423e4` 为父提交，`git status --short` 为空），原子发布 `t1gp/report05.md`（留空 `## Lead 验收`），并在终端输出路径后保持空闲。

## 验收与验证

- 所有定向单测经互斥锁逐文件运行（对含 SSH 凭据恢复的 `tool-exposure.test.ts` 可沿用短临时目录 `D:\Document\code\huhu\temp\t` 并加 `$env:GIT_CEILING_DIRECTORIES = 'D:\Document\code\huhu\temp'`）：
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run plugins/mail/test/<单个文件>`
- 额外对本次改动的 `.ts`/`.tsx` 跑一次定向 Oxlint。
