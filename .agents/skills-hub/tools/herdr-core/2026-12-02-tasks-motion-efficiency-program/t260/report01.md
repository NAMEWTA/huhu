# t260 / task01 报告：nx04 Tasks 工作台主框架

## 身份核对

- 工作目录：`/home/wta/projects/huhu/.agents/dev/worktree/wave-tasks`，分支 `feat/wave-tasks`。
- 提交：`cee8bc12d8c6c66047e38e834cc1d822bcb6cefe`，一个提交，提交后工作区干净。
- 只改了 `plugins/tasks/src/ui/*`、`plugins/tasks/test/*` 和 `tests/e2e/workflows/tasks-layout.spec.ts`。没有碰 `packages/*`、其他插件和 `.agents/dev/changes/`。我曾顺手改过 `shared/folders.ts` 的类型，在提交前已还原。
- 没有派发子 Agent。验证命令都在 `flock /home/wta/projects/huhu/temp/dev/verify.lock` 下执行，每次只跑一个测试文件。

## 执行状态

**代码、单测和静态检查完成，E2E 与真实界面验证未做。**样式是对照原型和 token 写的，我没有在 Electron 或浏览器里看过实际渲染，视觉与交互手感没有验证。

## 组件结构（`plugins/tasks/src/ui/`）

| 文件 | 职责 |
| --- | --- |
| `TasksModule.tsx` | 重写。外层保留时区门禁（`today===null`/`zone===null` 只显示 `WorkbenchTimeZoneStatus`）。`TasksWorkbench` 持有状态，用容器宽度算出档位，写入 `data-tier`。结构是 `aside.tasks-sidebar` + `main.tasks-main`（`MasterDetailPane`，主区是 `CrossfadeSwitch`）+ 分隔线。 |
| `columns.ts`、`ColumnSeparator.tsx` | 档位与栏宽的纯函数（`tierOf`、`resolveColumns`、`stepColumn`）、按设备保存的栏宽、可聚焦的 separator。 |
| `TasksNav.tsx`、`FolderGlyph.tsx`、`TaskFolderMenu.tsx` | 左栏：搜索、三个导航、可折叠多级文件夹树（外观、子树未完成数）、居中文件夹菜单。 |
| `TaskPages.tsx` | 各页：`PageShell`、`NextBody`、`CompletedBody`、`SearchBody`、`FolderBody`、`CalendarBody`。 |
| `TaskRows.tsx` | `TaskRow`（外包 `SwipeActionRow`）、`TaskCompletion`、`TaskGroup`、可达后续链。 |
| `TaskQuickAdd.tsx`、`TaskFilterDialog.tsx` | 胶囊快速添加栏、分类/类型/标签筛选对话框。 |
| `task-lists.ts`、`device-prefs.ts`、`format.ts` | 分组与筛选、已完成按日分组；筛选、树折叠（按 Vault）与左栏收起（按设备）；日期格式。 |
| `TaskDetail.tsx` | 顶部重写：圆圈加可改标题、属性卡片、Agent 专属区、活动与动作。时间线、评论、运行记录沿用。 |
| `TaskCalendar.tsx` | 旧日历原样抽出，交给 nx08。 |

已删除：`TaskViews.tsx`（旧表格、旧看板、旧三态分组）、`i18n` 里的旧筛选与看板键、`tasks.css` 里对应的 67 条规则，以及旧的 `tasks-container` 查询块。`useTaskStatusChanges`、`EarlyTaskCompletionDialog`、`HomeWidget`、`TaskEditor`、`TaskFolderEditor`、依赖面板和派发面板未改。`shared/task-board.ts` 里的 `computeTaskBoard` 是引擎的就绪计算，不是看板界面，保留。

### 给后续任务留的插槽

