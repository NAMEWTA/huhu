# Task 01 · Stage 1 整合 E2E 脚本对齐与补充（旧选择器修复 + nx10 + mo11 动效性能 + 组合场景）

- 共享根：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- 终端：`t26q`（`codex-stage1-e2e`）
- 工作区：`/home/wta/projects/huhu`（分支 `main`，当前提交 `b588a558`）
- 派发单：`t26q/task01.md`
- 回执：`t26q/report01.md`（完成后原子写入）

## 任务目标

在 Stage 1 全量功能已合入 `main`（`b588a558`）且全仓 `build` / `lint` / `typecheck` / `knip` / `Vitest` 全部清零的基础上，完成全部 Stage 1 Playwright E2E 脚本的对齐与补充（**E2E 只写不跑**，Lead 将在随后统一串行实机执行），在 `main` 上做一次精确干净的提交。

> **重要工作区纪律**：主工作区有用户未提交的 `.agents/dev/context/team/huhu-development*.md` 和未跟踪的 `.agents/system/herdr-core/`。**严禁修改、暂存或提交它们！** 提交时仅精确 `git add` 本次新增/修改的 `tests/e2e/` 文件（及相关 `knip.json` 如新增了独立 spec 文件需确保 `knip` 仍通过）。

## 必读依据

1. `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/program.md`（第 44、83–91 行，阶段一整体验收与组合场景）
2. `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/10-integrated-acceptance.md`（`nx10` 场景「CLI 创建到派发回执与人工完成」）
3. `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md`（第 36–41 行「性能与可访问性验收协议」）与 `tasks/11-integration.md`
4. 实际组件实现：`packages/workbench/src/command-palette/CommandPalette.tsx`、`plugins/tasks/src/ui/{TasksModule,TaskPages,TaskRows,TaskQuickAdd,TaskOrganization}.tsx`、`packages/ui/src/components/{CrossfadeSwitch,SlideDrawer,MasterDetailPane,SwipeCategoryBar,Dialog,SortableList}.tsx`

## 必须完成的四项工作

### 1. 扫描并修复全部因 `mo01`（行内展开搜索）与 `nx04`（Tasks NextTodo 新布局）漂移的既有 E2E 选择器与交互断言
请逐一排查 `tests/e2e/` 全目录（重点包括但不限于以下文件，请用 `rg` 全量核查）：
- `tests/e2e/window-chrome.spec.ts`（`mo01` 标题栏行内展开搜索替代旧弹窗 `command-palette` dialog，含 `nativeHits`、约 L135–138 / L416–417 等）
- `tests/e2e/workflows/workbench-baseline.spec.ts`（F22 命令面板定位约 L765–810 以及涉及 Tasks 旧控件处）
- `tests/e2e/knowledge/editor-link-shortcut.spec.ts`（命令面板相关）
- `tests/e2e/a11y.spec.ts`（约 L48–55 命令面板与快速捕获对话框）
- `tests/e2e/shell.spec.ts`（约 L233、L3415 等旧 Tasks 选择器或命令面板定位）
- `tests/e2e/knowledge/compact-submit.spec.ts`（约 L84 旧 Tasks 快速提交选择器）
- `tests/e2e/perf.spec.ts`（约 L283 旧 Tasks 选择器）
- `tests/e2e/workflows/ux-matrix.spec.ts`（检查是否受 `mo01`–`mo10` / `nx01`–`nx09` 交互变更影响）
- 排查 `tests/e2e/` 中任何引用已删除的 Tasks 旧三态（`in_progress`/`doing`/看板/`project`/`task-views`/旧提醒）或旧抽屉/弹窗选择器的位置并一并同步！

### 2. 补充 `nx10` 端到端闭环场景（`tests/e2e/workflows/task-journey.spec.ts`）
在 `tests/e2e/workflows/task-journey.spec.ts` 中新增（或完善）规格约定的场景：
- 用例名：**`CLI 创建到派发回执与人工完成`**
- 覆盖行为：在同一干净 Vault 中：
  1. 通过真实 CLI 入口（或与 `external-task-web.spec.ts` 相同的真实 CLI 子进程/能力）创建带分类的待办任务，核实其即时出现在已打开的 Tasks「接下来」页面，且 UI/CLI/MCP 读回同一稳定 ID；
  2. Inbox 转换一条待办进入同一 Vault 与分类，核实转换结果与 Tasks 列表一致；
  3. 关联前置/后续依赖关系，验证前置未完成时后续不在「接下来」且自动化预览跳过，前置完成后后续立即进入「接下来」；
  4. 为同一任务创建提醒计划并在自动化中心按同一 `planId` 定位；
  5. 对 Agent 任务通过受控测试夹具完成派发回执链路核对（同一 `dispatchId`/`runId`，不伪造完成态），最终由人工勾选完成并进入「已完成」历史，核实全程同一稳定 ID 与真实副作用。

