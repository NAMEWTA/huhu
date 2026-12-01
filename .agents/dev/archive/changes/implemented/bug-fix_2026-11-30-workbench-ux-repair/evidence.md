# 工作台界面修复验收汇总

> 2026-12-02 归档：本 Change 约定的 Linux 整合候选交付已完成并随 `0.0.2`（`main@ff0d8ec3`）合入推送，后续 `bug-fix_2026-12-01-v001-ux-repair` 在 `main@10e28897` 接替了任务行首双入口与就地时区配置。原路径 `.agents/dev/changes/2026-11-30-workbench-ux-repair`；归档路径 `.agents/dev/archive/changes/implemented/bug-fix_2026-11-30-workbench-ux-repair`；主类型 bug-fix。提炼到长期知识：[设计系统](../../../../notes/context/design-system.md) · [工作台结构](../../../../notes/context/workbench.md) · [Electron E2E 与界面陷阱](../../../../notes/errors/electron-e2e-and-ui-pitfalls.md)。

- **最终冻结候选**：`main@544b6629`（2026-12-01，Linux x64 `wta-ubuntu`，Electron 44.9.1 / Chromium 152.0.7977.167）；v0.0.1 整合复验 `main@10e28897`（`0.0.2`：`ff0d8ec3`）
- **状态**：已归档（`implemented`）。U01–U08 全部实施并在 Linux 候选完成 8 组共 144 格全量矩阵验收（144/144 通过）与静态门禁验收；Windows x64 / macOS arm64 / Linux x64 release 安装包、原生系统缩放与上游实机并排截图仍单列为 **未验证（用户自测）**。
- **已确认界面基线**：[prototype-review.md](prototype-review.md)（`4f8bf797`）

## 同一候选全局验证（Linux）

| 检查项 | 命令 / 范围 | 结果 | 日志 |
| --- | --- | --- | --- |
| 静态与防回退门禁 | `pnpm lint`（含 `lint-shared-layout`、`lint-date-inputs`、`lint-scheduling`、stylelint、CSS 分层/类名/归属/重复检查）、`knip`、`format:check`、`ok-patches --replay` | 全 0 错误 | `temp/dev/2026-11-30-program-workbench-wave/lead/c12-static.log` |
| 逐包串行类型检查与构建 | `pnpm typecheck`、`pnpm build`（含 `check:ok-css`） | 0 错误 | `c12-typecheck.log`、`c12-build.log` |
| 全量单测与 Vendor | `pnpm test`（2783/2783，含 React Aria 3.53.1 F10 补丁回归）与 `pnpm test:vendor`（9148/9148） | 全部通过 | `c12-vitest.log`、`c12-testvendor.log` |
| U09 144 格 Linux 矩阵 | 组 1 知识库（`c12-e2e-u09-1.log`）、组 2 任务（`u09c-2.log`）、组 3 账本（`u09d-3.log`）、组 4 邮件（`u09c-4.log`）、组 5 自动化（`u09c-5.log`）、组 6 扩展网关（`u09b-6.log`）、组 7 homecli（`u09c-7.log`）、组 8 SSH（`u09c-8.log`），每组 18 格（1280×800 / 1920×1080 × DPR 1/1.25/1.5 + 800×600 + 200% 字号 × 明暗主题） | 144/144 全部通过 | `c12-e2e-u09-1.log`、`u09b-6.log`、`u09c-{2,4,5,7,8}.log`、`u09d-3.log` |
| 无障碍与模块 E2E | `a11y.spec.ts`、`system-deletion.spec.ts`、`tasks-layout.spec.ts`、`ledger.spec.ts`、`mail.spec.ts`、`automation-forms.spec.ts`、`workbench-pages.spec.ts`、`gateway-package-boundaries.spec.ts` | 全部通过 | `c2-e2e-root-1.log`、`c2-e2e-knowledge-4.log`、`c2-e2e-workflows-{1,2}.log`、`c3-e2e-ux.log` |

## 逐票报告索引

- [U00 基线、参考冻结与原型确认](evidences/U00-baseline-prototype.md)
- [U01 共享页面骨架、卡片、表单对话框与数据表](evidences/U01-shared-layout.md)
- [U02 统一日期组件](evidences/U02-date-time.md)
- [U03 知识库](evidences/U03-knowledge.md)
- [U04 任务](evidences/U04-tasks.md)
- [U05 账本](evidences/U05-ledger.md)
- [U06 邮件](evidences/U06-mail.md)
- [U07 自动化与提醒表单](evidences/U07-automations.md)
- [U08 扩展与网关](evidences/U08-extensions-gateway.md)
- [U09 Windows 同一候选验收](evidences/U09-windows-candidate.md)

## 未验证项（用户自测）

- Windows x64 安装包 100%/125%/150% 原生缩放、明暗主题、1280×800 / 1920×1080 实机截图对照与原版基线复现。
- macOS arm64、Linux x64 release 安装包抽查（日期组件、属性面板、系统回收站）。
- 五个参考项目（含 HomiBook、one-mail 等）同数据实机并排渲染截图。
