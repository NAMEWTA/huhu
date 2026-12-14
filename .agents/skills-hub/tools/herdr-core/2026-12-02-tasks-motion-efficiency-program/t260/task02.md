# Task 02：nx05 — 文件夹列表依赖轨道与按需加载的关系图（React Flow + ELK Worker）

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t260`（`claude-nx-ui`）
- **派发单**：`task02.md`（承接 `task01.md` / `cee8bc12`，且 Lead 已为 `@huhu/plugin-tasks` 安装好 `@xyflow/react@12.12.0` 与 `elkjs@0.12.1`）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t260/report02.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`（分支 `feat/wave-tasks`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/tasks/05-relations-view.md`
- **关联验收报告（只读参考，勿直接编辑）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/05-relations-view.md`

## 强制前置步骤
1. 按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 检查图形交互无障碍/键盘操作/懒加载最佳实践，并在 `report02.md` 末尾保留 `### Modern Web Guidance` 章节。
2. 严格复刻上游 NextTodo 固定提交 `6d9f9316` 与已确认原型 v2（`022fdffd`）：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`（S2 夹内次序、S3 列表轨道与关系图）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/design.md`、`reuse.md`、`tasks/05-relations-view.md`
   - `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md`（**重点 B8**：沿用 `@xyflow/react` 12.12.0 和 `elkjs` 0.12.1，ELK 在 worker 中排版，**仅在打开关系图时按需加载**！）
   - 上游 NextTodo 固定源码（`/home/wta/projects/huhu/temp/sources/nexttodo`）：
     - `apps/web/src/views/Graph.tsx`、`graph-layout.ts`、`elk-worker.ts`（或 ELK worker 入口）
     - `apps/web/src/domain/graph.ts`、`rail.ts`
     - `apps/web/src/styles/lists.css`（轨道与关系图样式）
   - 原型 v2：`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype/{app.js,actions.js,style.css}`
   - 本仓库已移植好的共享算法：`plugins/tasks/src/shared/{task-graph.ts,task-rail.ts}`（`topologicalFolderTasks`、`buildGraphScene`、`transitiveReduction`、`railLayout`、`plainRail`）。

## 目标与要求
交付 **nx05（在文件夹列表和关系图中调整先后）**：

1. **文件夹列表依赖轨道与拓扑排序**（通过 `nx04` 预留的 `FolderBody` 与 `FolderSlots` 接入）：
   - 文件夹页顶部提供「列表 / 关系图」切换（切换使用 `CrossfadeSwitch` 200ms 交叉渐变，03）；
   - 列表视图中，未完成任务沿 `topologicalFolderTasks` 拓扑次序展示，已完成任务默认折叠显示；
   - 列表左侧使用 `railLayout` 绘制实心/虚线圆点与依赖连接轨道（与原型 `folderRails` 与上游 `rail.ts` 保持一致，自动隐藏传递冗余边）；
   - 当轨道数超出上限（桌面 > 5 道、窄屏 > 3 道，`railLayout` 返回 `null`）时，自动降级为清爽普通列表并在 `beforeList` 位置提供「关系较密，前往关系图查看」入口按钮！

2. **按需加载的 React Flow + ELK Worker 关系图（严格遵守批次 B8）**：
   - **必须使用 `React.lazy(() => import("./TaskGraphView.js"))`**（带清晰加载态 `<Suspense>`），确保在未点击「关系图」时，主包与首页/列表视图绝不静态导入 `@xyflow/react`、`@xyflow/react/dist/style.css` 或 `elkjs`！
   - **ELK 在 Web Worker 中排版**（例如 Vite `new Worker(new URL("./elk.worker.ts", import.meta.url), { type: "module" })` 或兼容 Electron/Web/Vitest 的懒加载回退：有 `Worker` 时在 worker 中跑 `elkjs/lib/elk-worker.min.js` 或 `elkjs`，在 jsdom/无 Worker 环境中提供安全异步回退以便单测与降级）；
   - 节点与场景使用 `buildGraphScene` + `transitiveReduction`：
     - 展示当前文件夹节点以及紧邻的跨夹关联节点（跨夹节点明确标注分类路径，点击同样打开同一右侧详情！）；
     - 支持「显隐已完成项」开关；
     - 宽屏（≥680 或桌面容器）横排（`LR` 从左到右），窄屏（<680）纵排（`TB` 从上到下）；
     - 选中节点高亮并与右侧 `TaskDetail` 联动（同一任务 ID，在图或详情编辑/增删边后两边立即一致）；
     - 关系图视觉上应用 `transitiveReduction` 隐藏传递冗余边（保留显式边持久化，详情面板仍能逐一查看和移除所有显式关联）；
   - **连线模式与删边交互**：
     - 「连线」模式：依次选前置节点、后续节点调用 `tasks.dependencies.add`（携带 `expectedGraphVersion`）；按 `Esc` 或取消按钮退出连线模式；
     - 成环或自环时展示可读的环路提示（列出涉及任务），原图不变；
     - 点击边或选择边删除前弹出居中确认框（展示两个端点任务标题，初始焦点取消），确认后调用 `tasks.dependencies.remove`；
     - **完整键盘等价入口**：面向键盘用户提供不依赖拖拽画布的等价按钮（选择节点、加前置/加后续、删边），详情里的 `TaskDependencyPanel` 与关系图共用同一 `tasks.dependencies.add/remove` 写入口与冲突错误提示！
   - **样式与主题**：所有节点、边、画布背景、选中态与标记全部使用 Huhu 主题 token（明暗主题无缝适配，满足 `stylelint` 与 `check-ui-colors`；若导入 `@xyflow/react/dist/style.css` 请遵守项目的样式层规范或在独立懒加载样式中处理并通过 `check-css-layers` / `check-css-ownership` 等静态脚本核验！）。

3. **测试与 E2E spec**：
   - 编写并运行定向单测（覆盖 `FolderBody` 拓扑排序与轨道渲染、过密轨道 >5/>3 降级提示与关系图入口、`TaskGraphView` 按需加载与横纵排布局、显隐已完成、两点连线与 Esc 取消、成环提示原图不变、删边确认与两个端点显示、跨夹节点点开同一详情、键盘等价入口），每次一个文件用 `flock`；
   - 更新 `tests/e2e/workflows/tasks-layout.spec.ts` 中场景「分类轨道与关系图共用依赖」（**只写不跑 E2E**）。

## 硬性约束
- 仅修改 `plugins/tasks/src/ui/*`、`plugins/tasks/test/*`、`tests/e2e/workflows/tasks-layout.spec.ts`（以及已有的 `plugins/tasks/package.json`/`pnpm-lock.yaml` 如果需要确认导出）；不要碰其他插件或 `.agents/dev/changes/` 验收报告。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 对改动文件跑 `oxfmt`/`oxlint`/`stylelint`、5 项 CSS 静态脚本及单包 typecheck（持锁），在 `feat/wave-tasks` 提交一个干净的 commit。
- 绝不再自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t260/report02.md`，包含身份核对、执行状态、按需加载与 ELK worker 架构说明、已运行单测/静态检查结果、未运行 E2E 用例名及 `### Modern Web Guidance`。