- **nx05（文件夹轨道/图）**：`FolderBody` 里有 `data-slot="folder-before-list"` 和 `data-slot="folder-selection"` 两个容器，由 `FolderSlots {headerActions, beforeList, selectionBar}` 填充。目前 `TasksModule` 没有传 `slots`，nx05 在 `TasksModule` 的 `FolderBody` 和 `FolderHeaderActions` 上传入即可。
- **nx06（复制/批量/删除）**：`TaskFolderMenu` 的 `extra` 属性追加菜单项，`FolderSlots.selectionBar` 放批量操作栏。
- **nx08（日历/提醒）**：`CalendarBody` 外层是 `data-slot="calendar-view"`，日历组件在 `TaskCalendar.tsx`。
- **没做的**：文件夹拖放排序、文件夹复制和批量删除没有做，分别留给 nx05 和 nx06。

## 已运行的验证

全部在 `feat/wave-tasks` 的当前提交上，通过：

- 单测（每次一个文件，共 6 个新文件、44 个用例；原有 5 个文件复跑通过）：
  - `task-columns.test.ts` 5 个：档位、栏宽解析、中栏不小于 320、键盘步进、存储。
  - `task-lists.test.ts` 5 个：五组、按今天重新分组、筛选、已完成按日倒序、树。
  - `task-rows.test.tsx` 9 个：圆圈与标题独立命中、只读与写入中不提交、撤销态名称、次行信息、后续链 8 项加「还有 N 项」、触屏右滑过 90px 才完成、无触摸的滚动不触发、左滑只揭示删除、组折叠。
  - `task-quick-add.test.tsx` 6 个：1–200 字、IME 回车（`isComposing` 与 `keyCode 229`）、成功清空、失败保留输入并复用同一意图键、改标题后重新生成、只读。
  - `column-separator.test.tsx` 4 个：aria 值、方向键 ±16px、Home、End、不低于 320、双击还原、指针拖动。
  - `tasks-module.test.tsx` 11 个：首次时区失败、后台时区失败不卸载并保留草稿与撤销窗口、重试、五组顺序与折叠、筛选空态与「看全部」、5 秒前不写盘与到期写 `tasks.setStatus`、已完成按日分组、只读、加载失败重试、三档分隔线、窄屏返回后焦点回到任务标题。
  - 复跑通过：`task-status-changes`、`task-today`、`ui-shared`、`shared`、`dispatch-panel`、`task-board`。
- `plugins/tasks` 包类型检查（`tsc --noEmit -p tsconfig.json`，加共享锁，单包）：`src/` 和 `test/` 下无错误。输出里仍有 `vendor/cordis` 的错误，来自 tsconfig 的 include，不在我改动的文件里。
- `stylelint plugins/tasks/src/ui/tasks.css`，以及 `check-css-classes`、`check-css-ownership`、`check-css-duplicates`、`check-css-layers`、`check-ui-colors` 五个脚本：通过。
- `tasks-layout.spec.ts` 只做了语法转译检查，没有运行。

测试过程中发现并修了一个缺陷：只读 Vault 下，行首圆圈没有读取 `ctx.readOnly`，只看单个任务的 `readOnly`，所以圆圈不会置为 `aria-disabled`。现在 `TaskCompletion` 接收 `readOnly`。

## 未运行（不记为通过）

- **E2E 全部未运行。**需要 Lead 运行的 spec 是 `tests/e2e/workflows/tasks-layout.spec.ts`，用例名：
  - 「接下来、快速收集与完成历史」（新增）
  - 「U04 任务状态写入失败恢复原行，Agent 可手动完成」（改了行定位）
  - 「U04 1280×800 100% 个人待办和 Agent 双栏键盘创建」
  - 「U04 1280×800 125% 个人待办和 Agent 双栏键盘创建」
  - 「U04 创建写入失败保留表单，重试只创建一次」
  - 「P03 键盘完成与只读行」（改了行内断言）
  - 「多级分类与任务移动」（按新菜单与筛选对话框重写）
  - 其中第一条和最后一条改动最大，选择器是按代码推断的，可能需要在真实 DOM 上微调。
- 全量单测、构建、打包、`pnpm knip`、全仓类型检查与 lint、视觉截图取证：均未运行。
- 没有为 `TaskDetail` 单独写单测。详情里的只读提示、版本冲突与加载失败重试沿用旧逻辑，只在模块级测试里用桩验证了打开与关闭；未知时区状态在模块级测试里覆盖。
- 触屏手势只在 jsdom 里用合成的 touch 与 scroll 事件验证，没有在真实触屏上试过。
- 单元测试里没有断言 Space 在圆圈上触发完成。圆圈是原生 `button`，这一点依赖浏览器行为，由 E2E 的 `status.press("Space")` 覆盖。

