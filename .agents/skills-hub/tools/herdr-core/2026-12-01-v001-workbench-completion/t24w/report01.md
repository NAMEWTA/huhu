# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t24w
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24w/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t24w/report01.md
- 业务验收报告 — 无（evidences 下同名报告由 Lead 写入：P01-window-chrome-and-select.md、P03-tasks-single-status-entry.md）
- 执行结果 — done（两张票各一提交，E2E 与视觉未运行，见 ⑥）

## 成果与运行指针

### ① 提交

分支 `v001/ui`，工作目录 `/home/wta/projects/huhu/.agents/dev/worktree/v001-ui`。

- **P01 `f99c1661`** fix(ui): transparent window caption overlay and centered selects
  - `apps/desktop/src/window-chrome-ipc.ts`：新增 `WINDOW_CHROME_OVERLAY_COLOR = "#00000000"`。
  - `apps/desktop/src/main/window-chrome.ts`：`overlay()` 的 `color` 固定为透明，建窗与每次重绘只更新 `symbolColor`、画布色。`background` 仍参与白名单校验，窗口错误页 `window-error-page.ts` 继续使用它。
  - `packages/ui/src/styles/components/core.css`：`select { padding-right: 25px }` 放入 `@supports not (appearance: base-select)`，只留给原生回退。
  - `packages/ui/src/styles/components/view-etc.css`：`@supports (appearance: base-select)` 分支的选择器从 `.hu-select` 改为 `select:where(:not([multiple], [size], [class~="ok-root"] *))`，封装与常规裸 select 同样覆盖。关闭态设 `display:inline-flex; align-items:center; gap:8px; padding-block:0; padding-inline:10px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap`。`::picker-icon` 设 `display:inline-flex; align-items:center; margin-inline-start:auto; flex:none; color:var(--muted)`。`::picker(select)` 与 option 规则随选择器一并迁移。`.hu-date-month-picker` 增 `flex:1`。
  - `plugins/inbox/src/ui/inbox.css`：`padding: 6px 8px` 改为 `padding-block:0; padding-inline:8px`。
  - `plugins/notes/src/ui/notes.css`：窄容器内的 `.notes-toolbar-mode-select` 用 `display: revert-layer` 取代 `display:block`，否则会压掉 inline-flex 居中；并加 `gap:0`。
  - 测试：新增 `apps/desktop/test/window-chrome.test.ts`；更新 `tests/e2e/window-chrome.spec.ts` 的 "four themes…" 用例（win32）；新增 `tests/e2e/workflows/window-chrome-select.spec.ts`。
- **P03 `dd010ff5`** fix(tasks): single status entry at the start of each task row
  - `plugins/tasks/src/ui/TaskViews.tsx`：删除 `CompletionCircle` 与 `readOnly` 仿圆 span，行首即 `TaskStatusMenu`。`TaskStatusMenu` 本身未改，三态、键盘、禁用规则沿用。
  - `packages/ui/src/components/ui.tsx`：删除 `CompletionCircle` 及 Props 与导出，清理不再使用的 `CheckCircle2`、`Circle` 导入。
  - 样式：删除 `tw.css` 的 `.hu-tw-completion`（两处）、`core.css` 的 `.hu-knowledge-task-check`、`tasks.css` 的 `.tasks-completion-readonly`。窄容器（≤360px）的 meta 缩进由 `3.5rem` 改为 `2rem`，对应只剩一个 26px 控件。
  - `plugins/tasks/src/ui/i18n.ts`：删除不再引用的 `complete`、`reopen`。
  - 测试：新增 `plugins/tasks/test/task-status-menu.test.tsx`；`tasks-layout.spec.ts`、`ux-matrix.spec.ts`、`a11y.spec.ts`、`shell.spec.ts` 的任务 checkbox 查询改为状态菜单，并在 `tasks-layout.spec.ts` 新增「P03 键盘三态与只读行」。
  - 首页小组件的「完成任务 …」按钮（`HomeWidget.tsx`、`web-terminal-widgets.spec.ts`、`acceptance.spec.ts`）独立语义，未改。

### ② 对照原型/规格的完成情况

**P01**

