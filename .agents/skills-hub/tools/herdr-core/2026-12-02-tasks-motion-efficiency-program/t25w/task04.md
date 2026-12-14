# Task 04：mo06 — 可跳过的初次使用导览（10）

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25w`（`claude-mo-shell`）
- **派发单**：`task04.md`（承接 `task03.md` / `48e3c845`）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report04.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`（分支 `feat/wave-motion`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/06-tour.md`
- **关联验收报告（只读参考，勿直接编辑）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/06-tour.md`

## 强制前置步骤
1. 执行 `.agents/skills/zh-modern-web-guidance/SKILL.md`：检索横向整页吸附分页（CSS scroll-snap carousel / `scrollend` 事件及其回退 / `aria-current` / reduced motion）最佳实践，并在 `report04.md` 末尾保留 `### Modern Web Guidance` 章节。
2. 阅读权威资料与原型 v2：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`（重点 10）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/06-tour.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/setup.js`（`tour / seek / settle`）、`views.css`、`index.html`
   - `packages/workbench/src/launch/LaunchPage.tsx`、`packages/workbench/src/shell/AppShell.tsx`、`apps/desktop/src/renderer/workbench.tsx`、`apps/desktop/src/web/main.tsx`

## 目标与要求
交付 **mo06（可跳过的初次使用导览，编号 10）**：

1. **共享导览组件（`packages/workbench/src/launch/WorkbenchTourDialog.tsx` 或导出自 `@huhu/workbench`）**：
   - 使用共享居中 `Dialog`（继承 `mo03` 的居中微缩放进入/退出动效与焦点管理），承载三页横向整页吸附导览（CSS `scroll-snap-type: x mandatory`）：
     - 3 页清晰介绍 Huhu 工作台核心能力（参照原型 `setup.js` 的 3 页内容与节奏）；
     - 滚动中分页圆点视觉实时反映候选页，整页吸附落位后（`scrollend` + 无 `scrollend` 时的防抖回退）才更新语义当前页（`aria-current="step"`）与 `aria-live="polite"` 播报；
     - 支持触摸/横滑整页、点击圆点、上一页/下一页按钮、键盘 `ArrowLeft`/`ArrowRight`/`Home`/`End`、`跳过`（任意页可退出）、以及末页 `完成`；
     - **只在用户主动翻页时移动**，不自动轮播；改变窗口宽度时保持当前页不偏移；
     - 系统减少动效（`useMotionPolicy().reduced`）下不使用平滑滚动，直接瞬切到目标页。
2. **双入口统一接入**：
   - **入口 A — 启动页（`LaunchPage.tsx`）**：提供清晰的「工作台导览」入口按钮；已有 Vault 的用户仍可直接打开/进入工作台不被强制阻挡；随时跳过或完成后焦点返回触发按钮，原有打开/新建/示例/导入 Vault 路径全部保持可达；
   - **入口 B — 工作台导航抽屉（`AppShell.tsx` `onOpenTour` + `apps/desktop/src/renderer/workbench.tsx` 与 Web 入口 `apps/desktop/src/web/main.tsx`）**：接通 `mo01` 预留的 `onOpenTour`，从左上角导航抽屉点「工作台导览」打开同一份三页导览；关闭/跳过/完成后回到原工作台任务并将焦点合理归还到抽屉触发按钮（左上角菜单按钮）；独立 Web 邀请进入后同样可从导航抽屉打开并退出，不阻断原有邀请验证流程。
3. **测试与 E2E spec**：
   - 编写并运行定向单测（覆盖三页手势/圆点/上下一页/方向键/跳过/完成、滚动候选态与落位 `aria-current` 分离、无 `scrollend` 回退、resize 保持当前页、reduced-motion、启动页与工作台抽屉双入口焦点恢复），每次一个文件用 `flock`；
   - 更新/补充 `tests/e2e/shell.spec.ts` 与 `tests/e2e/workflows/web-share.spec.ts` 中的导览场景（**只写不跑 E2E**）。

## 硬性约束
- 仅修改 `packages/workbench/src/launch/*`、`packages/workbench/src/shell/*`、`apps/desktop/src/renderer/workbench.tsx`、`apps/desktop/src/web/main.tsx`、相关单测和上述 2 个 E2E spec；不要碰 `packages/ui/*`、`plugins/*`、`.agents/dev/changes/` 验收报告。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 完成后在 `feat/wave-motion` 分支提交一个干净的 commit。
- 绝不再自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report04.md`，包含身份核对、执行状态、改动摘要、已运行定向单测与静态检查结果、未运行验证清单（含 E2E spec 用例名）与 `### Modern Web Guidance` 章节。
