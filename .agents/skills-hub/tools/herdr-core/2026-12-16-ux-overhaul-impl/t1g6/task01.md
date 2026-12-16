# task01.md 独立差异审查（Change `2026-12-16-workbench-ux-overhaul`，仅审查不修改产品代码）

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g6`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g6`（`codex-reviewer`，独立审查员，Codex `gpt-6.3-astra` `medium`）
- 当前任务 — `task01.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g6\task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g6\report01.md`
- Lead 回告方式 — 外部 Lead，发布 `report01.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`

## 审查目标（严格只读审查，禁止修改任何业务代码或测试）

作为独立于实施者的审查员，对照基线 `HEAD`（`93ad02760`）审查当前工作区全部改动，围绕以下六大高风险面给出**已证实缺陷（Blocking / Non-blocking）**、**规则违反**与**未证实风险**（区分事实证据与推测，每条缺陷必须给出精确文件、行号、原因与最小修复建议）：
1. **零兼容与完整移除（`AGENTS.md` + 票 02 / 票 03）**：
   - 全仓检查是否仍有残留的 `plugins/inbox` 引用、`CaptureFrontmatter` / `inbox.capture` / `inboxPending` / `startAt` / `WorkspaceCloseDialog` / `ParkedWorkspaceNotice` / `DisclosureSummary` 死代码或过渡兼容分支；确认 `CommentFrontmatterSchema` 已完整保留且未误删 `TaskReceiptInbox` / 邮件 IMAP `INBOX` / Home CLI `SessionBrowser`。
2. **全仓 51 处原生 `<details>` 与统一 Vault 时间（票 01 / 04 / 05 / 08 / 13–19）**：
   - 核查 `apps/**`、`packages/**`、`plugins/**`（排除 `test/` 与编辑器上游 `Accordion.tsx` / `Callout.tsx`）是否仍有未替换的 `<details>` / `<summary>`，以及是否存在面向用户的系统本地 `toLocaleString()` / `GMT+8` / `UTC` / 裸 `Asia/Taipei` 泄漏（注意保留账本业务日、第三方导入来源时区与 SSH UTC 到期后端契约）。
3. **四提供者受控派发与安全边界（票 06 / 07 / 09 / 10 / 11 / 12）**：
   - 审查 `plugins/homecli/src/engine/{index,controlled-provider,codex-dispatch,claude-dispatch,pi-dispatch,agy-dispatch,dispatch,dispatch-store,sessions}.ts` 与四个 `*-dispatch-helper.cjs` 以及 `apps/desktop/src/main/engine-supervisor.ts`、`apps/desktop/electron-builder.yml`、`apps/server/scripts/package.mjs`、`apps/server/bin/huhu`：
     - 确认四家驱动默认注册不会冲突，且测试覆盖注入 `opts.controlledProviders` / `opts.dispatchProviders` 不损坏；
     - 核对私有运行目录隔离（绝不读写 `~/.codex` / `~/.claude` / `~/.pi` 或用户全局数据）、HMAC 签名控制文件、防回显伪受理、写后未知不自动重发、代际关闭只结算一次、Q1 临时目录只读不污染常用 Space、Q6 AGY 未验证安装诚实阻塞为「只能手动启动」；
     - 检查是否存在打包遗漏、路径解析漏洞、命令注入或跨平台（Win/macOS/Linux）明显隐患。
4. **任务编辑自动保存与周期提醒（票 04 / 05 / 15）**：
   - 审查 `plugins/tasks/src/ui/{TaskEditor,TaskDetail,TaskReminderPlans,detail-draft}.*`、`plugins/tasks/src/engine/automation-plans.ts`、`packages/workbench/src/AutomationPlanFields.tsx` 与 `plugins/automations/src/ui/**`：核对失焦保存竞争、IME 组合保护、`flushTaskDetail` 屏障、冲突保留草稿、周期提醒墙钟计算与跨年/只读边界。
5. **Home CLI 关闭与 SSH 布局交互（票 08 / 13 / 14）**：
   - 核对 Home CLI 标签真实终止核实、外部进程只读与显式接管（`homecli.sessions.takeover`）、删除机器回退、SSH 断开提示与分栏状态保留。
6. **发版就绪（`v0.0.8` 与 CI 风险）**：
   - 排查有无未跟踪的临时文件、多余导出、可能破坏 Linux CI `pnpm test` / `pnpm build` / `pnpm lint` 的跨平台路径（如 Windows 反斜杠、大小写导入、缺失依赖声明）。

## 读写范围限制

- **仅允许写入** `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g6\report01.md`！
- **严禁修改仓库中任何业务代码、测试、配置或文档**；**严禁运行 `vitest` / `playwright` / `pnpm build` / `pnpm typecheck`**（Lead 正在本机串行运行重负载检查，审查员只做静态阅读、正则检索与 `git diff` 分析）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g6`，完成后发布 `report01.md` 并在终端回告绝对路径、阻塞项数量与摘要后等待。
