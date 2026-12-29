# HomeCLI · 在工作区直接打开 CLI

2026-12-29 · [打开 P5](prototype/index.html) · [截图反馈与走查记录](prototype-review.md) · [协议核对](design.md#本机协议核对) · [交互约定](spec.md#直接操作终端)

**直接复制仿造 herdr-app 和 Orca 的 UX 逻辑。** 移植工作区与标签之间的选择、分栏、焦点、取消、快捷键和恢复顺序。控件与排版用 HUHU 的组件、字体和尺寸。验收时既要对照源交互，也要对照 HUHU 实际宿主。执行统一交给 [HomeCLI 的 herdr-core 适配层，再走官方 hc](design.md#统一调用路径)。

两次批注规定了选择与关闭的边界。点左树「时区样本」直接在所属工作区打开 `t4`，重复点就聚焦，输入权另行接管。点右侧「外部终端」标签 ×，即使其中同时挂着 `t42` 和 `t10`，也直接收起整组窗格，回到刚使用的标签。无需再选“仅移出布局”或点“返回”。

所有普通会话都保留 CLI 本身的屏幕和交互。工作台只提供工作区树、状态与提醒、标签、分栏、接管和按需打开的工具。原先的眼睛按钮、只读弹窗、保留确认、对话模式、折叠步骤、网页差异卡、消息编辑器和快捷审批都从本轮工作台移除。Skill 编排继续暂缓。

## 从代码到页面

本仓库按 `9d63106c40f65f5eca677a37fe68549901ea9173` 与当前检出核对。对照以下前端源文件、默认布局数据及项目展示图，未启动四个参考应用。每行给出能直接回看的固定版本和具体采用的动作。各来源的尺寸只用于比较，不直接定义宿主约束。

| 来源与证据 | 保留的行为 | P5 中的落点与调整 |
| --- | --- | --- |
| HUHU [会话树](../../../../../plugins/homecli/src/ui/WorkbenchAgentTree.tsx)、[标签](../../../../../plugins/homecli/src/ui/WorkspaceTabs.tsx)、[窗格头](../../../../../plugins/homecli/src/ui/WorkspacePaneHeader.tsx)、[画布](../../../../../plugins/homecli/src/ui/WorkspaceCanvas.tsx) | 同一工作区内的终端、标签、分栏与当前焦点分开保存 | 先选择已有窗格，工具栏跟随检出，优先级视图只换索引。窗口内不再套一层插件目录 |
| HUHU [启动参数](../../../../../plugins/homecli/src/ui/../engine/launch.ts)、[工具栏宽度](../../../../../plugins/homecli/src/ui/workspace-inspector-layout.ts)、[关闭逻辑](../../../../../plugins/homecli/src/ui/workspace-close.ts)、[图标](../../../../../plugins/homecli/src/ui/AgentIcon.tsx) | 复用现有启动、工具布局和提供方图标。现有 `closeWorkspace` 把影响检查放在关闭路径 | 工具栏默认 310 px，范围 220–560 px。把进程影响检查移到独立的“结束进程…”动作。离线素材见 [说明](prototype/core/NOTICES.txt) |
| herdr-app [主布局](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/defaults/layouts/main.json)、[空间](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/defaults/mods/sheet-side/spaces.js)、[会话](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/defaults/mods/sheet-side/agents.js) | 默认侧栏 268 px、标签带 46 px、窗格头 32 px，分组与优先级切换。已有窗格聚焦，未挂载的终端只读连接 | 按 HUHU 默认值落到 232 / 36 / 32 px。整行显示图标、名称、状态，留出子项缩进。侧栏可折叠、拖宽 |
| herdr-app [标签](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/defaults/mods/sheet-tabs/main.js)、[窗格](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/defaults/mods/sheet-pane/main.js)、[预览](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/defaults/mods/peek/main.js) | 双击改名、右键菜单、拖排、分栏放大与还原 | 按批注调整点击行为。未挂载的终端直接在工作区内打开。触控可用标签菜单移动，窗格更多菜单提供布局动作 |
| herdr-app [启动菜单](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/defaults/mods/new-menu/main.js)、[快捷键](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/defaults/keys.json)、[命令表](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/docs/commands.md) | 按目标机列程序，支持数字选择，禁用未探测到的 CLI。打开检出和新建检出同处可达 | `pane.split` 和 `terminal.peek` 属于窗口交互。在 HUHU 里先选布局和地址，只有确认启动才对应一次 Core 创建 |
| Orca [双栏图](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/docs/assets/readme-hero.jpg)、[附属检出](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/sidebar/AttachedWorktreeCards.tsx)、[检出行](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/sidebar/workspace-card/surface/worktree-card-surface.tsx) | 机器、仓库、检出、会话逐层定位，当前选择可见。折叠子组不丢活动现场 | 订单服务在本机有两个分支，构建机另有同名仓库。树中仅当前终端高亮。切分支可返回原标签和草稿 |
| Orca [空分栏](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/tab-group/landing/SplitPaneLanding.tsx) | 新空位内就地选程序，可随时退出 | 将选择放在预定窗格。取消空位后恢复比例与焦点，选择 CLI 后才产生新终端。也可将同检出其他单窗格标签移入或旁观未挂载的终端 |
| HUHU [在线终端](../../../../../plugins/homecli/src/ui/LiveWorkspaceTerminal.tsx)、[TerminalView](../../../../../packages/ui/src/components/TerminalView.tsx) | xterm.js 字符网格、终端聚焦、尺寸适配、原始输入和断开视图 | P5 随包放入本仓库所用的 `@xterm/xterm 6.0.0` 和 `@xterm/addon-fit 0.11.0` 的浏览器资源及许可证，复用同一终端组件库。无 WebSocket、宿主、进程或网络连接 |
| Orca [终端面板](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/terminal-pane/controller/TerminalPaneSurface.tsx)、[按键分流](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/terminal-pane/input/keyboard/xterm-bypass-policy.ts) | 按活动窗格处理焦点和键盘，终端内容由原程序提供 | 主区域只用终端。选中不自动交付输入权，接管后在终端光标处键入 |
| herdr-app [窗格头](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/defaults/mods/sheet-pane/main.js)、[窗格命令](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/docs/commands.md) | 进程图标、标题、状态、同排分栏操作 | 顶部用紧凑标题栏。底边仅给出分支、控制状态和相应动作。工具面板不替代终端 |
| herdr-app [关闭标签](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/defaults/mods/sheet-tabs/main.js#L297-L300)、[窗格焦点和关闭](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/defaults/mods/sheet-pane/main.js#L75-L92)、[命令说明](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/docs/commands.md#L76) | × 独立命中，阻止事件冒泡。命令表的 `tab.close` 和 `pane.close` 还会结束终端 | 复制单击即关和作用范围。HUHU 只关闭视图，不转发会结束进程的命令。没有进程清单弹窗、替代按钮或关闭过场 |
| Orca [标签事件](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/tab-bar/terminal-tabs/SortableTab.tsx#L222-L238)、[关闭动作](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/store/slices/tabs/tabs-close-actions.ts)、[选择历史](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/store/slices/tabs/tab-selection-history.ts#L65-L86) | 中键在 `auxclick` 触发。按同组最近访问顺序挑选存活标签，再按视序选右邻、左邻 | 以检出为组。关闭后台标签不抢焦点。最后一个窗格关闭时一并移除空标签。最后一个标签关闭后留在当前检出的启动区 |

## 宿主尺寸与对照

默认密度、100% 缩放的验收基准如下。按 [HUHU 设计规范](../../notes/context/design-system.md)在同一检出、相同数据、宽高、字体缩放和主题下比较原型与目标宿主。宽度、基线、内外间距、分隔线与点击热区逐项量取。用户调整字号、密度与主题时继续跟随宿主。

| 位置 | 项目依据 | 默认值和窄屏行为 |
| --- | --- | --- |
| 文本和图标 | [tokens.css](../../../../../packages/ui/src/styles/tokens.css)、[主题](../../../../../packages/ui/src/styles/themes.generated.css) | Noto Sans SC Variable，基础 14 px、列表 13、标签 12、元信息 11。常规与紧凑图标 16 / 14。间距采用 4、8、12、16 px。长标题先省略并保留完整提示，状态和动作同排 |
| 导航和右侧工具 | [导航外壳](../../../../../plugins/homecli/src/ui/workspace-navigation-shell.css)、[工具布局](../../../../../plugins/homecli/src/ui/workspace-inspector-layout.ts) | 左侧默认 232 px，右侧打开后默认 310 px。列表行高普通 34、紧凑 30、触控 44。小屏只露出活动窗格，导航与工具按需展开，回宽屏恢复原比例 |
| 标签与窗格 | [共享标签](../../../../../packages/ui/src/styles/components/tabs.css)、[HomeCLI 样式](../../../../../plugins/homecli/src/ui/homecli.css) | 桌面标签带 36 px，窗格头 32 px，分隔线 1 px，当前项指示 2 px。触控操作至少 44 px，放不下的关闭和分栏操作进入有名称的菜单 |
| 原生终端 | [终端样式](../../../../../packages/ui/src/styles/components/terminal.css)、[主题读取](../../../../../packages/ui/src/components/terminal-display.ts)、[终端偏好](../../../../../plugins/homecli/src/ui/TerminalPreferences.tsx) | JetBrains Mono Variable 13 px、行高系数 1、字距 0、内边距 8 px。背景、前景、光标、选择区和 16 个 ANSI 色均读 `--term-*`。明暗切换保留原终端缓冲区 |

原型的 [desk.css](prototype/core/desk.css) 使用项目令牌的离线副本。[字体许可](prototype/core/FONT-LICENSES.txt)随包保存，字形取自仓库依赖的 Noto Sans SC 和 JetBrains Mono 所需分段。实施直接引用 HUHU 组件和全局变量。不要把原型字体包、模拟终端或参考项目的独立主题再引入应用。

## 入口、身份与副作用

| 入口 | 工作区结果 | 边界 |
| --- | --- | --- |
| 工作区树、优先级、待处理、搜索或运行中的历史项 | 同一条定位路径。检出下已挂载就聚焦原标签和窗格，未挂载就添加一张标签。窄屏关闭遮挡层，露出选中终端 | 按库、机器、地址和代际核对，不能按名称或裸数字跨机匹配。首次打开 `t4` 只读连接示意为 `hc attach --observe t4`，重复选择不再创建进程或标签 |
| 检出行、标签加号、空分栏 | 按目标机程序清单选择。已有终端可移入。取消恢复原布局 | 只有新建才调用一次 `hc run --bg --json --cwd "D:/Projects/orders-refund" -- codex`。远端示例指定 `--on build`，无程序参数时使用该机 shell。真实启动另核对模板和首次投递 |
| 重排、分栏、缩放、移动、展开工具 | 只改变布局，保留原终端地址和输入。手机控制时保持只读 | 原型的 FitAddon 只计算本地视口，不向远端发送 resize。样本演示每标签最多四个窗格，不定义产品上限 |
| 单击接管、键入和归还 | 普通输入跟随终端光标。工作台不再另设聊天框。断线保留原地址和草稿，重连仍需重新接管 | 真实交互沿用终端桥和单写者租约。原型只回显样例，将普通整行提交标作 `hc send` 示意。回执不明查原意图，不重放 |
| 待授权、待回答、登录 | 直接看 CLI 当前输出。接管后按原程序支持的方式操作。示例 CLI 使用方向键或数字选择、Enter 确认 | 示例选项在字符网格内。`hc keys` 记录只来自这次手动按键，未按键时不得从屏幕推断答复。原型不收登录凭据。受控任务仍按原问题 ID 答复 |
| ×、中键、标签 Delete、菜单关闭 | 单次收起。窗格关闭时合并相邻分栏，标签关闭时收起整组，保留未关闭的标签和草稿。历史快照也直接关 | 释放本视图的连接与写权。只关闭本地空位时零 Core 调用。不发 `hc interrupt`、`hc kill`、`hc rm`。回执待核对、离线或他端控制均不阻拦 |
| 中断、结束、历史、未归类 | “中断当前轮”保留进程。“结束进程…”复核目标与权限并确认后才执行。已退出只读，休眠先核实再唤醒 | `hc interrupt` 与 `hc kill` 独立。子进程影响未明、离线、外部终端和待核对投递均不给结束权限。结束后用原地址回读，不重发 |

[终端样例](prototype/core/terminal.js)以 ANSI 输出和 xterm.js 演示输入、屏幕和滚动。样例中具体的选项和响应仅用于离线走查。产品不移植这些模拟命令、键盘处理或提供方画面，继续使用原生程序的输入输出。调用记录、地址、回执和进程均为示例。

## 操作走查

1. **复核批注**。打开「订单服务 / fix/refund」，直接点击「时区样本」。应立即见到原 Pi 终端和 `t4`，未读完成标记消失。再次从优先级、搜索或树行选择，标签不增加。切回「核对回归范围」仍是原分栏中的 `t2`。
2. **在 CLI 里答复**。点「需要你处理」下的「退款日期口径」。先试只读状态的 Enter，原题不动。接管后用方向键选拒绝并按 Enter。也可在更多菜单模拟另一个问题和「别处已答复」，检查旧按键不会提交。不会弹出网页审批卡。
3. **对照工作目录**。切到 `main` 再返回 `fix/refund`。搜索 `build/t2`，确认构建机与本机的 `t2` 独立。侧栏按机器筛选。点击未归类终端只可旁观。
4. **使用分栏**。先开空分栏后取消，再试移入已有 PowerShell 和新建一个 CLI。调整比例、放大还原、交换和移到新标签。从终端底部接管，输入中文后切回原标签，检查文字保留。演练手机控制、归还、断线和回执核对。
5. **复现双窗格关闭**。先开「时区样本」，在「山海笔记」新建一条样本，再从「未归类」打开「外部终端」，向下分栏新建 PowerShell。对照 `t42` 和 `t10`。点标签 ×，一次回到 `t4`，无弹窗也未结束任何进程。点原行可重新打开。再试只关一个窗格、关闭后台标签、键盘关闭最后一项。最后从独立终端的「会话操作」中显式结束该进程，回到历史查看。

## 键盘与动效

工作台焦点下用 Ctrl Shift P 搜索，方向键和 Enter 定位。标签可用左右键、Home、End、Alt 加方括号和 F2。标签获焦时 Delete 关闭，光标在终端内时 Delete 留给 CLI。Ctrl Shift O / E 分别向右和向下分栏，Ctrl Shift Z 放大或还原。Alt 加方向键按窗格次序切换。分隔线支持方向键。终端接管后由 xterm.js 接收输入，Enter 提交示例行，Ctrl+C 清空草稿或中断本轮。Tab 可离开终端。浏览器或系统占用快捷键时使用同名按钮。

参考 [HUHU 设计规范](../../notes/context/design-system.md)、Modern Web Guidance 的焦点、标签和响应式建议，以及 [动效样例](../../../../skills/dev-ui-motion/assets/components/navigation/animated-background/guide.md)。分组选择底板移动 170 ms，文字原位，菜单进入 155 ms。系统或设置减弱动效时取消。点击会话行立即显示终端，无过场。窄屏保留布局树，用标签菜单和窗格条切换，放宽后恢复分栏。
