# Task 01 · 完成 Tasks 前端 nx06-UI（分类管理、批量操作与排序）与 nx08（月历选日与多提醒）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t269`（`codex-nx-06-08`）
- 工作区：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`（分支 `feat/wave-tasks`，当前提交 `c8098fe5`，已合并最新后端契约 `2e5576cb`）
- 派发单：`t269/task01.md`
- 回执：`t269/report01.md`（完成后原子写入）

## 任务目标

在已交付 `nx04` 工作台框架与 `nx05` 轨道/关系图的基础上，完成 Tasks Change 剩余的两块前端业务交付，并顺带修复 `t261/report01.md` 第 8 项（`useTaskToday.ts` 浏览器时钟偏快复查）：

1. **`nx06-UI`（分类子树操作、批量整理工具条、文件夹与任务排序）**
2. **`nx08`（完整月历选日投影/预填与任务详情多提醒管理）**
3. **`report01.md` 第 8 项（`useTaskToday.ts` 浏览器时钟偏快导致 `startAt` 卡在等待）**

> **重要隔离边界（避免与并行分支冲突）**：
> 本任务**只修改** `plugins/tasks/src/ui/*`、`plugins/tasks/src/shared/*`（如需）、`plugins/tasks/test/*`，以及 E2E 脚本 `tests/e2e/workflows/task-journey.spec.ts`、`tests/e2e/workflows/automation-center.spec.ts`（E2E 只写不跑）。
> **不要修改** `packages/ui/*`、`packages/workbench/*`、`plugins/tasks/src/engine/*`、`plugins/automations/*` 或 `.agents/dev/changes/*`。

## 必读依据

1. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`（S2、S4 月历/批量、S6 提醒、S7）
2. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/design.md` 与 `prototype-review.md`
3. 已确认原型 v2（`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/{index.html,app.js,actions.js,model.js,style.css}`）
4. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/06-folders-and-batch.md` 与 `tasks/08-calendar-reminders.md`
5. `.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t261/report01.md` 第 8 项（`useTaskToday.ts`）
6. `.agents/skills/zh-modern-web-guidance/SKILL.md`（涉及 HTML/CSS/客户端 TS，先执行 `search` / `retrieve`，将检索记录写入报告）
7. `AGENTS.md`（未发布阶段不做兼容；所有动效/对话框/排序复用 `@huhu/ui` 共享原语；单测逐文件通过共享锁串行运行；不跑 E2E/构建/全仓检查）

## 交付清单

### 一、`nx06-UI`：分类菜单/复制/删除恢复、批量选择工具条与排序

1. **分类子树操作（左树与文件夹页统一入口）**：
   - 核对已有 `TaskFolderEditor` / `TasksNav` / `TaskPages` 入口，完整提供：新建子夹、改名与外观（14 预设色/自定义色/40 图标）、移动分类（防止移进自身/后代及同父重名）、**复制整棵子树**（调用 `tasks.folders.copy`，居中确认/结果反馈，展示生成新根 ID 或 Web `workspace-write` 桌面边界错误原因，复制后不自动派发并立即刷新树与列表）、**删除分类**。
   - **删除分类严格对接 `2e5576cb` 新契约**：
     - 先调 `tasks.folders.deletePreview`，在居中删除确认中清楚列出涉及文件夹数、任务数、跨界关系数；用户取消零写入；
     - 确认时调用 `tasks.folders.delete`，**必须传入** `expectedTreeVersion: preview.treeVersion`、`expectedGraphVersion: preview.graphVersion`、`tasks: preview.tasks.map(({ id, expectedVersion }) => ({ id, expectedVersion }))`；
     - 完整承接分项回执与恢复流：对需要永久删除确认（回收站拒收）、逐项版本冲突、已移除项/未处理项逐条反馈，调用 `tasks.deletions.list` 与 `tasks.deletions.resume`（支持崩溃/刷新后显示待恢复删除操作提示条与按同一操作继续恢复，恢复期间清晰提示相关任务处于恢复保护）。
2. **批量选择模式与工具条（文件夹页 + 已完成页）**：
   - 在文件夹页和已完成页提供「批量选择」切换按钮，进入选择模式后行首圆圈和详情打开让位于勾选；「全选」仅选中当前可见行；提供清晰计数与退出/取消按钮。
   - 文件夹页工具条支持：
     - **按可见顺序串联**（`tasks.batch.chain`）：按当前可见顺序串联选中项，遇成环/冲突展示可读原因与环路/影响项；
     - **批量完成 / 重开**（`tasks.batch.setStatus`）：混合选中正确演示，触及等待项（未完成前置或未来 `startAt`）先弹居中确认说明原因，取消零写入；
     - **批量移动到分类**（`tasks.batch.move`）：居中选择目标分类（含根目录），提交后刷新树与列表；
     - **批量删除**（`tasks.batch.delete`）：走居中系统删除确认，复用上述逐项回执与 `tasks.deletions.resume` 恢复语义。
   - 已完成页工具条仅开放 **重开** 与 **删除**。
   - 每次批量写入携带逐项稳定 ID、`expectedVersion` 和操作意图键；版本冲突时显示影响项并刷新权威列表。
3. **分类树与夹内任务排序（复用 `@huhu/ui` `SortableList` / `useSortable` / `SortableControls`，动效 14）**：
   - 文件夹列表内的未完成任务支持夹内手工排序（指针拖拽 + 触屏 280ms 长按手柄 + 键盘与按钮等价入口，Esc/pointercancel 取消不落盘），持久化调用现有任务顺序/分类移动接口；
   - 左侧分类树同级文件夹支持拖拽/键盘重排与跨父移动（调用 `tasks.folders.move`），遵循移动合法性校验。
   - 严禁自写拖拽动效或手势状态机，必须复用 `@huhu/ui` 已交付的共享排序原语。

### 二、`nx08`：完整月历选日与任务详情多提醒

1. **月历页面（对齐 S4 月历与原型 v2）**：
   - 周一开头、支持上月/下月翻月与「回到今天」；
   - 月格同时按工作台**全局时区**投影「自身截止日」与「完成日」标记（两种视觉含义清晰区分，带形状/文字不只靠颜色；**继承截止不进入月格**）；
   - 选中日期区域展示当日截止与当日完成任务；**同一任务在同一天既截止又完成时，只显示一行且同时带两个徽章/标记**；跨日（截止日与完成日不同）分别出现在各自日期中；
   - 点击选中日中的任务打开同一右侧详情；
   - 月历页快速添加默认带入所选日期作为 `due`（写入并读回一致的本地日期 `YYYY-MM-DD`，不把日期字符串当 UTC 零点）；
   - 全局时区切换（如 UTC ↔ Asia/Taipei）、午夜跨日与 `startAt` 到达时及时重新推导月格与选中日列表。
2. **任务详情多提醒管理（`TaskReminderPlans.tsx` 与 `TaskDetail.tsx`）**：
   - 核对并完善详情中的提醒区域：支持为同一任务创建多条独立定时提醒（调用 `automations.plans.createTaskReminder`，按工作台全局时区解释输入，带稳定意图键保证同意图重交仅生成一个 `planId`）；
   - 支持列出当前任务的所有提醒计划，按 `planId` + `revision` 修改时刻、暂停/恢复、删除，并提供直达自动化中心定位同一计划的入口；
   - Automations 计划能力不可用或只读时，任务本身仍可阅读与勾选，提醒区清晰展示不可用原因；
   - 确认前端已无任何旧任务内提醒字段（`reminders`）的残余读写。

### 三、修复 `t261/report01.md` 第 8 项（`useTaskToday.ts` 浏览器时钟偏快）

- 位置：`plugins/tasks/src/ui/useTaskToday.ts` 及 `plugins/tasks/test/task-today.test.tsx`。
- 问题：当浏览器本机时钟比 Engine 时钟走快时，到达 `startAt` 后浏览器先判定快照过期并立即刷新、随后把该 `(taskId, startAt)` 去重；若 Engine 此时尚未到点仍返回等待，则零事件下当天不会再主动复查，任务卡在等待。
- 修复：结合权威读模型/响应时间基准或带合理退避与上限的复查机制（若刷新后该项仍处于 `startAt` 等待状态且原因仍是未到开始时间，继续安排下一次复查直到 Engine 权威快照放行或超出合理偏移上限，避免死循环和无意义高频轮询），并在 `plugins/tasks/test/task-today.test.tsx` 补齐「浏览器时钟比服务端快数秒 -> 首次刷新服务端仍等待 -> 后续复查解锁」的回归单测。

### 四、Playwright E2E（只写不跑）

- 在 `tests/e2e/workflows/task-journey.spec.ts` 中新增或完善场景 **「复制分类、批量串联和删除恢复」**（覆盖子树复制含已完成/Agent/内外边验证、批量串联/混合完成重开/移动与全选当前可见、取消删除零写入及回收拒收/恢复流程）。
- 在 `tests/e2e/workflows/automation-center.spec.ts` 中新增或完善场景 **「任务月历选日创建和统一提醒」**（覆盖跨月/选日创建带 `due`、同日截止与完成单行双标、详情多提醒创建/修改/暂停与自动化中心定位同一 `planId`）。
- 仅做 TypeScript 语法校验，**不运行** Playwright E2E，在报告中列出需由 Lead 运行的命令与用例名。

## 验证与交付要求

- **定向单测（必须逐文件通过共享锁串行运行）**：
  `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件>`
  补齐并跑通覆盖以下全部行为的单测：
  - 分类复制/移动/删除预览与新契约提交/恢复提示条；
  - 批量选择全选当前可见、串联/成环拒绝、混合状态与等待项确认、批量移动、已完成页仅重开与删除；
  - 夹内与分类树排序（含拖拽与键盘/按钮）；
  - 月历跨月、UTC vs Asia/Taipei 跨日完成投影、继承截止不入格、同日单行双标、选日预填 `due`；
  - 详情多提醒创建（同 `intentKey` 幂等）、修改、暂停/恢复与不可用降级；
  - `task-today.test.tsx` 浏览器时钟偏快复查回归。
- **单包类型检查与静态检查（共享锁下串行）**：
  - `pnpm --dir plugins/tasks typecheck`（或 `tsc --noEmit -p plugins/tasks/tsconfig.json`）
  - 改动文件 `oxfmt --check`、`oxlint -c oxlint.json`、`stylelint`（若改 CSS）、`scripts/check-css-classes.mjs` / `check-css-ownership.mjs` / `check-css-duplicates.mjs` / `check-css-layers.mjs` / `check-ui-colors.mjs`、`git diff --check`。
- **不要运行**：全仓单测、Playwright E2E、全仓 `pnpm typecheck`、`pnpm build`、`pnpm knip` 或打包。
- **提交与报告**：在 `feat/wave-tasks` 上提交（可按 `nx06-UI` 与 `nx08` 拆成 2 个清晰提交，或 1 个干净提交），完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t269/report01.md`。
