# Task: Stage 1 E2E 规范对齐与测试夹具修复 (`fix/s1-e2e`)

- **目标仓库/工作树**：`/home/wta/projects/huhu-s1-fix-e2e`（分支 `fix/s1-e2e`，基线 `1c34eb78`）
- **可写范围（严格限制，只改 `tests/e2e/**`）**：仅限 `tests/e2e/**`。禁止修改 `packages/`、`plugins/`、`apps/` 下的任何生产代码（生产 UI bug 由并行 worker `t26r` 负责修复，二者文件零重叠）。
- **报告路径**：`/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26s/report01.md`
- **硬约束**：
  1. 未发布阶段不做兼容（`AGENTS.md`）。
  2. **禁止运行 E2E、Vitest、构建、打包、全仓 typecheck/lint/knip**（`AGENTS.md`：E2E 只写不跑，全部由 Lead 串行执行）。
  3. **绝不削弱验收覆盖**：所有断言对齐必须严格忠于 Stage 1 两个 Change 的已确认规格（`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md`、`.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/spec.md`、`tasks/11-e2e-motion-and-perf.md`）。
  4. **禁止**碰 `.agents/dev/context/team/` 或生产源码。
  5. 所有修复在分支 `fix/s1-e2e` 上清晰 commit，报告写入 `report01.md` 并列出全部需 Lead 复验的 E2E spec 与用例名。

## 必须修复的 `tests/e2e/**` 清单（来自主会话真实 Linux Electron E2E 日志，完整日志在 `/home/wta/projects/huhu/temp/dev/stage1-e2e/`，可直接只读查阅）

### 1. `tests/e2e/perf.spec.ts`（Playwright 解析报错 `Cannot use({ trace }) in a describe group`）
- `perf.spec.ts:1354-1355` 在 `test.describe()` 里调用了 `test.use({ trace: "off", screenshot: "off", video: "off" })`，Playwright 禁止在 describe 内修改 worker-level 选项。
- 核对 `.agents/dev/archive/changes/implemented/feature_2026-12-02-workbench-interaction-motion/tasks/11-e2e-motion-and-perf.md`：将 `mo11` 拆到独立的 `tests/e2e/motion-perf.spec.ts`（顶层 `test.use({ trace: "off", screenshot: "off", video: "off" })`）或核查 `perf.spec.ts` 顶层是否已有 `test.use` 决定最干净无冲突的方案（独立 `tests/e2e/motion-perf.spec.ts` 可以既不破坏 `perf.spec.ts` 其余用例的失败 trace，又保证 `mo11` 零 trace 干扰；请核查 `package.json` / `playwright.config.ts` / `mo11` 规格确认不会漏跑）。

### 2. `tests/e2e/workflows/task-journey.spec.ts`（`nx10` `CLI 创建到派发回执与人工完成` Wayland 崩溃）
- 查看 `/home/wta/projects/huhu/temp/dev/stage1-e2e/task-journey-nx10.log` 与 `tests/e2e/workflows/task-journey.spec.ts` 中 `withTaskCodex`（约第 1390 行）。
- 宿主机同时设置了 `DISPLAY=:0` 与 `WAYLAND_DISPLAY=wayland-0`。当 `withTaskCodex` 把 `XDG_RUNTIME_DIR` 覆盖为临时目录时，Electron ozone-wayland 尝试连接 `$tmpRuntime/wayland-0` 失败并崩溃。
- **修复**：在 `withTaskCodex`（以及同文件任何覆盖 `XDG_RUNTIME_DIR` 启动 Electron 的辅助函数）构造子进程 `env` 时 `delete env.WAYLAND_DISPLAY`，让 Electron 干净回退到 X11（`DISPLAY=:0`）。

### 3. `tests/e2e/workflows/tasks-motion-combo.spec.ts`（第 164 行 strict mode）
- 查看 `temp/dev/stage1-e2e/tasks-motion-combo.log`：`receipt.getByRole("button", { name: "关闭", exact: true })` 同时匹配右上角 `X` 图标按钮和底部「关闭」按钮。
- **修复**：收窄到 `.locator(".hu-modal-footer").getByRole("button", { name: "关闭", exact: true })`（或 `.last()`）。