- [x] 窗控透明：Windows/Linux 建窗与重绘的 `titleBarOverlay.color` 均为 `#00000000`，符号色仍随主题前景。页面顶栏本就用 `--sidebar` 绘制底色，模态 `::backdrop` 覆盖整个视口，包括右上角窗控区。
- [x] WCO 几何：未改布局。`.shell-window-titlebar-content` 已按 `env(titlebar-area-*)` 取内容盒，下排标签栏在顶栏之下，没有发现新的交叠，没有为此新增代码。几何断言写入新 spec，由 Lead 实测。
- [ ] 二号方案（Main 模态引用计数 IPC）：按验收清单第 3 条，仅在用户 Windows 实机出现 DWM 异常时启用，本次**未实现**。实测范围见 ⑥。
- [x] R2 共享样式：见上。以 Chromium 152（Electron 44.9.1）为目标，不支持 base-select 的环境保持原生 select + 25px。
- [x] 九处局部 CSS 逐项核对：

  | 文件 | 规则 | 处理 |
  | --- | --- | --- |
  | `ledger.css:31-36` | 固定 `block-size: var(--control-h)` | 对称、无需改；flex 居中自动生效 |
  | `inbox.css:45` | `padding:6px 8px; min-height:30px` | 改为 `padding-block:0; padding-inline:8px` |
  | `versioning.css:228` | `height:33px; padding:0 7px` | 对称，无需改 |
  | `tasks.css:367,517` | 只改 `min-width`、`flex`、`inline-size` | 无需改 |
  | `automations.css:592` | 只改 `inline-size` | 无需改 |
  | `notes.css:1296/1314、1602` | 窄容器 44px 模式选择器：`display:block`、`padding:0 2px` | 改 `display: revert-layer` 并加 `gap:0`；1602 行只改宽度，无需改 |
  | `homecli.css:458` | 只改 `inline-size`、`min-inline-size` | 无需改 |
  | `safe.css:142` | 只改 `max/min-inline-size` | 无需改 |
  | `shell.css:396,3531,3713` | `max-width`、`width:auto`、`flex:1`，背景与字体 | 无需改 |

  局部覆盖里没有 `display` 或 `align-items` 压掉共享规则的，只有 notes 窄容器一处，已改。
- [x] `DateFields.tsx:144` 的 `.hu-date-month-picker`：28px 专用行高经共享规则 inline-flex 居中，`flex:1` 让它夹在两侧翻月按钮之间。`DateFields.tsx` 本身未改。`.hu-date-navigation h2` 规则仍被范围选择器的 `CalendarHeading` 使用，保留。
- [x] 82 文件逐文件覆盖方式（对照 t24r 附录）：
  - 主体 **共享样式覆盖**：90 处 `<Select>`、104 处裸 `<select>` 都落入 `select:where(...)` 规则。
  - **局部 CSS 已核**：见上表涉及的 ledger、inbox、versioning、tasks、automations、notes、homecli、safe、shell 九文件，以及 `DateFields.tsx`。
  - **由 P02 删除**：业务时区相关调用（`ScheduleSummary`/`TaskReminderPlans`/Automations 规则表单/账本新建弹窗）。本检出不改它们，合并复核时应排除。
  - **P04/P05 的 TSX** 中的 select 同样走共享规则，本票未碰其 TSX。
  - `ui.tsx:6` 的封装实现不动。
  - 未列出：`[multiple]`、`[size]` 及编辑器 `.ok-root` 内的 select 被有意排除在共享 base-select 规则之外，保持原样。本地没有检查这些选择器是否命中真实 select，这一点由 Lead 的逐文件抽样核对。

**P03**

- [x] 普通、已完成、只读行首均为唯一 `task-status` 触发器，名称 `任务状态 <标题> · <状态>`，没有 checkbox 与空列。
- [x] 鼠标、Enter/Space、ArrowDown/Up 开菜单；Down 聚焦首项，Up 聚焦末项；Home/End/方向键循环；Esc 取消并回焦；`readOnly`/pending 不能开菜单；未开始 Agent 的「进行中」禁用。以上均为沿用既有 `TaskStatusMenu`，由新单测覆盖。
- [x] 撤销窗口、写入失败恢复：`useTaskStatusChanges` 未改，原单测 5/5 通过。
- [ ] 回归「看板拖动、月历、详情、首页」只写了规格，**没有**逐项运行，见 ⑥。

### ③ 实际跑过的定向单测

均在 `/home/wta/projects/huhu/.agents/dev/worktree/v001-ui` 内，`flock /home/wta/projects/huhu/temp/dev/verify.lock`，一次一个文件：

- `pnpm exec vitest run apps/desktop/test/window-chrome.test.ts`：3 passed。覆盖建窗透明底色、换主题重绘仍透明（只改符号色与画布色）、拒绝非调色板颜色与非可信来源。
- `pnpm exec vitest run plugins/tasks/test/task-status-menu.test.tsx`：5 passed。
- `pnpm exec vitest run plugins/tasks/test/task-status-changes.test.tsx`：5 passed。
- `pnpm exec stylelint`（仅改动的 6 个 CSS 文件，非全仓）：无输出。
- `pnpm --filter @huhu/desktop exec tsc --noEmit -p tsconfig.json` 与 `@huhu/plugin-tasks`：只有 `vendor/cosmokit` 的既有类型错误（本检出未先 `build:types`），过滤后没有 apps/desktop 或 plugins/tasks 自身的错误行。该结果不能当作类型检查通过，已在 ⑥ 单列。
- 没有运行 `host-ui-contract.test.ts`：Dialog、浮层焦点代码未改动。

### ④ 需 Lead 执行的 E2E

从仓库根（Linux Electron）：

