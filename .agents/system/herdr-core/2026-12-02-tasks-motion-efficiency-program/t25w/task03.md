# Task 03：mo03 — 居中弹窗动效（05）、删除确认（07）、SwipeActionRow 原语（13）与收件箱操作

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25w`（`claude-mo-shell`）
- **派发单**：`task03.md`（承接 `task02.md` / `7308c2ae`）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report03.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`（分支 `feat/wave-motion`）
- **关联业务票**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/03-inbox-actions.md`
- **关联验收报告（只读参考，勿直接编辑）**：`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/evidences/03-inbox-actions.md`

## 强制前置步骤
1. 执行 `.agents/skills/zh-modern-web-guidance/SKILL.md`：检索并获取居中原生 `<dialog>` 微缩放过渡、确认对话框焦点、`swipe-to-reveal` 行操作与行高收缩动画指南，在 `report03.md` 末尾保留 `### Modern Web Guidance` 章节。
2. 阅读权威资料与原型 v2：
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`（重点 05、07、13、全工作台适用规则）
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/03-inbox-actions.md`
   - `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/prototype/inbox.js`、`workbench.js`、`views.css`
   - `.agents/dev/archive/changes/implemented/process_2026-12-02-tasks-motion-efficiency-program/decisions.md`（重点 B2、Q3、Q4）
   - `packages/ui/src/components/Dialog.tsx`、`packages/ui/src/styles/components/overlays.css`
   - `packages/workbench/src/resources/SystemDeleteDialog.tsx`
   - `plugins/inbox/src/ui/InboxModule.tsx`、`plugins/inbox/src/ui/inbox.css`

## 目标与要求
交付 **mo03（新建筛选、行操作与删除回执）** 及供全工作台（`mo08–10` 与 `tasks-nexttodo` 04/06）统一复用的弹窗/删除/行滑动原语：

1. **共享 `Dialog` / `FormDialog` 居中微缩放淡入/淡出动效（05）**（`packages/ui/src/components/Dialog.tsx`、`overlays.css`）：
   - 按用户 Q3 决定：所有新建和筛选弹窗在工作区**居中弹出**（无底部抽屉下拖手势），宽窄屏一致；
   - 在共享原生 `<dialog>` 上增加居中微缩放淡入（`scale(.96) + opacity .5 → scale(1) + opacity 1`，`--motion-enter` 180ms `--ease-out`）与退出过渡（`scale(.98) + opacity .1`，`--motion-exit` 144ms `--ease-in-out`，动画结束后再 `dialog.close()` 并恢复触发器焦点）；
   - 遮罩背景同步柔和淡入淡出且惰性不可点；支持 `busy` 防重入（忙碌时忽略 Esc/关闭/遮罩）；
   - 系统减少动效（`useMotionPolicy().reduced`，含播放途中翻转）立即直达终态；
   - 保持 `Dialog` / `FormDialog` 所有既有 props 完全向后兼容（`open`、`onClose`、`initialFocusRef`、`returnFocusRef`、`dismissOnBackdrop`、`wide`、`error` 等），这样全工作台所有已用 `Dialog`/`FormDialog` 的新建入口都自动获得 05 居中微缩放动效！

2. **`SystemDeleteDialog` 删除确认动效与焦点（07，遵守批次 B2）**（`packages/workbench/src/resources/SystemDeleteDialog.tsx`）：
   - **严格保持现有调用接口不变**（供 `nx06` 分类/批量删除和全部现有调用方零修改直接调用）；
   - 居中微缩放淡入（复用共享 `Dialog` 动效），显示待删除对象名称与危险操作按钮，**初始焦点固定在「取消」按钮**；
   - 背景遮罩不可点击关闭（`dismissOnBackdrop={false}`），Esc/取消保留记录；忙碌时防重入；
   - 收到 `confirm-permanent`（回收站拒收需永久删除）时，明确提示不可撤销并**再度将焦点移回「取消」按钮**，由用户再次选择取消或永久删除；
   - 严格按 `removed` 实际回执更新，失败保留对象、可读错误和重试能力，版本变化时按实际版本拒绝。

