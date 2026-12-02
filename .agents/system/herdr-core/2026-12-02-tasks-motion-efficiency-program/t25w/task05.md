# Task 05：集中修复 mo01–mo05/mo07 独立审查全部 15 项缺陷

## 任务身份与工作区
- **共享根**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program`
- **终端地址**：`t25w`（`claude-mo-shell`）
- **派发单**：`task05.md`（承接 `task04.md` 及已合并的 `feat/wave-motion-b`）
- **回执路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report05.md`
- **代码工作目录**：`/home/wta/projects/huhu/.agents/dev/worktree/wave-motion`（分支 `feat/wave-motion`，现已包含全部 `mo01`–`mo07`）

## 必读审查报告（逐条修复，不得遗漏）
1. `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report01.md`（7 项：`mo05`/`mo07`/`mo04`）
2. `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25y/report02.md`（8 项 + 2 项非阻塞建议：`mo01`/`mo02`/`mo03`）

## 修复清单（全部 15 项必须修复并补回归单测）

### 来自 `t25y/report02.md`（mo01/02/03，8 项 + 2 项顺手优化）
1. **[P1] Dialog / SystemDeleteDialog / Inbox 退出动画期间禁止键盘提交**：
   - 关闭意图生效（`open` 变为 `false` 进入 144ms 退出动画期间）时，立刻对对话框内容设 `inert`（或禁用内部提交/交互）并在 `SystemDeleteDialog` / `InboxModule` 确认入口同时拦截非 `open` 态提交；确保按 Esc 取消后 144ms 内按 Enter 绝不发起删除、永久删除或表单保存！补回归单测断言零写请求。
2. **[P2] Inbox 删除行收起后不因慢刷缓存复现与计数回弹**：
   - 将「业务已删除等待列表缓存追上」的状态（持久到 `inbox.list` 实际返回不再包含该 ID 或明确收到新列表快照）与「收起动画 DOM 生命周期」解耦，确保即便 `inbox.list` 延迟返回，行和计数也不会短暂回弹或被宽屏重新自动选中。补延迟刷新回归单测。
3. **[P2] MasterDetailPane 跨断点焦点不丢失**：
   - 宽屏列表项持焦点缩窄到单栏（且 `open=true`）时，将焦点平滑移交到详情焦点落点（`[data-detail-focus]` 或详情容器）；窄屏返回按钮持焦点展宽到双栏时，在卸载返回按钮前/时将焦点移交到当前选中列表行或详情标题，不落到 `body`。补跨断点焦点回归单测。
4. **[P2] MasterDetailPane 窄屏返回后重开同一条长记录保留阅读位置**：
   - 窄屏返回终态不破坏或为同一记录保留滚动位置（例如按记录 ID 记住或保持 detail 滚动位置），重开同一条长记录恢复原 `scrollTop`，切换不同记录归零。补窄屏重开长记录回归单测。
5. **[P2] Inbox 已知只读 Vault 禁用详情删除与空列表新建入口及提交**：
   - 在详情「删除收集记录」与无筛选空列表「捕获新想法」及其提交处理中补充只读保护，确保只读 Vault 不发出 `inbox.delete` / `inbox.create`。补只读详情/空态单测。
6. **[P2] SwipeActionRow 右滑 `touchcancel` 不误触发且防双指重复触发**：
   - `touchcancel` 仅复位回弹、绝不调用 `onTrigger()`；追踪发起触点 `identifier` 并对本次滑动加一次性提交锁，直至回位完成才允许下一次触发。补 `touchcancel` 与双指单测。
7. **[P2] SwipeCategoryBar 动画中途按下并移出分类栏外释放不卡半途**：
   - 在按下打断动画但尚未捕获指针前，挂文档级 `pointerup`/`pointercancel`（以及 `lostpointercapture`）清理复位到当前受控分类位置，绝不悬停在中间进度。补栏外释放与丢捕获单测。
8. **[P2] SlideDrawer 互斥保证任何时刻不同时保有两个原生模态**：
   - 当已有抽屉 `busy=true` 时，阻止打开第二只抽屉（或由互斥注册表拒绝并通知）；当第一只非忙碌抽屉接受关闭时，让第一只立即完成/结束模态（或串行等其 `close()` 后第二只再 `showModal()`），任何时刻文档内至多一个 `SlideDrawer` 处于原生 `open` 模态状态。补 `busy` 与切换并发单测。
9. **[顺手优化] CommandPalette**：键盘 ↑/↓/Home/End 切换选项时调用 `scrollIntoView({ block: "nearest" })`；`client` 更换时立即清空旧的 `pluginCommands` 缓存。