- `pnpm e2e tests/e2e/workflows/window-chrome-select.spec.ts -g 'P01' --workers=1`
  - 「P01 模态窗控与两排操作的安全区」：叠层更新记录全为 `#00000000`；顶栏与下排标签控件对 WCO 热区交叠面积为 0；模态 `:modal`、`::backdrop` 铺满视口，顶栏按钮被惰性；Esc 关闭后焦点回到 `task-new`。
  - 「P01 选择框中线、月年导航与原生回退」：弹窗内全部 select 的 display、align-items、padding-block、`::picker-icon`、右 padding 断言；月/年选择器跨年选月后选日；表单中同类名 select 的键盘改值与 FormData 提交。
- `pnpm e2e tests/e2e/workflows/tasks-layout.spec.ts -g 'U04 完成原位停留|U04 任务状态写入失败|P03' --workers=1`
- `pnpm e2e tests/e2e/a11y.spec.ts -g '键盘.*新建任务' --workers=1`
- `pnpm e2e tests/e2e/shell.spec.ts -g '任务.*新建.*已完成并写入 Vault' --workers=1`
- ux-matrix 的任务用例（`T1-task-status` 所在函数）也改了查询，建议跟随运行：`pnpm e2e tests/e2e/workflows/ux-matrix.spec.ts -g '任务'`（用例名按实际标题核对）。
- 首页小组件用例 `web-terminal-widgets.spec.ts:382`、`acceptance.spec.ts:68` 未改，作回归运行。
- Windows 实机：`tests/e2e/window-chrome.spec.ts` 的 "four themes…" 已更新，全文件 win32 守卫，Linux 记为未测，随 P06 交用户。

**视觉验收检查点（Lead 截图量取）**

- 打开「新建任务」「新建账本」模态，右上角三个窗控按钮底色与相邻顶栏、遮罩连续，符号可辨；浅/深色各一张。
- 选择框关闭态（标准 36px、紧凑、窄宽长中英文、禁用、聚焦、展开后关闭）：文字行盒中点、箭头盒中点与边框盒中点各偏差 ≤1px，箭头贴右侧 10px。
- 日历月/年选择器在 28px 行内居中，两侧翻月按钮同高。
- **我无法在本机验证的风险**：真实 `Select`/裸 select 不带原型里的 `<button><selectedcontent>`，依赖 UA 默认按钮在 `align-items:center` 下居中、并随 `overflow:hidden; text-overflow:ellipsis` 截断长值。如果量出偏差或截断不生效，请告知，需要给 `Select` 封装补 `<button><selectedcontent>`（裸 select 另行处理）。
- 任务列表：行首只有一个状态图标，≤360px 宽的容器下标题与元数据不重叠。

### ⑤ 遵循的 modern-web-guidance

- `branded-select-styling`：对 select 与 `::picker(select)` 同时 `appearance: base-select`，用 `::picker-icon`、`option` 样式，原生回退保留为 "degrades gracefully to a standard operating system dropdown"，25px 留白只在 `@supports not` 中。
- `menu` / `dialog`：检索后确认任务状态菜单沿用已有的 Radix Popover 菜单，没有改成 focusgroup 模式；Dialog 保持原生 `showModal()`。
- 同一版本技能提示有新版 SKILL.md（`2026_11_26`），本次使用的是仓库内的 `2026_11_16`。

### ⑥ 未运行项

- 全部 Playwright E2E（含新增的 `window-chrome-select.spec.ts` 与改写的任务相关 spec）：只写未跑，spec 的语法与选择器可能需要 Lead 首次运行后微调。
- 类型检查：见 ③，只得到被 vendor 错误淹没的结果，不记为通过。
- 构建、打包、knip、全仓 lint、视觉截图：按约束未运行。
- Windows/macOS 实机：DWM 合成、悬停、100/125/150% 缩放、原生命中，均未测，二号方案未实现。
- 看板拖动、月历、详情、首页的回归，只在代码上确认 `TaskStatusMenu` 与它们的共享部分未改，未实测。

## 阻碍与接续

- 无阻塞。
- 与 P02/P04/P05 的合并提示：P01 动了 `core.css`、`view-etc.css`、`tw.css`、`ui.tsx`，P03 动了 `TaskViews.tsx`、`tasks.css`、`i18n.ts`。其他分支若改这些文件，请合并时核对。P02 删除时区控件后，`ScheduleSummary` 一侧无 select 样式依赖本票。
- 若 Lead 量出选择框居中偏差，唯一预期的后续改动在 `view-etc.css` 的 `select:where(...)` 规则，必要时再让 `Select` 封装输出 `<button><selectedcontent>`。

## Lead 验收

（由 Lead 填写）

- 清单决定：done（2026-12-01，Lead 核对提交 f99c1661 / dd010ff5 并以双亲合并 01c9be07 合入 main，静态检查/knip/typecheck/build 通过；业务验收报告 P01-window-chrome-and-select.md 与 P03-tasks-single-status-entry.md 将于整合 E2E 与视觉复核后统一填写）。
