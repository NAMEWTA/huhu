# 01 共享控件 — 验收报告

- 票据 — [01-shared-controls.md](../tasks/01-shared-controls.md)
- 实施 — Codex `gpt-6.2-sol` xhigh（Core `t2c2`），分支 `t3/ui`，检出 `.agents/dev/worktree/wave-t3-ui`
- 交回提交 — `ed6a0839` feat(ui): 统一共享控件尺寸与交互反馈；`4bbf2994` fix(ui): 对齐浮层行高与对话框圆角
- 执行回执 — [t2c2/report01.md](../../../../../../system/herdr-core/2026-12-04-t3-ui-design-system/t2c2/report01.md)

## 票据阶段结论（2026-12-05，Lead）

通过，进入集成。Lead 审阅 `28868215..4bbf2994` 的 17 个文件（+793/−204）：

- 尺寸 token 与 `data-control-toolbar` 容器查询按 plan 接口约定落位（≥820 为 32/16，以下 36/18，触摸 44/18，compact 28/14，micro 20/12）；粗指针用 `::after` 扩命中而不改视觉高度。
- 旧 `.hu-btn` 两套重复声明、`filter: brightness` 悬停和全局 `button:active` 规则同批删除（后者经 Lead 授权）。
- 分段为单组外框、单内缝；标签关闭图固定槽；`CopyFeedbackButton`、`EmptyState` compact/page、Dialog 200ms 时序均有定向单测。

worker 实际运行：`dialog-motion` 16、`shared-layout` 5、`control-feedback` 3 项通过；`@huhu/ui` 单包类型检查通过；oxfmt/oxlint/diff --check 通过。

## 待集成验收（Lead 运行，未运行前不记通过）

- `tests/e2e/workflows/t3-ui-01-controls.spec.ts`：「T3 共享控件容器断点、焦点与粗指针命中」「T3 标签关闭槽、390px 滚入与取消归焦」
- 回归 `tests/e2e/knowledge/layout-tab-menu.spec.ts`「U01 工作台 12 个标签单行溢出、多行稳定与重开保留」
- 四主题视觉对比、真实宿主剪贴板（与 05、06 联验）、A08 性能

## 集成验收（Lead，2026-12-05）

通过。上列待集成验收项在整合分支 `t3/frame` 的最终候选 `55d4e8b6` 全量运行中通过，汇总见 [evidence.md](../evidence.md)。