3. **行滑动原语 `SwipeActionRow`（13，且预留 Q4 可选右滑完成扩展）**（新增 `packages/ui/src/components/SwipeActionRow.tsx` 与 `packages/ui/src/styles/components/swipe-row.css`，从 `packages/ui/src/index.ts` 与 `styles/index.css` 导出）：
   - **左滑揭示删除（13）**：
     - 仅在触屏或粗指针（`pointerType === "touch"` 或 `(pointer: coarse)`）下启用左滑手势，桌面鼠标拖动不触发；
     - 横向左滑露出带对象名称的红色操作按钮（如 `删除 <名称>`），滑到底也**只揭示**、绝不直接触发删除；点击该按钮进入 07 确认；可反向右滑收回；
     - `touch-action: pan-y` 保证纵向滚动优先；横滑后的点击被吞掉，不误打开行详情；
     - 同列表内滑开另一行时可自动收回前一行；
     - 所有设备均提供可见的行尾「…」菜单或等价操作按钮（键盘可达）；
   - **可选右滑动作（预留给 `tasks-nexttodo` 04 批次 Q4 方案 A）**：
     - 允许调用方可选传入 `swipeRight?: { label: string; threshold?: number; onTrigger(): void }`（默认未传时不开启右滑）：触屏/粗指针下右滑超过阈值（默认 90px）松手触发 `onTrigger()` 并回弹复位，减少动效直接复位；桌面鼠标不触发；
   - **回执后行高收起**：
     - 支持 `collapsing?: boolean` 与 `onCollapsed?()`：仅已获删除成功回执的行平滑收缩行高到零再卸载（减少动效直接回调）；失败或取消确认时行保持原样。

4. **收件箱接入（`plugins/inbox/src/ui/InboxModule.tsx`、`inbox.css`）**：
   - 「新建收集条目」与「筛选」均改为在工作区居中弹出（`Dialog`/`FormDialog`），宽窄屏一致，初始焦点在第一个字段；
   - 新建弹窗关闭、按 Esc 或点遮罩（允许 `dismissOnBackdrop`）均只收起并**保留草稿**，再次打开恢复草稿；空标题提示并聚焦标题字段；写入失败保留草稿并提示可重试；保存成功清空草稿且只新增一条记录、更新计数；只读 Vault 禁写；
   - 筛选弹窗只在点「应用」后生效，取消/Esc 丢弃未应用改动；筛选无命中显示空态并保留筛选入口；
   - 收件行接入 `SwipeActionRow`（左滑揭示红色删除按钮 + 行尾「…」等价入口）与 `SystemDeleteDialog`，仅实际获 `removed` 回执的行收缩到零并同步更新计数与详情（回收站拒收→二次确认→仅确认后收行；失败/取消保留行）。

5. **测试与 E2E spec**：
   - 编写并运行定向单测（覆盖共享 `Dialog` 居中动效/焦点/busy/reduced-motion、`SwipeActionRow` 触屏左滑揭示/鼠标不触发/纵向滚动优先/右滑阈值触发/行高收起、`SystemDeleteDialog` 初始焦点在取消/二次确认再聚焦取消/防重入、`InboxModule` 新建草稿保留/失败重试/筛选取消与应用/删除回执收行），每次一个文件用 `flock`；
   - 更新/补充 `tests/e2e/knowledge/system-deletion.spec.ts` 与 `tests/e2e/knowledge/compact-inbox.spec.ts`（**只写不跑 E2E**）。

## 硬性约束
- 仅修改 `packages/ui`（`Dialog.tsx`、`overlays.css`、新建 `SwipeActionRow.tsx`/`swipe-row.css` 及导出）、`packages/workbench/src/resources/SystemDeleteDialog.tsx`、`plugins/inbox` 及上述 2 个 E2E spec；不要碰 `SortableList`、`StepFlow`、`CollapsibleHeader`、`plugins/mail|notes|tasks/*`；不要修改 `.agents/dev/changes/` 下的验收报告。
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 完成后在 `feat/wave-motion` 分支提交一个干净的 commit。
- 绝不再自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report03.md`，包含：
1. 任务身份核对（共享根、`t25w`、`task03.md`、工作目录、分支与 commit SHA）
2. 执行状态
3. `Dialog` 增量契约、`SystemDeleteDialog` 核对结果、以及 `SwipeActionRow` 的精确 TypeScript 签名（含右滑可选扩展）与 CSS 类名
4. 已运行的定向单测清单与单包 typecheck / 静态检查结果
5. 未运行的验证项清单（含 E2E spec 与用例名）
6. `### Modern Web Guidance` 章节
