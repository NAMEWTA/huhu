# C0 · 实机反馈实施计划

[简报](brief.md) · [规格](spec.md) · [设计](design.md) · [总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

当前只交规划，计划内的测试与产品改动尚未执行。以下依赖按交付产物列出。界面确认只约束对应界面，独立的引擎、数据和测试准备不受其阻塞。

| 票据 | 直接依赖 | 体验范围 | 主要验收入口 |
| --- | --- | --- | --- |
| [01 多行文档标签与同排工具](tasks/01-multiline-tabs-header.md) | 无 | S1 · 待确认 | `packages/workbench/test/app-shell-motion.test.tsx` |
| [02 网页监听和连接地址](tasks/02-settings-host-access.md) | 无 | S2 · 待确认 | `apps/engine/test/public-host.test.ts` |
| [03 SSH 授权与外部来源界面](tasks/03-mcp-management-ui.md) | [C2.03](../2026-12-27-dual-surface-agent-gateway-and-cli-skills/tasks/03-progressive-discovery-mcp-and-external-mcp-rename.md) | S3 · 待确认 | `packages/workbench/test/ssh-host-grants-readback.test.tsx` |
| [04 保存邮箱并重开核对](tasks/04-mail-credential-save-fix.md) | 无 | S4 · 行为回归 | `plugins/mail/test/accounts-engine.test.ts` |
| [05 新笔记默认属性与编辑器表单](tasks/05-notes-properties-and-default-status.md) | 无 | S5 · 待确认 | `plugins/notes/test/service.test.ts` |
| [06 半年趋势与下钻](tasks/06-ledger-trend-visualization.md) | 无 | S6 · 待确认 | `plugins/ledger/test/report-charts.test.ts` |
| [07 附件、引用与复制](tasks/07-notes-attachments-and-ai-copy.md) | 无 | S7 · 待确认 | `plugins/notes/test/service.test.ts` |
| [08 终端绘制与尺寸稳定](tasks/08-homecli-terminal-jitter-fix.md) | 无 | S8 · 行为回归 | `packages/ui/test/terminal-view.test.tsx` |
| [09 账单识别、预览和导入](tasks/09-ledger-bill-import-enhancement.md) | 无 | S9 · 待确认 | `plugins/ledger/test/import-engine.test.ts` |
| [10 SSH 目录和连接操作](tasks/10-ssh-sidebar-ui-redesign.md) | 无 | S10 · 待确认 | `plugins/ssh/test/host-sidebar.test.tsx` |
| [11 统一侧栏收放](tasks/11-unified-secondary-nav-collapse.md) | [C0.01](../2026-12-25-issue-2026-12-23-fixes/tasks/01-multiline-tabs-header.md)、[C0.10](../2026-12-25-issue-2026-12-23-fixes/tasks/10-ssh-sidebar-ui-redesign.md) | S11 · 待确认 | `packages/workbench/test/app-shell-motion.test.tsx` |

## 交接与整合

按实际影响选 tests/e2e/knowledge/layout-tab-menu.spec.ts、workflows/public-host-routing.spec.ts、knowledge/attachments.spec.ts、agents/homecli-terminal-canvas.spec.ts、workflows/ledger.spec.ts 及 ssh/host-records.spec.ts 中的用例。同步 docs/workbench.md。


## 验收边界

改了哪里就测哪里。实施者按票逐个文件运行 `pnpm exec vitest run <文件>`。仅在需要验证跨入口行为时，由 Lead 在当时的本机环境串行执行对应 spec 和用例。其他环境默认放行并标为未实测。无需全量测试、推送、Actions 或发版。每票在本票记录接续点，实测后才创建同名报告。共享文件顺序与直接消费者见[总计划](../2026-12-27-huhu-next-architecture-program/plan.md)。
