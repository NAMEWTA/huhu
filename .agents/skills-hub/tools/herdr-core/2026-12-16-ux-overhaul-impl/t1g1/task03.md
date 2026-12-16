# task03.md 实施票 02（B 部分）：全仓零兼容整域删除 `plugins/inbox` 并清理废弃 `DisclosureSummary`

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g1`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g1`（`codex-impl-a`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task03.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\task03.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\report03.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/02-create.md`（B 部分：全仓删除 Inbox 域 + 全仓 51 处 `<details>` 清零后清理 `DisclosureSummary`）
- Lead 回告方式 — 外部 Lead，发布 `report03.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 票 02 A 部分（全局 `+` 向下菜单 + 笔记「速记收集」模板 + Q5 快捷键）以及全部其他业务模块的 51 处原生 `<details>` 迁移均已完成并通过定向单测验收！

## 目标与输入

按 `AGENTS.md`「未发布阶段：不做任何兼容」与审计表 `audit.md` §S15，一次性彻底删除 `plugins/inbox` 功能域及其在全仓的全部残余引用，并同步清理已被全部替换的 `DisclosureSummary`：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/02-create.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/audit.md`（§S15 全七层表格、同名排除与 §全仓披露处置表）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§I、§G）
   - `t1g3/report02.md`（A 部分交接的 `workbench-app`、`AppShell`、`dashboard-quick.test.tsx` 等清理清单）
   - `AGENTS.md`（严禁保留旧格式读取器、迁移器、兼容别名、过渡开关；**不得删除任何用户项目文件或外部程序数据**）
2. 核心交付内容（全仓扫描确认无遗漏）：
   - **第一步（极其关键！）：先拆离 `CommentFrontmatterSchema`**
     - `packages/contracts/src/kinds/capture.ts` 中目前同时定义了 `CommentFrontmatterSchema` / `CommentFrontmatter`！
     - 先将 `CommentFrontmatterSchema` 和 `CommentFrontmatter` 完整迁移到新文件 `packages/contracts/src/kinds/comment.ts` 并在 `packages/contracts/src/kinds/index.ts` 继续导出，确保所有评论消费者（notes/tasks/vault/contracts）零回归，再删除 `capture.ts`！
   - **第二步：彻底删除 `plugins/inbox/` 整个目录**
     - 删除整个 `plugins/inbox/**`（包清单、引擎、UI、样式、测试、说明）。
   - **第三步：清理注册、契约、内核、Vault、工作台与 CLI/Desktop/MCP**（逐项对照 `audit.md` §S15 表格核实）：
     - `packages/contracts/**`：删除 `capture` kind、`KIND_NAMES` 中的 capture、`TaskOrigin`（若仅服务 inbox 则移除）、`public-host` / `home` / `archives` 中的 capture 路由、widget 映射与 `INBOX_ARCHIVE_COMMIT` / lookup。
     - `packages/kernel/**`：删除 `inbox.write` 权限、事件日志 capture 实体名、健康诊断与 Vault 统计中的 capture 计数。
     - `packages/vault/**`：删除 `semantic/repository.ts` 的 `cap` 前缀与 `index/vault-index.ts` 的捕获分支。
     - `apps/engine/{package.json,src/boot.ts}`：移除 `@huhu/plugin-inbox` 依赖、注册、激活、`home.summary` 中的 `inboxPending` 与 `enabled.inbox`。**注意：严禁触碰 `boot.ts` 第 435–478 行的 `homecli` / `codexDispatch` 配置！**
     - `packages/workbench-app/{package.json,src/workbench.tsx}`：移除 `@huhu/plugin-inbox`、`inboxUi` 注册、`onOpenCapture`、capture 搜索命中路由与跳转。
     - `packages/workbench/src/**`：移除 `AppShell.tsx` 的 `inboxPane` / `onOpenCapture`、`QuickCapture.tsx` 废弃的 inbox 残留、`HomeModule` / `HomeQuickActions` / `StoragePage` / `VaultPage` / `NotificationList` / `WorkbenchTourDialog` / `command-palette` / `i18n/zh-CN` / `engine-client/query` / `index.ts` 中的 inbox/capture 残留。
     - `apps/cli/src/main.ts`：删除 `inbox capture` 子命令及帮助文案。
     - `apps/desktop/electron.vite.config.ts`（及 `apps/desktop/package.json` 如有引用）：移除 `plugins/inbox` 相关配置。
   - **第四步：清理直接消费者、示例、技能、脚本与测试**：
     - `plugins/tasks/src/{engine/index.ts,ui/TaskDetail.tsx}`：清理 `inboxConversionId` / `inboxCaptureId` / `origin` 残留（**严禁触碰** `plugins/tasks/src/engine/{dispatch,agent-dispatch-executor}.ts`、`plugins/tasks/src/ui/{TaskEditor,execution-targets}.ts*`！）。
     - `plugins/notes/src/engine/{index.ts,service.ts,archives/**}`：清理 inbox 转换标识、专属回执与 `INBOX_ARCHIVE_COMMIT` / 查重分支。
     - `plugins/versioning/src/engine/sync.ts`：清理 `captures` 路径分支。
     - `plugins/automations/src/ui/NewPlanDialog.tsx`（及导出 `InboxScheduleDialog` 处，以及 `packages/workbench/src/task-automation-views*`）：移除收件整理模板与 `InboxScheduleDialog`（保留所有通用排期与任务提醒能力）。
     - `examples/**`、`skills/**`（如 `quick-clip`、`meeting-inbox`、`huhu-dev`/`huhu-guide` 文档与模板）、`README.md`、`scripts/**`（如 `check-css-classes`、`css-*-exceptions`、`css-duplicates-baseline`、启动/动效脚本里的 inbox 引用）。
     - 删除专属的 inbox 测试文件（`inbox-ux08`、`inbox-u06`、`inbox-selection-resize`、`inbox-long-list`、`compact-inbox`、`helpers/inbox-selection-probe` 等），更新 `apps/engine/test/**`、`packages/workbench/test/**`（含 `dashboard-quick.test.tsx`）、`tests/e2e/**` 中消费 inbox 或默认插件数的测试断言（重新核算剩余插件数与默认清单，不通过删掉跨模块测试来掩盖问题）。
   - **第五步：清理已被全部替换的 `DisclosureSummary` 与废弃原生 `<details>` CSS**：
     - 全仓核查确认除编辑器两处 K 项（`Accordion.tsx:26`、`Callout.tsx:118`）外已无任何产品 `<details>` / `<DisclosureSummary>` 调用后，从 `packages/ui/src/components/ui.tsx`、`packages/ui/src/index.ts` 删除 `DisclosureSummary`，并清理 `packages/ui/src/styles/**` 中已无调用方的 `hu-form-advanced > summary` 等旧样式。
   - **严格同名排除（绝对不可误删！）**：
     - 保留 `TaskReceiptInbox`、`plugins/tasks/src/engine/receipt-inbox.ts`、邮件 IMAP `INBOX`、`plugins/homecli/**` 中的 `SessionBrowser` (`kind: "inbox"` / `onInbox` / `homecli-inbox-*`)、纯图标名 `Inbox`（如其他模块仍在用）、知识库「等待整理」语义与编辑器第三方内容！

## 读写范围与产物

- 可写业务范围（与并行中的 `t1g3` 票 09 严格 100% 互斥）：
  - `plugins/inbox/**`（整目录删除）
  - `packages/contracts/**`、`packages/kernel/**`、`packages/vault/**`、`packages/ui/**`、`packages/workbench/**`、`packages/workbench-app/**`
  - `apps/engine/**`（**仅限移除 inbox 与 `home.summary`，禁止改动 `boot.ts` 第 435–478 行 `homecli`/`codexDispatch`**）
  - `apps/cli/**`、`apps/desktop/electron.vite.config.ts`、`apps/desktop/package.json`
  - `plugins/tasks/src/engine/index.ts`、`plugins/tasks/src/ui/TaskDetail.tsx`、`plugins/tasks/test/**`（**仅限清理 inbox 引用，禁止改动 `dispatch.ts`/`agent-dispatch-executor.ts`/`TaskEditor.tsx`/`execution-targets.ts`**）
  - `plugins/notes/**`、`plugins/versioning/**`、`plugins/automations/src/ui/NewPlanDialog.tsx`、`plugins/automations/src/ui/index.tsx`（及受影响的 `plugins/automations/test/**`）
  - `examples/**`、`skills/**`、`scripts/**`、`README.md`、`tests/**`（**禁止改动 `tests/e2e/workflows/p7-sessions.spec.ts`**，该文件由 `t1g3` 负责）
- 禁止改动：
  - **严禁触碰** `plugins/homecli/**`、`apps/desktop/src/main/engine-supervisor.ts`、`plugins/tasks/src/engine/{dispatch,agent-dispatch-executor}.ts`、`plugins/tasks/src/ui/{TaskEditor.tsx,execution-targets.ts}`、`tests/e2e/workflows/p7-sessions.spec.ts`、`pnpm-lock.yaml`（锁文件由 Lead 用本机 `pnpm.exe` 统一更新）。
  - **不要执行 `git commit`**，**不要运行 `vitest`/`typecheck`/`lint`/`build`/`pnpm install`**（由 Lead 串行统一执行）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g1`，完成后发布 `report03.md`（列出全仓残余 `inbox` 命中逐条分类表与删改清单）并在终端回告绝对路径与摘要后等待。