### 来自 `t25y/report01.md`（mo05/07/04，7 项）
10. **[P1] mo04 / 02：从收集记录（Inbox）打开图片后支持共享图片过渡并返回原收集记录**：
    - 扩展跨模块打开意图（`packages/workbench/src/state/open-request.ts`、`plugins/inbox/src/ui/InboxModule.tsx`、`plugins/notes/src/ui/NotesModule.tsx`、`plugins/notes/src/ui/viewers/ImageAndUnknown.tsx`），让从 Inbox 收集记录中点击关联图片进入 Notes 图片详情时，携带来源信息（来源模块 `inbox`、记录 ID/图片触发标识），支持共享图片过渡（若缩略图/图源在场），且点击详情返回按钮时能返回原 Inbox 收集记录并恢复原焦点！（保留从 Notes 同目录进入仍返回同目录的行为！）补跨模块往返回归单测。
11. **[P1] mo04 / 02：跳过共享过渡后，迟到的目标节点绝不残留过渡标记**：
    - 修复 `packages/ui/src/components/shared-element.ts`：在 `await update()` 返回后、任何 `tag(target, name)` 之前再次检查 `settled || activeRun !== run`；若已跳过/被打断，立刻跳过打标并确保目标与源节点都不留 `view-transition-name`/`view-transition-class`/`data-shared-image`！补「延迟 `update()` 期间触发 `skip()` 或发起下一次过渡」叠加条件单测。
12. **[P2] mo05 / 14：触屏手柄提前滑动（<280ms 超过 6px）真正交还纵向滚动**：
    - 修复 `SortableList.tsx` / `sortable.css`：在触屏/粗指针下，未拾起前不让手柄 `touch-action: none` 堵死原生纵向滚动（例如默认手柄 `touch-action: pan-y` 或在取消拾起时保持原生纵向滚动语义，只在长按 280ms 真正拾起后接管拖动并阻止默认滚动），并更新单测/E2E 断言。
13. **[P2] mo07 / 11：StepFlow 换步后滚动定位确保当前步骤顶部与焦点在视口内可见**：
    - 在 `StepFlow.tsx` / `step-flow.css`（或 `MailAccountDialog.tsx`）解决离场长步骤撑高导致窄窗进入第 2/3 步时摘要与焦点落在视口上方的问题（例如非激活步不撑开滚动高度或换步时把弹窗滚动容器复位到顶部并避免 `preventScroll` 把焦点留在屏外）。补窄高度/长第一步换步可见性单测。
14. **[P2] mo05 / 12：首页卡片目录点击卡片本体（正/反面）也可翻转**：
    - 按原型 `dashboard.js` 与 spec 30：让卡片本体点击/Enter/Space 可触发翻面，同时保持「添加」「恢复」为独立操作按钮不被误触发，且保持两面焦点与 `inert`/`aria-hidden` 清晰。补点击卡片本体翻面单测。
15. **[P2] mo04 / 02：目录超过 60 张图不永久卡「读取中」，且损坏图片处理 `onError` 可读终态**：
    - 修复 `ImageCatalog.tsx`：超过 60 张上限的条目显示明确静态文案（如「无缩略图」或「点此查看」），绝不永久停在 `读取中`；
    - 修复 `ImageCatalog.tsx` 与 `ImageAndUnknown.tsx`：给 `<img>` 添加 `onError` 处理，图像二进制无法解码时显示可读错误终态，禁用/隐藏会打开破图的「查看原图」操作，保留返回按钮。补 61 张图与损坏图 `onError` 单测。
16. **[P2] mo05 / 14：减少动效开启时立即取消在途的 FLIP WAAPI 动画**：
    - 修复 `SortableList.tsx`：追踪活跃 FLIP `Animation` 实例，当 `useMotionPolicy().reduced` 变为 `true` 时立即 `finish()`/`cancel()` 正在播放的 FLIP 动画并直达终态。补播放中切 `reduced` 单测。

## 硬性约束
- **验证命令必须使用共享锁且每次只跑 1 个测试文件**：
  ```bash
  flock /home/wta/projects/huhu/temp/dev/verify.lock pnpm exec vitest run <单个测试文件路径>
  ```
- 完成后对全部改动文件运行 `oxfmt`/`oxlint`/`stylelint` 及相关 CSS 静态脚本与单包 typecheck（串行、持锁），在 `feat/wave-motion` 分支提交一个干净的 commit。
- 不要修改 `.agents/dev/changes/` 下的验收报告；绝不自行派发子 Agent。

## 交付与回执格式
原子发布到：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t25w/report05.md`，逐条对照上述 1–16 项给出修复位置、新增回归单测和运行结果。
