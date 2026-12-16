# task02.md 实施票 06 与 07：Agent 与模型同排、Q1 任务临时目录授权、精简派遣卡与健康中心十项容量

## 定位

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl`
- topic — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\topic.md`
- manifest — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\manifest.tsv`
- terminal_address — `t1g4`
- 身份核对 — Windows 全局 `herdr-core`，本地 `HC_TERMINAL_ID=t1g4`（`codex-impl-d`，Codex `gpt-6.3-astra` `high`）
- 当前任务 — `task02.md`
- 任务文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g4\task02.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-16-ux-overhaul-impl\t1g4\report02.md`
- 业务票据和验收 — `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/06-target.md` 与 `tasks/07-health.md`
- Lead 回告方式 — 外部 Lead，发布 `report02.md` 后在终端输出绝对路径与简要摘要并停止等待
- 工作目录 — `D:\Document\code\huhu`
- 接续依据 — 票 01/03/04/05/08/13 均已验收通过（任务详情已接入 `detail-draft.ts` 自动保存与 `flushTaskDetail`；Home CLI 机器删除已交付，但 TaskEditor 仍需过滤已删除机器候选）

## 目标与输入

完整实施票据 `tasks/06-target.md`（S06、Q1 已确认）与 `tasks/07-health.md`（S07、A3–A4）：
1. 必读：
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/tasks/06-target.md` & `tasks/07-health.md`
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/spec.md`（§A1–A4）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/design.md`（§03、§04）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/decisions.md`（D04、Q1）
   - `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/prototype/js/{tasks,plans,terminal}.js` & `prototype/css/pages.css`
   - `AGENTS.md`（零兼容、样式层、无裸色、`@huhu/ui/controls`、先查 `zh-modern-web-guidance`）
2. 核心交付内容：
   - **票 06（S06 + Q1：Agent 目标排布与任务临时目录授权）**：
     - 在 `plugins/tasks/src/ui/TaskEditor.tsx` 与 `tasks.css` 中，将 Agent 执行目标改为原型 S06 紧凑布局：
       - 工作目录选择与说明合并为同一控件组（清晰区分「已登记 Space」与「临时目录（仅本任务使用，不加入常用空间）」；提供「选择本机目录…」按钮与清晰提示文案；浏览器无宿主能力时显示不可用原因）。
       - **Agent CLI 与 模型 并排两列**（窄屏自动退为单列）；会话目标紧凑排布；最早派遣时间使用 Vault 时间规则（不重复渲染 `Asia/Taipei` 孤立行）。
       - **承接票 13 交接**：当远端机器已被删除时，过滤掉失效机器的候选，并在已选中该失效机器/目录时给出可读提示且禁派。
       - 切换工作目录 / Agent CLI / 会话目标时，清除失效的模型、旧会话绑定与旧临时目录授权，确保不越权复用。
     - **按已确认的 Q1 实现任务临时目录授权**：
       - 在 `plugins/homecli/src/engine/spaces.ts`（及 `sessions.ts` `freezeLaunch`、`plugins/tasks/src/engine/index.ts` 等必要节点）实现任务专属临时目录授权记录（记录机器、规范真实路径、修订/归属，按真实路径若命中同机已注册 Space 则直接复用该 Space；否则仅登记为任务引用，不污染长期常用 Space 列表！）。
       - 取消目录选择无写入；重进任务时核验授权有效性；切换 Vault 或撤权后禁派；最后一条任务解除引用时清理临时授权登记；已运行会话的 `cwd` 不随表单修改而改变。
   - **票 07（S07：任务详情极简化 + 健康中心十项派遣容量）**：
     - **从 `plugins/tasks/src/ui/TaskDispatchPanel.tsx` 移除整块十项全局「派遣资源」大卡片**，替换为克制简洁的执行状态与单行定位/链接（如「在健康中心查看派遣容量 ↗」跳转至 `health`）。
     - 保留任务自身的定位原会话、MCP 授权（默认关闭，撤销后立即失效）、派发/重试、停止/回答、一次性跟进（`TaskFollowUp.tsx` 同步改用 `formatVaultInstant` 去除系统 `toLocaleString` 噪音）与尝试列表；重试仅被调度受理时不显示为「Agent 已受理」；任务尝试和时间戳全部统一为 `formatVaultInstant`。
     - **在 `packages/workbench/src/health/HealthModule.tsx`（及 `packages/workbench/src/health/health.css`）集中展示十项派遣容量指标**：
       - 调用 `tasks.dispatch.resources`（按插件是否启用与当前 Vault 隔离查询；任务插件禁用时不渲染该卡片也不发残留请求！）。
       - 清晰分组展示本机与当前 Vault 的活动/保留名额、排队/待核实/等待问答的数量及最早时间（用 `formatVaultInstant`，并保留上次刷新时间与手动刷新按钮；刷新失败保留旧值并显示告警，不清空；切库不串旧库数据；明确区分空、零、不可用与未配置状态）。
       - 同时顺手将 `HealthModule.tsx:68` 的 `toLocaleString("zh-CN", ...)` 统一替换为 `formatVaultInstant`（来自 `@huhu/ui`）。
     - 同步更新定向单测：`plugins/tasks/test/tasks-module.test.tsx`、`plugins/tasks/test/dispatch-panel.test.tsx`、`plugins/homecli/test/spaces-package.test.ts`、`packages/workbench/test/resources.test.ts`；并在 `tests/e2e/workflows/task-journey.spec.ts` 与 `tests/e2e/workflows/p7-domains.spec.ts` 补齐两票命名 E2E 用例（只写不跑）。

## 读写范围与产物

- 可写业务范围（严格限定，与并行中的 `t1g3`/`t1g5` 100% 互斥）：
  - `plugins/tasks/**`（注意保留票 03/04/05 的改动，不回退！）
  - `plugins/homecli/src/engine/spaces.ts`、`plugins/homecli/src/engine/sessions.ts`、`plugins/homecli/src/engine/index.ts`（仅涉及 Q1 临时目录授权与 `freezeLaunch` 所需最小改动，**勿改** `codex-dispatch.ts`/`dispatch.ts`/`dispatch-store.ts` 及票 08 UI 文件！）
  - `plugins/homecli/test/spaces-package.test.ts`
  - `packages/workbench/src/health/HealthModule.tsx`、`packages/workbench/src/health/health.css`
  - `packages/workbench/test/resources.test.ts`
  - `tests/e2e/workflows/task-journey.spec.ts`、`tests/e2e/workflows/p7-domains.spec.ts`（只写不跑）
- 禁止改动：
  - **严禁触碰** `packages/workbench/src/shell/**`、`packages/workbench/src/home/**`、`packages/ui/**`、`plugins/automations/**`、`plugins/notes/**`、`plugins/inbox/**`。
  - **不要执行 `git commit`**，**不要运行 `vitest`/`typecheck`/`lint`/`build`**（由 Lead 串行统一执行）。

## worker 执行约定

按 `tools-herdr-core` 约定核对 `topic.md`、`manifest.tsv` 与 `HC_TERMINAL_ID=t1g4`，完成后发布 `report02.md` 并在终端回告绝对路径与摘要后等待。
