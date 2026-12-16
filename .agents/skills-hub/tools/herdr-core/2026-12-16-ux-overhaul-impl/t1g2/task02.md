# task02.md 实施票 03：彻底删除最早可做时间 startAt，保留依赖就绪与内部 order 排序

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g2`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g2`（`codex-impl-b`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task02.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g2\task02.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g2\report02.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/03-readiness.md`
- Lead 回告方式 — 外部 Lead，发布 `report02.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — `t1g2/report01.md`（票 13 已由 Lead 验收并记录后续跨票衔接至票 06/08）

## 目标与输入

完整实施票据 `tasks/03-readiness.md`（对应截图 S02）：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/03-readiness.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§T）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/audit.md`（§S02 就绪、排序与日期）
   - `AGENTS.md`（未发布阶段零兼容直接替换，不留旧格式读取、迁移或兼容别名）
2. 核心交付内容：
   - **彻底删除 `startAt`（「最早可做时间」/ 顶部「可做时间」）全链**：
     - `packages/contracts/src/kinds/task.ts`、`packages/contracts/src/dto/task.ts`：删除 `TaskStartAtSchema` 及所有输入/输出 schema 中的 `startAt` 字段（禁止保留兼容或默默忽略旧参数）。
     - `plugins/tasks/src/shared/{task-board,dependency-index,draft}.ts`：删除 `startAt`、`startReached`、`startTimeWaitingReason` 与相关逻辑，保留前置/后续拓扑、循环检查、坏文件、有效截止传播与 `compareNextTasks`（`order` 仍作为内部排序逻辑保留！）。
     - `plugins/tasks/src/engine/{index,service,task-batch,task-dependencies,task-sync-validation,dispatch}.ts`：删除全部 `startAt` 默认值、读写、复制、批量、校验、就绪阻止逻辑和工具描述；**保留 Agent `availableAt`（最早派遣时间）**！
     - `plugins/tasks/src/ui/{TaskDetail,TaskEditor,TaskRows,format,i18n,useTaskToday}.tsx/.ts`：删除顶部「可做时间」行、表单「最早可做时间」输入框、计时唤醒与字面原因；**同时删除 `TaskEditor` 和 `TaskDetail` 中暴露给用户的「排序优先级（`order`）」数字输入框与校验**（内部 `order` 在未修改排序的更新中继续保持原值）。
     - `plugins/versioning/src/engine/index.ts`：删除历史恢复中对 `startAt` 的回填/读取。
     - `apps/cli/src/main.ts`：删除 `--start-at` 参数与文档说明。
     - `skills/huhu-guide/references/{cli,mcp}.md`：删除 `--start-at` / `startAt` 文档说明。
     - 同步更新全部受影响的单元测试文件（`plugins/tasks/test/*`、`apps/cli/test/*`、`plugins/versioning/test/*` 等，及 `tests/e2e/` 中直接引用 `startAt`/`最早可做时间`/`排序优先级` 的断言）。

## 读写范围与产物

- 可写业务范围（与并行 worker `t1g1` 100% 互斥）：
  - `packages/contracts/src/kinds/task.ts`、`packages/contracts/src/dto/task.ts`
  - `plugins/tasks/**`
  - `plugins/versioning/src/engine/index.ts` 及 `plugins/versioning/test/**` 中受 `startAt` 影响的测试
  - `apps/cli/src/main.ts` 及 `apps/cli/test/**` 中受 `--start-at` 影响的测试
  - `skills/huhu-guide/references/**` 中受 `startAt` 影响的文档
  - `tests/e2e/**` 中直接引用 `startAt`/`最早可做时间`/`排序优先级` 的 spec（只改不跑！）
- 禁止改动：
  - **严禁触碰** `packages/ui/**`、`packages/workbench/**`（由并行 worker `t1g1` 独占）、`plugins/inbox/**`（留给紧接着的票 02）。
  - **不要执行 `git commit`**，由 Lead 统一提交。
  - **不要运行 `vitest` / `pnpm test` / `pnpm typecheck` / `pnpm lint` / `pnpm build`**（由 Lead 串行统一执行）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv`（`t1g2` 当前指向 `task02.md` `active`）与 `HC_TERMINAL_ID=t1g2`，完成后发布 `report02.md` 并在终端回告绝对路径后等待。
