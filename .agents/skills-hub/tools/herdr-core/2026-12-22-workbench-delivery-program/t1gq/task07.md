# task07.md A07 R1 顾问方案独立终审（`feat/a07-tasks-conflict-drafts`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gq`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gq`，`codex-review-2`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task07.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\task07.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\report07.md`
- 工作目录 — `D:\Document\code\huhu`（只读复审，严禁改写任何工作树文件）

## 复审范围与核对重点

- 实施者：`t1gn`（`wt-slot-1`，分支 `feat/a07-tasks-conflict-drafts`）
- 差异范围：`ee445098e13e5046cd779270769f3da09393e3ae..72f390f90c3a1347f1be2d8adcc8219ee18a8320`（7 文件，+750 / -167）
- 承接 `t1gq/report06.md`（R2/R3/R4 已关闭，仅余 R1）、只读顾问方案 `t1gr/report01.md`（Lead 已全面采纳甲方案并追加授权 `packages/workbench-app/src/workbench.tsx` 与 `packages/workbench-app/test/workbench-plugin-filter.test.tsx`）与实施回执 `t1gn/report09.md`。
- 请逐项复核：
  1. `workbench.tsx` 在 `useInsertionEffect` 中与 `bindVaultExitScope` 成对装卸 `bindTaskQuickDraftVault(vaultId)`，并在 `PluginFilter` 按桌面 + `ready` + `tasks` `runtimeState === "active"` + `vault.info.readOnly === false` 挂载 `<TaskQuickDraftConnection />`（不把 `enabled` 或 `awaiting-activation` 当运行就绪，不破坏 Safe / Notes 现有接入）；
  2. A 掉线卸载 `TasksModule` 后 `vault` 与 `window` 均被拦截；B 不读写 A 且 B 的 `vault` 放行、`window` 拦截；B 切回 A2 默认首页（不打开任务页）确认资格后未到 3 秒自动补写最新值，完成后双放行且零业务建单；
  3. 作用域与连接各自独立对象令牌、新旧卸载反序、修订与 `attempt`/`null` 清除、未知结果先 `tasks.drafts.read` 核实再沿用原 `idempotencyKey` 重写、停用/只读/撤权/列表错误与恢复均正确；
  4. 改动严格限于获批 7 文件，无兼容别名、无新增 `any` / TODO，且 `workbench-plugin-filter.test.tsx` 与 `tasks-module.test.tsx` 断言真实有效。

## 交付要求

- 给出明确首行 `APPROVE` / `REQUEST_CHANGES` 结论，原子发布 `t1gq/report07.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写源码、提交或派发子 Agent。
