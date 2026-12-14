# Task 03: 三处 E2E 断言对齐 t27p 已落位的新 UI
- 工作树/约束同 task01（不跑 E2E，不 commit）。报告 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27v/report03.md`，完成输出 `DONE t27v`。
- **可写范围**：`tests/e2e/ssh/lifecycle.spec.ts`、`tests/e2e/workflows/dashboard-appearance-package.spec.ts`、`tests/e2e/workflows/ledger.spec.ts`（仅下列用例）。
- 依据：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t27p/report04.md` 与 `report05.md`「Lead 复跑前须更新的既有断言」：
  1. `ssh/lifecycle.spec.ts:378`（mo10 SSH 窄窗）：关闭键改在「SSH 面板」modal 标题栏「关闭」；四个文件工具页签仍在原 aside；用 dialog 的关闭按钮收起并检查焦点回到「面板」。
  2. `dashboard-appearance-package.spec.ts:145`：专注卡背面按 v2 为标题、推荐尺寸、来源；删除「当前可用」断言，改断言这三项，保留后续添加断言。
  3. `ledger.spec.ts:169`（L3）：回到来源步后焦点应在「账单来源」选择框。
核对对应产品源码（`plugins/ssh/src/ui/ConnectionWorkspace.tsx`、`packages/workbench/src/home/DashboardCatalog.tsx`、`plugins/ledger/src/ui/ImportWizard.tsx`）确认实际文案与角色后再改；保留其余断言强度。用 `pnpm exec playwright test --list <文件> --grep '<用例>'` 做发现检查。
