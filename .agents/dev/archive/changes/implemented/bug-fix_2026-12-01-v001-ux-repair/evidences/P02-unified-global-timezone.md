# P02 工作台单一全局时区 — 验收证据

- **结论**：Linux 整合候选 `main@10e28897` 验证通过。
- **实施提交**：`e58bdd77`（合并 `16d50f5f`）、`21cdaf63`（合并 `e1da6fd4`）、`03aaf643` / `de596fae`（合并 `ff9f52ad`）、`e567fa6d`、`10e28897`。

## 实测结果（`main@10e28897`）

| 验证项 | 命令与范围 | 结果 |
| --- | --- | --- |
| 契约、日期控件、调度与账本引擎单测 | 全量 Vitest `NODE_OPTIONS="--no-webstorage" pnpm test`（覆盖 `packages/ui/test/date-fields.test.tsx`、`plugins/automations/test/scheduler.test.ts`、`plugins/automations/test/task-scan-occurrences.test.ts`、`plugins/ledger/test/{reports-engine,import-engine,homibook-migration}.test.ts`、`apps/engine/test/tool-access.test.ts`、`apps/cli/test/engine-lifecycle.test.ts`） | 全量 286 文件 / 2878 用例全部通过（0 失败）；验证单一工作台时区动态读取、DST gap/fold、T 前不补/宽限内补单笔、缓存失效与外部导入来源区例外 |
| 任务/自动化/账本 P02 E2E | `tests/e2e/workflows/task-journey.spec.ts`、`tests/e2e/workflows/automation-forms.spec.ts`、`tests/e2e/workflows/automation-center.spec.ts`、`tests/e2e/workflows/ledger.spec.ts`、`tests/e2e/shell.spec.ts`（时区设置项） | 全部通过；覆盖跨午夜与跨月自然日归集、设置切区后未来调度重排与发生项唯一、第三方账单与 HomiBook 来源区预览/入库不改全局设置、设置刷新失败保留草稿且不退回浏览器本地时区 |
| 视觉对照（pi） | `v001-chrome-ledger-modal`、`v001-timezone*`、`ux-ledger-empty`、`ux-automation-list`、`k18-correct` | 确认建账、账本设置、任务与自动化表单均已移除独立业务时区输入；空账本旧文案“选择业务时区”已清除 |

## 遗留与边界

- 外部 `HUHU_CODEX_DISPATCH_BIN` 真实 Codex 派遣用例未运行（按 `shell.spec.ts` 环境守卫排除）；全部时区引擎与调度逻辑均在受控时钟与本地 Engine 实测通过。

[对应实施票](../tasks/P02-unified-global-timezone.md)
