# task09.md A08 账本跨页 5 秒单删撤销持有者与 Q8-A 派生读模型索引

Lead 发布，发布后保留原文件。worker 按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gp`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gp`，`codex-impl-2`（`gpt-6.3-astra` `xhigh` Standard）
- 当前任务 — `task09.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\task09.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report09.md`
- 业务票据和验收 — `D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\08-ledger-cross-page-undo-and-q8a-derived-index.md`（验收报告由 Lead 维护）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a08-ledger-undo-derived-index`，直接父分支 `feat/workbench-delivery-integration`）
- 接续依据 — 新票 A08（A06 已合入整合分支，`wt-slot-2` 回收复用至新分支）。

## 目标与输入

按 A08 原票（`08-ledger-cross-page-undo-and-q8a-derived-index.md`）、`spec.md`、`decisions.md`（Q8-A）、`plugin-experience-blueprint.md`（B9 与第二节第 7 条 K04）、`performance-engineering.md`（第四节）与离线原型 `32a9bf4d`（`views-business.js` `renderLedgerView`、`app.js` `startLedgerSingleDelete` / `undoLedgerPendingDelete` / `finalizeLedgerPendingDelete`）完整交付：

1. **前置现代 Web 规范核查**：涉及弹窗确认、Toast、焦点与无障碍前，先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 `search` 与 `retrieve`。
2. **B9 / K04 账本跨页 5 秒单删撤销持有者（严禁以“切页立即 flush”缩水承诺）**：
   - 将单删 5 秒宽限期从 `Records.tsx` 局部状态提升至工作台级跨页持有者，完整绑定 `(vaultId, bookId, recordId, version, intentKey)`。
   - 删除后立刻切换至 Notes / Home / 其他页面期间：5 秒倒计时 Toast 与撤销入口持续存活，**切页绝不提前 flush，也不因组件卸载而丢弃删除**；第 4 秒点击撤销精确恢复原记录原版本，不触发实际删除；到期未撤销则仅提交原库原版本删除（遇外部并发更新导致版本冲突时明确拒绝删除、保护新版本并给出清晰反馈）。
   - 5 秒宽限期内切换 Vault 或关闭窗口：接入既有 `WorkbenchShell` 退出参与者协议（`registerExitParticipant` / `checkExitParticipants`），弹出显式结算确认对话框（使用 `@huhu/ui` 共享弹窗，提供“立即删除并离开 / 撤销删除并离开 / 取消离开”清晰选项）。
   - 若新增独立原子单删能力或调整单删版本校验/幂等键契约，必须同步核对能力描述符、处理器、`huhu-plugin.json`、权限、版本校验与单测（遵循 `AGENTS.md`）。
   - 若跨页退出结算 UI 需要在 `packages/workbench-app/src/workbench.tsx` 挂载（且无法仅通过 `createLedgerContributions` 挂载），请先向 Lead 申请最小追加授权。
3. **Q8-A 内存读模型 + `.huhu/cache/ledger.sqlite` 纯派生可删聚合索引（严禁双写或改动 `state.json` 权威真源）**：
   - 保持现行 `state.json` 为唯一权威真源（格式、权限、Git 默认排除规则零变更；绝不把账本加入 `plugins/versioning` 的 `HUHU_INCLUDE`）。
   - 落地按修订号失效的内存读模型，并基于 Node 内置 `node:sqlite`（`DatabaseSync`，不引入新依赖）落地 `.huhu/cache/ledger.sqlite` 纯派生可删聚合索引：
     - 严格按 `(vaultId, bookId, sourceVersion, businessDay/timeZone)` 校验缓存有效性；
     - 启动或查询时遇缺失、损坏、schema 版本不匹配、只读 Vault 或介质只读不可写、Windows 句柄占用、磁盘不足等任何异常，直接静默/降级从 `state.json` 重建或内存回退计算，**绝不阻塞读取、绝不覆写 `state.json`**；
     - 删除 `.huhu/cache/ledger.sqlite` 或在只读模式打开账本，余额、报表、概览与全部票据附件回读 100% 与权威 `state.json` 一致。
   - **完整补齐 7 种存储故障矩阵测试**：① 可写正常读写与复用；② 只读库回退；③ 介质只读（cache 目录不可写）回退；④ Windows 句柄占用（文件锁定/EBUSY 模拟）回退；⑤ 磁盘不足（ENOSPC 模拟）回退且不破坏 `state.json`；⑥ 崩溃中止（半写/截断 sqlite 文件）重建；⑦ 重启冷开回读一致性。
4. **归位 2 个非规范目录文件（零兼容直替）**：
   - 将 `plugins/ledger/src/domain/financial-health.ts` 与 `plugins/ledger/src/domain/loans.ts` 迁入 `plugins/ledger/src/shared/`（与同插件 `shared/` 与 `engine/` 命名及 `oxlint` 插件边界一致，严禁 `shared/`/`engine/` 引入 `@huhu/ui/**`），删除空的 `plugins/ledger/src/domain/` 目录，同步更新全部引用与 `plugins/ledger/package.json`（如有导出），不留兼容转发文件。
5. **单测与 E2E spec**：
   - 补全 `plugins/ledger/test/**` 定向单测（跨页 5s 撤销/到期删除/并发版本冲突拒删/切库关窗显式结算 + Q8-A 读模型一致性与 7 种故障矩阵）；
   - 编写/扩展对应 Playwright E2E spec（如 `tests/e2e/workflows/ledger-undo-delete.spec.ts` 或扩展现有 ledger spec；仅编写不运行，回执中列名交 Lead 串行执行）。

## 读写范围与产物

- 可写范围 — 仅限 `wt-slot-2` 内的 `plugins/ledger/**` 与新增/更新的 `tests/e2e/workflows/` 对应 Ledger E2E spec（若跨页结算挂点确需改动 `packages/workbench-app/src/workbench.tsx`，请先停下向 Lead 申请追加授权）。
- 禁止改动 —
  - 严禁修改 `plugins/versioning/**`（不把账本默认加入 Git 同步）；
  - 暂不拆解 Ledger UI 巨石（归 A21）；
  - 严禁修改 `pnpm-lock.yaml`、`packages/ui/**`、`.agents/skills-hub/dev/changes/**`；
  - 严禁运行 `pnpm build`/`typecheck`/`lint`/`knip`/`e2e` 或多文件全量 `vitest`、严禁派发子 Agent。
- 预期产物 — 在 `feat/a08-ledger-undo-derived-index` 分支形成干净提交（`git status --short` 为空），原子发布 `t1gp/report09.md`（留空 `## Lead 验收`），列出需由 Lead 执行的 E2E spec 与用例名。

## 验收与验证

- 所有定向单测经互斥锁逐文件串行执行（`TEMP`/`TMP` 指向 `D:\Document\code\huhu\temp\win-tmp`，`GIT_CEILING_DIRECTORIES='D:\Document\code\huhu\temp'`）：
  - `node D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\with-verify-slot.mjs -- D:\Document\code\huhu\temp\skills-hub\dev\2026-12-22-workbench-delivery-program\bin\pnpm.cmd --config.verify-deps-before-run=false exec vitest run plugins/ledger/test/<单个文件>`
- 对本次改动的 TS/TSX 文件跑定向 Oxlint；如改动 CSS 类名，同时跑 `check-css-classes.mjs` 与 `check-css-duplicates.mjs`。
- 确认 `plugins/ledger/src/` 下仅保留 `engine/`、`shared/`、`ui/`（无 `domain/` 残留）。
