# v0.0.1 实机反馈修复规格

用户在 Windows 工作台上标出了 9 张图。修复后，窗控和下拉框可辨、可操作，工作台各模块使用同一个时区，任务列表只有一个状态入口。点击运行中的 hc 终端能在所属 Space 继续输入，SSH 文件抽屉的首屏用于浏览文件。基线为 `v0.0.1` / `a0ffef81b9f6901e734d7bb8070e0fa46cefee20`。图号采用用户的 1–9 编号。[反馈原文](source/feedback-2026-12-01.md) · [简报](brief.md) · [代码审计](audit.md) · [两轮最终答复](decisions.md)

<a id="common"></a>

## 1. 公共验收条件与工程约束

- **交付范围（D01、D08）。** 本 Change 独立承接 R1–R7。按项目未发布阶段规则，同一修改直接替换旧实现、样式、组件、接口、RPC、描述符和相应断言，所有调用方一次切换。禁止旧格式读取、迁移、双写、别名与过渡开关。保护用户项目文件和外部程序数据。已有 Change 只作只读参照。[项目指令](../../../../../../../AGENTS.md)
- **确认基线。** P00 由 Lead 离线逐页走查，登记内容指纹、覆盖场景与用户对该版本的答复。P01–P05 以确认版本起工，按相同页面状态、视口、主题和缩放对照生产入口。原型模拟的窗控、终端回显、时钟和文件操作，分别需要平台几何、真实终端流、Engine 回执和实际文件结果佐证。[确认票](tasks/P00-prototype-confirmation.md) · [原型入口](prototype/index.html) · [确认记录位置](prototype-review.md)
- **宿主与可达性。** 桌面针对 Electron 44.9.1 / Chromium 152，独立 Web 以 Baseline Widely available 为目标。前端先执行 `zh-modern-web-guidance` 的 search / retrieve。按能力检测原生 select、popover 与锚点定位，Web 保有原生选择器和可定位、可关闭的菜单。桌面能力通过既有 `window.huhuHost` / 宿主接口调用。键盘可到达有效操作，焦点可见，关闭浮层返回触发者。[前端指南](../../../../../../skills/zh-modern-web-guidance/SKILL.md)
- **验收分工。** 实施者仅逐文件运行受影响的定向单测，编写 Playwright spec 并提交路径与用例名。Linux Electron、独立 Web、E2E、截图与全量终验由 Lead 占用同一验证名额串行执行。Vitest 至多 3 worker，Playwright 固定 1 worker。每票填同名报告，原件放 `temp/dev/2026-12-01-v001-ux-repair/`。[实施计划](plan.md) · [本机资源门槛](../../../../context/environment.md)
- **用户实机自测。** Windows 实机负责 DWM、原生窗控命中及 100% / 125% / 150% 缩放，macOS 实机负责交通灯、全屏与键盘回归。真实 SSH 主机与密钥、真实远端 hc 机器分别留待用户。P06 将每项环境、动作、预期与未测状态单列。Linux 受控 SSH/HC 端点和原型均不能签收这些实机项。[Linux 候选验收票](tasks/P06-linux-candidate-acceptance.md)

<a id="r1"></a>

## 2. R1 桌面标题栏与模态遮罩（图 1，D02）

