# Stage 1 UI 修复验收报告

## 交付

- 基线为 `1c34eb780d1099942c9aa4ef5e42a07e069e91a8`，交付分支为 `fix/s1-ui`，当前提交为 `b0452d8202a1d7f12fc085cf51e3f2b174e48466`。
- 四个本地提交共涉及 34 个文件，均为任务允许范围内的源码或单测。基线至当前提交在 `tests/e2e/` 和 `.agents/dev/context/team/` 的 diff 为空。
- 定向 Vitest 共 20 个文件、240 个用例通过。四个改动 CSS 文件通过定向 Stylelint，34 个文件通过格式检查，`git diff --check` 通过。交付工作树干净。
- 原始 Linux Electron 44.9.1 失败日志位于 `/home/wta/projects/huhu/temp/dev/stage1-e2e/`。下文的基线对照为定向 Vitest，原应用路径由 Lead 按末节复验。

## 根因、修复与证据

| 任务项 | 根因与修复 | 定向验证证据 |
| --- | --- | --- |
| 1 · 滑动行 | 挂载、完成预览撤掉前导轨和触摸归位都会程序化滚动。原逻辑在 `scroll` 或 `scrollend` 将这些事件记为用户滑动，120ms 点击保护随即吞掉按钮激活。现在所有程序化移动统一启用保护，并在处理 `scrollend` 后才解除。真实滑动仍会拦住手势尾部的点击。 | 基线在挂载后的 Space 等效原生按钮点击得到 0 次调用，修复后挂载与前导轨撤掉后的立即点击均到达。既有触摸完成、触摸取消、尾部点击和打开删除测试通过。 |
| 2A · 平账确认焦点 | 原生对话框已打开时，原 effect 不再读取初始焦点。现在在布局提交后比较 ref 指向的元素，首次提供、替换目标或重开时把焦点交给有效目标。相同步骤内的重新渲染和按钮临时禁用再启用保留用户当前焦点。 | 基线切到确认步骤时焦点仍在备注输入。修复后焦点落到取消按钮，用户移回备注后同一步更新不抢回焦点，复用 ref 替换按钮也能重新定位。 |
| 2B · 导览页脚 | 页脚按钮位于原键盘监听节点之外。现在由原生 `dialog` 接收翻页键，IME 的 Esc 保护保留，Enter 和 Space 继续由按钮处理。 | 基线按 End 后滚动目标仍为 400px，修复后为 800px。聚焦「下一页」连续按 End、ArrowLeft、Home 可落到对应页。 |
| 3 · 鼠标重新排序 | Esc 取消后，正在进行的 FLIP 回位变换污染下一次拾取的 `getBoundingClientRect()`。开始测量前先结束并清空在途 FLIP。 | 基线连续两次拖动把 `a` 放到第 3 位，修复后落在第 2 位，取消本身不提交排序。 |
| 4 · 固定收支和贷款指针命中 | 自然高度页面里的轨道和面板全部绝对定位，裁剪容器缺少内容高度。新增 `panelLayout="content"`，让轨道及选中面板参与正常流，其余面板保持绝对定位和惰性，横向变换沿用共享轨道。 | CSS 与 DOM 用例确认填充模式和自然高度模式的定位、过渡中的惰性面板与落定后的面板状态。Ledger 真实组件入口测试确认该模式位于 `.hu-page-body > .hu-stack` 并可在固定收支和贷款间切换。 |
| 5A · 窄窗联系人 | Mail 的模块层样式把堆叠主栏的绝对定位覆盖成相对定位。把相对定位并入 `split` 规则，`stack` 由共享主从组件定位。 | CSS 断言检查覆盖范围，保留的堆叠测试验证窄窗阅读、返回、滚动位置和行焦点。 |
| 5B · 搜索定位焦点 | 搜索结果先提交到阅读栏，阅读栏尝试聚焦时退出动画中的原生模态仍使背景惰性。现在先解析目标，再由 `Dialog.onClosed` 在原生关闭及焦点交还之后提交定位。通知入口仍在验证目标后直接提交。 | 在模拟退出动画内按 Enter，模态保持打开时目标组未获焦，结束动画后「已定位邮件」获焦。 |
| 5C · 保存草稿离开 | 保存守卫允许切换，但离开层中的写信工作区仍持有 composer。快速切回时原生模态重新打开。现在只有导航守卫保存通过且 Mail 面板实际离场才清理该 composer，并让浏览器保留目的模块焦点。窗口退出检查可保存草稿并保留当前 composer。 | 回换场单测中，基线回到 Mail 后写信框仍打开。修复后保存失败拦下导航，单独窗口退出检查后继续编辑，保存成功并离场后返回无写信框，从草稿箱恢复最后保存的主题。 |
| 6A · 任务编辑器退场和布局 | 同一编辑器 key 在快速重开期间复用旧表单快照，收尾回调也可能误清重开态。每次新开或编辑分配独立会话，收尾仅清对应的关闭态。过滤、分类菜单、分类编辑、整理与提醒弹窗也按各自关闭态清理，关系图取消关联已有独立请求身份。U04 100% 基线在 Agent 配置完成后报 66px 纵向溢出，将分类、类型和标签移到已有空余的左栏，让右栏处理日期与派遣配置。 | 基线保存后马上重开仍显示刚保存的标题。修复后新表单为空、标题聚焦、旧动画结束后表单仍打开。两个缩放比例的实际表单几何待 Lead 测量。 |
| 6B · 2099 年月历提醒 | 实际组件是 `TaskCalendar.tsx`，走常规 `TaskRow.onOpen`。需要右滑完成的新任务行在挂载时归位，首次点击可被第 1 项保护吞掉，因而没有任务详情。另允许上一提醒弹窗退场期间重新发起创建，收尾只清关闭态。 | 只恢复基线 `SwipeActionRow` 时，2099 年选日创建后即时点击得不到详情标题。修复后获得正确标题。单独用同一固定时刻 `2099-04-10T04:00:00Z` 验证可添加提醒、台北 `09:30` 写入 `01:30Z`、以及再次打开表单。能力发现和计划列表的测试数据正常返回，固定日期本身没有阻断按钮。 |
| 6C · 命令面板定位 | Vault 索引已有任务 ID，面板点击校验结果代次后才关闭并执行，选项获得焦点仍在面板内部。详情标题为原生 `h2`，带编辑按钮时的无障碍名称仍是任务名称。下游缺陷是点击命中后的 ID 只在 `tasks.list` 解析，列表未含新任务时详情始终为空。现在保留正式的打开请求，目标不在列表时走现有 `tasks.read`，且只让活动 Tasks 层接收请求。 | 原面板测试能在关闭后交出准确 ID，Vault 测试能从改名后的路径返回原身份。基线 Tasks 在首次时区准备期间收到命中，列表只有同名项时无法打开。修复后用目标 ID 读取并显示正确正文。原 E2E 日志只有定位超时，缺少当时列表快照，仍需 Lead 核对完整桌面与 Web 路径。 |
| 7 · F6 区域焦点 | 离场的 Crossfade 区仍有 DOM 与布局矩形，原选择器会先命中其内部 preferred 元素。现在区域及候选都要求有布局矩形，并排除隐藏、惰性、无障碍隐藏与禁用元素。 | 模拟从侧栏经过惰性区域前进到可见内容，Shift+F6 回到侧栏。模态保护及终端事件优先级用例通过。 |
| 8 · 看板缩放宽度 | 对比 `af60d6a8..1c34eb78`，MO05 增加窄栏排序与卡片目录，未改六列、12px 间距、零网格内边距或宽栏 box sizing。原宽栏缩放预览用 RGL 指针像素宽度，提交用已舍入的格数，两者可相差 5px。现用同一投影布局绘制预览、占位和提交尺寸。 | 对照测试宽度 1200px，单列 `(1200 - 5×12)/6 = 190px`，跨一列步长 `190 + 12 = 202px`。三列原宽 `3×190 + 2×12 = 594px`，四列落点宽 `4×190 + 3×12 = 796px`。模拟指针移动 197px 后，基线预览为 791px，修复后预览、占位和释放后的宽度均为 796px。原 Linux 日志只记录 5px 差值，真实尺寸与取整情况待 Lead 复验。 |

