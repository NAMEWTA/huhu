# task04.md A04 邮件富文本双轨发信、大信占位按需拉取与 K06 未知发信回查

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gp`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gp`，`codex-impl-2`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task04.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task04.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report04.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\04-mail-richtext-oversized-and-outbox-recovery.md`（验收报告由 Lead 维护）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（当前分支 `feat/a04-mail-richtext`，基线 `4c4800fe9`，直接父分支 `feat/workbench-delivery-integration`）
- 接续依据 — 新票 A04。

## 目标与输入

按 A04 原票（`04-mail-richtext-oversized-and-outbox-recovery.md`）、`spec.md`、`plugin-experience-blueprint.md`（B1/B2 与第二节第 8 条）与 `adversarial-review-codex-r2.md`（K06 邮件路径）完整交付：

1. **前置现代 Web 规范核查**：涉及前端 HTML/CSS/组件（如写信器与未知发信状态提示）时先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 执行相关 `search` / `retrieve`（含 HTML 清理与表单安全）。
2. **B1 富文本 HTML + 纯文本双轨发信**：
   - 从同一结构化草稿双轨输出：① 白名单标记的安全转义 HTML（严格转义文本，校验 URL 协议，拒 `javascript:`/`data:`/`file:` 等危险协议，禁止读本地文件或外网请求）；② 带可见 `href` 链接回退的可读纯文本（不丢失 `href`）。
   - 严保 `smtp.ts` 仅信封携 Bcc 与 `graph-send.ts` MIME 携 Bcc 各自语义，完整支持附件、回复与草稿。
   - Message-ID 改为使用发件人域名替代 `@huhu.local`。
3. **B2 >2 MiB 大信占位按需下载与自发自收归组**：
   - `imap-message.ts` 遇未缓存或缓存尺寸变化、未删除且超过 `MAX_IMAP_SOURCE_BYTES`（2 MiB）的邮件，不再静默跳过游标，而是先拉取元数据与安全摘要入列表占位，并支持按需下载完整源码、失败重试与离线说明（协调 `message-cache.ts` 缓存预算，区分可重抓远端正文与不可丢草稿/发件事实/同步进度）。
   - 修复 `conversations.ts` 扣掉本机账号后略过自发自收会话的问题，支持自发自收与多本机账号归组，且旧信回扫绝不误报新未读通知。
4. **K06 未知发信状态按原业务标识回查（绝不换键重发）**：
   - 发信已受理但响应丢失（网络断开/超时）时，UI 保留草稿并禁用盲目重发，禁止向普通能力传 `intentKey`。
   - 经原 `draftId + revision` 查询 `mail.outbox.list` → `mail.outbox.status` 找回 `operationId`，严格区分：`committed`（已确认投递，不重发）、`partial`（仅展示未送达收件人）、`not_sent`（证实未投递才解锁重试）与仍 `unknown`。
5. **修复草稿+分栏宽离开守卫取消保留原状与错域反馈**：
   - 保持草稿与分栏宽同时未决时的离开守卫取消后原状不丢；修复错域 `useWorkbenchFeedback("reminders")` 为正确邮件域。
6. **归位 6 个游离根文件（零兼容直替）**：
   - 将 `plugins/mail/src/` 根下 6 个游离文件（`desktop-attachments.ts`、`mail-ai.ts`、`mail-calendar.ts`、`mail-folder-visibility.ts`、`mail-html-tree.ts`、`mail-subset-limit.ts`）按宿主无关/引擎/UI 归属迁入 `src/shared/` 或 `src/engine/`，同步更新 `plugins/mail/package.json` 的 `exports` 及全仓导入，**不留旧路径兼容转发文件**。
7. **补全回归单测与 E2E spec**：
   - 为 B1、B2、K06、草稿守卫与错域修复补充高质量定向单测并逐文件跑通；
   - 在 `tests/e2e/workflows/` 补充或扩展对应的 Playwright E2E spec（仅编写不运行，在回执中列名供 Lead 串行执行）。

## 读写范围与产物

- 可写业务范围 — 仅限 `wt-slot-2` 内的 `plugins/mail/**` 及对应的 E2E spec（如 `tests/e2e/workflows/mail.spec.ts` 或新增独立 `tests/e2e/workflows/mail-outbox-recovery.spec.ts`）；若 6 个游离文件被 `apps/`/`packages/` 引用（核查 `git grep`），仅允许在对应调用处同步更新导入路径（如通过 `plugins/mail/package.json` 导出则无需改动外部文件）。
- 禁止改动 —
  - 严禁修改 `packages/kernel/src/dispatcher.ts` 对普通能力拒绝 `intentKey` 的校验；
  - 暂不拆解 `MailModule.tsx` 巨石与 1.5s 轮询事件化（归 A21）；
  - 严禁修改 `.agents/skills-hub/dev/changes/**`、严禁修改 `pnpm-lock.yaml`、严禁运行构建/E2E/全仓检查、严禁派发子 Agent。
- 预期产物 — 在 `feat/a04-mail-richtext` 分支形成干净提交（`git status --short` 为空），写入 `t1gp/report04.md` 并在终端输出路径。

## 验收与验证

- 所有定向单测在 `wt-slot-2` 通过互斥锁逐文件执行：
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run <单个测试文件>`
- 确认 `plugins/mail/src/` 根目录不再有 `.ts`/`.tsx` 游离文件（仅 `engine/`、`shared/`、`ui/`）。
- 运行附件 — 无。

## worker 执行约定

1. 核对 `manifest.tsv` 中 `t1gp` 指向 `task04.md` 且状态为 `active`。
2. 遵循零兼容直替与 `AGENTS.md`，完成后在 `feat/a04-mail-richtext` 提交干净改动，原子发布 `t1gp/report04.md`（留空 `## Lead 验收`，列出需由 Lead 执行的 E2E spec 与用例名），并在终端输出路径后保持空闲。
