# Task 01：mo05 — 首页卡片翻卡（12）与长按排序原语（14）

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25x`（`claude-mo-home`）
- **派发单**：`task01.md`
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25x/report01.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion-b`（分支 `feat/wave-motion-b`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/05-home.md`
- **关联验收报告（只读参考，勿直接编辑，由 Lead 验收后写入）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/05-home.md`

## 强制前置步骤（不可跳过）
1. 阅读并执行 `.agents/skills/zh-modern-web-guidance/SKILL.md`：使用 `pnpx modern-web-guidance@latest search` 与 `retrieve` 检查本票涉及的 Web 平台能力（如 pointer events drag reorder / 3d card flip reduced motion / aria live announcements / keyboard reordering），遵循回退策略（Electron 捆绑 Chromium 152，独立 Web 按 Baseline Widely available），并在 `report01.md` 末尾包含 `### Modern Web Guidance` 章节。
2. 阅读权威规格、设计与已确认原型 v2：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`（重点 12、14、全工作台适用规则、一致性与验收）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype-review.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/05-home.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/dashboard.js`、`views.css`、`index.html`
   - `.agents/dev/notes/context/design-system.md`

## 目标与要求
交付 **mo05（首页卡片参数与布局草稿）** 及供全工作台复用的 **`SortableList` 长按排序原语**（014）：

1. **`packages/ui` 独立原语文件（为了与并行分支 `wave-motion` 零合并冲突）**：
   - **不要修改** `packages/ui/src/components/motion.tsx`、`packages/ui/src/styles/tokens.css` 或 `packages/ui/src/styles/components/overlays.css`！
   - 新建独立组件文件 `packages/ui/src/components/SortableList.tsx` 和独立样式文件 `packages/ui/src/styles/components/sortable.css`（并在 `packages/ui/src/index.ts` 末尾追加 `export * from "./components/SortableList.js";`，在 `packages/ui/src/styles/index.css` 适当位置追加 `@import "./components/sortable.css" layer(components);`）。
   - 同时可按需新建独立 `packages/ui/src/components/FlipCard.tsx`（或内置于 `DashboardCatalog` 样式/组件，如果作为通用组件放独立文件导出也可）。
   - **`SortableList` 原语必须满足以下全部契约**（后续将被 SSH 5 处列表、Ledger 总览卡片、档案分类字段和 Tasks 夹内排序复用）：
     - 仅在手柄上接受拖动：触屏/粗指针（`pointerType === "touch"` 或粗指针）在手柄上长按 **280ms** 后拾起浮起；长按前移动超出阈值（如 6px）取消拾起并交还滚动；鼠标（`pointerType === "mouse"`）在手柄上按下移动直接拾起；
     - 拾起后当前项浮起跟手，其他项在预计落点平滑让位，释放后才通过 `onReorder(nextIds)` 更新真实顺序；
     - 拖动中按 `Esc`、触发 `pointercancel` 或丢失指针捕获（`lostpointercapture`）时立即取消并恢复原顺序；
     - 完整键盘支持：聚焦手柄后用 `ArrowUp` / `ArrowDown` 调序，同时支持显式上移/下移操作按钮，并在排序完成时支持读屏 `aria-live` 播报；
     - 系统减少动效（`useMotionPolicy().reduced`）下直接切换终态不做空间位移动画；
     - 支持禁用/只读态（`disabled`）。

2. **首页卡片目录翻卡（12）**（`packages/workbench/src/home/DashboardCatalog.tsx` 及样式）：
   - 在卡片目录中，点击卡片翻转触发器或用 Enter/空格，卡片沿 Y 轴平滑旋转 180°，背面展示该卡片的来源（插件/模块名）、推荐尺寸和当前可用性状态；再激活返回正面；
   - 两面共享一个操作焦点（或翻转后焦点稳定可读），未显示面设 `aria-hidden` / `inert` 确保读屏只读当前面；
   - 中途快速再次点击立即反向；插件不可用时仍可翻面阅读参数；
   - 减少动效时不做 3D 旋转，直接切换正反两面内容；
   - 原有「添加卡片」和「恢复默认」等生产操作保持完整可达。

3. **首页单列布局编辑长按排序（14）**（`packages/workbench/src/home/Dashboard.tsx`、`DashboardGrid.tsx`、`dashboard-layout.ts`、`useDashboard.ts` 及样式）：
   - 在单列编辑模式下，使用 `SortableList` 替换/增强手动排序，支持触屏长按 280ms 拖动、鼠标拖动手柄、手柄方向键与显式上/下移按钮，得到完全一致的草稿顺序；
   - 多列宽屏继续保留既有 `React Grid Layout` 网格尺寸与碰撞规则；
   - 取消编辑恢复初始顺序；保存失败保留当前草稿并提示可重试，重试只提交当前草稿；保存成功后重开按实例 ID 正确回读相同顺序。

4. **测试与 E2E spec**：
   - 编写并运行定向单测（覆盖 `SortableList` 的 280ms 长按拾起、长按前移动取消、鼠标拖动、`Esc`/`pointercancel` 回位、键盘与按钮调序、reduced-motion；覆盖 `DashboardCatalog` 翻卡与无障碍、草稿取消/保存失败重试），每次只运行一个测试文件；
   - 更新/补充 `tests/e2e/workflows/dashboard-appearance-package.spec.ts` 中覆盖 12 翻卡与 14 排序/取消/保存重开的场景（**只写不跑 E2E**）。

## 硬性约束
- 仅修改新建的 `packages/ui` 独立原语文件（及 `index.ts`/`styles/index.css` 追加一行导出/导入）、`packages/workbench/src/home/*`（及对应 CSS/测试）和 `tests/e2e/workflows/dashboard-appearance-package.spec.ts`；不要碰 `AppShell`、`CommandPalette`、`Dialog`、`motion.tsx`、`plugins/*`、`packages/contracts/*`；不要修改 `.agents/dev/changes/` 下的业务报告。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
  不得运行全仓 typecheck、全量单测、全仓 lint、knip、构建、打包或 Playwright E2E。
- 完成后在 `feat/wave-motion-b` 分支提交一个干净的 commit。
- 绝不再自行派发子 Agent。

## 交付与回执格式
完成后先在同一目录写临时稿再原子发布到：
`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25x/report01.md`
回执中须包含：
1. 任务身份核对（共享根、地址 `t25x`、`task01.md`、工作目录、分支与最终 commit SHA）
2. 执行状态（`done` 或 `blocked`）
3. 导出的 `SortableList`（及 `FlipCard` 如有）精确 TypeScript 签名与样式类名
4. 已运行的定向单测清单与通过结果
5. 未运行的验证项清单（含 E2E spec 路径与用例名）
6. `### Modern Web Guidance` 章节（按技能第 4 步格式）
