# P03 任务行首只保留三态菜单 — 验收证据

- **结论**：Linux 整合候选 `main@10e28897` 验证通过。
- **实施提交**：`dd010ff5`（合并 `01c9be07`）、`4e6bb47c`（合并 `e1da6fd4`）、`03aaf643`（合并 `ff9f52ad`）、`10e28897`。

## 实测结果（`main@10e28897`）

| 验证项 | 命令与范围 | 结果 |
| --- | --- | --- |
| 任务状态与菜单单测 | 全量 Vitest `NODE_OPTIONS="--no-webstorage" pnpm test`（覆盖 `plugins/tasks/test/task-status-changes.test.tsx`、`plugins/tasks/test/task-status-menu.test.tsx`、`plugins/tasks/test/tasks-module-time-zone.test.tsx`） | 全部通过；验证三态键盘操作、单次提交、只读/pending 禁开、未开始 Agent 限制、撤销窗口与失败回退 |
| 任务布局、无障碍与落盘 E2E | `tests/e2e/workflows/tasks-layout.spec.ts`、`tests/e2e/a11y.spec.ts`、`tests/e2e/shell.spec.ts`、`tests/e2e/workflows/web-terminal-widgets.spec.ts` | 全部通过；行首无 checkbox/仿圆、仅单一三态菜单触发器，`1280×800 125%` 双栏新建个人/Agent 任务 `verticalOverflow === 0`，看板/月历/详情/首页快捷完成回归正常 |
| 冗余清理核对 | `pnpm knip` + `pnpm lint` | 0 未使用导出、0 样式冲突；`CompletionCircle` 及其专用样式已同批删除 |
| 视觉对照（pi） | `v001-tasks-list`、`v001-tasks-status`、`ux-tasks-empty`、`ux-tasks-agent`（`pi-reviews-final/final-b2.md`） | 4/4 **PASS**；行首单一状态图标、三态菜单对勾清晰、无重叠裁切 |

[对应实施票](../tasks/P03-tasks-single-status-entry.md)
