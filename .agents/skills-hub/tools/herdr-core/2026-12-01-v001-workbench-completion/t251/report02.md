# 派发回执

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion
- terminal_address — t251
- task — task02.md
- 任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/task02.md
- 回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-01-v001-workbench-completion/t251/report02.md
- 业务验收报告 — 无
- 执行结果 — done（复核完成，候选仍有阻塞）

## 成果与运行指针

**候选结论：仍有阻塞。** 复核范围为 `ff8004585a49f121f1d043442b48cf4f7c17272e..e1da6fd4c1acdbbbfb5fd732a1b1c5c39c9b5721`，40 个文件，新增 1,047 行、删除 199 行。修复提交为 `22d48dfc`（桌面窗控和 P01）、`21cdaf63`（自动化日期和任务分组）、`4e6bb47c`（homecli）与 `da0ac341`（SSH），另有 `1646a500` 调整 Playwright 参数签名。行号以目标提交为准，工作树中其他任务的改动不计入。确认原型文件在该范围没有改动。

基准采用初审、D01–D13、规格 R1–R7、原型 `782f1908` 和两张修复回执。[初审](report01.md) · [规格](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/spec.md) · [原型确认](../../../../dev/archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/prototype-review.md) · [Core 实施回执](../t252/report01.md) · [SSH 实施回执](../t253/report01.md)

### 初审 8 项阻塞复核

| 初审项 | 结论 | 证据 |
| --- | --- | --- |
| #1 R5/R6 跨 Vault 受控终端元数据 | **仍有缺口** | 初次发现时已经过滤带其他 Vault 标签的本机及远端记录。但曾合法显示的远端进程若在同一代次内更改归属，初次列表会把它过滤掉，`missing` 再用单独的 `terminal.get` 取得最新事实。这里仅检查进程身份和 live，依然把旧标题、地址和派生 Space 作为 offline 追加回去。可重复出现于后续轮询。两条路径应以同一份权限校验决定投影和保留，读取失败才保留仍可授权的旧事实。静态证据 `plugins/homecli/src/engine/workbench-agents.ts:67–72,220–224,313–354`。`plugins/homecli/test/target-workspaces.test.ts:539–552` 覆盖初次发现，未覆盖运行中归属变化。 |
| #2 R5 托管会话传输断开 | **已解决（静态）** | `terminal-bridge.ts` 现在对本机和外部 HC 都把空原因按 1011 断开，前端走 lost 与「重新附着」。正常退出携带原因时仍发 `closed`，本地参考 Core 固定提交的退出路径也会编码原因和退出码。定位 `plugins/homecli/src/engine/terminal-bridge.ts:268–274`、`packages/herdr-client/src/client.ts:322–323,355–363`、`packages/ui/src/components/TerminalView.tsx:373–390`。两种关闭的 mock 回归已写入。实际 Core 的断线及退出码仍需验收。 |
| #3 R7 抽屉四页签 | **已解决（桌面入口，静态）** | 四项依原型排序，监控按活动分栏挂载并释放，传输可沿原文件会话返回。定位 `plugins/ssh/src/ui/ConnectionWorkspace.tsx:40–47,368–407`、`plugins/ssh/src/ui/MonitorSidebar.tsx:234–252`、`plugins/ssh/src/ui/SshModule.tsx:355–361`。独立 Web 的传输入口见新发现。 |
| #4 R7 目录跟随 | **原缺陷已解决，分栏切换有回归** | 抽屉开始传活动 shell 和 `followDirectory`，单方向偏好显示 `mixed`，打开与关闭仍联动两个方向。定位 `plugins/ssh/src/ui/ConnectionWorkspace.tsx:381–386`、`plugins/ssh/src/ui/FilesPanel.tsx:110–116,393–401`。换分栏使附属文件会话销毁重建，旧句柄仍短暂可操作，详见新发现。 |
| #5 R7 菜单兼容与分层关闭 | **仍有缺口** | 无 Popover API 时已经有隐藏、定位、键盘开合及监听器清理。原生路径仍把 Esc 交给浏览器。在窄窗打开「更多」或「书签」，或最大化分栏后操作菜单，`ConnectionWorkspace` 的 capture 先执行收抽屉或取消最大化，并取消浏览器默认关闭。原生二级 Dialog 和地址编辑的 Esc 也受同一优先顺序影响。定位 `plugins/ssh/src/ui/ConnectionWorkspace.tsx:250–267`、`plugins/ssh/src/ui/FloatingMenu.tsx:103–113,138–160,213–223`、`plugins/ssh/src/ui/FileAddressBar.tsx:143–148`。E2E 中 Esc 位于桌面宽抽屉几何路径，需补窄窗及最大化。 |
| #6 R3 本地时间与偏移粘连 | **已解决（静态）** | 本地日期时间和偏移分别格式化，显式插入括号分隔，小时采用 `h23`。新增测试直接断言台北 `12:05:00 (GMT+8)`、纽约和非整点偏移、午夜。定位 `plugins/automations/src/ui/plan-presentation.ts:27–38`、`plugins/automations/test/plan-presentation.test.ts:4–23`。 |
| #7 R3 浏览器时区回退 | **仍有缺口，并引入草稿丢失** | 任务分组、首页今日及自动化运行时间均已移除原有本机时区回退。但打开任务提醒、跟进或任务编辑器后，若已显示页面的 `settings.get` 后台刷新失败，`timeZone.error` 令整个 `TasksWorkbench` 卸载。提醒和跟进草稿、任务详情和编辑状态一起消失，重试成功后也不会恢复。列表完成的撤销窗口同样受影响，卸载会立即 flush 未提交完成项。应保留界面状态，并在依赖时区的表单内部阻止提交和提供重试。定位 `plugins/tasks/src/ui/TasksModule.tsx:19–31,52–65,283–317`、`plugins/tasks/src/ui/useTaskStatusChanges.ts:58–71,94–107`、`packages/workbench/src/settings/WorkbenchTimeZone.tsx:5–22`、`plugins/automations/src/ui/RunsPanel.tsx:26–34,72,119–155`。 |
| #8 R1 原生符号色 | **仍有缺口** | 焦点切换已经接入 Main，保留透明叠层和可信 IPC，主题变化按当前焦点状态更新。但符号色只依赖 palette 和 focused。打开新建任务或账本保持相同主题和焦点，Main 没有模态暗化输入，符号色不会重算。R1 §2.1 明确要求考虑模态暗化。二号方案的启用另受 §2.3 Windows 实测条件约束。定位 `apps/desktop/src/main/window-chrome.ts:15–25,57–79,92–102`、`packages/ui/src/styles/components/overlays.css:250–253`、`apps/desktop/test/window-chrome.test.ts:85–115`。实际对比度和 DPI 仍需实机。 |

