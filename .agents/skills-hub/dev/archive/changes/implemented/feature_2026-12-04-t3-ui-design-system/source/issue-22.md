# Issue #22 快照

- 来源：https://github.com/NAMEWTA/huhu/issues/22
- 标题：[设计系统] 复刻 T3 Code 的工作台 UI 细节：间距与字阶、嵌套圆角、组件、图标和虎虎动效
- 状态：OPEN，评论 0 条
- 拉取时间：2026-12-04

---

## 要达到的体验

用户从工作台切到 homecli、SSH、自动化或账本时，同一种工具应当出现在可预期的位置。同一列标题、正文与图标有共同基线；指针经过、键盘聚焦、点击和操作完成时，用户看得出发生了哪一种变化。学习 T3 Code 在这些细节上的处理，把它写成 huhu 开发者可以直接使用的组件、图标图谱和设计规范。

**交付范围**：共享设计规范、现有组件与外壳的视觉调整、全部内置模块的接入检查，以及基于虎虎品牌的单次动物动效。覆盖 Electron、共享 Web 工作台和手机 H5 视口。继续使用现有业务模块、导航目的地、插件注册顺序、主题和宿主能力。就绪状态为**可认领实施**。

**调查基线（2026-12-04）**：[T3 Code `5c9b36d`](https://github.com/pingdotgg/t3code/commit/5c9b36d97d1b41777f054ab7707557b455fa5771) · [huhu `9b054b1`](https://github.com/NAMEWTA/huhu/commit/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b)。下文“上游”列来自固定提交；“huhu 目标”是本次实施方案。像素均指 CSS px。T3 默认界面根字号为 16px，下列 rem 按此换算。用户字号、视口、组件变体和宿主窗控均可能改变计算值。[默认字号](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/packages/contracts/src/settings.ts#L174-L188) · [字号如何生效](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/appearanceFonts.ts#L72-L108)

### 看图时看什么

![T3 Code 官网上的桌面工作区，左侧会话、中间工作内容、右侧工具](https://raw.githubusercontent.com/pingdotgg/t3code/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/marketing/src/assets/app-desktop.webp)

- **工作区**。左边同一行的项目、标题、时间各有对齐位置。中间正文和底部输入区共用左右边线。右侧多组工具共用一个外框，横线只切分语义不同的组。huhu 的 homecli 可直接借鉴这三种对齐关系。[官方原图](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/marketing/src/assets/app-desktop.webp)
- **工具选择器**。从左到右依次是功能图标、名称和快捷键，名称长短不会推歪整列快捷键。打开、最大化、分栏等工具在面板顶部。适用于命令面板、SSH 工具区和 homecli 分栏。[官方右面板图](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/docs/user/images/right-panel.webp) · [布局开关](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/chat/PanelLayoutControls.tsx#L112-L197)
- **设置**。说明与行标题共享左边线，相邻行的输入框共享起始边线，同一外框承载多行。文档截图的紫色标注框和遮罩用于指示讲解区域；正式颜色、线宽以组件样式取值。[官方设置图](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/docs/user/images/provider-instance-card.webp) · [设置分组](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/settings/SettingsGroup.tsx#L14-L28)

## 1. 间距、排列、边界与字阶

| 对象 | T3 Code 已核实做法 | huhu 的落点与设计决定 |
|---|---|---|
| 页面与顶栏 | 默认工作区顶栏 52px；标题栏控件 28px、间隔 12px；标题栏/会话内容左右留白窄屏 12px、较宽 20px，并考虑安全区与原生窗控。通用内容页有自己的边距，窄屏 20px、较宽 24px，纵向组距 24px。 | 顶栏、内容区、分栏各指定同一参考线。huhu 原生窗控、标签栏、56px 功能栏保留自己的职责；功能按钮和拖动区分开。页面现有 28/20px 边距按页面角色调整，禁止为了对齐在子组件再叠一层 padding。 |
| 侧栏与工具条 | 侧栏外侧内缩 8px、行内容内缩 10px；项目组标题行 32px、图文间 10px；单行紧凑会话行 36px，多行条目另有排法。 | 固定图标槽、弹性标题、尾部元信息、行操作依次排列。长标题截断后可读全名。计数、时间与动作占位相互切换时，标题起点稳定。用户拖动改变栏宽后仍成立。 |
| 设置组 | 标题到内容 10px；常规行纵向内边距 12px、横向 12/16px，行标题到说明 4px。设置页面的组间距是 32px。行容器达到 32rem 才变为左右两列，列间 32px。 | 设置和插件配置复用同一组和行。宽屏左标注、右输入，对齐整组输入起点；双栏挤窄时即使桌面窗口很宽也能按行容器宽度上下排列。 |
| 业务表格 | 紧凑表头高 40px、水平内边距 8px；正文单元格四边 8px；默认 12px 字，行间单条横线，最后一行消除重复底线；横向溢出在表容器内处理。 | 在账本流水、自动化记录等密集表先做样板。huhu 默认/紧凑行已有 36/32px 与虚拟列表，优先调整表头、列内留白和分隔线。表头、数据行、组行分开核对，若改行高，同步 JS 虚拟高度估算。数字列右齐、时间/金额用等宽数字，操作列预留宽度。 |
| 两张表之间 | 通用 Table 自身没有设置纵向外边距。页面的直接子块通常相隔 24px，两个独立设置组相隔 32px；正文里的 Markdown 表包装是上下 0.65rem（10.4px），实际间距取决于父级排版和相邻边距。 | 明确三种例子：同组连续数据用一条分隔线；两张独立业务表作为同级页面区块，基准 24px；独立设置组 32px。阅读区的表跟随段落节奏。验收分别量“上表最后一行→其底边”和“两张表外边界”，避免重复计算留白。 |
| 文档表格 | 14px 字，数据格上下约 7.2px、左右 12px，表头上下约 8.8px、字重 600。首末列贴齐段落边线，换行单元格顶对齐。 | 在 Notes 阅读/预览表里复刻阅读关系。编辑器自己的表格选择、工具条、行列操作及 CSS 隔离要通过回归。正文长句允许换行，业务表格按列语义决定截断、换行或横滚。 |
| 边框与嵌套圆角 | 默认圆角阶梯 4/6/8/12/16/20px。一个常见细节是 8px 控件外缘，其紧贴 1px 边框的内层装饰用 7px。设置组为 12px 外框、内部行角为直角；组合按钮只给组合外缘圆角，相邻控件共享接缝。 | 主题定义外层半径，组件根据自己的描边/插入距离推导内层。仅对共圆心的嵌套表面使用“外半径减实际内缩”，远离边缘、独立摆放的按钮仍用按钮半径。主从分栏的接缝只画一次；卡片、弹出层、模态的阴影随主题表面层级改变。 |
| 字体与字号 | 系统无衬线与代码等宽两套字族；设置行标题 14px 中等字重、说明 12px。密集元信息有 11px/16px、10px/14px 的字号/行高组合。极小字号还有专门的供应商角标用途。 | 复用 huhu 的标题、章节、正文、列表、元信息、编辑器与等宽字阶；用中文长标题、混排路径、时间金额实测。说明与标题通过字号、字重、行高及上下间距共同分层。中文正文和交互标签不套用供应商微型角标。 |
| 颜色与状态 | 工作区 chrome、toolbar、raised surface、侧栏行 hover/active/selected、文字与边框是不同语义；设置组的外框与行线强度也不同。 | 映射已有 bg/sidebar/panel/elevated/line/line-strong/text/muted/accent/focus/danger；选中与悬浮应可区分，键盘焦点在选中行上仍然可见。轻描边用于结构，更清楚的边缘留给操作与焦点。 |

**复刻位置**：[外壳尺寸和窗控](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/index.css#L98-L171) · [页面块间距](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/WorkspacePageContainer.tsx#L5-L25) · [项目行](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/sidebar/SidebarProjectFolderHeader.tsx#L89-L118) · [单行会话](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/sidebar/SidebarThreadRow.tsx#L1744-L1771) · [分组标题](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/settings/settingsLayout.tsx#L236-L262) · [设置行](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/settings/settingsLayout.tsx#L523-L569) · [设置组距](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/settings/settingsLayout.tsx#L657-L664) · [通用表格](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/table.tsx#L5-L62) · [文档块级间距](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/index.css#L1923-L1951) · [文档表格](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/index.css#L2348-L2389) · [圆角阶梯](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/index.css#L303-L308) · [基础半径与表面](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/index.css#L1158-L1171) · [组合接缝](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/group.tsx#L7-L19) · [字族和元信息行高](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/index.css#L177-L199)。

## 2. 组件如何表现

| 组件 | 按 T3 Code 学习的细节 | huhu 交付 |
|---|---|---|
| 按钮、图标按钮、输入框 | 普通按钮窄屏 36px、较宽 32px；字形分别 18/16px，图文通常间隔 8px。紧凑按钮 28px、字形 14px、间隔 6px；微型图标按钮 20px、图形 12px。外边框计入控件高度；输入框内部边缘跟随外缘半径。 | 建立几个有名字的现有控件尺寸，按钮、输入、下拉和搜索同排时上下边齐。主动作、次动作、透明工具按钮与危险确认采用不同视觉权重。图标大小、可见按钮大小、实际点击范围分别标注。 |
| 标签、开关、组合按钮 | 相邻项各自有焦点，连接处只有一道边。开关的轨道、拇指分别表达值和方向；选择状态可以持续辨认。 | `Segmented`、`TabStrip`、筛选与工具组覆盖选中、悬停、聚焦、禁用。关闭标签时焦点回到可继续工作的标签，列表标签的主要文本不移动。 |
| 列表、树、数据表 | 名称对齐、次要信息靠后，hover 或 focus 显示行操作，触摸端操作可直接发现；展开、选中和键盘焦点有各自的表现。 | 复用 DataTable、文件图标、主从面板。确认密集行仍然能准确选中，连续浏览时视觉位置、选择与滚动位置稳定。空、加载、失败、筛选无结果与正常数据各有清楚的行或区域。 |
| 菜单、命令面板、提示 | 菜单行默认窄屏至少 32px、较宽 28px；图文间 8px，图形 18/16px。搜索、动作、快捷键各自对齐。Tooltip 围绕触发锚点淡入，长路径使用等宽及换行。 | 复用现有浮层和焦点管理；验证屏幕边缘、滚动容器、键盘方向键、Enter、Esc、触摸入口，关闭回触发点。菜单和 Tooltip 必须显示在终端、编辑器和抽屉之上且不遮住正在操作的控件。 |
| 卡片、抽屉、对话框、空态 | 卡片外缘一次收口，内部分隔；普通对话框带独立遮罩、圆角和进出动效。紧凑空态为图形/标题/说明/可执行动作，整页空态可留更多空间。 | 在首页卡片、设置、任务详情与新建弹窗分别验证。卡片组内优先共享边界；确认操作和取消位置稳定。模态控制背景和焦点，空态主操作使用现有入口。 |

[按钮全部尺寸与状态](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/button.tsx#L8-L62) · [输入框内外缘](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/input.tsx#L21-L68) · [菜单行](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/menu.tsx#L137-L157) · [命令面板](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/command.tsx#L241-L283) · [提示层](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/tooltip.tsx#L162-L175) · [空态](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/empty.tsx#L5-L52) · [huhu 页面、分区与卡片](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/ui/src/components/PageLayout.tsx) · [huhu 按钮与无障碍名称](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/ui/src/components/ui.tsx#L19-L54)。

## 3. 图标图谱：图案、动作与状态

功能图标沿用 huhu 与 T3 Code 已采用的 Lucide。Lucide 原稿以 24×24 画布、默认 2 单位描边和圆头圆角构成。16px 的显示图形与 32px 的按钮盒分别计量；不要给所有显示尺寸硬设相同的 CSS 线宽。标准工具栏、紧凑行、微型反馈分别以 16/14/12px 为样板，模块功能栏沿用现有 18px 起点，较窄触摸版重新验证。颜色随文字或状态 token，品牌图按来源单独处理。[Lucide 绘制规范](https://lucide.dev/contribute/icons/design-principles) · [显示尺寸与粗指针 44×44 命中层](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/button.tsx#L8-L32)。

| 图案与可点击的原图 | 上游用途 | 对应 huhu 场景与状态 |
|---|---|---|
| [PanelBottom](https://lucide.dev/icons/panel-bottom) / [PanelRight](https://lucide.dev/icons/panel-right)，矩形底部/右侧分别有一道分割线 | 底部终端、右面板 | homecli 工具条按实际面板方向用图，打开态有持续底色与可读名称，工具条位置稳定 |
| [Maximize2](https://lucide.dev/icons/maximize-2) / [Minimize2](https://lucide.dev/icons/minimize-2)，对角箭头向外/内 | 面板放大/还原 | 面板专注模式。原生窗口最大化仍由桌面窗控负责 |
| [ChevronDown](https://lucide.dev/icons/chevron-down) / [X](https://lucide.dev/icons/x)，单折线/交叉线 | 分组展开、标签关闭 | 左侧树展开只旋转一次。关闭在悬停或聚焦时占原槽位；触摸有等效可达入口 |
| [Copy](https://lucide.dev/icons/copy) → [Check](https://lucide.dev/icons/check)，重叠纸张变对钩 | 复制路径的即时成功反馈 | 路径、ID 和允许复制的字段在原位置反馈。失败提示靠近触发器，保持可重试 |
| [Pin](https://lucide.dev/icons/pin) / [PinOff](https://lucide.dev/icons/pin-off)，图钉/带斜线图钉 | 项目固定与取消固定 | 仅用于 huhu 已有对应动作；固定状态可见，触摸不依赖悬停 |
| [Palette](https://lucide.dev/icons/palette) / [Keyboard](https://lucide.dev/icons/keyboard) / [Settings2](https://lucide.dev/icons/settings-2) | 外观、快捷键、通用设置 | 设置侧栏命名与图案成对呈现 |
| [CalendarClock](https://lucide.dev/icons/calendar-clock) / [GitBranch](https://lucide.dev/icons/git-branch) / [FolderTree](https://lucide.dev/icons/folder-tree) | 定时任务、版本分支、工作树 | 自动化内部计划、homecli 分支及工作树；模块入口与内部动作可以有各自的图 |
| [Server](https://lucide.dev/icons/server) / [ShieldCheck](https://lucide.dev/icons/shield-check) / [KeyRound](https://lucide.dev/icons/key-round) | 连接、访问控制、密钥 | SSH 主机、保险箱和凭据的不同层级，敏感值在页面取证时使用测试数据 |
| [Archive](https://lucide.dev/icons/archive) / [Info](https://lucide.dev/icons/info) / [Bot](https://lucide.dev/icons/bot) | 归档、关于、提供商设置 | 收件归档、关于、通用 Agent 配置；具体 Agent 的标志仍由 homecli 适配 |

**现有 huhu 模块图不要失去辨识度。** Tasks 已用 `ListTodo`、Notes 用 `NotebookPen`、Inbox 用 `Inbox`、Mail 用 `Mail`、Ledger 用 `BookOpen`、Automations 用 `Workflow`、homecli 用 `SquareTerminal`、SSH 用 `Server`、Safe 用 `ShieldCheck`、Versioning 用 `History`。实施时逐个登记“现有图、上游类似动作、采用图、尺寸、中文可访问名称、状态及用途”，输出可视图谱。功能入口、文件扩展名、Agent/供应商品牌、虎虎角色分别保留自己的资源归属。可视图谱列出所有真实入口，以上表格给出起点。[自动化注册](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/automations/src/ui/index.tsx) · [homecli 注册](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/homecli/src/ui/index.tsx) · [文件图标](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/ui/src/components/FileIcon.tsx#L95-L129) · [Agent 标志和回退](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/homecli/src/ui/AgentIcon.tsx)。

**上游动作绑定**：[第三方图形与标志](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/Icons.tsx#L429-L476) · [设置导航图标完整映射](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/settings/SettingsSidebarNav.tsx#L96-L119) · [面板方向及最大化](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/chat/PanelLayoutControls.tsx#L112-L197) · [固定操作](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ProjectPinButton.tsx#L36-L66) · [关闭槽位](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/panel-tab-close-button.tsx#L18-L31) · [复制反馈](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/DiffFilePathCopyButton.tsx#L18-L44)。

## 4. 按下、完成、转场和虎虎动物动效

| 触发 | T3 Code 证据 | huhu 行为与验收重点 |
|---|---|---|
| 按下普通动作 | 按下缩至 0.97；带 `aria-haspopup` 的弹出触发器排除这一缩放。键盘有 2px 内焦点环。 | huhu 已有 0.97 按压，补齐菜单触发器和主题状态。一次按下只有一次反馈；按住、松开、拖出取消和禁用均可区分。业务操作仅由事件触发一次。 |
| 复制、切换、展开 | 复制成功同位换为 12px 对钩，约 1000ms 复原；失败在触发器附近显示错误。开关轨道过渡 200ms，拇指平移 150ms，按住时横向伸展 1.1。分组用 12px Chevron 旋转 90°。 | 仅在系统返回成功后展示成功。表格/工具条宽度不随图形互换而跳动。开关始终能读到值；保存失败恢复原状态并描述原因。 |
| 对话框与列表 | 普通对话框 200ms，透明度 0↔1、缩放 0.98↔1；侧栏行进出/排序约 150ms ease-out。侧栏、右面板和终端抽屉默认即时，可在上游设置 0–400ms。 | 沿用 huhu MotionProvider 的 120ms 反馈、180ms 进场、144ms 退场、200ms 同级切换、220ms 位移。高频查看终端等操作先还原可交互性；连续开关与快速重入能中断上一次动画，焦点、选区与 PTY 不被动画重建。 |
| 长时加载、后台 | T3 以可见性、标签页前后台和减少动态偏好共同控制循环。 | 真实进行中的任务保有状态文字。离屏/隐藏暂停装饰，系统减少动态生效时直接交代终态。 |
| **虎虎动物动效** | 在查阅的 T3 Web 工作区、无项目空态与公开资源里未找到可确认的动物角色动画。huhu 自有“虎虎”品牌，是仓库里有来源的橘色虎斑猫。 | **huhu 原创适配**。在带有虎虎标记的欢迎/启动区域，第一次呈现时做一次轻微侧头，建议外层由 0° 到 −5° 再归位，总长 180ms。静止和末帧与现有原图相同。每次进入该欢迎视图最多一次，普通重渲染、鼠标路过、后台事件不重播。若当前入口仅展示横版 Logo，就从既有 mark 资源取角色做在欢迎区域，字标保持稳定。当系统或 huhu 外观选择减少动态时以静态图呈现。不得延迟首次输入、模拟工作进度或在终端循环摆动。 |

虎虎的动画层包在原图外面，保留现有 `<img>` 资源加载方式，验证打包桌面端本地资源与浏览器两条入口。设计稿应同时展示正常和静态版本及首、中、末帧。来源登记沿用项目现有方式。[huhu 品牌组件](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/workbench/src/shell/BrandMark.tsx#L1-L21) · [品牌源目录](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/assets/brand/README.md) · [虎虎角色来源](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/assets/brand/source/prompts.txt#L1-L15) · [T3 无项目空态](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/NoProjectsHero.tsx#L30-L54)。

[点击和键盘焦点](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/button.tsx#L8-L24) · [复制提示时长](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/anchoredCopyToast.ts#L5-L9) · [开关](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/switch.tsx#L12-L32) · [展开箭头](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/collapsible-section-header.tsx#L27-L45) · [对话框](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/ui/dialog-styles.ts#L1-L14) · [列表时序](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/components/Sidebar.motion.ts#L1-L23) · [面板默认行为](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/docs/user/appearance.md#L25-L27) · [可见性策略](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/apps/web/src/lib/visibleAnimation.ts#L10-L42) · [huhu 动效时序](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/ui/src/components/motion.tsx#L7-L21)。

## 5. huhu 当前差距与改动归属

| 现有代码与可核对的例子 | 本次具体改动 |
|---|---|
| huhu 默认正文字号 14px，页面/章节/列表/注释约 24/16/13/12px；间距 4/8/12/16/20/24/32px。外壳定义 56px 功能栏、220px 侧栏和 400px 详情宽。[现有 token](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/ui/src/styles/tokens.css#L10-L66) | 保留现有字阶与密度切换的可调性。先为“行内图文、行内容起点、组距、页边距、表格单元格、工具栏”建立组件角色映射。6/10px 等少数反复出现的值有真实调用方才进共享层。 |
| 默认按钮已有按下 0.97、36px 高、7px 图文间隔；带字按钮内图标 14px，图标按钮默认 16px。[按钮最终样式](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/ui/src/styles/components/btn.css#L45-L72) · [按钮实现](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/ui/src/components/ui.tsx#L19-L54) | 先对齐工具栏、按钮、输入和搜索，再更新所有现有调用点。给带菜单的按钮建正确的焦点/按压状态；对 44px 虚拟触摸热区检查相邻目标交叠，拥挤时调整布局。 |
| huhu 共享 DataTable 默认/紧凑行 36/32px，单元格有 12px 水平内边距的声明；基础表另有首列规则。默认超过 200 个展示行启用虚拟化。[样式与首列](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/ui/src/styles/components/data.css#L1-L85) · [行高、阈值与估算](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/ui/src/components/DataTable.tsx#L62-L118) | 实际量首列、普通列和操作列的 computed style。样板在同一数据集验 199/200/201 个展示行与长列表，检查粘性表头、键盘焦点、列宽拖动、分组与滚动到底。 |
| 自动化样式可找到局部的 7px 导航圆角、18px 间距和 22px 标题；插件中心样式也有独立 7px、9px 圆角。[自动化局部值](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/automations/src/ui/automations.css#L29-L87) · [插件中心局部值](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/workbench/src/shell/shell.css#L5-L56) | 用同一场景并排检查，逐处决定共享或保留例外。只清除被替代的规则，不能把整个仓库的相同数字批量换成同一 token。 |
| 四套主题已有不同字族、圆角、阴影与强调色。例如 Vercel 的控件/卡片是 6/8px，Claude 是 8/12px，中文回退已定义。[Vercel](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/ui/src/themes/vercel.ts#L3-L20) · [Claude](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/ui/src/themes/claude.ts#L3-L20) · [设计系统与生成规则](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/.agents/dev/notes/context/design-system.md#L5-L40) | 以 Vercel 明暗作第一组有标注的对照，以全部四套明暗验收。共享“哪里有边、哪一层该圆、哪些元素对齐”，主题继续决定具体字形、色值与形状。修改主题源与生成器后运行 `pnpm gen:themes`。 |
| 现有 AppShell 接收插件贡献，已有交互设计覆盖焦点、手势、动画取消与性能。[功能栏](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/workbench/src/shell/AppShell.tsx#L232-L251) · [既有工作台动效约定](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/.agents/dev/changes/2026-12-02-workbench-interaction-motion/design.md) | 共享 UI 放 `packages/ui`，壳布局放 `packages/workbench`，业务语义/特定图标留在 `plugins/<id>`。沿用现有 CSS 层序与 vendor 样式边界；通过已有组件实现，避免增加一套全局 reset、UI 库或插件专属按压实现。 |

### 页面接入顺序

| 页面 | 先走通的真实场景 | 看得见的完成结果 |
|---|---|---|
| 工作台外壳、首页、欢迎、设置 | 启动 → 打开 Vault → 切换模块 → 命令面板 → 外观字号/密度/主题 | 顶栏动作、搜索、模块、工作区边缘可预期；品牌静态/动态均清晰，主题和字号切换后无截字。[AppShell](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/workbench/src/shell/AppShell.tsx) · [外观](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/packages/workbench/src/settings/AppearancePage.tsx) |
| homecli、SSH | 切 Space → 打开会话 → 切侧栏与面板 → 回到终端；SSH 打开主机与 SFTP | 标签、路径、工具图与状态同基线；已有分栏、会话历史、连接、终端选区/焦点可用。与当前 Space 设计衔接。[homecli](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/homecli/src/ui/HomecliModule.tsx) · [Space 设计](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/.agents/dev/changes/2026-12-03-homecli-persistent-spaces/design.md) · [SSH 工具栏](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/ssh/src/ui/Toolbar.tsx) |
| Tasks、Inbox、Mail | 主列表选择 → 打开详情 → 完成/归档/回复或取消 → 返回原行 | 长中文标题和日期不会挤走操作；鼠标、键盘与触摸均能找到同一动作，回到原行。[Tasks](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/tasks/src/ui/TasksModule.tsx) · [Inbox](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/inbox/src/ui/InboxModule.tsx) · [Mail](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/mail/src/ui/MailModule.tsx) |
| Automations、Ledger、Versioning | 规则→运行记录；账本流水→筛选→明细；历史→差异 | 共享表格、金额/日期列、状态标签、双表间距、查看与失败状态有一致规则。[运行记录](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/automations/src/ui/RunsPanel.tsx) · [账本](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/ledger/src/ui/index.tsx) · [版本](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/versioning/src/ui/VersioningModule.tsx) |
| Notes、Safe、插件中心、能力网关、健康中心 | 阅读长文表格 → 打开图片/浮层；锁定保险箱；开关插件；查看网关与诊断状态 | 阅读区留白适合多行文本；共享表单与反馈覆盖其它系统页面，现有徽标、锁定状态和专属编辑器样式归属清楚。[Notes](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/notes/src/ui/NotesModule.tsx) · [Safe](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/plugins/safe/src/ui/SafeModule.tsx) · [已有屏幕索引](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/tests/visual/screens.ts) |

## 6. 实施与验收

1. **冻结参照和现状**。在本次 Change 的 `source/` 记录本 Issue、固定提交、截图出处及以下口径。用同一 Vault、窗口、DPR、缩放、字体、主题和输入方式取 huhu 基线。标注顶栏基线、表头、首列、两个相邻表、设置组、图标盒与命中框；记录源码值、实际计算值与有意适配值。既有规范在 [项目开发资料导航](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/.agents/dev/AGENTS.md)。
2. **完成一份可交互的设计样板**。覆盖工作台/homecli 工具区、设置分组、自动化/账本双表和品牌欢迎态。附带图标图谱、普通/紧凑/触摸对照和按下、成功、失败及减少动态演示。样板在 Change 内用于开发，不新增用户需要维护的产品入口。把可复用规则补入已有长期设计规范。
3. **先改共享组件，再接入消费页面**。主题、尺寸、控件、图标槽、动效策略就位后，先在设置、homecli、数据表三个类型上验证；再按上表覆盖其余模块。记录保留的例外及理由，如文档表格、Agent 标志、原生窗控。CSS 重构和有意视觉变更分别核对，使意外漂移可追溯。
4. **评审与交付**。同屏截图、热点示意、连续帧、最终差异清单关联对应页面和提交。长期保留规则与结论，临时录屏/性能 trace 按仓库约定保管。设计中有意调整的区域须能定位到具体规格或组件状态。

**可观察的完成条件**

- [ ] 同一页面并排标出图标与文字、标题与说明、表格单元格、双表、设置组五种距离；每项给上游来源、双方取值和差异原因。CSS 可直接表达的固定几何，在相同字号和默认密度下对已采纳的 huhu 设计值以 1 CSS px 为允许舍入误差。字形光栅化用同平台图片辅助，不把抗锯齿色差判为间距错误。
- [ ] 组件样板覆盖普通、hover、键盘 focus-visible、pressed、selected/open、disabled、loading、成功与失败的适用状态。组合按钮/内嵌卡片放大查看没有双边、错误角或焦点环被裁断。触摸工具命中区至少 44×44 CSS px，且边界处点击能命中预期动作。
- [ ] 每个实际模块入口和重复动作可在图谱定位到中文名称、图形、尺寸、所属位置和替代/保留理由；图标按钮有可读名称、纯装饰图标从无障碍树中隐藏。供应商或文件图标在未知类型时可回退。
- [ ] 在默认、紧凑和用户可选字号上下限检验中文双行、混合英文路径、时间金额及键盘快捷键。一般内容可自然换行；横向溢出局限在表格/终端等指定区域。核对四主题明暗、项目已有正文与次要文字对比度测试。
- [ ] 键盘、鼠标和触摸均验证打开/关闭、取消、快速重入、Tab/Esc、返回原焦点。真实复制成功后换对钩，失败可见且可重试。品牌动画只播一次，系统或 huhu 开启减少动态时为静态、窗口隐藏时无持续播放。检查打包桌面端的猫标实际可见。
- [ ] 用现有 10 个桌面宽度计算样式矩阵，并补手机/临界宽度 320、390、819、820px；代表性桌面宽度含 1280、1440px。huhu 的 H5 通过共享响应式界面验证。独立 Web 部署和手机服务连通由 #21 提供，两个 Issue 共享前端验收样例。
- [ ] DataTable 在虚拟化阈值两侧、滚动到底和列宽拖动后均无错行、遮挡或焦点丢失。homecli、SSH 的终端可以持续输入，并验证编辑器中文输入与选区、表单草稿、浮层层级和原生窗口操作。
- [ ] 复用已有动效预算协议，固定夹具、预热后每场景采样 20 次。60Hz 下首次可见反馈 P95 ≤100ms，超过 33.4ms 的帧占比 <5%，动效自身引起的 >50ms 主线程长任务为 0。这些是后续验收目标，当前尚未测量。[现有采样与性能预算](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/.agents/dev/changes/2026-12-02-workbench-interaction-motion/design.md#L33-L41)
- [ ] 在基线运行 `pnpm visual:baseline t3-ui`，候选版用同名 `pnpm visual:compare t3-ui`；纯整理部分视觉等价，有意改变的部分逐项核对后建立新基线。开发阶段跑受影响的定向测试，最终按仓库约束串行验收。已有视觉路径以外的欢迎态、真实终端、失败或触摸场景补取证。[视觉命令](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/scripts/visual.mjs) · [宽度矩阵](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/tests/visual/widths.spec.ts) · [项目约定](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/AGENTS.md)

### 与既有工作的关系

- 已完成 [#14 工作台与浮层](https://github.com/NAMEWTA/huhu/issues/14)、[#16 自动化](https://github.com/NAMEWTA/huhu/issues/16)、[#19 homecli](https://github.com/NAMEWTA/huhu/issues/19)、[#20 SSH](https://github.com/NAMEWTA/huhu/issues/20) 提供业务和交互基线。本项负责跨插件设计细节。
- [#21 Web 与手机 H5](https://github.com/NAMEWTA/huhu/issues/21) 负责共享工作台的宿主与部署能力。本项负责视觉密度、响应式排列、命中区域和交互反馈，可在已有渲染入口先实施。
- 移植具体代码或资产时在复用记录注明固定提交，沿用项目 notices 流程。T3 官方图片作为设计参照，面向用户的应用图标、名称和角色使用 huhu 资产。[上游代码许可](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/LICENSE) · [上游品牌说明](https://github.com/pingdotgg/t3code/blob/5c9b36d97d1b41777f054ab7707557b455fa5771/TRADEMARK.md) · [huhu 第三方来源](https://github.com/NAMEWTA/huhu/blob/9b054b108a79f92a0f6e3a9ed6d1a6d22c52945b/THIRD_PARTY_NOTICES.md)。

**本次调查的证据范围**：两份固定源码、上游产品图与文档图、huhu 现有设计/动效规范和视觉测试入口。本文的量值来自源码与明确的单位换算。两款应用在同机同视口的运行时逐像素比对、真实触摸取证和性能采样属于上述实施验收。