### 4. `tests/e2e/workflows/tasks-layout.spec.ts`（第 148 行 strict mode）
- 查看 `temp/dev/stage1-e2e/tasks-layout.log`：`activeList(page).getByText("写文案", { exact: true })` 同时匹配 `.tasks-row-title` 与 `SwipeActionRow` 隐藏删除键里的 `.hu-swipe-row-delete-name`。
- **修复**：收窄到 `.locator(".tasks-row-title")` 或 `getByRole("button", { name: "打开任务 写文案" })`（注意：#1 Undo 与 #3/#4 U04 属于生产 UI bug，已分配给 `t26r`，此处不要绕过原断言！）。

### 5. `tests/e2e/knowledge/system-deletion.spec.ts` 与 `tests/e2e/knowledge/compact-inbox.spec.ts`
- 查看 `temp/dev/stage1-e2e/knowledge-del.log` 与 `compact-inbox.log`：
  - `system-deletion.spec.ts:74-76`、`compact-inbox.spec.ts:466-467`（及同文件其他类似处）：Electron 里通过 `resizeWindow(app, ...)` 修改 BrowserWindow 尺寸时，`page.viewportSize()` 为 `null`，导致 `view.width` 抛 `TypeError`。改为 `await page.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }))`！
  - `compact-inbox.spec.ts:412, 433`：`page.getByRole("tabpanel")` 匹配到 `2` 个，因为 `AppShell` 顶层模块也有 1 个 `role="tabpanel"`；收窄到 `page.locator(".inbox-knowledge-inbox-categories").getByRole("tabpanel")`（或检查 `InboxModule` 对应容器）。
  - `compact-inbox.spec.ts:539`：切换 `已整理` 分类瞬间，`SwipeCategoryBar` 200ms 滑动中同时挂着 `aria-hidden` 的旧面板和新面板，Playwright `getByText("没有匹配的内容")` 不忽略 `aria-hidden` 且 strict mode 不重试。改为 `page.locator(".inbox-knowledge-inbox-categories").getByRole("heading", { name: "没有匹配的内容" })`（`getByRole` 自动忽略 `aria-hidden="true"`）或等活跃 `tabpanel` 稳定！

### 6. `tests/e2e/knowledge/unified-recall.spec.ts`（第 108-179 行 `MO08`）
- 查看 `temp/dev/stage1-e2e/knowledge-recall.log`：`知识库` 默认打开 `全部资料` 标签页，测试未先点击顶部 `记忆` 标签就去查 `knowledge-memory`，导致 30s 超时。
- **修复**：点击 `知识库` 后先点击 `page.getByRole("tab", { name: /记忆/ }).click()`；同时检查第 158 行 `page.viewportSize()` 是否也在 Electron 下可能为 `null`，稳妥改用 `window.innerWidth`/`innerHeight`。

### 7. `tests/e2e/knowledge/journey.spec.ts`（第 412-416 行 `MO08` 鼠标拖动排序）
- 查看 `temp/dev/stage1-e2e/knowledge-journey.log`：第 407 行 `Escape` 取消第一次拖动后，行正在播放 220ms FLIP 归位动画，第 412 行立刻使用取消前缓存的 `from` 坐标按鼠标（可能点空）。
- **修复**：在第二次鼠标拖动前，等待手柄回到初始位置（或重新读取 `handle.boundingBox()` 并确认 `Math.abs(cur.y - from.y) < 1` 后再 `mouse.move` / `mouse.down`，同时 `t26r` 也会在 `SortableList` 内加固）。

### 8. `tests/e2e/workflows/archives-tabs.spec.ts`（第 301 行 strict mode）
- 查看 `temp/dev/stage1-e2e/archives-tabs.log`：MO08 分栏后 `archive-category-view` 与 `archive-view` 都有「更多」按钮。
- **修复**：第 301 行收窄为 `page.getByTestId("archive-view").getByRole("button", { name: "更多" }).click()`。

### 9. `tests/e2e/workflows/safe-tags.spec.ts`（3 处失败）
- 查看 `temp/dev/stage1-e2e/safe-tags.log` 与 `tests/e2e/workflows/safe-tags.spec.ts:179-474`：
  - **#1（L254 剪贴板预存宿主机内容）**：测试启动前用户系统剪贴板已有内容，导致最终 `expect(clipboard.readText()).toBe("")` 读到宿主机旧剪贴板。在触发迟到复制前先记录/清空（或用唯一 sentinel 校验未被覆盖为明文，并在 `finally` 恢复，或进入该段前 `clipboard.clear()` 并校验最后仍为空）。
  - **#2（L265 60s 超时）**：仔细检查第 265–367 行代码（尤其第 353–360 行切换 `工作台`/`保险箱` 与 `safe.tags.list` 路由拦截，或者 `mo01`/`mo09` 改了哪个选择器或保活导致重入不重新触发 `safe.tags.list`！）。查清根因：如果因为 `SafeModule` 保活后切换标签不重新挂载，检查 `SafeModule.tsx` 的刷新机制并把真实测试/断言对齐（如果发现是生产代码保活漏刷新，先在报告里记录并同步说明，不要改 `plugins/`）。
  - **#3（L446-462 找不到 `首页` tab）**：`workbench-tabs` 里首页模块标签的实际名称是 `"工作台"`（核对 `packages/workbench/src/home/` 模块 `title` 与 `AppShell.tsx`），修复 tab 选择器名称！