### SwipeCategoryBar 调用核对

| 调用入口 | 垂直空间归属 |
| --- | --- |
| `InboxModule` | 受约束的资源栏，继续使用填充模式，列表保留内部滚动。 |
| `PluginCenterModule` | 受约束的资源栏，继续使用填充模式，页脚与分类区分开。 |
| `TransferCenter` | 自然高度，改用共享内容模式并删除原 SSH 定位覆盖。 |
| `HistoryFilters` | 自然高度，在 HistoryPanel 和 TargetHistory 共用内容模式，删除原 HomeCLI 定位覆盖。 |
| `LedgerRecurringPage` | `LedgerLayout` 的页面体滚动，固定收支与贷款使用共享内容模式。 |

## 定向验证

各 Vitest 文件用 `pnpm exec vitest run <文件>` 单独串行执行。同一时间只有一项验证。原始定向输出位于 `/tmp/huhu-t26r.kauhCe/`，`*.final.log` 为最后一次对应文件结果。

| 文件 | 通过 |
| --- | ---: |
| `packages/ui/test/swipe-action-row.test.tsx` | 18 |
| `packages/ui/test/dialog-motion.test.tsx` | 14 |
| `packages/ui/test/sortable-list.test.tsx` | 17 |
| `packages/ui/test/swipe-category-bar.test.tsx` | 16 |
| `packages/workbench/test/workbench-tour-dialog.test.tsx` | 20 |
| `packages/workbench/test/region-cycle.test.ts` | 5 |
| `packages/workbench/test/command-palette-search.test.tsx` | 10 |
| `packages/workbench/test/dashboard-grid-sort.test.tsx` | 5 |
| `packages/workbench/test/dashboard-draft.test.tsx` | 4 |
| `packages/vault/test/vault-index.test.ts` | 22 |
| `plugins/ledger/test/motion-adoption.test.tsx` | 11 |
| `plugins/ssh/test/workbench-motion.test.tsx` | 9 |
| `plugins/homecli/test/workbench-motion.test.tsx` | 8 |
| `plugins/tasks/test/tasks-module.test.tsx` | 45 |
| `plugins/tasks/test/task-reminder-plans.test.tsx` | 13 |
| `plugins/tasks/test/task-rows.test.tsx` | 9 |
| `plugins/mail/test/search-dialog.test.tsx` | 1 |
| `plugins/mail/test/pane-save.test.tsx` | 7 |
| `plugins/mail/test/motion-adoption.test.tsx` | 5 |
| `plugins/mail/test/composer-attachments.test.tsx` | 1 |
| **合计** | **240** |

