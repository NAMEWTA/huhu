# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t251
- task — task01.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/task01.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report01.md
- 业务验收报告 — 无
- 执行结果 — done（只读审查完成，候选有阻塞项）

## 成果与运行指针

审查固定范围 `e6d3017ed39784ce440da630228a36f7b227f008..ff8004585a49f121f1d043442b48cf4f7c17272e`。183 个文件，新增 7,846 行、删除 2,513 行。关键提交为 P01 `f99c1661`、P02 `e58bdd77`、P03 `dd010ff5`、P04 `00986c19`、P05 `e7e8c972`，另审查三个双亲合并与集成修整。行号按目标提交，工作树里随后出现的 E2E 编辑不计入。本机 `wta-ubuntu`、Core 默认连接、`HC_TERMINAL_ID=t251` 和 manifest 当前任务均已核对。

以规格、决策、P01–P05 票据和四份实施回执为依据。确认原型 21 个文件，重算 SHA-256 为 `782f19089f257d2bd828a138f876c1fb3726eb8c41e4f06eae8e38d0c3934f62`，与确认记录一致。下文涵盖规格与项目规范两轴，并注明证据等级。[R1–R7 规格](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/spec.md) · [D01–D13 决策](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/decisions.md)

### 阻塞缺陷

1. **规范与规格 · R5/R6，D10/D11 · 其他 Vault 的受控终端进入当前 Vault 的 Agents 和派生 Spaces。** 同一 Core 的运行清单可以包含带其他 Vault 标记的 Huhu 进程。新 `liveFacts` 只按 live 和进程代次过滤。当前 Vault 的管理记录或可信标签不匹配时只把 `sessionId` 置空，仍从 cwd 计算归属并返回标题、地址、目录和活动状态。桌面打开 Agents 或 Spaces 即会收到该投影。附着阶段拒绝带有 `huhu.vault` 标签的外部进程，故此处证实的是元数据泄漏。应在构造树和派生项之前按 Vault 所有权过滤。静态证据在 `plugins/homecli/src/engine/workbench-agents.ts:207–216,249–303,337–349`、`plugins/homecli/src/engine/hc-machines.ts:337,380–388` 和 `plugins/homecli/src/engine/launch-binding.ts:66–74`。
2. **规格 · R5，D06/D11 · Huhu 自己的本机会话在 Core 传输断开时被显示为退出。** 仍运行的本机已管理会话附着后，若 Core 连接中断，客户端用 `finish(null)` 报告传输丢失。桥接仅对 `hcTerminal` 会话把空原因转成异常断开，普通管理会话仍收到 `closed`。终端组件将该消息直接解释为已退出，临时画布也因此隐藏「重新附着」。代码已区分外部 HC 路径，此分支仍需覆盖本机管理会话。静态证据在 `packages/herdr-client/src/client.ts:322,336–342`、`plugins/homecli/src/engine/terminal-bridge.ts:154–155,269–274`、`packages/ui/src/components/TerminalView.tsx:373–390` 和 `plugins/homecli/src/ui/LiveWorkspaceTerminal.tsx:41–44,69–72`。未执行真实断线。
3. **规格 · R7，D07/D12 · SSH 连接抽屉缺少确认原型的「监控」和「传输」页签。** 原型从同一抽屉切换文件、隧道、监控、传输。生产连接抽屉只声明文件和隧道。底栏可打开传输中心，监控在运行布局的活动分栏侧边，两个视图均无法在原型所示抽屉位置切换。P05 对五面板的改写部分成立。t24z 的放置取舍超出了已经确认的交互，需要补齐入口或取得明确的原型修订。静态证据在 `plugins/ssh/src/ui/ConnectionWorkspace.tsx:350–384`、`plugins/ssh/src/ui/WorkspaceRunView.tsx:430–437`、`plugins/ssh/src/ui/SshModule.tsx:862` 和原型 `app/mod-ssh.js:7–10,67–70`。
4. **规格 · R7，D07/D12 · 连接抽屉中的目录跟随永远禁用，混合偏好也被显示为关闭。** 连接抽屉只给 `AttachedFiles` 传 `compact`，没有传活动 shell 或启用跟随。下层默认 `followDirectory=false`，故桌面已连接时菜单项仍不可用。另一个分栏入口确实传入两项。合并两方向为一个命令符合原型，原型本身双向联动。现有两个方向的默认值为 true/false，生产以 AND 得到「未勾选」，却仍有一个方向在运行。需让抽屉可操作，并明确单个菜单状态如何表示现有单向设置。静态证据在 `plugins/ssh/src/ui/ConnectionWorkspace.tsx:371–372`、`plugins/ssh/src/ui/FileWorkspace.tsx:33–58,103–110`、`plugins/ssh/src/ui/FilesPanel.tsx:110–116,393–401`、`plugins/ssh/src/ui/device-preferences.ts:105–106`、`plugins/ssh/src/ui/WorkspaceRunView.tsx:255` 和原型 `app/mod-ssh.js:42–49`、`app/mod-ssh-files.js:455–459`。
5. **规范与规格 · R7 / §1，D07/D12 · 无 Popover API 的独立 Web 无法使用更多、书签及其他菜单。** `FloatingMenu` 只检测 invoker commands，另一分支仍依赖 `popoverTarget` 和 `hidePopover()`。CSS 只定义原生 `:popover-open`，没有脚本开合或可访问的替代层。锚点回退也要等到原生 `toggle` 才会启动。缺 API 时点击可能无效，列表没有可靠的默认隐藏规则。确认原型有显式 `showPopover` 探测、隐藏与开合分支。静态证据在 `plugins/ssh/src/ui/FloatingMenu.tsx:20–39,73–93,109–112,130–159,183–185`、`plugins/ssh/src/ui/menus.css:20–36,95–109` 和原型 `kit/proto-ui.js:184,258–277`、`kit/proto-ui.css:230–232`。
6. **规格 · R3，D04/D09 · 自动化日期摘要仍出现时区偏移与时分秒粘连。** `formatMoment` 直接把 `zh-CN` 的 `toLocaleString` 返回给规则、计划列表、发生历史和详情。使用同一组参数对台北时间运行本机 Node ICU 78.3，`2026-12-01T04:05:00Z` 输出 `2026/12/1 GMT+812:05:00`，偏移部分 `GMT+8` 后直接接小时 `12`。需显式分隔时钟和偏移量，目标 Electron/Web 另核对。代码位置在 `plugins/automations/src/ui/plan-presentation.ts:27–38`、`plugins/automations/src/ui/OccurrenceHistory.tsx:92`、`plugins/automations/src/ui/RuleDetails.tsx:82`。
7. **规格 · R3，D04/D09 · 任务日期分组和自动化执行记录仍有浏览器时区来源。** 任务页可先拿到任务而设置仍未返回，或设置读取失败。此时传给 `useTaskToday` 的是 `undefined`，它按本机区计算今天；在两个时区跨日时会出现与 Engine 不同的日期分组。自动化执行记录列表在设置成功后也仍调用未传 `timeZone` 的格式化，跨区客户端看到不同的开始时间。证据在 `plugins/tasks/src/ui/TasksModule.tsx:22–23,53`、`plugins/tasks/src/ui/useTaskToday.ts:4–10`、`plugins/automations/src/ui/RunsPanel.tsx:25–48`。提醒和跟进时间列表的显式时区路径已检查。
8. **规格 · R1，D02 · Main 的原生符号色没有随焦点和模态状态选择。** 建窗及重绘的透明值已接通，符号色只取主题前景。Main 的焦点事件仅推送窗口状态，相同主题颜色也会被 IPC 短路。模态只绘制 WebContents 遮罩，没有输入能改变原生符号色。打开新建任务或账本、或切换焦点均可走到缺失路径。这里能确认的是状态接线缺口，实际符号对比、系统失焦效果和是否满足 Windows 二号方案条件需要实机。定位在 `apps/desktop/src/main/window-chrome.ts:14–25,56–73,80–93` 和 `packages/ui/src/styles/components/overlays.css:250–253`。[Electron 标题栏文档](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar)