## 给 Lead 的漂移清单（超出我的修改范围）

1. 这些 E2E 用到了已不存在的选择器，需要另行修正：
   - `tests/e2e/shell.spec.ts:233`（`section[data-group="completed"]`）
   - `tests/e2e/shell.spec.ts:3415`（`task-count`）
   - `tests/e2e/perf.spec.ts:283`（`[data-group="open"]`）
   - `tests/e2e/knowledge/compact-submit.spec.ts:84`（`[data-group="completed"]`）
2. `scripts/css-class-exceptions.json` 第 38 行仍登记已删除的 `board-*` 类，现已过期，可清理。
3. 其余 E2E（`acceptance`、`workbench-pages`、`external-task-web`、`web-terminal-widgets`）用的 `detail-title`、`task-new`、`task-row` 仍保留：详情标题的 `h2` 继续带 `data-testid="detail-title"`，快速添加栏的「详细新建」按钮沿用 `task-new`。
4. 按「未发布阶段不做兼容」，旧的三态菜单、分组、看板及旧存储没有迁移或兼容分支。

### Modern Web Guidance

- **`size-aware-styling`**: 我把 Tasks 工作区自己的宽度作为档位依据，用 `ResizeObserver` 写入 `data-tier`，样式上给 `.tasks-module` 设了 `container: tasks / inline-size`，窄档的调整放在 `@container tasks` 里，不看视口，所以嵌入窗口里也按实际宽度切换 ("MANDATORY: You must first tell the browser which element is the container to be measured.")。
- **`ime-safe-enter-submit`**: 快速添加栏的 Enter 在 `isComposing` 或 `keyCode === 229` 时不提交，同时保留 `type="submit"` 的发送按钮，避免中文输入法确认候选时误建任务，也兼顾 Safari 的 229 ("Pairing `event.isComposing` with `event.keyCode === 229` reliably catches Safari's out-").
- **`single-line-overflow`**: 任务行标题和路径用 `overflow: hidden; text-overflow: ellipsis; white-space: nowrap`，不用 `clip`；完整标题放在 `title` 和按钮的可访问名称里，避免截断后读屏丢信息 ("Use `overflow: hidden`, not `clip`.").
- **`swipe-to-remove`**: 删除和右滑完成直接复用 `SwipeActionRow`，手势只对触屏生效，同时每行始终有可聚焦的「…」按钮和圆圈作为不依赖手势的入口 ("functionality must not be available solely through swiping gestures").
- **`dialog`**: 筛选、快速添加目标、文件夹菜单都用 `@huhu/ui` 的原生 `<dialog>` 封装，带标题名称并把初始焦点放在主控件上，没有自己写遮罩 ("name every dialog with `aria-labelledby` pointing at its heading").
- **`css-layout`**: 三栏用 flex 加逻辑属性（`inline-size`、`inset-inline-start`、`border-inline-end`），栏宽通过自定义属性传入，中栏用 `min-width: 0` 收缩，不写固定像素的媒体查询 ("Reach for intrinsic sizing, logical properties, and `aspect-ratio` before resorting to hardcoded dimensions or complicated media-queries.").


---
## Lead 阶段核验（2026-12-02 16:14）
- 清单决定：`task01.md` 阶段实施初审通过（`cee8bc12`，12 个定向单测文件全绿、stylelint 与 5 项 CSS 静态脚本全绿），已派发独立审查 `t261/task02.md` 复核，并已记录 4 处 E2E 旧选择器与 `css-class-exceptions.json` 过期登记项待整合时统一清理。
- 后续安排：由 Lead 在 `wave-tasks` 持锁安装 `@xyflow/react@12.12.0` 与 `elkjs@0.12.1` 后，继续派发 `nx05`（文件夹轨道与按需加载关系图）。
