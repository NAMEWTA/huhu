# 工作台视觉与交互规范

从[打开原型](prototype/index.html)开始，收起评审栏观察产品高度。此稿的尺度以 100% 缩放、默认 14px 设置、精细指针为基准。色板沿用 `packages/ui/src/styles/themes.generated.css`，所有主题和明暗共用同一结构。[源码对照与复用台账](audit.md)记录其它模块。

## 01 字号从任务角色出发

Huhu 的值来自 `packages/ui/src/styles/tokens.css:3–18`。Orca 取自 `f4cacbba06cf64c1c922c9570756f008156562b0` 的 JSX 与 CSS。字号/行高单位 px，括号内为字重。Tailwind 的 xs、leading-4/5 按默认 16px 根字号换算。表中“继承”没有组件级固定值。Huhu 建议值属于本次选型。

| 使用位置 | Huhu 当前默认 | Orca 真实参照 | Huhu 建议字级与使用方法 |
|---|---|---|---|
| 工作台页标题、任务名 | fs-page 24 | [settings-heading](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/assets/main.css#L43-L52) 15/21，[设置宽版](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/settings/section-layout/SettingsSection.tsx#L72-L79) 24/30 (600)，窄版条件分支 15 | fs-page 15/21 (600)，每个内容面一个主体标题 |
| 面板、抽屉、当前对象 | fs-page-title 20 | [设置页导航](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/settings/navigation/SettingsHeader.tsx#L47-L95) 13 (500)，[历史行](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/ai-vault/session-list/AiVaultSessionRow.tsx#L197-L252) 13/20 (500) | fs-page-title 13/20 (600)，与 15 的对象名拉开一级 |
| 分组与属性 | fs-section 16 | [历史面板头](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/ai-vault/panel/AiVaultPanelHeader.tsx#L82-L94) xs 12/16 (600)，说明 11 | fs-section 12/16 (600)，字段名 12/18 (500)，不再叠大标题 |
| 文件、标签、常规列表 | fs-list 13 | [文件行](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/file-explorer/panel/FileExplorerRow.tsx#L150-L261) 12/16、行高 26，[终端标签](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/tab-bar/terminal-tabs/SortableTab.tsx#L208) xs、h-pill 26 | fs-list 12/16 (400)，活动 500，强调题名可用 13/20 (500) |
| 正文与多行说明 | fs-body 14 | [会话标题与摘要](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/ai-vault/session-list/AiVaultSessionRow.tsx#L197-L252) 13/20 (500)、12/16 (继承)，[设置说明](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/assets/main.css#L43-L52) 12.5 × 1.35 | fs-body 13/20 (400)，中文长文不挤成小字 |
| 元信息、标签和徽章 | fs-meta 12 | [变更行](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/source-control/listing/uncommitted-entry-row.tsx#L180-L215) 次路径 11、计数 10、状态 10 (700)，[2xs/3xs](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/assets/main.css#L43-L52) 11/16、10/14 | fs-meta 11/16 (400)，徽章 11/16 (500)，密集纯数字可到 10/14 (600)。重要中文不取 10 |
| 路径与短代码 | fs-mono 13 | [chat-code](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/assets/main.css#L43-L52) 12/16，[变更路径](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/source-control/listing/uncommitted-entry-row.tsx#L180-L215) 11，未声明等宽 | fs-mono 12/18 (400)，辅助路径 11/16，数字等宽对齐 |
| 编辑器、终端 | fs-editor 16，终端独立 | [默认设置](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/shared/settings/default-global-settings.ts#L84-L89) terminalFontSize 14、terminalLineHeight 1、字重为参数 | 文档正文基准 16 独立缩放，标题层级归文档。终端保留用户字号、字体和行距，原型 14/约 22 模拟文字流 |

以 `s = --font-size / 14` 按角色同比缩放，标题下限 14，正文和列表下限 12，元信息下限 11。行高随字号增长，命中框按内容和密度向上取大，12/14/18 三档验收。共享变量直接替换，清理各插件 h1、h2、strong、工具栏、标签和抽屉的重复放大规则。视觉身份由主题定义。字体回落按主题 font-ui、font-mono；原型内嵌 Inter 拉丁与本机中文字体。字重维持 400、500、600 三层。

Claude 浅色的画布 #fcfcfa、侧栏 #f6f6f3、轨道 #f5f0e8、面板 #fff、线 #e6e6e1、正文 #242421、强调 #984226、主按钮 #a9583e。暗色和 Apple、Notion、Vercel 不沿用硬编码浅色值。选中用主题浅底、字重和当前位置标识，运行状态须有文字。普通文字对比目标 4.5:1，控件边界、焦点及大字 3:1，禁用仍可识别。

## 02 壳、内容面积与层次

[首页及新建](prototype/index.html#S18) · [Home CLI](prototype/index.html#S09) · [SSH](prototype/index.html#S13) · `prototype/css/{shell,terminal}.css`。

| 区域 | 基准占用 | 内容与让位顺序 |
|---|---|---|
| 系统标题区 | Electron 40；Web 无窗控保留时随宿主 | 品牌、库、搜索、系统控件。原生区域用实际 overlay 和应用壳测量值，窗口最大化、缩放及退出全屏重新测。可点项目 no-drag。 |
| 模块标签与全局动作 | 36 高，左轨 40 宽，状态行 24 | 标签水平滚动，右侧展开、+、主题、通知固定。首页三统计，任务和笔记并列，专注与接下来在下。无独立悬浮球。 |
| Home CLI | Space 条 36，标签条 34，右栏头与标签同高 | 左侧机器树约 210。主区 Space 名和一次路径、会话新建、工具开关。下行只列当前 Space 的会话、状态与 ×。不额外显示单窗格头、路径或能力链接行。 |
| 远程连接 | 连接控制 36，Shell 标签 34 | 主机和状态、模式、信息与断开合一；路由、分栏、监控、隧道与传输放在详情或动作组。并排时文件栏从控制条下开始。 |
| 右侧工具 | 默认 310，SSH 默认 350，最小 220，最大 min(560,可用宽−320) | 参考[右栏约束](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/layout/right-sidebar-width.ts#L4-L47)。不足 600 可用宽改为覆盖层，收起恢复原列宽。分隔条 9px 热区，单线可见，左右键步长 16，Home/End 到边界。 |
| 详情 | 任务宽约 47%，410–680；计划 420；提醒 360 | 内边距 12–18，组内间隔 6–10，组间 14–18。低于 940 折导航，600 及以下单主面，双列改一列。短屏滚动内容，顶部模式可见，按钮不被底边遮。 |

Orca [顶栏参数](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/assets/main.css#L299-L308)、[窗控占位](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/app-shell/chrome/TitlebarMainStrip.tsx#L32-L56)和[标签容器](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/terminal/workbench/TerminalTitlebarTabs.tsx)提供参考。Huhu 保留全局模块切换，局部头两行合计 **70px**。1366×850 桌面、隐藏评审栏、无警示时终端区高预算 850−40−36−24−70 = **680px**。原型展开评审栏额外占 35px，实际终端 645px。主区以终端容器外框量取，不把模拟输入提示、系统缩放或 TUI 自带标题当作宿主消耗。合法的警告、分屏与等待回答单独量取。

## 03 任务

[详情](prototype/index.html#S05) · [提醒](prototype/index.html#S00) · [派发](prototype/index.html#S08) · `js/tasks.js` 的 tasksPage、agentFields 和 `js/plans.js` 的 reminders。

- 顶部两段同宽量级，含人物与 Agent 图标、可读选择态。右侧常驻轻量“已保存／保存中…／待处理”。标题行只保留完成、可编辑名称、可做性。下方分类、标签、截止、提醒直接操作，不再在表单中重复一遍。
- 提醒整行命中，箭头提示可进入。每条最多两行，第一行“12月16日 19:09”，第二行“每周 · 已启用”。开关、编辑、删除按固定顺序，列表底部添加。编辑在同浮层替换内容，返回保留位置。零项给短提示及同一添加入口。去自动化用次级箭头。加载和失效不把计数伪装成 0。
- 目标面只在 Agent 模式显示。CLI 和模型各半，目录选择和说明贴在一起。会话目标与最早派遣时间共行。受控运行时保留配置只读，改向需要先停止。执行卡标题和原因靠左，“立即派发”是唯一强调按钮。MCP 授权、一次跟进、监控链接均为同规格属性行。尝试用状态、序号、中文时间和可读结果，错误在对应尝试内处理。
- 依赖按前置、后续分行，动作在行末，存在关系后显示任务名、就绪状态和解除入口。正文、评论、活动各有语义标题。虚浮加号、源文件路径、原始排序数、公共资源表均退出详情。
- 共享输入高 30–32、按钮高 28–30、紧凑图标命中至少 24、图形 13–16；触屏按 44 目标增加，保持滚动与焦点可见。组内小圆角由 radius-control 派生，外层沿主题 radius-card。成功以行内反馈代替连续弹吐司，失败在原输入附近显示保留内容和重试。

## 04 会话、自动化及其他模块

- [Pi](prototype/index.html#S11)打开即选中标签。关闭命中独立于选中，名称含“终止并关闭”和会话名。关闭中保持原位；核实失败给重查，不将另一代同名进程认作原对象。最后一个结束显示“新建会话”。只读观察用返回；查看文件的关闭只关文件。机器管理的失败状态是短中文，删除与状态同一行，确认文案说明远端仍运行。
- [文件、变更、历史](prototype/index.html#S16)在同一工具栏切换。活动项用图标和浅色选中底，内容从文件行、分支与数量、目录历史直接开始。列表保持文件名优先，路径过长用中间省略并提供完整标题与复制。变更对照显示加减符，色彩仅辅助，历史与真实终端分开。
- [计划与触发记录](prototype/index.html#S14)在系统标题区下方展开。抽屉头一个标题、一个关闭按钮。信息次序为状态、对象、下一次、来源、记录、排期、操作。编辑与启停分离，删除在末端。没有触发时写明尚未触发。结果直接显示送达、失败和下一步，调试信息只在显式诊断工具按需获取。
- [系统监控](prototype/index.html#S07)区分本机容量和当前库占用，数字、最早时间与排队原因成组，刷新不清空旧内容。知识库的[速记](prototype/index.html#S15)与空白、会议、项目、每日模板平级，直接生成可编辑笔记。
- 其余面按[巡检表](audit.md)收敛。按钮披露用箭头、标题、计数和 aria-expanded，同级区域统一缩进；数据表、权限、安全提示不可因减噪消失。搜索和危险动作保留可发现入口，二级动作才收纳。

## 05 时间、弹层与动效

按 Modern Web Guidance 的 content-first-noise-reduction、viewport-aware-dropdowns、toolbar、animate-to-from-top-layer、natural-interactions、forms、dialog 和 accessibility 核查。Electron 44.9.1 在本机用随包 Node 模式读取 Chromium 152.0.7977.167。独立 Web 以 Baseline Widely available 为准，原型浏览器自检版本见[评审](prototype-review.md)。

1. 时间组件以 Vault 的有效时区及 zh-CN、h23 格式化。列表同年用“M月D日 HH:mm”，跨年、编辑、授权边界加年份，追踪同秒才显示秒。未安排写“未设置”，不可确定写“时间暂不可用”。界面不拼 IANA 名、偏移或 UTC，不让系统语言决定 AM/PM。纯日期不跨区折算，解析 DST 重叠和缺口时提供具体时刻选择。仅全局设置和导入来源说明需要区名。
2. 普通动作组用具名 Popover 与原生按钮，不加 menu。新建向下对齐右边，提醒优先下方，余量不足翻上或贴边限高。支持 position-area 时走锚定定位，余下用视口、触发矩形和容器边界夹取，滚动或缩放重算。无 Popover API 则 hidden、外点、Esc 和焦点归还。真菜单沿用 ActionMenu 的方向键、Home/End、Enter、Esc；多项常驻工具无复合键盘语义时不声明 toolbar。
3. `FloatingActionMenu.tsx:125–168` 取触发点到各项中心的实测差，原点 top right。保留 `tokens.css:76–84` 的 **320ms + 每项 55ms**。15px 小圆从 + 中心出发，18% 拉长，48% 越过目标 3px，84% 宽度 1.025、回 1px，末帧归位；标签在 65% 后从上方 3px 淡入。关闭和二次点击取消旧动画，不等动画结束才放行操作。
4. 其它弹层用 @starting-style 和 transition-behavior: allow-discrete，透明度 160ms、位移 180ms。抽屉从右侧 20px 归位，提醒相对触发点轻缩。缺能力即时切换。prefers-reduced-motion: reduce 下 CSS 与 JS 均不启动位移动画。保留 :focus-visible，状态用 role=status，组合输入时不提交或弹校验。
5. 模态用原生 dialog.showModal()，无重复 role 或 aria-modal。危险确认 autofocus 在取消。Escape 只退最上层，返回仍存在的调用点或相邻对象。应用接入复用现有 SlideDrawer、Dialog、AnchoredPopover、AdjustableSeparator、DateFields 和宿主能力，桌面仅经 window.huhuHost，Web 不能直接调用桌面接口。