### 10. `tests/e2e/workflows/mail.spec.ts`（#2 与 #3；注：#1 和 #4 是生产 bug，已由 `t26r` 修复）
- 查看 `temp/dev/stage1-e2e/mail.log`：
  - **#2（L736）**：`MailAccountDialog` 改为三步 `StepFlow` 后，第 2 步 `2/3 验证连接` 只渲染「验证并继续」，不渲染「保存邮箱」（直到通过验证进入第 3 步 `3/3 选择文件夹` 才出现）。把第 736 行对齐为验证第 2 步不存在「保存邮箱」（`toHaveCount(0)`）且无法直接跳过验证进入第 3 步！
  - **#3（L865 `resizeMail(699)` 收到 `707`）**：检查 `apps/desktop/src/main/` 窗口最小宽度 `minWidth` 与 `resizeMail` 算法（第 861-866 行）。Linux Electron 窗口达到最小宽度时 `page.setViewportSize` 无法把 `workspace` 缩到 `699`（最小 `707`），核查为何以前能到 `699`（是否 `sidebar` 宽了或 `setViewportSize` 顺序问题，例如先把 `viewport` 缩到足够小或用 `BrowserWindow.setMinimumSize` / `setContentSize` 测试 699 vs 700 断点，保留真实的 `<700 stack` 与 `>=700 split` 验证！）。

### 11. `tests/e2e/workflows/ledger.spec.ts`（#5、#7、#8、#9；注：#1 由 `t26r` 修复 `Dialog`，#2/#3/#4/#6 由 `t26r` 修复 `SwipeCategoryBar`）
- 查看 `temp/dev/stage1-e2e/ledger.log` 与 `tests/e2e/workflows/ledger.spec.ts:855-875, 1381-1660`：
  - **#5（L866）、#7（L1410）、#8（L1541）**：`LedgerModule` 接入 `CrossfadeSwitch`（200ms 交叉渐变）后，切换子页瞬间旧层（`data-layer="leaving" inert aria-hidden="true"`）与新层（`data-layer="active"`）同时存在 200ms，Playwright 的 `getByLabel` / `getByText` 不忽略 `aria-hidden` 且 strict mode 立刻报错。将 `ledger` 的辅助查询收窄到当前活跃层 `ledger.locator('.ledger-sections > [data-layer="active"]')`（或切换后等待 `ledger.locator('.ledger-sections[data-transition]')` 消失）。
  - **#9（L1550 `U05 桌面与 Web 组合类型和账户多选` 60s 超时）**：仔细阅读 `ledger.spec.ts:1550-1660` 排查超时位置（是否同样是 `CrossfadeSwitch` 动画或某个 `Dialog`/`Select` 选择器变化），一并修复！