SSH 组件测试输出了 `HostDirectory` 更新未包在 React `act` 的提示及 `<search>` 标签提示，该文件 9 个用例通过。测试启动时可用内存约 24 GiB，仓库、缓存与临时卷可用空间约 143 GiB，磁盘使用 50%，inode 使用 16%，执行 cgroup 及可见父级没有有限内存上限。本任务没有额外 worktree，验收结束时无本任务验证进程残留。

## Lead 复验

下列用例来自任务指定的原始 E2E 路径。此轮未运行 Electron/Web E2E、全量单测、构建、打包、全仓 typecheck、全仓 lint 或 knip。几何、真实指针命中、原生焦点和 Electron 缩放的结果以 Lead 复验为准。

| 规格 | 用例名 |
| --- | --- |
| `tests/e2e/workflows/tasks-layout.spec.ts` | 接下来、快速收集与完成历史 |
| `tests/e2e/a11y.spec.ts` | 键盘：不碰鼠标新建笔记、新建任务并用空格勾选 |
| `tests/e2e/shell.spec.ts` | MO06 启动页导览：打开、翻页、方向键、圆点、跳过与完成都走通，焦点回到导览按钮，打开/新建路径仍可用 |
| `tests/e2e/knowledge/journey.spec.ts` | MO08 档案列表 → 记录页：宽屏分栏、窄屏推入与返回（搜索词与原行焦点保留）；字段排序的按钮、键盘与鼠标拖动结果一致 |
| `tests/e2e/workflows/ledger.spec.ts` | L4 跨账户平账保持资金余额，撤销后恢复统计并可预览合并重复流水 |
| `tests/e2e/workflows/ledger.spec.ts` | L7 账本启用和中心暂停操作同一个固定收支计划，预览未来期次无记账副作用 |
| `tests/e2e/workflows/ledger.spec.ts` | L8 独立 Web 预览和确认所选贷款期次并打开原流水 |
| `tests/e2e/workflows/ledger.spec.ts` | AW4 AU16 账本与中心双向改期同一计划且删除后插件重开不复活 |
| `tests/e2e/workflows/ledger.spec.ts` | L11 总览三张卡片定位本月预算、固定收支和贷款补记并反映新流水 |
| `tests/e2e/workflows/workbench-pages.spec.ts` | UX07：邮件设置按需打开，三栏到窄窗继续阅读、回复草稿与逐收件人结果 |
| `tests/e2e/workflows/mail.spec.ts` | 邮件空态保留三栏，认证失败保留输入，首个 IMAP 邮箱可同步并从搜索定位原件 |
| `tests/e2e/workflows/mail.spec.ts` | 邮件草稿保存失败时保留工作区，重试后可切换并继续编辑原草稿 |
| `tests/e2e/workflows/tasks-layout.spec.ts` | U04 1280×800 100% 个人待办和 Agent 双栏键盘创建 |
| `tests/e2e/workflows/tasks-layout.spec.ts` | U04 1280×800 125% 个人待办和 Agent 双栏键盘创建 |
| `tests/e2e/workflows/automation-center.spec.ts` | 任务月历选日创建和统一提醒 |
| `tests/e2e/workflows/acceptance.spec.ts` | 命令面板：桌面和 Web 按命中身份打开任务、收件项与带井号的笔记 |
| `tests/e2e/workflows/acceptance.spec.ts` | F6 / Shift+F6 在功能栏、模块侧栏、内容之间循环焦点 |
| `tests/e2e/workflows/acceptance.spec.ts` | 首页看板：宽屏拖动与缩放预览保持草稿，退出拖动恢复原位置 |