R7 原生 Esc 的静态判断依据是 HTML 的 close request 顺序。取消 Esc 的 `keydown` 会阻止随后的 close watcher，原生 popover 使用该 watcher。[HTML Close requests](https://html.spec.whatwg.org/multipage/interaction.html#close-requests) · [HTML Popover](https://html.spec.whatwg.org/multipage/popover.html)

### 初审 3 项非阻塞建议复核

| 建议 | 结论 | 证据 |
| --- | --- | --- |
| R5/R6 终端记录清理 | **已实现清理，仍有生命周期回归** | 最终快照触发附件及确认目录清理，`openedSpaces` 上限 32，观察者空队列会删除。缓存已经有限界或回收点。保存回执丢失会失去重试依据，详见新发现。定位 `plugins/homecli/src/engine/hc-machines.ts:287–293`、`plugins/homecli/src/engine/workbench-agents.ts:344–354,367–394`、`plugins/homecli/src/engine/terminal-bridge.ts:175–188`。 |
| R2 选择框截断与测量 | **仍有缺口** | 新增盒模型对称与 Notes 44px 紧凑控件断言。没有测实际文字/箭头或断言已记录的 `overflowX`，生产样式也没有改动。所谓回退临时控件仍处于同一 Electron 文档，继续命中 base-select 规则。需要用真正不支持 base-select 的 Web 宿主检查打开、键盘、选值和提交，并量取普通/紧凑/窄宽样本的实际中线。定位 `tests/e2e/workflows/window-chrome-select.spec.ts:142–170,202–242`、`packages/ui/src/styles/components/view-etc.css:400–422`。 |
| R7 地址请求失败回焦 | **已解决（静态）** | 普通无效路径经 `navigate` 返回 false。清除 busy 后的 effect 聚焦并选中恢复可用的输入，保留原路径文字和错误状态。定位 `plugins/ssh/src/ui/FileAddressBar.tsx:56–62,78–88,130–138`、`plugins/ssh/src/ui/FilesPanel.tsx:171–179,233–241`。窄窗 Esc 的单独问题见 #5。 |

### 新发现

1. **阻塞 · R7 · 切换活动 SSH 分栏会关闭文件会话并中断正在进行的文件操作。** 文件会话原先沿连接代次稳定存在。本次每次切换 `selected` 都把新 shell ID 传给同一 `AttachedFiles` 实例，使 effect 清理旧的附属会话并创建新会话。清理会中止该会话的进行中工作。旧 `session` 仍由组件 state 渲染至新请求成功，若绑定失败也仍显示旧文件列表。同一主机下在附属文件编辑、搜索或浏览时切换分栏，可能出现中断、错误或暂时向旧分栏发送目录同步。需要把活动 shell 更新与文件会话寿命区分开，或为会话切换明确保全进行中的工作并及时禁用旧句柄。静态证据 `plugins/ssh/src/ui/ConnectionWorkspace.tsx:175–180,381–385`、`plugins/ssh/src/ui/FileWorkspace.tsx:50–74,99–110`、`plugins/ssh/src/ui/FilesPanel.tsx:132–151,183–187`、`plugins/ssh/src/engine/index.ts:964–970`、`plugins/ssh/src/engine/file-sessions.ts:107–110,162–168`。
2. **阻塞 · R6 · 已退出终端的派生 Space 保存无法从丢失回执恢复。** 已在主区附着的最后一个终端退出，轮询清掉派生项后，`openedSpaces` 是画布「保存为常用 Space」的凭据。第一次保存写盘成功即删除它。如果响应丢失，界面仍保存原参数，重试会在找 SpaceStore 已有绑定之前报「工作目录需要重新确认」。用户无法完成规格 §6.4 承诺的重试及原地收敛。需要用有界保存回执或等效机制让同一请求返回同一个持久 Space。证据 `plugins/homecli/src/engine/workbench-agents.ts:344–354,383–394`、`plugins/homecli/src/ui/HomecliModule.tsx:1598–1631`。
3. **非阻塞 · R7 独立 Web · 「传输」页签直接进入必然被拒绝的桌面队列。** 抽屉无条件渲染新入口，`TransferCenter` 发起 `ssh.transfers.list`，Engine 独立 Web 的分支会拒绝。服务端权限保留，新增页签仍应根据有效能力提供可用的浏览器传输入口或明确的宿主说明，避免显示桌面队列动作及通用权限错误。定位 `plugins/ssh/src/ui/ConnectionWorkspace.tsx:400–402`、`plugins/ssh/src/ui/TransferCenter.tsx:36–49,102–112`、`plugins/ssh/src/engine/index.ts:936–947`。
4. **非阻塞 · R7 无原生 Popover · 鼠标打开后从触发器按 Tab，菜单仍展开。** 脚本分支的鼠标打开不把焦点移进菜单。Tab 收起处理只挂在菜单容器，触发器只处理 ArrowDown，也没有离开焦点的关闭逻辑。导致焦点已离开该菜单系统却仍可见，且文档级 Esc 捕获仍生效。定位 `plugins/ssh/src/ui/FloatingMenu.tsx:80–87,138–166,197–223`。需覆盖鼠标打开后从触发器 Tab／Shift+Tab 的路径。

### 运行证据与未验证项

- 本轮执行 `git diff --check ff800458..e1da6fd4`，退出码 0。结合目标提交的 diff、源码、测试断言和参考 Core 源码复核。实现者报告的定向单测由各自回执提供，本轮未重跑单测、E2E、构建、类型检查或截图。无运行附件。参考 Core 的退出原因路径见固定提交。[Herdr Core runtime.rs](https://github.com/herdrdev/herdr-core/blob/779b86394f304f4b433b4db6ac9218005754857a/crates/herdr-core/src/runtime.rs#L805)
- P01 `tests/e2e/workflows/window-chrome-select.spec.ts -g 'P01'`。检查原生透明叠层、模态和焦点，并补目标 Web 回退环境及 ≤1px 文字/箭头中线。Windows DWM 100/125/150% 及 macOS 实机仍由 P06 单列。
- P02/P03 `tests/e2e/workflows/task-journey.spec.ts -g 'T4.1 与 T5.5'`、`tests/e2e/workflows/tasks-layout.spec.ts -g 'P03 键盘三态与只读行|U04'`。补已写草稿后的设置刷新失败、重试、撤销窗口和两种 Vault 客户端的日期显示。
- P04 `tests/e2e/agents/homecli-machines.spec.ts -g 'P04'`，以及 `tests/e2e/shell.spec.ts` 的真实终端退出码与桥接回归。补同代次归属变化、托管进程断线/重连、最后退出后保存回执重试。真实远端 HC 待实机。
- P05 `tests/e2e/ssh/prototype-workbench.spec.ts -g 'P05 抽屉高度、菜单回焦与独立文件页签'` 及 `tests/e2e/workflows/ssh-workspaces.spec.ts -g 'H6.4|H7.1|H7.2|H7.3'`。检查 380/420px 和窄窗、原生及无原生的逐层 Esc/Tab、目录跟随和分栏切换时的在途文件工作、独立 Web 可用入口。H4.3 窗口回放仍是 t253 已公开的运行缺口，`tests/e2e/ssh/remaining.spec.ts -g 'H4.3 原生窗口接管'` 需保存 trace，当前静态复核未归因。
- 本轮使用 modern-web-guidance 的 search/retrieve，核对了 `menu`、`viewport-aware-dropdowns`、`tabs`、`accessibility`、`branded-select-styling`、`coordinate-global-events` 中的浮层回退、逐层退出、键盘焦点、选择框及 IANA 显示要求。只用于复核。

## 阻碍与接续

初审 #1、#5、#7、#8 仍未达到规格，新发现两项新增阻塞。请基于修复提交重审，再按上列入口进行运行和视觉验收。

## Lead 验收

- 清单决定：done（2026-12-01，Lead 已审阅 report02.md 中的 6 项残留/新增阻塞与 2 项非阻塞，将等当前 E2E 重跑与 176 态视觉采集结果合并后一次性修清）。