### 12. `tests/e2e/shell.spec.ts`（除 #1 `MO06` 由 `t26r` 修复、#7 属 `HUHU_CODEX_DISPATCH_BIN` 外部验收外，其余全部对齐）
- 查看 `temp/dev/stage1-e2e/shell.log` 与对应源码及测试行：
  - **#2（L244）**：重启 Engine 后 `TasksModule` 重新挂载并默认停在「接下来」页，而已完成任务在「已完成」页；重启并等 `引擎就绪` 后点 `task-nav-completed` 再断言 `task-row` 数量为 1 且状态为 `completed`。
  - **#3（L1126 保险箱窄窗）**：`SafeModule` 使用 `MasterDetailPane` `stack` 模式，详情推入时列表保持挂载（保滚动与返回焦点）并设 `inert` + `aria-hidden="true"`，不是 `display: none`。核对 `SafeModule` 与 `MasterDetailPane` 的 DOM 结构，将 `expect(row).toBeHidden()` 对齐为断言 `data-layout="stack"`、`data-detail="open"` 且 `row` 所在 master 容器为 `inert` / `aria-hidden="true"`！
  - **#4（L1897 清除认证）、#5（L1997 清除搜索索引）、#10（L3821 撤销令牌）**：`mo10` 按 Interaction 07 给这三个危险操作新增了居中确认框。读取对应插件 UI 源码（`plugins/versioning/src/ui/`、`packages/workbench/src/settings/`、`packages/workbench/src/gateway/`），在测试里补充确认框验证（确认初始焦点/取消保留/确认后生效）！
  - **#6（L2216 专注计时通知）**：`notification-panel` 现在是右缘模态 `SlideDrawer`（`mo10` Interaction 06），打开时不能点被抽屉遮住的 `bell` 关闭；改为按 `Escape`（或点击抽屉关闭按钮）收起并等待 `notification-panel` 隐藏。
  - **#8（L3447 任务界面新建取消）**：读取 `plugins/tasks/src/ui/TaskEditor.tsx` 确认 `nx04` 新建任务取消是否按 Q3/MO03 直接保存草稿并关闭（无「放弃修改」确认，编辑已有任务才确认或如何处理），按真实规格对齐测试并覆盖新建草稿保留或编辑放弃逻辑！
  - **#9（L3546 `08 展开搜索` 0.12px 浮点精度）**：`expect(await toggle.boundingBox()).toEqual(collapsed)` 因点击微缩放收尾产生 `0.12px` 偏差；改为 `expect.poll` 或逐字段 `Math.abs(after.x - collapsed.x) <= 1`（宽/高/x/y 均 `<= 1px`）！

### 13. `tests/e2e/workflows/acceptance.spec.ts` 与 `tests/e2e/workflows/automation-center.spec.ts`
- **`acceptance.spec.ts:1494`（#3 一次性跟进）**：`section.getByRole("status")` 匹配到 2 个（保存反馈 + `schedule-summary`），收窄为 `section.getByText("一次性跟进已保存。")`。
- **关于 `acceptance.spec.ts:1409`（#2 提前派遣）、`acceptance.spec.ts:1516`（#4 工作流 W-A）、`automation-center.spec.ts:890`（#1 任务解锁至自动派发仅受理一次）**：
  - 先只读核对 `git show 804aa80b`、`git show 850f0072`、`.agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/spec.md` 与 `plugins/tasks/src/engine/dispatch.ts:785-850`、`plugins/automations/src/engine/service.ts`：
  - `nx07` T3 严格要求 `mode: "existing"` 在受理前预检，不存在的会话（如 `fixture-closed-session`、`fixture-missing-original-session`、`fixture-missing-automation-target`）必须在预检阶段被拒绝，绝不入库为伪造的 `pending` 派发记录！
  - 因此这三个旧 E2E 用假 `existing` sessionId 绕开 CLI 启动的写法已与新的 T3 契约冲突。请核查如何按 **T3 新契约** 正确修复这三个用例：
    - `acceptance.spec.ts:1409`（提前派遣先核对原目标）：验证点击「确认提前派遣」后，预检拒绝不可用的 `existing` 目标并给出可读错误提示（`所选会话已失效或无法使用`），且不创建伪造的 `tasks.dispatch.list` 记录、不创建任何 `homecli.sessions.list` 会话（如果规格仍要求保留某种 blocked 记录路径请核查源码确认，按源码真实契约对齐！）。
    - `automation-center.spec.ts:890`（任务解锁至自动派发仅受理一次）与 `acceptance.spec.ts:1516`（工作流 W-A）：核查是否可以用真实的本机 stub CLI（参考 `task-journey.spec.ts` 的 `withTaskCodex` 或 `homecli` 现有测试夹具）或 `target: { mode: "new" }` + 受控 stub，完整测通「解锁/扫描 → 受理一次 → 幂等不重复 → 任务详情与自动化运行页展示同一笔受控派遣」，同时不依赖外网和真实模型！如果 `mode: "new"` 不触发 `existing` 预检并可走受控 stub，请确认实现细节并在报告中清晰说明。

## 完成后交付
1. 在分支 `fix/s1-e2e` 上清晰 commit 所有 `tests/e2e/**` 修改（保持工作树 clean）。
2. 将完整修改清单与需 Lead 复验的 E2E 命令/用例列表写入 `/home/wta/projects/huhu/.agents/system/herdr-core/2026-12-02-tasks-motion-efficiency-program/t26s/report01.md`。
3. 完成后汇报一句简短结果即可。
