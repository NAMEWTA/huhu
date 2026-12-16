# task04.md 跨票 E2E 规格选择器与命名用例同步收口（只改不跑）

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g1`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g1`（`codex-impl-a`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task04.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\task04.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g1\report04.md`
- Lead 回告方式 — 外部 Lead，发布 `report04.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`

## 目标与输入

同步各票回执中标记的范围外 Playwright E2E 规格选择器与命名用例（**只修改代码与静态语法核对，严禁运行 E2E 或 Vitest**），确保 `tests/e2e/**` 无陈旧选择器（如旧 `<details>`/`summary`、`detail-save`、旧「仅收起视图」、旧技术折叠/原始编号）且 `pnpm typecheck` / `pnpm lint` 在 `tests/e2e/**` 全部通过：
1. 逐项处理各票回执登记的 E2E 清单（先读回执和当前真实 UI 组件确认选择器后再改）：
   - **邮件与账本（`t1g4/report01.md`）**：
     - `tests/e2e/workflows/mail.spec.ts`（约第 297、485 行：移除对旧技术详情折叠的查找，改核失败原因与重试入口）；
     - `tests/e2e/workflows/mail-ux10.spec.ts`（补齐命名用例「邮件高级设置与失败发送保留输入」）；
     - `tests/e2e/workflows/ledger.spec.ts`（约第 2065 行：原 `summary` 改查新的共享披露/浮层入口）；
     - `tests/e2e/workflows/ledger-ux10.spec.ts`（约第 57 行：最小金额已移入「更多筛选」浮层；补齐命名用例「报表展开对应数据并保留记账日」）。
   - **SSH（`t1g3/report01.md`）**：
     - `tests/e2e/ssh/u10-remote.spec.ts`、`tests/e2e/ssh/prototype-workbench.spec.ts`、`tests/e2e/ssh/shortcuts.spec.ts`、`tests/e2e/ssh/remaining.spec.ts`（对齐压缩后的单行控制栏、SFTP 抽屉宽度与快捷文本/广播 AnchoredPopover）。
   - **权限、主机与知识库（`t1g5/report01.md`）**：
     - `tests/e2e/shell.spec.ts`（约第 2099 行改查共享披露按钮及 `aria-expanded`；约第 2774、2885 行核对新关闭流程）；
     - `tests/e2e/workflows/mcp-aggregation.spec.ts`（约第 33 行改查共享披露按钮）；
     - `tests/e2e/ssh/management-grants.spec.ts`（授权行改核对 Vault 时区投影与次日零点失效时分，保留后端 `expiresOn` 断言）；
     - `tests/e2e/knowledge/wiki-first-build.spec.ts`、`tests/e2e/knowledge/memory-maintenance.spec.ts`（改查来源、状态、重试时间，并断言不出现内部记录编号/技术折叠）；
     - `tests/e2e/workflows/gateway-availability.spec.ts`（补齐票 18 命名用例「授权到期按库时间解释且不延长」）；
     - `tests/e2e/workflows/p7-knowledge.spec.ts`（补齐票 19 命名用例「知识作业与文档折叠互不影响」）。
   - **自动化中心（`t1g5/report02.md`）**：
     - `tests/e2e/workflows/automations-ux09.spec.ts`（约第 122–126、267、291–300、369 行：改查直接回执、内部 data 属性与「返回计划详情」）；
     - `tests/e2e/workflows/ux-matrix.spec.ts:541`、`tests/e2e/visual-audit.spec.ts:583`（同步「返回计划详情」按钮定位）。
   - **任务与 Home CLI（`t1g1/report02.md`、`t1g2/report03.md`、`t1g3/report03.md`）**：
     - `tests/e2e/agents/homecli-terminal-canvas.spec.ts`（约第 95、223、324 行：移除旧「仅收起视图」或旧标签操作，对齐真实终止并关闭）；
     - `tests/e2e/workflows/task-journey.spec.ts`、`tests/e2e/workflows/tasks-layout.spec.ts`、`tests/e2e/workflows/web-h5-loopback.spec.ts`（将旧 `detail-save` 点击改为失焦/选项变更等待自动保存，并将 `task-journey.spec.ts` 对旧通用拒绝码和旧预览条的断言更新为票 09 的具体原因与唯一标签定位）。
2. 全量扫描 `tests/e2e/**` 确认不再有 `detail-save`、`WorkspaceCloseDialog`、`仅收起视图`、`查看技术详情`、`更多信息`（任务源文件）等已删入口残留，并对所有改动文件运行 TypeScript AST 解析和 `git diff --check`。

## 读写范围与产物

- 可写业务范围（严格限定，与并行中的 `t1g2`/`t1g3`/`t1g4`/`t1g5` 100% 互斥）：
  - `tests/e2e/**`（**禁止改动 `tests/e2e/workflows/p7-sessions.spec.ts`**，留待 Lead 补齐票 10/11/12 命名用例）
- 禁止改动：
  - **严禁触碰** `apps/**`、`packages/**`、`plugins/**`、`.agents/**`。
  - **不要执行 `git commit`**，**不要运行 `playwright`/`vitest`/`typecheck`/`lint`/`build`**（由 Lead 串行统一执行）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g1`，完成后发布 `report04.md` 并在终端回告绝对路径与摘要后等待。