### 非阻塞改进建议

- **R5/R6 长时会话的终端记录清理。** 新增的 `attachments`、`openedSpaces`、`confirmedDirectories` 没有终止或已保存后的回收路径，逐个打开不同进程后会按代次累积。旧代次附着仍会复核，资源问题集中在长时间打开工作台。可在保留「进程已结束后仍可保存」这一状态的前提下，回收用户已关闭视图的记录。现有桥接每次释放还会将 `demoted` 空数组留在映射。证据在 `plugins/homecli/src/engine/hc-machines.ts:58,272–284`、`plugins/homecli/src/engine/workbench-agents.ts:145–149,342–370`、`plugins/homecli/src/engine/terminal-bridge.ts:151,175–188`。
- **R2 验收证据。** 目标提交共享样式只对 `select` 外层做 `overflow: hidden` 与省略，原型还约束内部按钮和 `selectedcontent`。窄容器的 Notes 模式选择器把宽度压到 44px，必须分别看文字与箭头是否被切掉。现有 P01 E2E 量外框/计算样式，作为「原生回退」的 DOM 临时控件仍跟随当次浏览器对 base-select 的支持，未强制进入回退分支。补齐目标浏览器实测后才能核定像素判据。定位在 `packages/ui/src/styles/components/view-etc.css:400–422`、`plugins/notes/src/ui/notes.css:1314–1319`、`tests/e2e/workflows/window-chrome-select.spec.ts:135–162,189–202` 和原型 `kit/proto-ui.css:95–125`。
- **R7 地址栏失败回焦。** 路径请求期间 `input` 为 disabled。在失败回调中先排队清除 busy，再同步尝试聚焦同一输入，焦点可能仍落在 body。建议用状态提交后的回焦核对这个路径，尤其是键盘输入无效路径后再次编辑。证据在 `plugins/ssh/src/ui/FileAddressBar.tsx:69–81,124–142`。未运行浏览器确认焦点。