1. Windows/Linux 在建窗与后续重绘时统一设置 `titleBarOverlay.color = "#00000000"`。WebContents 顶栏绘制正常底色，原生 `<dialog>` 通过 `showModal()` 和 `::backdrop` 暗化整个页面。打开「新建任务」或「新建账本」后，按钮区与相邻顶栏底色连续。原生最小化、最大化、关闭符号可辨，`symbolColor` 随主题、窗口焦点和模态暗化选择有对比度的颜色。保留系统悬停反馈与原生点击操作。[Main 窗控](../../../../../../../apps/desktop/src/main/window-chrome.ts) · [Dialog](../../../../../../../packages/ui/src/components/Dialog.tsx) · [Electron 标题栏](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar)
2. 按窗口读取 `env(titlebar-area-x)`、`env(titlebar-area-y)`、`env(titlebar-area-width)`、`env(titlebar-area-height)` 描述的可用内容盒。在不提供 WCO 几何的窗口使用已有平台留白。分别量顶栏搜索等控件、右上原生热区与**下排**标签列表、侧栏及专注按钮。矩形交叠面积为 0，实际点击仅命中本行目标。模态打开时背景页面惰性，关闭后焦点回到入口。亮/暗、聚焦/失焦、普通/最大化/全屏及窄窗均核对。macOS 采用原生交通灯，Web 使用浏览器页面标题栏。[WindowTitleBar](../../../../../../../packages/workbench/src/shell/WindowTitleBar.tsx) · [标签栏位置](../../../../../../../packages/workbench/src/shell/AppShell.tsx#L225)
3. **二号方案的启用条件。** 仅当 Windows 实机证实透明方案出现 DWM 合成断层、不可辨符号或异常悬停，留存主题、缩放与原生画面，由 Main 对该平台采用模态调色。可信主框架通过窄 IPC 报告本窗口模态生命周期，Main 按窗口维护引用计数，仅接受白名单内来源、状态及主题色，用 `win.setTitleBarOverlay` 更新与顶栏遮罩一致的底色、符号色。关闭一个嵌套模态不提前复原。重复关闭、取消、卸载、导航、渲染异常与窗口销毁均可收敛，主题或焦点改变用当时的深度重算。计数归零恢复当时主题，多个窗口相互独立。拒绝任意颜色、其他窗口及子框架请求。它是平台实测失败时的替代实现，无用户开关。[IPC 边界](../../../../../../../apps/desktop/src/window-chrome-ipc.ts) · [上游安全盒](https://github.com/inkeep/open-knowledge/blob/097499f376a521a4c991fefae153a5086817c51b/packages/app/src/globals.css#L3812) · [原型窗控状态](prototype/index.html#chrome)

<a id="r2"></a>

## 3. R2 全仓选择框垂直居中（图 2、8、9，D03）

- **覆盖口径。** 基线合计 82 个第一方生产 TSX 文件、90 处 `<Select>` 调用、104 处裸 `<select>`。另有 `ui.tsx:6` 的封装节点，计入文件数，排除在 104 处调用之外。逐项登记为「共享样式覆盖」「专用样式已验」或「由本 Change 删除」（如 R3 业务时区）。复核合入时新增、移动的调用点。原生表单值、标签、选项及键盘选择行为保留。[82 文件逐行索引](../../../../../tools/herdr-core/2026-12-01-v001-ux-fixes-change/t24r/report01.md#附录--第一方-select-与裸-select-定位)
- **共享样式。** 在 `core.css` 隔离原生箭头的 `padding-right: 25px`，仅原生回退使用。在 `view-etc.css` 的 `@supports (appearance: base-select)` 下，同时为关闭控件和 `::picker(select)` 启用 `appearance: base-select`。关闭态显式设 `display: inline-flex; align-items: center; gap: 8px; padding-block: 0; padding-inline: 10px;`。箭头采用 `::picker-icon { display: inline-flex; align-items: center; margin-inline-start: auto; flex: none; }`。封装和常规裸选择器同样覆盖。窄宽优先截断长值，保留可辨箭头、完整选项与弹出列表的键盘语义。[core.css](../../../../../../../packages/ui/src/styles/components/core.css#L64) · [view-etc.css](../../../../../../../packages/ui/src/styles/components/view-etc.css#L397)
- **九处局部覆盖。** 核对 `ledger.css` 的固定高度、`inbox.css` 的紧凑内边距、`versioning.css` 的 33px 高度，以及 `tasks.css`、`automations.css`、`notes.css`、`homecli.css`、`safe.css`、工作台 `shell.css` 的宽度、字体与布局覆盖。另在 `DateFields.tsx:144` 单独展开日历月/年选择器，选择跨年的月份、以键盘选日并返回，核对 28px 专用导航与两侧翻月按钮。[局部规则与定位](audit.md) · [CalendarNavigation](../../../../../../../packages/ui/src/components/DateFields.tsx#L144)
- **量化判据。** 用「任务执行方式」「选择账本」「默认币种」及裸选择器、日历各取实样。以控件边框盒垂直中点为基准，关闭态文字行盒中点、可见箭头盒中点各自偏差 **≤ 1px**（CSS 像素）。记录主题、宿主、DPR、缩放、盒坐标与截图。UA 内部盒不可从 DOM 读取时用同倍率真机控件截图及行盒/箭头边界量取并换算 CSS px。覆盖标准、紧凑、窄宽、长短中英文、禁用、焦点，以及展开选择后关闭。展开态另核对弹层不裁切、当前值可识别，回退路径实测系统下拉及表单提交。[居中对照](prototype/index.html#chrome) · [日期输入入口](prototype/index.html#tasks)

<a id="r3"></a>

## 4. R3 单一工作台时区（图 3、9，D04、D09 / Q01）

**唯一来源。** 每个 Vault 的「设置 → 日期与时间」读写 `settings.dateTime.zone`（IANA）。成功保存或在设置页恢复系统时区后，由 Engine 的动态 `settingsZone` getter 同时供 Ledger 与 Automations 调度器使用，沿用任务、首页等现有消费者。一次业务计算使用同一份有效时区，包括 Engine 直调、工作台打开的页面及其他连接到同一 Vault 的 Web 页面。只读摘要可显示生效时区。删除可覆盖设置的字段、表单默认值、持久配置和写入参数，如 `trigger.zone`、`book.timeZone` 的独立配置语义。确有展示用途时由全局值派生。同步调整 DTO、RPC 校验、夹具与实际调用方。[SettingsModule](../../../../../../../packages/workbench/src/settings/SettingsModule.tsx) · [设置能力](../../../../../../../packages/kernel/src/capabilities/system.ts#L619) · [Engine 装配](../../../../../../../apps/engine/src/boot.ts#L355)

| 时间含义 | 操作与应见结果 |
| --- | --- |
| 一次性绝对时刻 | 提醒、跟进、一次性计划按当前全局时区解释输入，存 UTC instant。切区后，同一已存时刻和已打开表单内已确定的 instant 只换显示。日期分段和摘要同时刷新。尚不完整/有歧义的草稿保留可编辑，按当前区完成校验后才可提交。 |
| 壁钟日程 | 每日 09:00 等 Cron 保持其壁钟表达式，按新时区求未来 UTC 时刻。任务扫描的「今天」及日期窗口与规则预览、实际触发使用同一时区。按经过时长运行的 interval 保持既有节拍。 |
| 纯日期 | 截止日、用户指定的账期等日期字段保留年月日。按自然日筛选 instant 用当地当天开始至次日开始的左闭右开区间，覆盖跨午夜与 DST 长短日。 |

**表单。** 从 `ScheduleSummary`、`ScheduledInstantField` 移除 `onTimeZoneChange`、`<details className="hu-schedule-zone">` 下的「修改时区」与对应样式。清除 Tasks 提醒/跟进、Inbox 复用的提醒、Automations 规则新建/编辑及计划改期的局部时区输入和草稿回写。`TaskReminderPlans.tsx:49` 的 `toLocaleString()` 显式传入全局 `timeZone`。打开表单时等待设置。读取或刷新失败则显示错误与「重试」、保留草稿并阻止依赖时区的提交。禁止用浏览器本地时区代填。纽约 2026-03-08 02:30（gap）就地报错。2026-11-01 01:30（fold）必须选择较早/较晚，两次分别得到 05:30Z / 06:30Z。[ScheduleSummary](../../../../../../../packages/ui/src/components/ScheduleSummary.tsx) · [任务提醒列表](../../../../../../../plugins/tasks/src/ui/TaskReminderPlans.tsx#L49) · [日期与时区原型](prototype/index.html#timezone)

**调度切换边界。** 以设置成功生效的绝对时刻 T 为界，立即撤销旧时区的未来触发器，按新区重建已启用 Cron、任务扫描及来源计划的未来时间。预览与重建的第一个新触发均在 T 之后。禁用/暂停的规则保持原状态。T 时已经受理的发生项继续完成，其 ID、`scheduledFor` 与执行历史保留。过期旧回调不能再次派发。新区在 T 及以前的壁钟时间不追溯补跑。切换后沿用现有漏跑策略，已有激活记录的规则只补晚于 T、最近激活及最近规则编辑边界且仍在宽限内的最近一次，首次从未激活的规则不因切区补跑。重启、重试及重设同区不能重复产生同一发生项。以每日 00:15 的规则为例，从 UTC 在 `2026-12-01T16:30Z` 切到台北（当地 12 月 2 日 00:30），12 月 2 日的 00:15 已过，新首个触发为 12 月 3 日 00:15，即 `2026-12-02T16:15Z`。验证旧 UTC 计时器到期时没有多跑一次。[调度器](../../../../../../../plugins/automations/src/engine/scheduler.ts) · [现有宽限算法](../../../../../../../plugins/automations/src/shared/cron.ts) · [发生项与规则预览](../../../../../../../plugins/automations/src/engine/service.ts)

**账本与缓存。** 删除新建账本弹窗和账本设置中的「业务时区」输入、硬编码四时区列表及账本级写入。全体既有账本与新账本都按动态全局时区对历史 instant 重算归属。刷新总览、流水、账户余额（截至当地日末）、对账、预算、报表/日历及固定收支的查询与下钻。贷款期次、CSV 导出和来源计划用同一边界。使当前 Vault 所有受影响缓存失效，已打开页面立即重取，重新访问未打开的账本也取得新结果。迟到的旧查询不能盖回去。保全流水 ID、UTC 时间、金额、币种、附件及既有执行/入账事实。在两本账中各录入一笔 `2026-11-30T16:30:00Z` 的流水。UTC 将其列入 11 月 30 日，切台北后列入 12 月 1 日。比较两个月筛选、按日余额与报表下钻，切回可复原。[账本入口](../../../../../../../plugins/ledger/src/ui/index.tsx) · [流水分类与筛选](../../../../../../../plugins/ledger/src/engine/records.ts)

**仅两处导入例外。** 第三方账单向导及 HomiBook 备份导入保留「导入数据来源时区」，默认预填当前全局时区。用户显式选择的来源区仅解释本次外部无偏移量原始值。带偏移量的输入尊重原 instant。预览与确认使用相同解释参数，入库后仍按全局时区归集。切换来源区不写工作台设置或账本配置，原生 Huhu 备份恢复不出现这项外部解释输入。[ImportWizard](../../../../../../../plugins/ledger/src/ui/ImportWizard.tsx#L205) · [HomiBook 导入](../../../../../../../plugins/ledger/src/ui/Backups.tsx)

<a id="r4"></a>

## 5. R4 任务行首的唯一状态入口（图 4，D05）

- 列表行首从 `TaskStatusMenu` 开始，随后是标题和元数据。删除 `TaskViews.tsx:132–139` 的 `CompletionCircle` 和 `readOnly` 仿圆 `span`，删除共享组件及 Props/导出、专用样式、行首多出的列宽，检查窄窗断点。筛选、分组数和标题点击仍可用。[TaskRow 与菜单](../../../../../../../plugins/tasks/src/ui/TaskViews.tsx) · [共享旧组件](../../../../../../../packages/ui/src/components/ui.tsx#L75) · [行布局](../../../../../../../plugins/tasks/src/ui/tasks.css)
- 触发器的可访问名称含任务与当前状态。点击、Enter/Space 或 ArrowDown/Up 打开。向下/上打开分别聚焦首/末可用项。菜单仅有「未开始 / 进行中 / 已完成」三个 `menuitemradio`，当前项可识别。ArrowDown/Up、Home/End 在可选项间移动，Enter/Space 提交一次，Esc 取消并回焦。只读或 pending 仍可读当前状态，鼠标和键盘均禁开。未开始的 Agent 任务禁直选「进行中」。沿用原状态写入、完成撤销窗口和失败恢复机制。[状态写入](../../../../../../../plugins/tasks/src/ui/useTaskStatusChanges.ts) · [任务原型](prototype/index.html#tasks)
- 回归分别走看板拖动、月历打开任务、详情状态菜单与首页小组件快捷完成。只替换列表 checkbox 查询。首页按钮有独立语义。[看板与月历](../../../../../../../plugins/tasks/src/ui/TaskViews.tsx) · [首页快捷动作](../../../../../../../plugins/tasks/src/ui/HomeWidget.tsx)

<a id="homecli"></a>

## 6. R5、R6 活跃 hc 终端与所属 Space（图 5、6）

<a id="r6"></a>

### R6 同机归属、派生、保存与消失（D10、D13 / Q02、Q05）

1. 每台已连接机器（本机和远端，如 `ubuntu26`）先列当前 Vault 的已保存绑定 Space，再列派生 Space。同一份归属供 Spaces、Agents、画布使用。以 Core 和机器身份区分目标。读取各机运行中 `hc` 终端，不限于当前布局或已知 Agent 类型。Huhu 只使用自己的 `SpaceStore`、已保存空间的私有布局和 Core 运行清单。禁止读取或写入 `herdr-app` 布局文档或 `docs.json` 来协作、导入或补全布局。[SpaceStore](../../../../../../../plugins/homecli/src/engine/spaces.ts) · [终端清单](../../../../../../../plugins/homecli/src/engine/workbench-agents.ts#L221)
2. 按**目标机器**的路径规则规范化绝对 cwd 和同机已绑定根目录，删除非根尾斜杠，保留 POSIX 根、Windows 盘根或 UNC 根，并按目标文件系统处理大小写及分隔符。仅路径段完全相等或构成祖先才匹配，取最长祖先。`/srv/app/sub` 优先于 `/srv/app`，`/srv/apple` 不匹配 `/srv/app`。相同路径的不同机器分列。若多个保存项同根，优先已有该终端的布局，再用稳定的 Space ID 消除并列歧义。
3. 未匹配者按（机器身份，规范 cwd）精确归组，同目录多个终端只有一行。两个未绑定的父子目录各自派生。同名末段可用完整路径区分。行名取目录末段，副标题或提示给出完整路径，有轻量「运行中」标记。根路径以根名显示，缺 cwd 的会话归于该机器名的临时项，打开终端仍可用。保存时补选并确认有效目录，不能把未知目录猜成根。例如 `ubuntu26/t23z` 的 cwd 为 `/home/wta/projects/huhu` 且无匹配根，侧栏立即列出 `ubuntu26 → huhu`。浏览、切换、刷新均不隐式持久化。
4. 顶栏「保存为常用 Space」确认后用当前 Vault 的 `SpaceStore` 与相应本机/远端绑定转为一项持久 Space，保持当前窗格焦点。重复点击/刷新不生成副本，取消或失败保留派生视图和重试入口。未保存时，剩余一个运行终端即保留，最后一个**确认退出**即从侧栏消失。当前正在看的画布内联「终端已结束，可关闭或保存此目录为 Space」。已保存者即使为空仍在列表。断线显示连接状态，不能当作已退出。重连后以重新核实的清单更新。[侧栏](../../../../../../../plugins/homecli/src/ui/WorkbenchSpaces.tsx) · [原型本机与 ubuntu26](prototype/index.html#homecli)

<a id="r5"></a>

### R5 两个入口直达交互终端（D06、D11 / Q03）

- 点击运行中的 Agent（含子项）即切至所属已保存或派生 Space。已入布局时定位相应 Tab/Pane 并聚焦 xterm。未入布局时在主工作区挂载并聚焦临时 `TerminalView`。点有活跃终端的 Space 得到同一路径。多个会话时优先已有活动终端，否则取当前列表首个活跃项。点具体 Agent 始终命中该进程。反复点击复用窗格。空的已保存 Space 显示已有工作区/空态及可用操作。附着中、成功或失败均在所选主区可见。[chooseAgent](../../../../../../../plugins/homecli/src/ui/HomecliModule.tsx#L856) · [目标画布](../../../../../../../plugins/homecli/src/ui/TargetWorkspaceCanvas.tsx) · [上游窗格聚焦](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/src/model.rs#L509)
- 删除 `AgentPeek`、快照卡样式及「固定 / 取消固定 / 标为已读」的行按钮、菜单、排序、标签读写与 `pinned`、`read` / `unread` 投影。撤销 `homecli.sessions.peek`、`homecli.sessions.agentMark`、仅向旧卡提供观察窗格的 `homecli.sessions.keepObserved` 及对应描述符和过时断言。清理范围为实时 Agent 功能，历史会话收藏与通用 Core 的终端能力另有调用方。[旧预览与动作](../../../../../../../plugins/homecli/src/ui/WorkbenchAgentTree.tsx#L185) · [实时能力](../../../../../../../plugins/homecli/src/engine/workbench-agents.ts)
- 使用 `TerminalView`、`/ws/terminal/:id` 和 `attachTerminal` 的本地/远端中继，打开**原进程**。ID 由服务端解析为当前 Vault、已信任 Core、机器、地址和进程代次（generation）的绑定，裸 `ubuntu26/t23z` 仅用作标识展示。替换 `hc-machines.ts` 中外部终端一刀切的 `observed: true` 阻断，按上述身份复核后默认申请现有单输入控制者租约。仅持有租约者可输入或更改 PTY 尺寸，其他视图按已有规则观察和接管。显式观察视图和原有受控任务保留各自的输入限制。枚举、手填地址或切区本身均不授予输入权限，沿用宿主/Vault 原有可见性与访问范围。[终端组件](../../../../../../../packages/ui/src/components/TerminalView.tsx) · [机器绑定](../../../../../../../plugins/homecli/src/engine/hc-machines.ts) · [输入租约](../../../../../../../plugins/homecli/src/engine/terminal-bridge.ts) · [上游附着流](https://github.com/herdrdev/herdr-core/blob/779b86394f304f4b433b4db6ac9218005754857a/crates/herdr-core/src/server.rs#L523)
- 关闭临时标签/视图只 `detach` 并释放其租约，外部终端标题栏没有一键 kill 按钮。重新打开可见原进程与后续输出。退出、断线、进程代次失效均停止向旧流送键，在终端栏内联说明状态，提供重连或移除视图。重连须重新核实同一身份。地址被新进程复用时不静默接管。以本机和隔离的远端路由分别输入无副作用的文本，核对原 PTY 回显、控制竞争、断线与关闭后原进程仍存活。[上游输入路径](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/src/hc.rs#L527) · [终端生命周期原型](prototype/index.html#homecli)

<a id="r7"></a>

## 7. R7 SSH 文件与相邻五个面板（图 7，D07、D12 / Q04）

**两个入口。** 已连接工作区右侧文件抽屉为紧凑版，独立文件页签为完整版，两者共用 `FilesPanel` 的目录与文件操作。删除 `<details className="ssh-file-tools">`「更多文件工具」、内嵌「远端 ZIP 归档」「文件后端」、重复整段路径和可换行的大按钮墙。`ArchiveTools` 的归档操作进入按需二级弹层。同时核验独立页签与本机侧调用。[抽屉入口](../../../../../../../plugins/ssh/src/ui/ConnectionWorkspace.tsx#L372) · [独立文件页签](../../../../../../../plugins/ssh/src/ui/FileWorkspace.tsx) · [归档工具](../../../../../../../plugins/ssh/src/ui/ArchiveTools.tsx)

| 位置 | 用户动作与结果 |
| --- | --- |
| 单行地址栏 | 后退、前进、上级图标 + 可编辑面包屑 + 刷新图标。长路径折叠中间段，可定位目标目录。点击段导航，点空白或编辑按钮切换单行完整路径。Enter 跳转成功后更新历史与列表，Esc 取消回到原处，无历史/已在根时对应按钮禁用。错误留在当前连接与目录。 |
| 单行操作栏 | 有名称的 `role="toolbar"`，依次为上传、新建文件夹、搜索、书签、`⋮ 更多`。图标按钮同时有 `aria-label` 与 `title`，高 28–32px，`min-inline-size`、`min-block-size` 均 ≥24px。工具栏单一 Tab 入口，左右方向键移动。搜索切换下方一行输入、递归开关与取消按钮，默认收起。取消停止该次搜索并恢复列表。书签在独立 popover 选取或维护。 |
| 更多菜单 | 第一组「新建文件」「新建符号链接」「回到登录目录」。分隔后为通过 `menuitemcheckbox` / `aria-checked` 呈现状态的「显示隐藏文件」「终端与目录跟随」。再分隔后为「远端 ZIP 归档…」「文件后端与权限…」（桌面端可用）和「在新页签打开独立文件视图」（仅抽屉）。ZIP 弹层可压缩、列出及确认解压。后端弹层沿用当前会话权限。独立页签原有文件导航、传输与双侧操作可达。 |
| 弹层定位与键盘 | 更多与书签用 `popover="auto"`。在 `@supports (position-area: block-end)` 内按触发器锚定，空间不足则翻转或限高。不支持锚点定位时以触发器和视口矩形脚本定位、翻转及限界，随滚动/缩放更新。检测缺失的 popover 能力时沿用可访问弹层控制。菜单方向键、Home/End、Enter/Space 可操作。Esc/外点关闭，Esc 回焦原触发器。进入二级对话框后按层关闭并归还焦点。 |
| 文件列表 | 在 1280×800 视口量取抽屉宽 380–420 CSS px 时的默认态（有文件、搜索关闭、未选择、无提示/浮层），列表自身可滚动视口高度 ÷ 文件面板可见内容区高度 **≥75%**。分母包括地址栏和操作栏，排除外层工作台和抽屉标签。勾选后在列表原位出现紧凑批量栏，取消清空后收起。属性、重命名、删除等在行末/右键。拖放上传、覆盖/删除前确认、失败反馈、无 SFTP 时可用的 SCP 传输回退照常可达。独立 Web 仅暴露已授权能力，桌面 sudo/原生宿主操作不进入 Web 权限面。 |

**相邻五个面板的验收。** 从同一 SSH 工作区或其设置实际进入每一处，按 P00 确认版本对照首屏、键盘和动作结果。[SSH 多面板原型](prototype/index.html#ssh) · [确认记录位置](prototype-review.md)

| 面板 | 默认展示 | 必走的交互 |
| --- | --- | --- |
| `MonitorSidebar` | 分段周期切换、紧凑指标卡 | 改周期后看相应采样，按需打开详情、返回原分栏，沿用采样控制权限。 |
| `TransferCenter` | 状态筛选胶囊、每条单行进度、行末一个主操作 | 按状态暂停/恢复/重试，其他可用动作在溢出菜单，冲突决策仍作用于原任务。 |
| `ForwardingPanel` | 紧凑规则列表、行内唯一启停开关 | 启停反馈反映实际状态，`⋮` 收纳自动端口、计划、指纹、编辑、删除，按状态显示或禁用。 |
| `WorkspaceRunView` | 紧凑布局选择器 | 裸 `<details>` 表单堆叠替换为按需配置弹层/对话框。保存回到当前工作区，取消保留原布局与连接。 |
| `SshSharedTools` | 能力目录、客户端配置、网关活动分段页签或结构化卡片 | 分别查能力、查看脱敏配置和活动，通过原网关维护权限，替换三个裸折叠。 |

**复用依据。** 先复用本仓 #20 原型的文件列表层次与现有文件操作。地址栏编辑/面包屑同位取自 Termix，长路径折叠、书签和溢出收纳参考 Netcatty，历史导航与行菜单分工参考 Electerm。按 `toolbar`、`menu`、`viewport-aware-dropdowns`、`content-first-noise-reduction`、`dialog` 指南落入 Huhu 组件和主题层。治理范围以本节两种文件入口、归档和五个面板为限。[本仓 #20 固定原型](https://github.com/NAMEWTA/huhu/blob/9779354c80abc791e6908f9213cff149252d6a40/.agents/dev/changes/2026-11-30-issue-20-ssh-workbench/prototype/files.js#L44) · [Termix FileManagerToolbar](https://github.com/Termix-SSH/Plugin-File-Manager/blob/5ce2d165cf0b80b85b1b7cbf26c8e26d01447acf/src/frontend/FileManagerToolbar.tsx#L86) · [Netcatty SftpPaneToolbar](https://github.com/binaricat/Netcatty/blob/9d579c10ff1895dc6065f95be3b11a5555b59ab7/components/sftp/SftpPaneToolbar.tsx#L764) · [Netcatty SftpBreadcrumb](https://github.com/binaricat/Netcatty/blob/9d579c10ff1895dc6065f95be3b11a5555b59ab7/components/sftp/SftpBreadcrumb.tsx#L43) · [Electerm 地址栏](https://github.com/electerm/electerm/blob/43ba6c79b4517da9e492527fa2406f4c8a49f1b3/src/client/components/sftp/address-bar.jsx#L26) · [Electerm 行菜单](https://github.com/electerm/electerm/blob/43ba6c79b4517da9e492527fa2406f4c8a49f1b3/src/client/components/sftp/list-table-ui.jsx#L390)

**回归定位。** 将 `file-properties.spec.ts:120,240` 的后端/ZIP、`ssh-workspaces.spec.ts:883,1743,1823` 的常驻搜索/ZIP、`remaining.spec.ts:700,730,825` 的布局折叠及 `settings.spec.ts:603` 的配置折叠改走新入口，继续断言原会话、文件或设置结果。P05 同时更新监控、传输、转发的旧操作定位，P06 逐面板核对。[旧后端与归档断言](../../../../../../../tests/e2e/ssh/file-properties.spec.ts) · [实施与验证用例](tasks/P05-ssh-files-and-panels-redesign.md)
