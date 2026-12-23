# task04.md A07 独立只读审查（`feat/a07-tasks-conflict-drafts`）

Lead 发布，发布后保留原文件。独立只读审查者按本文件严格执行。

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\manifest.tsv`
- terminal_address — `t1gq`
- 身份核对 — 本机 Windows 默认 Herdr Core，`HC_TERMINAL_ID=t1gq`，`codex-review-2`（`gpt-6.3-astra` `high` Standard）
- 当前任务 — `task04.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\task04.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gq\report04.md`
- 工作目录 — `D:\Document\code\huhu`（只读审查，严禁改写任何工作树文件）

## 审查对象与参考契约

- 实施者：`t1gn`（`wt-slot-1`，分支 `feat/a07-tasks-conflict-drafts`）
- 差异范围：`de53933bdad7d6d2394f44dac42ee35c5ba1a96a..7704b669c7ecf388aa3f693b7c601d77b4c375bb`
- 实施任务与回执：`t1gn/task06.md`、`t1gn/report06.md`
- 权威业务契约：`D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-22-product-perfection-overhaul\tasks\07-tasks-visual-conflict-and-host-drafts.md`、同目录 `spec.md`、`plugin-experience-blueprint.md`（B8 与第二节第 3 条）、`adversarial-review-codex-r3.md`（M05）与根 `AGENTS.md`。

## 独立审查维度（仅审本范围真实 diff，不得修改任何源码）

1. **规格与安全轴**：
   - **B8 可视化冲突对比**：核对 `TaskEditor.tsx` 接入 `@huhu/ui` 的 `<ConflictResolver>` / `<KeyValueGrid>`，零裸露原始 `JSON.stringify` 或 `<textarea>`；复制完整本地草稿抢救（成败反馈）、取消离开、基于最新版重提三大路径完好；核对三方合并与撤回原值字段逻辑。
   - **新建 vs 已有保存分域**：核对新任务失焦/切换/离开绝不调用 `tasks.create`，仅保存草稿、主动点击提交才建单；已有任务完整保留失焦/切换/离开受控写回与撤权拒写；检查是否破坏既有 `tests/e2e/workflows/alignment-workbench.spec.ts:137-144,177-195` 或 `tests/e2e/workflows/h5-navigation.spec.ts` 的契约或选择器！
   - **双宿主离线草稿隔离与安全**：
     - Web 端：核对 `task-drafts.ts` / `TaskQuickAdd.tsx` / `TasksModule.tsx` 复用 `browserDraftStorage(endpoint, resource)`，按 `(vaultId, draftScopeId)` 严格隔离，切身份/切库后旧草稿不可见、不串写。
     - 桌面端：核对新增 `tasks.drafts.read` / `tasks.drafts.write` 能力描述符、处理器、`huhu-plugin.json`（`desktopOnly: true`、`exposable: false`、`defaultExposed: false`）、调用方/只读库/路径/符号链接安全校验、固定落点 `.huhu/local/task-drafts/`（排除在 Git 与备份包外）；核查桌面断线/引擎不可用时的降级行为（记住断线时桌面引擎可能不可达——请重点审查桌面断线留稿是否真能在断线期间保存或在引擎恢复前不丢本地草稿！）。
   - **K06 原 `intentKey` 回查**：核对断线/未决写入后原身份恢复先经 `readOperation` 查询 `/api/v1/operations`，再查 `tasks.read` 对照最新版，核实绝不换键重发、不把 `NOT_FOUND` 或其他错误误当成功、切身份/卸载防晚到回查写入。
   - **体验缺陷修复**：`TaskDispatchPanel.tsx` 移除空态占位、`TaskGraphView.tsx` 首帧 `clientWidth=0` 修复有效。
2. **规范与测试质量轴**：
   - 核查改动限于 `plugins/tasks/**` 与 `tests/e2e/workflows/tasks-conflict-drafts.spec.ts`；核查 `WriteQueue` 迁至 `src/shared` 无旧路径残留、无 `@huhu/ui/**` 越界引入；未提前拆解 `TaskEditor.tsx` 巨石；无兼容别名、无新增 `any` / TODO；核查 `tasks-conflict-drafts.spec.ts` 及全部单测断言真实有效。

## 交付要求

- 给出明确首行 `APPROVE` / `REQUEST_CHANGES` 结论，区分 `Blocker` / `Major` / `Minor` 并精确附 `路径:行号` 与复现/反例逻辑。
- 原子发布 `t1gq/report04.md`（留空 `## Lead 验收`），在终端输出路径后保持空闲。
- 严禁改写源码、提交或派发子 Agent。