### 已确认的静态覆盖

| 范围 | 审查结论与依据 |
| --- | --- |
| R1 窗口与宿主 | Windows/Linux 初始与主题更新共用透明 overlay，仍由 Main 接收受信主框架的调色板白名单值并按窗口处理。共享 Dialog 有 `showModal()`、可见指示与关闭回焦处理，既有 WCO 盒继续使用四个 `titlebar-area-*`。定位 `apps/desktop/src/main/window-chrome.ts:8–69`、`apps/desktop/src/window-chrome-ipc.ts:6`、`packages/ui/src/components/Dialog.tsx:25–55`、`packages/workbench/src/shell/shell.css:657–660`。 |
| R2 全仓选择器 | 对两个固定提交用 `git grep` 枚举 `apps/`、`packages/`、`plugins/` 下生产 TSX，排除测试目录。按此文本口径基准 85 个文件 / 93 个封装调用 / 105 个裸节点，目标 84 / 103 / 95，裸节点含 `ui.tsx` 封装实现。规格的 82 / 90 / 104 是较早审计口径。目标常规单选与新调用均经 `select:where(...)`，没有发现生产 Select 写出 `multiple` 或 `size`。九处局部规则已对照，Inbox 改为对称块向内边距、Notes 窄容器回到共享 display，Ledger/Versioning 的固定高度和 Tasks、Automations、Homecli、Safe、Shell 的宽度/布局没有另设垂直对齐。日历月年 picker 继续取 28px 专用导航。R3 移除提醒、规则和建账的本地时区控件。主要定位 `packages/ui/src/styles/components/core.css:64–101`、`packages/ui/src/styles/components/view-etc.css:183–188,393–449`、`plugins/inbox/src/ui/inbox.css:45`。 |
| R3 调度与缓存 | 生产 Engine 将同 Vault 的动态时区与持久 T 交给 Ledger/Automations。保存为同区不会更新 T。Cron 增量替换时区变化的任务，interval 保留节拍，漏跑取 `max(上次激活、规则编辑、T)` 的严格之后，首次未激活没有补跑。待受理调用在服务写入前复核作业代次，已受理记录保留。账本 snapshot 捕获当前 zone，设置事件按 Vault 取消相关在途查询再失效缓存。旧 `trigger.zone`、`book.timeZone`、`hu-schedule-zone` 与局部写入未在目标生产路径发现。定位 `apps/engine/src/boot.ts:356–359,565–567,627–632`、`packages/kernel/src/capabilities/system.ts:640–669`、`plugins/automations/src/engine/index.ts:469–539`、`plugins/automations/src/engine/scheduler.ts:33–97`、`plugins/automations/src/engine/periodic-plans.ts:155–167,519–573`、`plugins/ledger/src/engine/store.ts:143–149`、`packages/workbench/src/engine-client/query.ts:172–181`。 |
| R3 导入例外 | 第三方账单与 HomiBook 来源默认全局区，可临时覆盖。账单计划固定来源区，确认时重新取当前账本 zone 做归集。HomiBook 的来源解释固化在预览，确认使用相同准备结果。原生 Huhu 恢复走独立分支，不渲染来源区控件。带 offset 的原始日期先作为 instant 解析。定位 `plugins/ledger/src/ui/ImportWizard.tsx:209–223`、`plugins/ledger/src/ui/Backups.tsx:137–166,233–255`、`plugins/ledger/src/engine/imports.ts:43–52,236–250,285`、`plugins/ledger/src/engine/backup/homibook.ts:86–97`、`plugins/ledger/src/engine/backup/index.ts:89–115,137–154`。 |
| R4 任务状态 | `CompletionCircle`、只读仿圆、旧 CSS 和引用在生产代码与测试中已清除。行首是有任务名及当前状态的三态菜单。保留只读、pending、未开始的 Agent 状态限制以及看板/详情入口。定位 `plugins/tasks/src/ui/TaskViews.tsx:19–100,129–134,283`、`plugins/tasks/src/ui/TaskDetail.tsx:83`。 |
| R5/R6 Space 与终端 | 目录按目标 OS 的 posix/win32 规则处理，分支使用 `path.relative` 判断祖先并选最长，Windows 键忽略大小写，UNC/盘根/空 cwd 各有分支。已同根按已有布局与稳定 ID 选择。两个入口共享选中路径，布局或临时终端按需聚焦。代次复核覆盖 Core、机器、PID 和创建时间，附着确认后才改尺寸。同一 Engine、同一会话 ID 的第二个视图会被降级观察，WS 关闭释放租约并 detach。远端暂时缺项会复核再决定移除。未发现本次发现链读写 `herdr-app` 文档或直接操作 `docs.json`。项目自己的私有布局继续可用。已删除 `AgentPeek`、实时 `pinned/read/unread` 及 `homecli.sessions.peek/agentMark/keepObserved`。定位 `plugins/homecli/src/engine/workbench-spaces.ts:3–20`、`plugins/homecli/src/engine/workbench-agents.ts:259–338`、`plugins/homecli/src/ui/HomecliModule.tsx:827–905`、`plugins/homecli/src/engine/terminal-bridge.ts:133–195,229–279`。 |
| R7 文件与五面板 | 抽屉与独立工作区共用 `FilesPanel`，地址栏提供历史/上级/刷新及长路径折叠；工具栏有单一 Tab 入口、方向键和标签；更多与书签有原生 popover 路径及脚本锚点放置。MonitorSidebar、TransferCenter、ForwardingPanel、WorkspaceRunView、SshSharedTools 五个文件内无裸 `<details>`，其默认控件分别已改为指标/周期、传输主动作、转发开关、弹层配置、三段切换。另有目录树的语义化展开，以及不在五面板内的连接日志与终端动作 disclosure。定位 `plugins/ssh/src/ui/FileWorkspace.tsx:103–110,264–271`、`plugins/ssh/src/ui/FileAddressBar.tsx:84–155`、`plugins/ssh/src/ui/Toolbar.tsx:15–40`、`plugins/ssh/src/ui/FilesPanel.tsx:393–415,623–690`。 |
| 权限与直接替换 | `homecli.sessions.live/attach` 和派生保存是 desktopOnly，终端 Upgrade 从认证 principal 派生桌面许可，Engine 用该许可限定 HC 会话。SSH ZIP 支持/执行、特权文件和外部监控走 desktopOnly 描述符；远端文件菜单亦按宿主能力裁剪。静态路径没有显示桌面 sudo、ZIP、外部 HC 可通过独立 Web 使用。未发现为旧时区或旧 Agent 卡新增迁移、别名、双写、过渡开关。可追溯命名保留在明确的外部 HomiBook 导入功能。定位 `packages/kernel/src/dispatcher.ts:462`、`packages/kernel/src/server/ws-workbench.ts:61–112`、`apps/engine/src/boot.ts:736–744`、`plugins/homecli/src/engine/workbench-agents.ts:21–50`、`plugins/ssh/src/engine/capabilities.ts:78–83,529–541`、`plugins/ssh/src/engine/privileged-file-capabilities.ts:10`。 |

