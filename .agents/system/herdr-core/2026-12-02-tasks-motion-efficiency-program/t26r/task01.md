# Task: Stage 1 真实 Linux E2E 暴露的 UI/原语/模块缺陷集中修复 (`fix/s1-ui`)

- **目标仓库/工作树**：`/home/wta/projects/huhu-s1-fix-ui`（分支 `fix/s1-ui`，基线 `1c34eb78`）
- **可写范围（严格限制，勿改 `tests/e2e/**`）**：仅限 `packages/`、`plugins/`、`apps/desktop/src/` 下的源码与单测。
- **报告路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26r/report01.md`
- **硬约束**：
  1. 未发布阶段不做兼容（`AGENTS.md`），直接替换旧实现。
  2. 涉及 HTML/CSS/客户端 TS 前，先按 `.agents/skills/zh-modern-web-guidance/SKILL.md` 执行 `search` / `retrieve`（可先查 CSS flexbox/layout/dialog/focus/scroll-snap 实践）。
  3. **单测限制**：每次只串行运行 1 个受影响的 Vitest 文件（`pnpm exec vitest run <单个测试文件>`）。禁止运行构建、打包、E2E、全仓 typecheck、全仓 lint 或 knip。
  4. **禁止**碰 `.agents/dev/context/team/` 或 `tests/e2e/`。
  5. 所有修复在本地 commit（1 个或多个清晰提交），并在 `report01.md` 写明提交 SHA、改动文件、根因、执行的定向单测结果以及需 Lead 复验的 E2E 用例名。

## 必须修复的真实缺陷清单（来自主会话在真实 Linux Electron 44.9.1 下跑出的 E2E 失败日志，完整日志位于 `/home/wta/projects/huhu/temp/dev/stage1-e2e/`）

### 1. `packages/ui/src/components/SwipeActionRow.tsx`（导致 `tasks-layout.spec.ts` #1 与 `a11y.spec.ts` #3 失败）
- **现象**：任务进入 5s 完成预览（`swipeRight` 从有变无，`leadWidth` 改变）或刚挂载完成时，`tasks-tick` 的立刻点击（撤销完成）或键盘 `Space` 被 `guardClick` 吞掉。
- **根因**：`SwipeActionRow.tsx:95-97` 的 `useLayoutEffect(() => { scrollToLeft(leadWidth, false); }, [leadWidth])` 没有先调用 `holdScroll()`，程序化重置 `scrollLeft` 触发原生 `scroll` 事件写入 `lastScroll.current = performance.now()`，导致 120ms 内任何点击/Space 被 `guardClick` 拦截。
- **修复**：在 `useLayoutEffect` 中先调用 `holdScroll()` 再调用 `scrollToLeft(leadWidth, false)`。核查是否存在其他程序化 `scrollToLeft` 未调用 `holdScroll()` 的路径（例如 `touchCancel` / `touchEnd` 归位）。补充单测验证挂载瞬间与 `swipeRight` 切换瞬间点击/键盘激活不被吞。

### 2. `packages/ui/src/components/Dialog.tsx` 与 `packages/workbench/src/launch/WorkbenchTourDialog.tsx`（导致 `ledger.spec.ts` L4 与 `shell.spec.ts` `MO06` 失败）
- **缺陷 2A（`Dialog.tsx` 动态 `initialFocusRef`）**：`plugins/ledger/src/ui/ReconciliationDialog.tsx:127` 在同一个打开的 `<Dialog open>` 中从第 2 步切到第 3 步确认态时，把 `initialFocusRef` 从 `undefined` 切为 `cancel` 按钮；但 `Dialog.tsx:78-86` 只在 `!d.open` 时把焦点移给 `initialFocusRef`，且 effect 依赖只有 `[open, active]`，导致确认态没有聚焦到「取消」按钮。
  - **修复**：当 `open && active && d.open` 且 `initialFocusRef` 变为新的有效元素（先前无 `initialFocusRef` 或 ref 目标变化）时，聚焦到 `initialFocusRef.current`（不干扰同一步内用户的正常输入切换）。补单测验证。
- **缺陷 2B（`WorkbenchTourDialog.tsx` 页脚按键失效）**：`WorkbenchTourDialog.tsx:198` 把 `onKeyDown` 绑在 `.shell-tour`（`.hu-modal-body` 内），用户点击 `.hu-modal-footer` 里的「下一页」后，焦点留在页脚按钮，再按 `End`/`Home`/`ArrowLeft`/`ArrowRight` 事件不会冒泡经过 `.shell-tour`（`shell.spec.ts:122` 失败）。
  - **修复**：让 `Dialog` 支持传入可选 `onKeyDown`（挂在 `<dialog>` 上，与已有 IME Esc 保护组合）并在 `WorkbenchTourDialog` 把 `onKeyDown` 传给 `<Dialog>`（或确保页内/页脚焦点的方向键、Home、End 都能翻页，同时避免拦截不相关的按钮默认 Enter/Space）。补单测验证焦点在「下一页」按钮时按 `End`/`ArrowLeft`/`Home` 可正常翻页。

### 3. `packages/ui/src/components/SortableList.tsx`（关联 `knowledge/journey.spec.ts` `MO08` 鼠标拖动排序）
- **根因**：在 `Esc` 取消一次拖动后，`finish` 触发 220ms 的 FLIP 回位动画（`flips.current`）。如果用户在动画尚未结束时再次按住手柄拖动，`pickUp()` 读取 `getBoundingClientRect()` 会拿到动画中途坐标；并且请核查 `pickUp`/`begin` 是否应先 `for (const a of flips.current) a.finish()` 立即归位并清理 `flips.current`，保证再次拖动立即可靠。补单测验证 Esc 取消后紧接再次鼠标拖动可正确排序。

### 4. `packages/ui/src/styles/components/swipe-categories.css` + `plugins/ledger/src/ui/Recurring.tsx` / `ledger.css`（导致 `ledger.spec.ts` `L7`、`L8`、`AW4 AU16`、`L11` 全部失败！）
- **现象**：在账本「固定收支与贷款」页，`hover()` 或点击 `ledger-recurring-row` 超时 30s，Playwright 报告 `.hu-swipe-bar`、`.hu-toolbar`、`.hu-page-body` 持续遮挡表格行指针事件。
- **根因**：`swipe-categories.css:80-100` 把 `.hu-swipe-viewport` 设为 `flex: 1; min-height: 0; overflow: hidden;` 且 `.hu-swipe-track` / `.hu-swipe-panel` 设为 `position: absolute; inset: 0;`。当 `SwipeCategoryBar` 放在块级自动高度滚动容器（如 `LedgerLayout` 的 `.hu-page-body`）里时，`.hu-swipe-viewport` 塌缩为 `0px` 高，整个固定收支与贷款表格被彻底裁切不可点击！
- **修复**：检查全仓全部 5 处 `SwipeCategoryBar` 调用方（`InboxModule`、`PluginCenterModule`、`TransferCenter`、`HistoryFilters`、`LedgerRecurringPage`）：
  - 保留固定高度 flex 容器（如 `InboxModule`）里的独立内部滚动；
  - 让自然高度滚动容器（如 `LedgerRecurringPage` / `LedgerLayout`）中的 `SwipeCategoryBar`（或通过 `SwipeCategoryBar` 合理的 CSS 布局模式 / `.hu-swipe-panel` 活跃层正常流布局 + 滑动时切叠层 / 或 `LedgerRecurringPage` 布局）绝不塌缩高度、绝不遮挡指针、平滑横滑过渡保持完整。
  - 注意遵守项目 CSS 层规范（`@layer`、stylelint、CSS class 规范，勿违反 `check-css-*`）。补单测或样式/结构断言验证。

### 5. `plugins/mail/src/ui/` 三处真实缺陷（导致 `workbench-pages.spec.ts` `UX07` 与 `mail.spec.ts` #1、#4 失败）
- **缺陷 5A（`mail.css:46` `@layer modules` 覆盖 `MasterDetailPane` `stack` 模式）**：
  - `mail.css:46` 的 `.hu-mail-contact-columns .hu-master-detail-master { position: relative; }` 在 `@layer modules` 下覆盖了 `master-detail.css`（`@layer components`）的 `.hu-master-detail[data-layout="stack"] > .hu-master-detail-master { position: absolute; inset: 0; }`，导致 480px 窄窗下联系人列表布局崩塌并被遮挡（`workbench-pages.spec.ts:424`）。
  - **修复**：改为 `.hu-mail-contact-columns .hu-master-detail[data-layout="split"] > .hu-master-detail-master { position: relative; }`（或合并到第 54 行 `[data-layout="split"]` 规则里）。
- **缺陷 5B（`MailSearch.tsx` + `MailModule.tsx` 搜索定位焦点被退场模态框拦截，`mail.spec.ts:678`）**：
  - 用户在 `MailSearch` `<Dialog>` 里回车选中搜索结果后，`MailSearch` 调 `onLocate` + `onClose(true)` 开始 144ms 退场动画，此时 `<dialog>` 仍处于原生 top-layer 模态状态（背景文档 inert！），导致 `MailModule` 同步调用 `located.focus()` 被浏览器忽略；144ms 后 `Dialog.finish()` 又把焦点还给了 `搜索邮件` 按钮！
  - **修复**：让 `MailSearch` 的 `<Dialog>` 在 `onClosed`（`d.close()` 完成后）通知 `MailModule` 聚焦目标（或传 `returnFocusRef` / 在 `onClosed` 中触发一次 `located.focus()`，同时避免 `Dialog` 抢回焦点给 `搜索邮件` 按钮）。核查 `MailReader` / `MailModule` 聚焦 `已定位邮件` 的实际代码并补单测验证。
- **缺陷 5C（`MailModule.tsx` 离开模块保留草稿后切回时写信弹窗自动重开，`mail.spec.ts:1268`）**：
  - `mo01` 启用模块保活后，在写信弹窗里切换到 Tasks 时，`checkLeave`（`composerGuard`）保存了草稿并放行切换，但没有关闭 `composer` 状态，导致切回 Mail 时 `Dialog` 的 `useCrossfadePaneActive()` 自动把写信弹窗重新弹到屏幕最前面，挡住「草稿」按钮！
  - **修复**：核查 `MailModule.tsx:163-169` 和 `MailComposer.tsx`——当 `checkLeave` 离开导航守卫已成功保存草稿并允许离开 Mail 模块时（注意区分窗口退出退出守卫 vs 切走模块，且不要在未离开时关闭，也不要抢目标模块焦点！），关闭 `composer`（清空 `composer` 状态即可，不要 `requestAnimationFrame(() => focus())` 抢走新模块的焦点）。补单测验证离开并切回 Mail 后不重弹写信框，草稿可在草稿箱继续编辑。

### 6. `plugins/tasks/src/ui/` 三处问题核查与修复（`tasks-layout.spec.ts` #3/#4、`automation-center.spec.ts` #2、`acceptance.spec.ts` #5）
- **缺陷 6A（`TasksModule.tsx:827` 等控制弹窗 `onClosed` 误清重开态，`tasks-layout.spec.ts` `U04` L345）**：
  - `TasksModule.tsx:827` 的 `onClosed={() => setEditor(null)}` 会在退场 144ms 期间用户重新打开 `TaskEditor` 时把新打开的 `editor` 清成 `null`！
  - **修复**：改为 `onClosed={() => setEditor((current) => (current?.open === false ? null : current))}`；同时核查 `TaskFilterDialog`、`TaskFolderEditor`、`TaskOrganizationDialog`、`TaskReminderPlans` 等所有受控 `open` + `onClosed` 弹窗，全部加同样保护！核查 `TaskEditor` 是否还有在退场后立刻重开丢草稿/失焦的问题，并补单测。
- **缺陷 6B（根因调查并修复 `automation-center.spec.ts:992`「任务月历选日创建和统一提醒」超时找不到 `detail-reminders` 里的「添加提醒」按钮）**：
  - 仔细读取 `/home/wta/projects/huhu/tests/e2e/workflows/automation-center.spec.ts:938-1015`、`plugins/tasks/src/ui/TaskReminderPlans.tsx`、`plugins/tasks/src/ui/TaskCalendarView.tsx`、`plugins/tasks/src/ui/TasksModule.tsx`。
  - 特别注意测试第 945 行调用了 `page.clock.setFixedTime(new Date("2099-04-10T04:00:00Z"))` 并 `page.reload()`，然后新建任务并点击日历行 `taskButton.click()` 打开详情，却等不到 `detail-reminders` 里的 `添加提醒` 按钮！查清是 `TaskCalendarView` 点击行没打开详情，还是 `TaskReminderPlans` 的 `writable` / `canCreate` / `plans.data` / `useDiscoveredCapabilities()` / `futureReminderTime` 在 `2099` 假时钟或当前实现下出错，彻底修复生产代码 bug 并补单测！
- **缺陷 6C（根因调查并修复 `acceptance.spec.ts:2048-2085`「命令面板按命中身份打开任务」找不到 `task-detail` 标题 `定位任务甲`）**：
  - 仔细检查 `apps/desktop/src/renderer/workbench.tsx:65-97`、`packages/workbench/src/command-palette/CommandPalette.tsx`、`packages/workbench/src/state/open-request.ts`、`packages/vault/src/index/vault-index.ts`、`plugins/tasks/src/ui/TasksModule.tsx`、`plugins/tasks/src/ui/TaskDetail.tsx`。
  - 查清为何在首页点击命令面板搜索结果 `定位任务甲` 后，`task-detail` 里没有出现 `heading` `定位任务甲`（重点排查：`CommandPalette` 点击 `option` 是否触发 `onBlur` 先关闭了面板？`isLatest()` 是否在 `close(false)` / `resetSearch()` 顺序里被取消？还是 `TasksModule` 在 `useWorkbenchTimeZone()` 加载或 `CrossfadeSwitch` / `MasterDetailPane` 切换期间丢失了 `pendingTask` 或 `selectedId`？还是 `TaskDetail` 标题不是 `heading` 角色？）。彻底修复生产代码 bug 并补单测！

### 7. `packages/workbench/src/shell/region-cycle.ts`（导致 `acceptance.spec.ts:2429` `F6 / Shift+F6` 焦点卡在 `sidebar`）
- **根因**：`cycleRegion` 第 23 行 `target.querySelector(PREFERRED) ?? target.querySelector(FOCUSABLE)` 会命中隐藏/惰性 `CrossfadeSwitch` 面板（`hidden` 或 `inert` 或 `aria-hidden="true"`）内的元素，导致 `.focus()` 无效、焦点停留在 `sidebar`。
- **修复**：过滤候选元素必须满足 `visible(el) && !el.closest("[inert], [hidden], [aria-hidden='true']")`，补单测验证存在隐藏/inert `CrossfadeSwitch` 面板时 `F6` / `Shift+F6` 正确进入可见内容区并可切回侧栏。

### 8. `packages/workbench/src/home/` 看板缩放宽度差 5px 核查（`acceptance.spec.ts:821`）
- 查看 `git diff af60d6a8..HEAD -- packages/workbench/src/home/` 与 `tests/e2e/workflows/acceptance.spec.ts:787-835`。
- 核查 `mo05` 是否改变了 `.hu-dashboard-grid` 的 `margin`/`gap`/border/box-sizing 或 `resize` 实时预览宽度，导致 `focus.boundingBox().width` 与 `original.width + stride` 偏差 `5px`（阈值 `<= 2px`）。如果是生产 CSS/组件引入的偏差，修复生产代码；如果确实是原布局正常边界，请在 `report01.md` 写明精确计算依据。

## 完成后交付
1. 将所有修复与新增单测在分支 `fix/s1-ui` 上清晰 commit（保持工作树 clean）。
2. 将详细验收报告写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26r/report01.md`。
3. 完成后汇报一句简短结果即可。
