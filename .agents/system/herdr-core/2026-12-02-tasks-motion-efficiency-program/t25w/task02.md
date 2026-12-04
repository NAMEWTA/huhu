# Task 02：mo02 — 收件箱导航（01/09/15）与 MasterDetailPane / SwipeCategoryBar 原语

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25w`（`claude-mo-shell`）
- **派发单**：`task02.md`（承接已提交的 `task01.md` / `786366ba`）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report02.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`（分支 `feat/wave-motion`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/02-inbox-navigation.md`
- **关联验收报告（只读参考，勿直接编辑）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/02-inbox-navigation.md`

## 强制前置步骤
1. 执行 `.agents/skills/zh-modern-web-guidance/SKILL.md`：针对本票涉及的新特性（如 container queries / pointer gesture / swipe tabs / focus restoration / ARIA tablist）运行 `pnpx modern-web-guidance@latest search` 与 `retrieve`，在 `report02.md` 末尾保留 `### Modern Web Guidance` 章节。
2. 阅读权威规格、原型 v2 与现有收件箱实现：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`（重点 01、09、15、全工作台适用规则）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/design.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/02-inbox-navigation.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/inbox.js`、`views.css`、`index.html`
   - `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md`（重点 B1）
   - `plugins/inbox/src/ui/InboxModule.tsx`、`plugins/inbox/src/ui/inbox.css`

## 目标与要求
交付 **mo02（收件箱分类与宽窄阅读）** 及供 `mo08–10` 与 `tasks-nexttodo` 04/05 复用的两个 **`packages/ui` 共享原语**：

1. **`packages/ui` 新原语（独立文件，从 `packages/ui/src/index.ts` 导出；不要碰 `SortableList`/`StepFlow`/`CollapsibleHeader`）**：
   - **`MasterDetailPane`**（编号 01 推入/返回 + 15 分栏联动）：
     - 基于**容器实际宽度**（`ResizeObserver` 或容器查询配合状态同步）和调用方传入的 `breakpoint`（Inbox 传 `820`，Tasks 传 `980`/`680`，其他模块沿用各自断点）：
       - 宽于等于 `breakpoint`：双栏分栏呈现，左列表保留滚动与选中，右侧立即显示详情；
       - 窄于 `breakpoint`：单栏模式；进入详情时详情从右缘推入（`translateX(100%) → 0`），旧列表同时向左 7% 并变暗（`translateX(-7%) brightness(.82)`），时长 `--motion-move`（220ms，`--ease-out`）；返回时沿原方向倒放；
       - 窗口/容器在阅读中跨 `breakpoint` 缩窄或展宽时：保留当前选中身份与焦点上下文（宽屏选中后缩窄先停在详情；展宽时回到双栏且不丢选中和滚动）；
       - 离场层立即设 `inert` 与 `aria-hidden="true"`；返回时恢复原列表的滚动位置和触发行焦点（若原行已消失，调用方可通过 fallback 回调或相邻行逻辑恢复焦点，不丢焦点到 `body`）；
       - 减少动效（`useMotionPolicy().reduced`）或播放途中偏好翻转时直达终态；连续快速「打开 A → 返回 → 打开 B」取消旧动画只保留最后意图。
   - **`SwipeCategoryBar`**（编号 09 滑动分类，或增强共享分段/分类轨道原语，供 Inbox 状态、首页任务卡筛选、插件中心状态筛选、Ledger 固定/借贷、SSH 传输筛选、HomeCLI 历史筛选复用）：
     - 分类栏（支持点击、横向拖动分类栏、`ArrowLeft`/`ArrowRight`/`Home`/`End` 键盘导航，完整 `tablist`/`tab`/`tabpanel` ARIA 语义）与下方内容轨道共享同一个连续进度值（下划线指示条与内容轨道同步横移）；
     - 释放拖动后吸附到目标分类；快速反向拖动从当前位置自然接手；
     - 纵向滚动优先，且不与行内左滑手势冲突（分类栏横拖只在分类栏或明确区域生效，行内横滑留给 13 行操作）；
     - 减少动效时直接切到终态。

2. **收件箱接入（`plugins/inbox/src/ui/InboxModule.tsx`、`inbox.css` 等）**：
   - 使用 `MasterDetailPane`（`breakpoint={820}`）承载收件列表与右侧详情：
     - 宽屏（≥820px）点击条目仅更新右侧详情，保留列表节点、分类、筛选和滚动位置；重新选中同一长记录保持阅读位置；
     - 窄屏（<820px）选中推入详情，左上返回按钮/Esc 返回列表并恢复原筛选、滚动和触发行焦点（若条目已归档/转换离开当前组，焦点落同组相邻行或「新建」按钮）；
   - 使用 `SwipeCategoryBar` 承载收件箱三个状态分类（含计数与可访问状态一致、分类空态和处理后详情均可干净退出）；
   - 保留所有现有收件箱业务能力（来源筛选、整理/归档/转为笔记/档案/任务回执与撤销），并为紧随其后的 `mo03`（行左滑、新建/筛选居中弹窗与删除确认）留出清晰稳定的行身份（`data-record-id` 等）与焦点落点。

3. **测试与 E2E spec**：
   - 编写并运行 `MasterDetailPane`、`SwipeCategoryBar` 及 `InboxModule` 宽窄导航/分类联动的定向单测（每次一个文件，用 `flock`）；
   - 更新/补充 `tests/e2e/knowledge/compact-inbox.spec.ts` 与 `tests/e2e/workflows/workbench-knowledge.spec.ts`（**只写不跑 E2E**）。

## 硬性约束
- 仅修改 `packages/ui`（新原语及导出/样式）、`plugins/inbox` 和上述 2 个 E2E spec；不要碰 `SystemDeleteDialog`、`Dialog`、`packages/workbench/src/home/*`、`plugins/mail/*`、`plugins/notes/*`、`plugins/tasks/*`；不要修改 `.agents/dev/changes/` 下的业务报告。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 完成后在 `feat/wave-motion` 分支提交一个干净的 commit。
- 绝不再自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report02.md`，包含：
1. 任务身份核对（共享根、`t25w`、`task02.md`、工作目录、分支与 commit SHA）
2. 执行状态
3. `MasterDetailPane` 与 `SwipeCategoryBar` 的精确 TypeScript 导出签名与 CSS 类名（供 `mo03/08–10` 与 `nx04–06` 调用）
4. 已运行的定向单测清单与单包 typecheck 结果
5. 未运行的验证项清单（含 E2E spec 与用例名）
6. `### Modern Web Guidance` 章节
