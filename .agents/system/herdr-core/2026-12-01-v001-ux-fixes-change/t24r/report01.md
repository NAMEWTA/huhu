# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change
- terminal_address — t24r
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/report01.md
- 业务验收报告 — 无
- 执行结果 — done

## 成果与运行指针

调查基线为 Huhu a0ffef81b9f6901e734d7bb8070e0fa46cefee20，与本地 v0.0.1 标签解析到同一提交。以下图号按 task 和 topic 的文字记录。没有取得原始截图或运行 Windows 实机，因此白框像素、命中区域和下拉框实际 computed style 的结论保留为静态推断。未运行构建、单测、E2E、开发服务器，也未改变业务文件。

### 1. 图 0 · Windows 原生窗控与模态遮罩

**代码事实**

- apps/desktop/src/main/window-chrome.ts:8–25 用 hidden title bar，在 Windows/Linux 配置原生按钮区，overlay() 将主题 sidebar 色用作不透明的 color，text 用作 symbolColor。apps/desktop/src/window-chrome-ipc.ts:1–9 规定 40px 与 Win 左 0／右 160px 回退。main/window-chrome.ts:38–72 逐窗口记忆主题，仅可信主框架可调用，颜色须通过主题调色板白名单。preload/index.ts:22 与 renderer/main.tsx:13 暴露宿主桥并同步主题。当前 IPC 没有模态状态，网页调色也无法直接传任意透明色。
- packages/ui/src/components/Dialog.tsx:31–49 调 showModal()，保留原生焦点和背景惰性。packages/ui/src/styles/components/overlays.css:230–252 样式作用于 DOM top layer 和 ::backdrop。另有 plugins/ssh/src/ui/ssh.css:54,100 和 packages/workbench/src/shell/shell.css:2023 的局部遮罩。原生控件由 Electron 绘制，网页遮罩可暗化 DOM 标题栏，现有独立原生底色仍亮。调 CSS z-index 处理不了窗控底色。[Electron Custom Title Bar](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar)
- packages/workbench/src/shell/WindowTitleBar.tsx:38–69 输出平台、全屏与回退变量。shell.css:646–690 用 env(titlebar-area-x/y/width/height) 约束内容盒，fullscreen 恢复全宽，右侧 controls 在盒内，并有 12px 双侧 padding。AppShell.tsx:206–214 的同排是搜索和版本号，下排 TabStrip 的打开标签、侧栏、专注按钮在 :225–247，独立于 WCO 安全矩形。若按钮同排真的叠到窗控，优先量窗口 DPI、实际 WCO 矩形与内容滚溢。若按钮出现在白框正下方，先确认是否是下一行末尾按钮。该处左右贴齐与 WCO 遮罩色差是两个可分别复现的现象，代码已有留白。
- 参考 Open Knowledge 最新快照的 computeTitleBarOverlay 仍是主题不透明色，紧凑／app-header 分别算高度，setTitleBarOverlay 也由主题同步。其主 Dialog 用 Radix Portal/Overlay，未发现针对原生 dialog::backdrop 的透明或随模态变色方案。globals.css:3812–3829 从视口宽减 WCO x 和 width 取得右留白，Huhu 自带同源适配 packages/editor/src/ok/ok-globals.css:3669–3683。原适配提交另见 Huhu 源注释。 [窗口 chrome](https://github.com/inkeep/open-knowledge/blob/097499f376a521a4c991fefae153a5086817c51b/packages/desktop/src/main/window-chrome.ts#L44) [标题栏 CSS](https://github.com/inkeep/open-knowledge/blob/097499f376a521a4c991fefae153a5086817c51b/packages/app/src/globals.css#L3812) [Radix Dialog](https://github.com/inkeep/open-knowledge/blob/097499f376a521a4c991fefae153a5086817c51b/packages/app/src/components/ui/dialog.tsx#L26) [适配基线](https://github.com/inkeep/open-knowledge/blob/b2af296a73049ddd47f6d679b36774ecbdd3d19b/packages/desktop/src/main/window-chrome.ts)

**可直接执行** — 保留原生 modal、宿主边界和 WCO 几何。先由 Lead 在 Win 测标题栏按钮命中、主题、缩放、最大化、全屏及窄窗。一号候选是 Win 原生底色使用 #00000000，由 DOM 标题栏／遮罩绘底色，保留独立符号色。若 Windows 合成、悬浮或焦点状态不能达标，再评估 Main 按模态深度调色，需要处理嵌套、关窗、主题切换和异常退出，保留 IPC 校验。Linux/macOS 各跑宿主回归，Web 走原生对话框路径。只有实测证明窗控热区与按钮相交，才依据真实矩形修布局。

**需 dev-grill** — 无独立产品决策。若需要刻意改变模态打开期间原生窗口按钮的可见性或可操作性，由 Lead 先确认预期。

### 2. 图 1、7、8 · Select 文字和箭头

**代码事实**

- packages/ui/src/components/ui.tsx:4–6 将 props 透传给原生 select 并加 hu-select。packages/ui/src/styles/components/core.css:44–74,97–99 为全部 select 继承字体，设 0 10px padding、右 25px、宽 100%、min-height 为 --control-h。:842–847 为执行区继承 font，:961–1004 设置行宽／响应式，:1274–1300 设转场、焦点、非法样式、--fs-list 和 1.5 行高，:1452–1454 设置行字号 13px，:1572–1584 再设转场。components/tw.css:296–302 的表单网格改为 12px 和 100% 宽。components/view-etc.css:392–430 启用 base-select 和 ::picker(select)，只有宽度、主题、弹出层与 option 样式，未显式给关闭状态的 control 或 ::picker-icon 垂直对齐。
- Blink 上游 WPT 的 UA 预期是 inline-flex，align-items 为 initial，gap 为 0.5em，纵 padding 0.25em、横 padding 0.5em，UA min-block-size 含 24px 与行高。箭头为 display:block 的 disclosure-open 生成内容，margin-inline-start:auto 沿主轴靠末端。选项行另有 align-items:center。Huhu 的作者规则替换纵 padding／最小高度和行高，却未给关闭控件的交叉轴对齐定约束，导致在更高的控件中段文字行盒、生成箭头和字体字形可能靠上，旧的 25px 行末留白也继续叠在可定制箭头之外。package.json:33 固定 Electron 44.9.1，apps/desktop/test/chromium-compatibility.test.ts:6 用 Chromium 152.0.7977.167。固定 152 标签源码本轮未能在线读到，WPT 用于说明机制，具体偏差仍以打包版 computed style 与截图对照。 [Chromium WPT](https://chromium.googlesource.com/chromium/src/+/fdf78b9bb0f5635f571518ec1dfb02f27271e68c/third_party/blink/web_tests/external/wpt/html/semantics/forms/the-select-element/customizable-select/select-base-appearance-computed-style.html#102)
- 局部样式重点复核 plugins/automations/src/ui/automations.css:592、plugins/tasks/src/ui/tasks.css:367,517、plugins/ledger/src/ui/ledger.css:31–35、plugins/notes/src/ui/notes.css:1602–1603、plugins/homecli/src/ui/homecli.css:458、plugins/inbox/src/ui/inbox.css:45、plugins/versioning/src/ui/versioning.css:228、plugins/safe/src/ui/safe.css:142，以及 packages/workbench/src/shell/shell.css:396,3531,3713。账本选择器固定 block-size 为 --control-h（tokens.css:32 为 36px），因此与图 7 的高控件表现直接相关。Inbox 覆盖 padding 为 6px 8px 且 min-height 30px，Versioning 固定 height 33px。任务、计划、知识工具栏改变 inline-size／flex，Homecli 和 Safe 约束宽度，壳层 .hu-input 继承 font。未发现各插件另写 ::picker-icon，或给 base-select 显式设反向 align-items。DateFields.tsx:144 的日期月／年选择器是有专门样式的裸 select。图 1 定位 TaskEditor.tsx:31–83 的 DispatchTargetSelect（name=executionTarget），图 7/8 定位 ledger 的账本选择和新建币种／业务时区。全仓第一方调用点逐行索引见本报告附录，编辑器 vendored 下拉有独立组件和 CSS。

**可直接执行** — 先在共享 base-select 分支显式对齐关闭控件与箭头，区分原生箭头回退与 base-select 的 inline-end 空间，保留最小高度、原生语义和键盘。用三张图对应页面核对默认、密集、小宽度、中英文、禁用、focus、展开和长标签。裸 select 与组件 select 是两条样式路径，整体审查纳入两条；专用日期选择器按自身布局核对。

**需 dev-grill** — 无。是否将没有特殊样式的裸 select 收敛到已存在的 Select 是实现取舍，依据调用核对和公共 API 合约。

### 3. 图 2、8 · 工作台时区与域数据时区

**代码事实**

- packages/workbench/src/settings/SettingsModule.tsx:30–47 读 settings.get，写 settings.update 后更新 Vault 查询缓存。:171–249 DateTime 设置用 Intl 校验并提供系统恢复、当前日期预览。packages/contracts/src/settings.ts:38–53 按 IANA 验证，回退到引擎机器的 Intl 系统时区，周一为周首。packages/kernel/src/capabilities/system.ts:532–545,611–635 读文件及写 patch，apps/engine/src/boot.ts:355–364 用 Vault stateDir/settings.json 并按调用读取，传给任务和日记，以及 :567 首页、:625 自动化。Ledger :378–379 接入的是 dispatcher，未传 settingsZone。
- packages/ui/src/components/ScheduleSummary.tsx:14–32 仅在传 onTimeZoneChange 时显示裸折叠「修改时区」，:72–102 把它接入 ScheduledInstantField 并向 DateTimeField 传有效时区。DateFields.tsx:64,293 处理夏令时跳时／重叠与当前显示时区。一次性调用完整链路在 plugins/tasks/src/ui/TaskReminderPlans.tsx:11–25,49,90，TaskFollowUp.tsx:24–63,109–161，以及 plugins/automations/src/ui/TaskReminderEditor.tsx:15–24,94–102、PlanScheduleControls.tsx:15–29,83–106,204–214。输入端换算 UTC；跟进引擎 follow-ups.ts:31,142–157,191–205,333,446 比较并执行绝对时刻。一次性提醒的 task-reminder-plans.ts:20,117–154,224–228 验证 ISO instant 并落为 UTC，随后按绝对时间触发。TaskReminderPlans 展示列表的 :49 调无显式时区的 toLocaleString()，统一后应一并检查。任务最早派遣在 TaskEditor.tsx:130 起直接读 settings；纯日期截止日无需按绝对时间转换。
- CronScheduleFields.tsx:17,112 起接 ScheduleSummary 让 cron draft 可改 zone。RuleDraftDialog.tsx:46–59 新建默认工作台时区，已有规则从 trigger.zone 载入，RuleEditor.tsx 调 CronScheduleFields；PlanScheduleControls.tsx:92,114 的计划 cron 写回 clock.zone、编辑重用 trigger.zone，:274–280 同时展示来源计划业务时区。automations/src/engine/service.ts:308,330 分别用规则时区预览激活与任务扫描窗口，index.ts:509 提供 zone 给调度，scheduler.ts:37–60 用它判断重建、补跑与 Cron 的 timezone。工作台设置更改目前不会改写规则数据，也不会因 zone 参数变化而自动重建绑定在既有 zone 的规则。
- TasksModule.tsx:23,53、HomeWidget.tsx:22,28、TaskDetail.tsx:63 和 TaskDispatchPanel.tsx:235,266,289 使用工作台时区。NotesModule.tsx:161,191 的日历与 notes HomeWidget.tsx:18,78 也消费它，引擎今日读 boot 传入的 getter。InboxModule.tsx:116,659 调能力和用 CalendarDateField 转换截止日期，提醒复用 TaskReminderEditor，未发现额外时区设置。设置页、摘要／规则详情、账本概览／报表的时区信息文本有解释用途。
- Ledger UI plugins/ledger/src/ui/index.tsx:18,90–100,211–212,316–333 硬编码四区及 Asia/Taipei，ledger.books.create 明确提交 timeZone 并保存在 book。ledger/src/engine/store.ts:148,186–192 定义今日和期初余额生效业务日。records.ts:90,116–117、accounts.ts:69,105、reports.ts:51,80、budgets.ts:83、loans.ts:97–98、recurring.ts:41,143,160、reconciliation-matches.ts:50、csv-export.ts:23、imports.ts:106,144 与 backup/index.ts:113 都依赖账本业务日。ImportWizard.tsx:205 的来源时区用来解释第三方无 offset 时间，Backups.tsx:124–159,234 的 HomiBook 来源业务时区遵循已有账本或工作台默认再供选择，engine/backup/homibook.ts:99–102,153,165,224 用来导入并确定业务日期。两者是数据解释参数。
- 平台模型对照以 Temporal 指南的日历日期、IANA 壁钟时间、绝对时刻为准。仓内已有对应 DateFields 与领域类型，可延续这些语义。不需要以编辑器参考项目的偏好体系改写工作台设置。

**可直接执行** — 一次性提醒、跟进、一次性计划使用工作台时区解释输入和显示摘要，去掉局部修改入口，保持已保存绝对时刻及 gap/fold 提示。设置加载失败应延用明确等待／重试，避免默默按浏览器时区提交。日期字段保留纯日期语义。更新 packages/ui/test/date-fields.test.tsx:214 和 tests/e2e/workflows/task-journey.spec.ts:659–668 等原选择器时将断言移到仍有意义的 settings、时间换算和 DST 行为。账本导入的来源解释需各自验收。

**需 dev-grill**

1. Cron 与任务扫描是「新建时取工作台时区后固定」，还是「每次设置变更后按新工作台时区重排所有适用规则」。选后者须确认从哪一刻生效、跨午夜/DST、既有下一次和漏跑窗口、已冻结发生项的语义，以及 rule 和 plan scope 是否一致。仅隐藏输入也必须明确编辑时显示哪一个区。
2. 新账本是否从设置默认继承并固化业务区，还是账本始终动态跟随设置。前者能保留业务日一致性并隐藏创建输入。后者会重新归集历史记录并影响余额、对账、预算和计划，应由用户明确接受。另确认异地账本是否有显式高级入口，以及导入数据的来源区保留方式。已有持久字段的业务语义决策与项目不做旧数据兼容的工程规则是两件事。
3. 配置变更时已打开的表单按打开时的区完成，还是更新表单显示并保持已经选中的 UTC 时刻。只有要动态切换同一表单时才需要这条。

### 4. 图 3 · 任务列表状态入口

**代码事实**

- CompletionCircle 定义在 packages/ui/src/components/ui.tsx:75–97，第一方唯一使用为 plugins/tasks/src/ui/TaskViews.tsx:132–139。TaskTable :186–250 每行将它置于 TaskStatusMenu 前，完成／重新打开二态，readOnly 分支另绘禁用 checkbox span。紧邻的 TaskStatusMenu :21–101 提供三态，ArrowDown/Up 打开、方向键／Home/End 管理菜单焦点，Escape/选定后回焦，pending/readOnly 禁止开启，agent 未开始时不能直接选进行中。
- TaskBoard :266–291 用同一个菜单另有拖卡，TaskCalendar :308 起只有选日和打开任务，TaskDetail.tsx:83 有同一个菜单。首页通过 plugins/tasks/src/ui/HomeWidget.tsx:18–107 的独立 button / tasks.setStatus 快捷完成，Workbench Dashboard 负责挂载小组件。InboxModule 的转换建任务用表单，未用圆圈／菜单。可复用的行为基线是本仓看板和详情。另查 tasks.css:62–75,170,527 行/grid 与只读圆样式，及共享 UI 对应旧类／导出。
- tests/e2e/workflows/tasks-layout.spec.ts:24,48,50 和 :65、tests/e2e/a11y.spec.ts:92、tests/e2e/shell.spec.ts:127 有 checkbox 查询或旧表格布局断言。tests/e2e/workflows/ux-matrix.spec.ts:251、task-journey.spec.ts:147,871,1185、shell.spec.ts:3298 已覆盖菜单。首页的 acceptance.spec.ts:68,137,162,170、web-terminal-widgets.spec.ts:382,397 查询独立 button。未发现任务或 UI 的 CompletionCircle 定向单测。任务状态写入、并发版本与只读行为仍由既有业务能力处理。

**可直接执行** — 列表删圆与 readOnly 仿圆，清理无引用的组件、导出、样式和多余布局列。列表键盘验证改为聚焦状态菜单、展开、选状态、关闭返回焦点；保留只读状态播报和 agent 限制。既有首页快速操作有独立用途。

**需 dev-grill** — 图 3 的列表范围已有明确要求。只有同时提出重做首页小组件快捷操作或其他视图的状态入口时，才另定范围。

### 5. 图 4 · Agents 打开已运行终端

**Huhu 代码事实**

- 实际侧栏组件名是 WorkbenchAgentTree，见 plugins/homecli/src/ui/HomecliModule.tsx:29,163–175,1142–1150。桌面用全局 liveAgents，点击交给 chooseAgent :856–887。已入本地布局的会话直接 focus；能从已知本地 Space 定位的先切换；已入远端布局时设 remoteFocus，TargetWorkspaceCanvas.tsx:97–106,150–156,198 起定位叶子并聚焦终端。其余路径最终 setAgentPeek。若无可匹配 Space，或者有 Space 但布局没有该 sessionId，就没有主工作区叶子可挂载；只读卡独立渲染于 HomecliModule.tsx:1612–1620。
- WorkbenchAgentTree.tsx:185–274 的 AgentPeek 向代理读取快照，渲染 pre 与标为已读、固定、条件允许时保留到分栏。workbench-agents.ts:277–314 的 checked 先核对 live 和进程代次，再用 terminal.read 取屏幕文本并重验。固定／已读是注意力标签，和打开／控制是不同操作。另有 HomecliModule.tsx:506,1353–1400 的未入布局 session preview，能够渲染交互终端。图 4 描述的操作文案对应 AgentPeek。
- packages/ui/src/components/TerminalView.tsx:65,293 起是 xterm 通过带凭据的 /ws/terminal/:id 连接；apps/engine/src/boot.ts:735 分发，plugins/homecli/src/engine/index.ts:1072 注册桥。terminal-bridge.ts:132–170,224–245 只接收本 Vault 会话 ID 或机器终端记录 ID，后者经 HcMachines.terminal 验证，再把本地 tN 或 machine/tN 地址交给现有 attachTerminal。HcMachines.terminal 在 hc-machines.ts:432–457 核对宿主 Core、机器、地址和进程代次。raw t23z 或 ubuntu26/t23z 不是 WS 查找键。Remote attach 通道已存在。
- 现有保留链路在 HomecliModule.tsx:890–921 与 workbench-agents.ts:289–304，只允许匹配机器的可写布局。hc-machines.ts:267–296 的 observeTerminal 注册按 Vault／Core／机器／进程身份派生的 hc-terminal ID，并标 observed:true。allowsInput 明确拒绝这类记录。即使将外部窗口保留为布局叶子，仍只观察。自建机器终端的控制已有条件与单输入控制者租约，见 terminal-bridge.ts:133–167,271–273。缺口是「对当前外部 live session 建立允许控制的授权绑定」及「无匹配布局的交互承载」，不是重写 WebSocket/xterm 或远端路由。直接去掉 observed 校验将改变外部终端的控制权限。

**Herdr App 对照**

- 默认 Agents mod 的主行与简版行调用 pane.focus，已入布局的子项也走 pane.focus，未入布局的子项走 terminal.peek。agents() 描述的是按布局顺序的 agent，终端清单更宽，默认侧栏不是任意全局 terminal.list 的平铺。pane.focus 用 Model::focus_pane 找所属 Space/Tab 并切换，地址可带机器前缀。 [Agents 行、子项](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/defaults/mods/agents/main.js#L169) [主行](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/defaults/mods/agents/main.js#L305) [pane.focus](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/src/window.rs#L3485) [Model::focus_pane](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/src/model.rs#L509)
- terminal.peek 检查 live 后开 80% 宽高的终端对话框，主体是 realtime terminal block。Window 同步可见终端会 attach，TerminalView 通过 Core::attach 获取 framed channel，Core::input 送键。显式「go to／keep」才写入布局，选择同机当前 Space、同机最近祖先或同机首个；没有同机 Space 时无 keep 按钮。另有独立的 terminal.show 可以临时让外部终端替换当前 pane 内容，以及 agent.focus 在 Agent block 显示所选会话。默认主行并未调用这两条。 [Peek](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/src/window.rs#L4277) [keepSpace](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/defaults/mods/peek/main.js#L32) [终端渲染和 attach](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/src/window.rs#L1719) [Core attach/input](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/src/hc.rs#L527) [terminal.show](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/src/window.rs#L3616) [agent.focus](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/src/window.rs#L3691)
- Core 服务先解析 route，远端 terminal.attach 走 framed relay，普通远端 RPC 则 forward_to。由可信进程按原地址 attach，Herdr App 没有 Huhu 的 Vault 归属层。 [Core server 路由](https://github.com/herdrdev/herdr-core/blob/779b86394f304f4b433b4db6ac9218005754857a/crates/herdr-core/src/server.rs#L523)

**可直接执行** — 对有已知放置位置的 live session 复用现有导航索引，统一处理异步切换后 focus，按 Core／机器／进程代次复查结果。保留状态、断线重连和 view detach 语义，让连接失败在选中终端的主区有明确反馈。tests/e2e/agents/homecli-machines.spec.ts:352 明确断言旧只读 Peek，回归应覆盖本地与合格远端主区输入回显，以及 stale/observe 权限行为。plugins/homecli/test/hc-machines.test.ts:92,147,270 与 terminal-bridge.test.ts 已有桥接测试支点。

**需 dev-grill**

1. 无所属 Space 或会话未放置时，在主区打开临时终端、写入同机现有 Space 的新标签，还是经一次确认新建 Space。建议临时打开与显式保留分开，确认临时视图的跨 Space／刷新行为和关闭后的归宿。
2. 外部非本 Vault 会话允许自动控制、显式接管，还是按信任范围只观察。确认 Core、机器与 Vault 边界、输入租约和关闭／终止权限。若必须默认可输入，用既有带进程校验的桥接注册独立授权，区分观察和控制。
3. 已结束、未知代次或断线项应显示何种状态。若移除 Peek，固定／标为已读是否搬到行菜单，待确认是否仍需这些动作。

### 6. 图 5 · 远端机器 Spaces 与 Live Agents

**代码事实**

- Huhu 本地和远端空间都由 Vault 的 SpaceStore 管理。plugins/homecli/src/engine/index.ts:110 从 Vault stateDir/homecli/spaces 初始化。plugins/homecli/src/engine/spaces.ts:70–90,165–218 将可携带记录和 .huhu/runtime/<machineId>/homecli/space-bindings 分开，远端记录经绑定后投影为 machineId/root。plugins/homecli/src/engine/target-workspaces.ts:25–27,55–58,78–90,118 起对已保存 Space 使用 h-哈希文档，种子含 Vault、machine、Core、Space、root。远端 Core 文档存的是这个 Huhu Space 的布局，列表从已存的 SpaceStore 生成。target-workspace-capabilities.ts:28,169 暴露 homecli.workspaces.list。HomecliModule.tsx:163–177 合并本地和目标数据，WorkbenchSpaces.tsx:197,220–250 按 machineId 分组，组里没 Space 时仅显示新建。
- workbench-agents.ts:221–274 单独走 machine.list 和 terminal.list，过滤已运行且可证明代次的已知 agent，由 machine 名映射机器身份。匹配空间时只从已存的 bound Space 中取同机 cwd 最长祖先，或识别同 Vault 已管理会话和已保存 observer。无记录仍能列 ubuntu26/t23z，spaceId 为 null。cwd 只用于归属匹配，这条路径没有生成或同步 Space。
- Herdr App 用每台 Core 自己的通用版本化文档 herdr-app。window.rs:782 起发现机器，:2228–2245 捕获各机器布局，:2305–2372 应用文档与机器状态。mirror_sync.rs:75–104 对本机和 on 指定远端 doc.get/doc.set，mirror.rs:10–34,67–73,96–145 解析并合并各机器的 space/tab/pane，远端 ID 入内存时 qualify，写回移除机器前缀。Core 的 doc.rs:4–39 将通用文档存 state/docs.json，runtime.rs:176 载入，paths.rs:23 定义状态目录。文档是 Herdr App 布局真源，Core 仅托管数据及 RPC。 [Herdr App 同步](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/src/mirror_sync.rs#L75) [文档结构和合并](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/src/mirror.rs#L10) [Core 文档](https://github.com/herdrdev/herdr-core/blob/779b86394f304f4b433b4db6ac9218005754857a/crates/herdr-core/src/api/doc.rs#L4)
- Herdr App reconciliation 另有补齐分支。window.rs:2584–2641 从 live 中找带 herdr.space/herdr.tab 标签的孤项，要求机器文档可用，核对 terminal.get，必要时 terminal.keep；:2646 起把 terminal 放到标签指定布局，必要时创建对应 Space 或 Tab 并写回。cwd 在 Model::space_name :269 起可作未命名 Space 的显示名来源。文档与标签才提供空间身份。裸 t23z 在 Core 存活只说明运行中。 [Reconcile/adopt](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/src/window.rs#L2584) [Space 命名](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/src/model.rs#L269)

**可直接执行** — 空组旁可清楚表示「可连接的机器有运行会话，当前 Vault 尚无已绑定 Space」。调查现场时应分开核对远端 machine 状态、doc.get(name=herdr-app,on=ubuntu26)、terminal 标签、Vault 记录及 cwd 匹配。图 5 给出的信息不足以证明这台机器有 Herdr App 布局文档。

**需 dev-grill**

1. 若「已有 Space」指 Herdr App 布局，可选只读展示并打开、显式导入／绑定到本 Vault，或与 Herdr App 共享同一写入文档。第三种涉及 schema、版本冲突、Space 归属、关闭行为与其他客户端同步，应比前两种更严格地界定。
2. 无文档且只有运行项时，是否提供从 cwd 生成的建议，并由用户确认绑定，或保持会话可单独打开。若自动生成，要明确 canonical root、同机多目录、父子 cwd、重名以及持久化生命周期。仅让图 4 的终端打开不依赖图 5 导入布局。

### 7. 图 6 · SSH 文件抽屉及同类界面

**代码事实**

- plugins/ssh/src/ui/ConnectionWorkspace.tsx:372 打开 compact AttachedFiles，FileWorkspace.tsx:100–110 注入独立文件页签动作。FilesPanel.tsx:581–643 已有面包屑、重复整段路径和紧凑行（上级、上传、新文件夹、刷新、独立视图、隐藏开关），再把共同 fileTools 包进「更多文件工具」。workbench.css:785–819 只为外壳、面包屑和第一行按钮缩小间距；内部 ssh.css:279–284 用通用可换行 flex，标准按钮保留，展开后嵌套工具与重复路径都吃抽屉高度。
- FilesPanel.tsx:223–240,373–433 包含主目录、目录历史前后、上级、刷新、新建文件／符号链接、收藏及按设置显示输入路径。compact 直接显示面包屑，但编辑地址仍在折叠内。:435–502 有可选目录树、双方目录跟随和状态、SFTP/桌面 sudo 文件后端、收藏目录按钮、递归文件名搜索与取消、同级筛选。收藏当前为该组件内 useState，见 :84,402,454。:644 有无 SFTP 时的 SCP 下载面板。ArchiveTools.tsx:10–21,53–70,95–154 再嵌一层 details，按对象提供压缩目录、列出归档、解压到新目录、任务/错误提示和确认。远端文件管理沿用当前连接、宿主能力、队列和权限，不能把桌面限定能力强推给网页共享。
- FilesPanel.tsx:288–370 文件行已有打开、属性、编辑、下载、跨 SSH 复制、重命名、删除。:578,623–632,702 起已有拖放批处理、选择时出现的批量栏、覆盖／删除确认与输出。:514–575,855–888 保留上传、新文件夹和删除表单，建议直接复用。独立文件工作区 FileWorkspace.tsx:234–265 挂完整 FilesPanel，归档工具还供本机侧使用，应检查受影响路径。
- 本仓 #20 已确认原型 .agents/dev/archive/changes/implemented/feature_2026-11-30-issue-20-ssh-workbench/prototype/files.js:44–65 将面包屑、上传、建目录、刷新、独立页签、隐藏开关、按需批量栏、独立滚动清单和传输入口排成紧凑视图。图 6 调整应先复用这套层次和现有共用按钮、弹层及行操作。
- Termix 将路径的 Breadcrumb 和可编辑模式放在同一 AddressBar，工具栏支持 compact，上传保留快速按钮，排序和显示密度等用 DropdownMenu。 [Termix 路径](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/frontend/FileManagerToolbar.tsx#L86) [Termix 工具栏](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/frontend/FileManagerToolbar.tsx#L475)
- Netcatty 按宽度把工具动态拆成 inline/overflow，给收藏弹层恢复焦点，刷新锁为高频动作，路径过长折叠中间段。Electerm 把上级、主目录、隐藏开关、历史放在地址栏附近，书签和文件行菜单各自管理。 [Netcatty 工具栏](https://github.com/binaricat/Netcatty/blob/9d579c10ff1895dc6065f95be3b11a5555b59ab7/components/sftp/SftpPaneToolbar.tsx#L764) [面包屑](https://github.com/binaricat/Netcatty/blob/9d579c10ff1895dc6065f95be3b11a5555b59ab7/components/sftp/SftpBreadcrumb.tsx#L43) [Electerm 地址栏](https://github.com/electerm/electerm/blob/43ba6c79b4517da9e492527fa2406f4c8a49f1b3/src/client/components/sftp/address-bar.jsx#L26) [书签](https://github.com/electerm/electerm/blob/43ba6c79b4517da9e492527fa2406f4c8a49f1b3/src/client/components/sftp/address-bookmark.jsx#L59) [右键菜单](https://github.com/electerm/electerm/blob/43ba6c79b4517da9e492527fa2406f4c8a49f1b3/src/client/components/sftp/list-table-ui.jsx#L390)

**可直接执行** — 抽屉首行用后退／前进／上级、可编辑面包屑和刷新，按宽度调整可见动作。上传和建目录保留快速入口；独立文件页签和隐藏开关按 #20 原型布局裁剪；省略重复显示整段路径，长路径折叠或可横向定位。⋯ 录入主目录、新建文件／软链、显示与跟随设置，收藏入口显示可选列表，搜索入口展开紧凑输入并保留递归取消。后端／权限和 ZIP 的表单或回执留在小弹层，由菜单打开。行操作和批量操作各留在相应对象附近。检查窄抽屉、键盘焦点归还、文件清单滚动、断线、无 SFTP、Web/桌面及独立页签。tests/e2e/ssh/file-properties.spec.ts:120,240 与 tests/e2e/workflows/ssh-workspaces.spec.ts:1743,1823 直接点击旧折叠文案，验收要改用正式菜单路径。

**全仓同类披露审计**

| 优先级 | 已核对位置与现状 |
| --- | --- |
| 高，抽屉直接范围 | FilesPanel.tsx:449 文件后端、:637 更多工具；ArchiveTools.tsx:14 内层 ZIP。 |
| 高，相邻按钮墙 | plugins/ssh/src/ui/MonitorSidebar.tsx:89,112 的详情和样本是数据披露，:211–254 是密集设置／控制行；TransferCenter.tsx:67 是多选状态筛选，:178–212 每行按状态给动作；ForwardingPanel.tsx:320–345 有启动／停止、自动端口、计划、指纹、编辑删除，没用 details；WorkspaceRunView.tsx:316–360 用 details 放本机布局多个表单控件。 |
| 中，其他密集配置 | plugins/ssh/src/ui/SshSharedTools.tsx:107,127,143 用三个裸折叠放能力、客户端配置、网关活动；plugins/homecli/src/ui/HcMachinesDialog.tsx:367,451 用折叠放添加机器表单与近期终端，WorkbenchSpaces.tsx:250 折叠已隐藏列表；plugins/ledger/src/ui/Records.tsx:244 用 hu-form-advanced 放高级筛选；VersioningModule.tsx:391 手动暂存与提交；MailAccountDialog.tsx:295、MailSyncSettings.tsx:55、MailAiSettings.tsx:75、MailCacheSettings.tsx:41、MailSubsetSettings.tsx:116、MailComposer.tsx:467 是邮件高级设置／表单。 |
| 低，有披露用途 | SSH ConnectionWorkspace.tsx:94 连接日志、FileDirectoryTree.tsx:20 目录节点、TerminalActions.tsx:64 已有定制动作披露；Ledger Reports.tsx:191、ReportCharts.tsx:38,90,148,205,241,279 为图表表格/解释，Recurring.tsx:230 期次；InboxModule.tsx:60 注意事项；automations RuleDraftDialog.tsx:100、OccurrenceDetail.tsx:51,228 现有配置／运行详情；Workbench AboutPage.tsx:91 与 SshHostGrants.tsx:201 法律/权限明细；MailReader.tsx:31 和 mail-html.tsx:85 引文折叠；共享 Dialog.tsx:123 高级字段与 ScheduleSummary.tsx:22 修改时区。Notes 第一方 JSX 未发现裸 details。 |

**需 dev-grill** — 确认本次是仅抽屉、共用 FilesPanel 及归档，还是同批覆盖监控、传输中心、隧道等高优先相邻组。若希望改变收藏持久化、路径模式偏好或跨机器收藏归属，也需明确。现有功能在紧凑布局中的按键映射可先通过原型验证，无需逐按钮访谈。

### 附录 · 第一方 Select 与裸 select 定位

按当前提交生产 TSX 的组件打开标签逐行检索。路径后为行号。select 含组件的实现节点，Select 为调用点。测试、示例与 vendor 不计入第一方生产数。

共 82 个文件，90 个 Select 调用，105 个原生标签（其中 1 个为 Select 封装实现）。

- packages/ui/src/components/DateFields.tsx — select 144
- packages/ui/src/components/ui.tsx — select 6
- packages/workbench/src/gateway/McpSourceDialogs.tsx — select 100、140、250
- packages/workbench/src/gateway/McpSourcesPanel.tsx — select 342
- packages/workbench/src/gateway/SshHostGrants.tsx — Select 252
- packages/workbench/src/gateway/WebSharePanel.tsx — select 184
- packages/workbench/src/home/DashboardCatalog.tsx — Select 33
- packages/workbench/src/home/HomeModule.tsx — select 193
- packages/workbench/src/settings/SettingsModule.tsx — select 80、101、114
- packages/workbench/src/settings/StoragePage.tsx — select 438
- plugins/automations/src/ui/CronScheduleFields.tsx — Select 53
- plugins/automations/src/ui/ObservationEditor.tsx — select 133、142、160、167、176、191
- plugins/automations/src/ui/OccurrenceHistory.tsx — Select 48、59
- plugins/automations/src/ui/PlanDirectory.tsx — Select 318、326、334、342
- plugins/automations/src/ui/PlanScheduleControls.tsx — select 222、246、256
- plugins/automations/src/ui/RuleEditor.tsx — Select 231、261、268、288、299、316、350、361、427、448
- plugins/automations/src/ui/TaskReminderEditor.tsx — Select 77
- plugins/homecli/src/ui/AgentEnvironmentSettings.tsx — select 196
- plugins/homecli/src/ui/HcMachinesDialog.tsx — select 374
- plugins/homecli/src/ui/HomecliSettingsPage.tsx — select 102、235、248
- plugins/homecli/src/ui/LaunchMenu.tsx — select 258
- plugins/homecli/src/ui/ProtectedLaunchDialog.tsx — select 57
- plugins/homecli/src/ui/TerminalPreferences.tsx — select 72、89
- plugins/homecli/src/ui/history/HistoryPanel.tsx — select 235
- plugins/inbox/src/ui/InboxModule.tsx — Select 187、585、664
- plugins/ledger/src/ui/Accounts.tsx — Select 214、261、268、278
- plugins/ledger/src/ui/Backups.tsx — Select 259、284
- plugins/ledger/src/ui/Budgets.tsx — Select 137、147、475、481、498
- plugins/ledger/src/ui/FinancialNotes.tsx — Select 204、331
- plugins/ledger/src/ui/ImportWizard.tsx — Select 191、246、256、266、279、289
- plugins/ledger/src/ui/Loans.tsx — Select 91
- plugins/ledger/src/ui/ReconciliationDialog.tsx — Select 178、198、212、226、250
- plugins/ledger/src/ui/RecordEditor.tsx — Select 98、107、124、150
- plugins/ledger/src/ui/Records.tsx — Select 248、254、262、268、459、468
- plugins/ledger/src/ui/Recurring.tsx — Select 309、315、328
- plugins/ledger/src/ui/Reports.tsx — Select 31
- plugins/ledger/src/ui/index.tsx — Select 116、317、324
- plugins/mail/src/ui/MailAccountDialog.tsx — select 54、238、262
- plugins/mail/src/ui/MailAiAssistant.tsx — select 152
- plugins/mail/src/ui/MailAiSettings.tsx — select 120
- plugins/mail/src/ui/MailComposer.tsx — select 472
- plugins/mail/src/ui/MailModule.tsx — select 1061
- plugins/notes/src/ui/KnowledgeLifecycle.tsx — Select 162
- plugins/notes/src/ui/KnowledgeMemory.tsx — Select 102、394、404、419、431、454
- plugins/notes/src/ui/KnowledgeSearch.tsx — Select 157
- plugins/notes/src/ui/KnowledgeSources.tsx — Select 410
- plugins/notes/src/ui/KnowledgeVaultPurposes.tsx — Select 158
- plugins/notes/src/ui/KnowledgeWiki.tsx — Select 510、662
- plugins/notes/src/ui/NoteDialogs.tsx — select 94、103、140
- plugins/notes/src/ui/NoteDocument.tsx — select 299
- plugins/notes/src/ui/archives/ArchivesViews.tsx — select 572
- plugins/notes/src/ui/archives/TypeEditorDialog.tsx — select 72、84
- plugins/notes/src/ui/viewers/EncodingConversion.tsx — select 66
- plugins/safe/src/ui/EntryEditor.tsx — select 389
- plugins/safe/src/ui/SafeSettingsPage.tsx — select 63
- plugins/safe/src/ui/SafeTags.tsx — select 36
- plugins/ssh/src/ui/ArchiveTools.tsx — select 98
- plugins/ssh/src/ui/AuthenticationDialog.tsx — select 81
- plugins/ssh/src/ui/Authorizations.tsx — select 182
- plugins/ssh/src/ui/ConfigSyncPanel.tsx — select 80
- plugins/ssh/src/ui/ForwardingPanel.tsx — select 124、133、183
- plugins/ssh/src/ui/HomeWidget.tsx — select 52
- plugins/ssh/src/ui/HostAuthoritiesPanel.tsx — select 128
- plugins/ssh/src/ui/HostDirectory.tsx — Select 208、213、452
- plugins/ssh/src/ui/HostEditorDialog.tsx — select 372、395、557、651、667
- plugins/ssh/src/ui/HostImportDialog.tsx — select 268、301
- plugins/ssh/src/ui/MonitorDashboard.tsx — select 78、88、105
- plugins/ssh/src/ui/MonitorSidebar.tsx — select 211、218
- plugins/ssh/src/ui/OutboundProxyPanel.tsx — select 107、207、224
- plugins/ssh/src/ui/ProxySharePanel.tsx — select 64
- plugins/ssh/src/ui/QuickConnectionDialog.tsx — select 79
- plugins/ssh/src/ui/RemoteCopyDialog.tsx — select 52
- plugins/ssh/src/ui/RoutePanel.tsx — select 217、292、321
- plugins/ssh/src/ui/SshSettingsPage.tsx — select 132、141、163、172、203、213、222、238、273、294、317、327、375
- plugins/ssh/src/ui/SshStartupSettings.tsx — select 37
- plugins/ssh/src/ui/TerminalHighlightSettings.tsx — select 31
- plugins/ssh/src/ui/TerminalRecordings.tsx — select 235
- plugins/ssh/src/ui/WorkspaceLibrary.tsx — select 46、483、550，Select 463
- plugins/ssh/src/ui/WorkspaceRunView.tsx — select 251、298、321、329、336、353
- plugins/tasks/src/ui/HomeWidget.tsx — select 113
- plugins/tasks/src/ui/TaskEditor.tsx — Select 60、299、356、395、417、454
- plugins/tasks/src/ui/TasksModule.tsx — Select 202、208、214

### Modern Web Guidance

用 search／retrieve 核对了 branded-select-styling、dialog、toolbar、menu、HTML、CSS、accessibility、日期与时区、forms、JS。本轮据此复核原生语义、关闭态与 picker 的区别、归还焦点和时区表示，没有进行界面改动。

## 阻碍与接续

无调查阻碍。Windows 实机像素、点击热区、Chromium 152 的具体计算样式及现场 ubuntu26 的元数据均未验证。可用上面的代码事实起草 Change，用待决项开展 dev-grill，确认后以 #20 原型与现有组件为基线绘制本次原型。

## Lead 验收

- 结论：通过（2026-12-01）。7 个问题簇的 Huhu 代码定位、上游 `temp/sources` 固定提交对照（`open-knowledge`、`herdr-app`、`herdr-core`、`termix-file-manager`、`netcatty`、`electerm`）、Chromium `base-select` 机制分析、全仓 82 文件 `Select`/`<select>` 逐行索引及裸 `<details>` 优先级清单均完整可核验。
- Lead 现场补充核实：本机 `ubuntu26` 的 `~/.local/state/herdr-core/default/docs.json` 确实存在 `herdr-app` 文档（`version: 92`），证实用户环境中使用 `herdr-app` 共享文档；同时 `hc get t23z --json` 证实 `t23z` 为运行中无标签会话（`labels: {}`、`cwd: /home/wta/projects/huhu`）。
- 后续动作：将本报告沉淀为新 Change `.agents/dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/` 的 `audit.md`、`brief.md`、`decisions.md`，先按 `dev-grill` 与用户对齐未决产品取舍，再补齐 `spec.md`、可交互 `prototype/`、`plan.md`、`tasks/` 与 `evidences/`。本终端回收。