### 验证与接续

- 本轮执行固定范围 `git diff --check`，退出码 0。完成了只读 diff、引用和原型 SHA-256 核对。另用本机 Node ICU 检查了与 `formatMoment` 相同的 Intl 参数。没有调用 Huhu 应用或远端终端复现。
- 本轮未运行定向单测、build、typecheck、lint、knip、Playwright、真实 SSH/HC、视觉截图或打包。实施回执中的测试是分支证据。P01/P03 见 [t24w](../t24w/report01.md)，P02 见 [t24x](../t24x/report01.md)，P04 见 [t24y](../t24y/report01.md)，P05 见 [t24z](../t24z/report01.md)。没有运行附件。
- Lead Linux/Web 串行验收入口：
  - `tests/e2e/workflows/window-chrome-select.spec.ts -g 'P01'`。实测窗控命中与两排几何，另用支持和不支持 base-select 的实际浏览器分别核对标准、紧凑、窄宽、月年选择与表单提交，文字、箭头中点各自与外框偏差 ≤1px。Windows 100/125/150% 及 macOS 实机按 P06 单列。
  - `tests/e2e/workflows/automation-forms.spec.ts -g 'P02 设置变更重排未来计划且发生项唯一'`、`tests/e2e/workflows/task-journey.spec.ts -g 'T4.1 与 T5.5'`、`tests/e2e/workflows/ledger.spec.ts -g 'P02 两本账切区跨月与导入来源'`。重点核对 T 前后、已受理历史、暂停/重启/同区重复、DST 草稿、两客户端迟到响应及两种导入在切区后的预览和确认。
  - `tests/e2e/workflows/tasks-layout.spec.ts -g 'U04 完成原位停留|U04 任务状态写入失败|P03 键盘三态与只读行'`。补核看板、月历、详情、首页独立快捷动作及焦点。
  - `tests/e2e/agents/homecli-machines.spec.ts -g '#19 09|P04'`。同机同目录、不同 Vault 受控记录、代次失效、观察者竞态、已管理与外部会话断线、最后退出后保存均应分别覆盖。单份回执只证明同一 Engine 下的受控视图竞争，独立 Core 客户端或多个 Engine 的 PTY 控制语义未实测。
  - `tests/e2e/ssh/prototype-workbench.spec.ts -g 'P05 抽屉高度、菜单回焦与独立文件页签'`、`tests/e2e/ssh/file-properties.spec.ts -g 'A07|A08|A09|H6.2'`、`tests/e2e/workflows/ssh-workspaces.spec.ts -g 'H6.1|H6.4|H7.1|H7.2|H7.3'`。在 1280×800、380/420px 抽屉实测文件列表 ≥75%，核对四页签、更多/书签、焦点、方向键与能力回退，另查本机文件与独立 Web 权限。五面板续跑 `monitoring.spec.ts -g 'Workbench monitors'`、`forwarding.spec.ts -g 'A10 Workbench forwards'`、`remaining.spec.ts -g 'H5.2|A06 独立 Web'`、`settings.spec.ts -g 'SSH settings reflect'`（均在 `tests/e2e/ssh/`）。
- Modern Web Guidance 执行了 search/retrieve，审查采用 `branded-select-styling` 对控件和 picker 同时启用、`menu` / `viewport-aware-dropdowns` 对原生 Popover 与锚点分别降级、`toolbar` / `accessibility` 对键盘顺序和回焦、`dialog` 对背景惰性，以及 `coordinate-global-events` / `capture-location-agnostic-data` 对 IANA、DST 与纯日期。仅用于审查。

## 阻碍与接续

报告包含 8 项阻塞缺陷。尚待 Lead 修复或确认范围、重审对应新提交，并由实际 Linux/Web 和指定实机测试核销待验证项。按派发范围只写此回执。

## Lead 验收

- 清单决定：done（2026-12-01，Lead 已审阅 8 项阻塞缺陷与 3 项建议，将连同定向 E2E 失败项一起安排修复，修复后再派 task02 复核）。