## 提交与改动文件

### `3a6dbbaa2b0a5ded419797365ad2129a72576ab9`

fix(ui): 修复滑动归位、分类布局和工作台焦点

- `packages/ui/src/components/Dialog.tsx`
- `packages/ui/src/components/SortableList.tsx`
- `packages/ui/src/components/SwipeActionRow.tsx`
- `packages/ui/src/components/SwipeCategoryBar.tsx`
- `packages/ui/src/styles/components/swipe-categories.css`
- `packages/ui/test/dialog-motion.test.tsx`
- `packages/ui/test/sortable-list.test.tsx`
- `packages/ui/test/swipe-action-row.test.tsx`
- `packages/ui/test/swipe-category-bar.test.tsx`
- `packages/workbench/src/launch/WorkbenchTourDialog.tsx`
- `packages/workbench/src/shell/region-cycle.ts`
- `packages/workbench/test/region-cycle.test.ts`
- `packages/workbench/test/workbench-tour-dialog.test.tsx`
- `plugins/homecli/src/ui/history/HistoryFilters.tsx`
- `plugins/homecli/src/ui/homecli.css`
- `plugins/ledger/src/ui/Recurring.tsx`
- `plugins/ledger/test/motion-adoption.test.tsx`
- `plugins/ssh/src/ui/TransferCenter.tsx`
- `plugins/ssh/src/ui/workbench.css`
### `5646c22cac2ba9b768ec5213ae46c442cef75c59`

fix(tasks): 按命中身份打开任务并保护弹窗重开

- `packages/workbench/test/command-palette-search.test.tsx`
- `plugins/tasks/src/ui/TaskEditor.tsx`
- `plugins/tasks/src/ui/TaskReminderPlans.tsx`
- `plugins/tasks/src/ui/TasksModule.tsx`
- `plugins/tasks/test/task-reminder-plans.test.tsx`
- `plugins/tasks/test/tasks-module.test.tsx`
### `8bca86642b6a48dbb06f53e483050cb814b11e19`

fix(mail): 修复窄窗布局和搜索、草稿的焦点交接

- `plugins/mail/src/ui/MailComposer.tsx`
- `plugins/mail/src/ui/MailModule.tsx`
- `plugins/mail/src/ui/MailSearch.tsx`
- `plugins/mail/src/ui/mail.css`
- `plugins/mail/test/motion-adoption.test.tsx`
- `plugins/mail/test/pane-save.test.tsx`
- `plugins/mail/test/search-dialog.test.tsx`
### `b0452d8202a1d7f12fc085cf51e3f2b174e48466`

fix(workbench): 按网格落点绘制看板缩放预览

- `packages/workbench/src/home/DashboardGrid.tsx`
- `packages/workbench/test/dashboard-grid-sort.test.tsx`

### Modern Web Guidance

实现前用 `pnpx modern-web-guidance@latest` 执行 `search` 与 `retrieve`。检索主题包括原生模态焦点、Flex 布局、滚动吸附和动画中断，读取了 `dialog`、`accessibility`、`html`、`css-layout`、`carousel`、`swipe-to-reveal`、`drag-and-drop` 和 `motion`。

- **`dialog`**　我用已提交的取消按钮承接平账确认态焦点，遵循 “put `autofocus` on the safe action” 的焦点目标原则，并沿用原生模态的关闭时序。
- **`accessibility`**　我把邮件目标焦点安排到原生关闭之后，并在 F6 中跳过惰性面板。指南指出模态打开时 “the browser sets outside content as inert”。
- **`css-layout`**　我让活跃面板参与正常流，由内容撑起视口。依据是 “Reach for intrinsic sizing … before fixed `width`/`height`”。
- **`swipe-to-reveal`**　我保留原生横滑及按钮的键盘激活，通过原生滚动事件区分归位和手势。指南要求 “implement revealed actions and side-menu items as real focusable DOM controls”。