### 3. 新增 `program.md` 阶段一组合验收场景（`tests/e2e/workflows/tasks-motion-combo.spec.ts`）
严格对照 `program.md:89` 编写端到端组合场景（用例名 **`阶段一组合：Tasks 窄屏转场、筛选、跨夹删除收行与 Inbox 即时入列`**）：
1. 窄屏（如 640px 窗口 / Tasks 容器 < 680px）打开 Tasks；
2. 以 200ms 交叉渐变切到「已完成」；
3. 推入一项 Agent 任务的详情并返回原行（核实 `MasterDetailPane` 推入、返回后原行焦点与列表滚动保留）；
4. 居中弹出筛选对话框（05），勾选/应用筛选后核实列表实时更新（取消不生效、应用生效）；
5. 删除一个含跨夹依赖的分类，走预览→居中删除确认（07）→ 按回执收行与清边（核实取消零写入，确认后跨夹依赖正确清理）；
6. 从 Inbox 将一条收件转为任务（带目标分类），核实在已打开的 Tasks 页面无需刷新直接出现同一任务 ID。
（同时核对 `knip.json`：`tests/e2e/workflows/*.spec.ts` 已在 entry 中，无需额外配置，但请确认 `pnpm knip` 通过！）

### 4. 在 `tests/e2e/perf.spec.ts` 追加 `mo11` 16 项工作台交互性能与帧预算采集（`program.md:44` + `workbench-interaction-motion/design.md:36–41`）
在 `tests/e2e/perf.spec.ts` 中追加一个清晰的 `mo11` 动效流畅度采集用例（用例名 **`mo11 交互动效首反馈 P95、慢帧占比与长任务预算`**）：
- 构造小 Vault 与 1,000 条 Inbox 收集记录夹具（复用 `perf.spec.ts` 既有夹具风格），先预热 1 次；
- 分别对以下 5 条核心交互旅程各连续执行 20 次：
  1. 连续打开三条 Inbox 记录（分栏切换 / 窄屏推入）；
  2. 图片目录往返同一张共享图片（02/16）；
  3. 连续切换三次顶部同级功能标签（03 200ms 交叉渐变）；
  4. 首页卡片目录翻卡 / 布局排序拖动一行（12/14）；
  5. 开关工作台左侧导航抽屉与通知抽屉（06）。
- 在真实浏览器/Electron 中采集并输出结构化指标 JSON 到 `temp/dev/stage1-motion-perf/metrics.json`（含环境信息：Electron/Chromium 版本、平台、DPR、视口、主题、减少动效状态；每条旅程的首次可见本地反馈 P50/P95 ms、过渡期 >33.4ms 慢帧占比 %、动效引发 >50ms 主线程 Long Task 计数）；
- 对预算做断言：首次反馈 P95 ≤ 100ms、过渡期 >33.4ms 慢帧占比 < 5%、动效主线程 >50ms 长任务 = 0（同时支持小 Vault 与 1,000 条大夹具两组记录，并记录减少动效模式终态）。

## 验证与交付要求

- **不要运行 Playwright E2E**（由 Lead 随后统一串行实机执行）；也不要运行 `pnpm build`、全量 Vitest 或打包。
- 对所有改动与新增的 `.ts`/`.tsx` 文件运行（共享锁串行）：
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec oxfmt --check <改动文件>`
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec oxlint -c oxlint.json <改动文件>`
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec tsc --noEmit -p tsconfig.json`（或确认根目录与 `tests/e2e` TypeScript 类型检查零错误）
  - `flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm knip`
  - `git diff --cached --check`
- **提交与报告**：在 `main` 精确提交改动与新增的 E2E 文件（严禁碰 `huhu-development*.md` 与 `.agents/system/herdr-core/`），完成后原子写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26q/report01.md`，完整列出供 Lead 执行的 E2E 命令清单。
