# 设计方案

[离线工作台](prototype/index.html) · [当前版本与走查](prototype-review.md) · [规格 A01–A09](spec.md#issue-完成条件逐项验收)

## 并排走查

入口默认显示当前 huhu 和目标设计，宽度低于 1100px 时上下排列。两侧复用同一组视图和状态，从任一侧切模块、开面板或操作已列出的产品控件，另一侧跟随。并排以各列可用宽度为上限，单页使用完整预设宽度。每页「本页变化」列出前后样式和规格条目，点击在两侧标记对应区域。需要观察折叠面板时，条目会先展开面板。设置画布宽度、表格行数和故障模拟在产品外的「场景控制」。当前模式的布局与尺寸取源码和上一轮原型重建。

[`#preview-gallery/#scene-controls/.changes`](prototype/index.html) · [`comparisonChanges/chooseComparison/setupComparison`](prototype/review.js)

## 外壳、工具栏和命令

标题栏保留拖动区、功能按钮及原生窗控界线。56px 功能栏只承载工作台导航，标签栏承载已开功能和关闭。模块入口以现有注册/可见性排序，图案和中文名称由贡献提供。外壳 ≤819px 用共用左侧抽屉进入工作台导航、homecli 会话、SSH 主机或设置。触发按钮在标题栏或模块头，打开聚焦可见的当前项，背景不可交互。点击遮罩、Esc、关闭按钮或选择条目后关闭并把焦点还给入口。减少动态时立即显隐。工作区页左右 20/24，窄手机 12，标题、工具、主内容从同一边线起。标题栏和主工作区的 gutter 各自属于所在区域。原型窗控是位置占位。

统一普通控件、按钮、下拉和搜索的高度角色。普通控件在所在工具容器 ≥820px 时为 32px，较窄为 36px，SSH 带搜索框时允许行内换行。主机、地址和时间用 Server、Globe、Clock，文件列表单独沿文件类型映射。命令面板用搜索框、固定图槽、弹性名称、对齐快捷键。方向键改活跃项，Enter 激活，Esc 回原触发点。生产从现有 AppShell、搜索入口、Toolbar 和弹层恢复协议演进。原型命令面板以原生 dialog 和 listbox 演示，菜单由原生 Popover 或受控定位保留回退。

[壳 `#workbench/.titlebar/.shell`](prototype/index.html) · [布局 `#workbench/.huhu-control`](prototype/workbench.css) · [SSH `sshView/sshResults`](prototype/views.js) · [`openPalette/openNav`](prototype/app.js)

## 会话、标签与主从

Space/会话行由固定图标、可缩短的标题、可替换的尾部元信息与操作组成。保留长标题的完整名称，时间用固定数字，hover/focus 时在尾部位置显露操作。触摸直接显示操作。分组只旋转一个 12px ChevronDown。关闭标签的可见图 12px，按钮槽在标签共享底色内，显露时原盒不移动。触摸持续可见。窄屏激活标签滚入完整可见区，前缘仅部分出现的标签文字淡出。键盘关闭后优先邻近仍可继续的标签。已有多选、危险关闭影响和宿主终端断连边界继续由 TabStrip 和 homecli 处理。

布局动作的 API 由现有页面提供已开启状态和对应目标 ID。PanelBottom、PanelRight 表达不同方向，Maximize2/Minimize2 仅表达面板专注。新增分栏仍用 Rows2/Columns2。项目、会话、目录和文件的动作留在 homecli 或 SSH，Pin 只应用已有固定能力。通用反馈在允许复制的路径读取真实结果。一个尺寸固定的 Copy/Check 插槽，成功停留约 1000ms，失败给近场错误及再试入口。390px 路径保留末段，同行复制，状态反馈可另占一行。正文与命令输入共用边线。右侧工具分为工作区文件、Git 变更和预览与审查，三组在同一外框内且只在相邻组间分隔，头部用固定图槽、弹性标题和末端列。底部终端获得稳定内容区、与右侧相同的头部体系。输入样例按会话保存，复制结果由原型模拟。

[`homecliView/tab/panelHeader`](prototype/views.js) · [`copyPath/reduce`](prototype/app.js) · [`close-session/open-session`](prototype/model.js) · [`.agent-space-tree/.terminal-input/.right-tools/.session-tabs`](prototype/scenes.css)

## 设置组与外围

在现有 PageLayout 的内容层使用同一设置组和设置行结构。组接标题、可选说明及行。行接标题、说明、控件、可选状态和异步错误反馈。同组共享一圈边和逐行分隔，在四主题中均为固定 12px 外角，行直角。组间 32、组标题到内容 10、标题说明 4，行上下 12、左右 12/16。行容器宽达 32rem 后标签和右侧控件并排，间距 32，对齐整组输入起点。窄布局纵向排列，中文版不强行保持单行。使用容器 CSS 保持 DOM 次序，并在原型在场景控制提供可拖宽度控件便于在同窗口验证阈值。

「界面密度」使用原生单选组和分段外观，默认、紧凑、触摸共用外观状态，直接替换原紧凑列表开关。默认、紧凑数据行 36/32。触摸时普通控件和列表行可见高度 44px，普通图形 18px，适当放大控件之间的空隙。粗指针另留 44×44px 点击区域，不替用户切换密度。演示条密度等同设置选择，保存失败给出原因，保留原来选项。

[`settingsView/densitySelector`](prototype/views.js) · [`saveDensity/measureSettings`](prototype/app.js) · [`.setting-group/@container setting/.density-options/.segmented`](prototype/scenes.css)

## 业务数据与阅读表

DataTable 的输入保持列、可选组、选中键、标识、行操作、空/加载语义及虚拟化阈值。增加可复用密度规格及表头、单元、组行、操作列各自的测量。40px 表头，普通列以 8px 留白，首列使用同边。操作位置固定，金额右齐、时间和金额等宽。在目标 36/32 等高度开始，按实际单元格盒、用户字号、触摸动作及测量结果更新估算。在 390px 保持列头完整，横向滚动限定在表框内。最后一行不另画第二道线。同级外框间距 24，设置组 32。空显示来源提示、过滤空可清除、失败重试、加载有状态文字。原型可切 199/200/201，以简化的窗口化和两端占位演示，生产仍走 TanStack。

Notes 阅读把表作为段落内容，14px 默认，单元 7.2/12，表头 8.8/12 和 600。首末列贴段落边，混排路径允许换行，换行格顶齐。可编辑表、Markdown 源视图、编辑器操作和浮层隔离沿现有接口与 CSS 层。暗色和大字号一并看实样。适用虚拟化、表列 resize、滚动与焦点的验证详见 A07。

[`tablePage/tableBody/notesView`](prototype/views.js) · [`paintTable/setColWidth`](prototype/app.js) · [`.data-pair/.table-scroll/.reading-table`](prototype/scenes.css)

## 组件变体与焦点

场景切换和打开详情时，程序化焦点仍移到相应标题。仅关闭作为程序化焦点目标的标题描边，Tab 控件和方向键操作的菜单项仍显示键盘焦点环。

| 角色 | 拟在现有组件增加或统一的语义 | 接缝、焦点和反馈 |
| --- | --- | --- |
| Button / IconButton / Select / SearchBox | 普通、紧凑、微型视觉尺寸共用命名。普通 36/32、紧凑 28、微型 20，按 D2 区分工具角色，带字图和独图 18/16、14、12。Button 继续有主/次/透明/危险、加载。IconButton 要求中文名称并保留 title 策略或更丰富的 Tooltip。 | 同排 border-box 统一，焦点可见，常规按下 .97，aria-haspopup 尺寸不动。指针/键盘行为共用当前业务事件。粗指针保 44px 且不重叠。 |
| 组合与嵌套 | Segmented、TabStrip、相邻控件的圆角由外缘决定，焦点可叠层。内嵌装饰在共圆心范围用 `max(0px, radius − inset)`。 | 组合只画一道相邻边。8→7 示例与主题角分别可放大。内层按钮独立摆放保自身角。 |
| 菜单、命令与 Tooltip | 封装现有 Popover/Dialog 行、图文对齐、命令键、查看长路径。菜单 32/28 与适当地触屏可交互。 | 锚定、避边、遮盖层和滚动区域都要实际验，方向键、Esc、Tab、回原触发点与无匹配状态。Tooltip 无交互、可停留、可退出。 |
| 标签、开关与进度 | 现有 TabStrip、Segmented、Badge、Banner 承载状态，等待用状态文字。状态标签颜色随主题。 | 当前值、焦点、禁用原因及错误彼此独立。禁用的状态按钮仍保信息，不再次触发。 |
| 空态、抽屉、对话框、卡片 | 维持现有 PageLayout、EmptyState、Dialog/SlideDrawer，提供紧凑、全页空态两种密度。 | 组的边线/阴影随主题，分隔线只表达组别。对话控制背景、取消和返回焦点，主要操作成功后复用业务反馈。 |

按压状态矩阵包含静态对比与真实触发，异步示例使用可选模拟失败。图谱使用当前/目标选择切实际图案、分组过滤及 44px 边界，涵盖照样显示的品牌、文件和首字回退。

[`componentView/iconView/iconRows`](prototype/views.js) · [`showFloating/dismissDialog`](prototype/app.js) · [`.demo-matrix/.round-example/.atlas-table/#overlay/#floating`](prototype/scenes.css)

## 空态用途

| 情况 | 表现 | 行为 |
| --- | --- | --- |
| 紧凑空态 | 列表、表格、侧栏、面板内一枚图和一句陈述 | 原始为空使用既有创建或打开入口。筛选无结果使用「清除筛选」。失败说明原因并给「重试」。至多一项动作。 |
| 整页空态 | 模块首次使用或整个工作区为空，内容区域居中 | 给当前模块既有的创建或打开入口。 |

表格加载仅有读取状态。双表空数据演示分别通往「新建计划」与「记一笔」。组件样板在走查区域标注两种用途。

[`tableBody/componentView`](prototype/views.js) · [`.inline-empty/.empty-pair`](prototype/scenes.css)

## 交互动效

| 触发 | T3 参考 | huhu 落点 |
| --- | --- | --- |
| 工具反馈、展开和局部回执 | 按压 .97、内焦环 2、Chevron 90°、复制约 1000ms | `MotionProvider` 的 120ms 反馈。成功、失败和默认表面在状态文本上表达。 |
| 进出、工作区切换 | 列表 150ms ease-out。面板默认即时，0–400ms 可配 | 180ms 进入、144ms 退出、200ms 同级切换、220ms 位移。高频面板先完成状态切换，必要才做空间过渡。 |
| 普通对话与分栏 | 200ms alpha 0↔1、scale .98↔1 | 对话 200ms 使用现有同级时序值，左侧导航抽屉 220ms 位移，隐藏和关闭取消在途的装饰。快速重入保守卫、焦点和草稿。 |
| 共享动态偏好 | 可见性和 reduced 控制装饰循环 | 基于 Huhu AppearanceController＋MotionProvider，系统优先。窗口隐藏时停装饰，减少动态直接呈现终态。真实加载、进度有文字。 |



产品中左侧导航抽屉覆盖整个视口，继续复用 SlideDrawer。离线原型在每个模拟设备的 `#workbench` 内定位并裁切面板与遮罩，动画从设备框左缘开始。框内 `<dialog>` 用 `show()` 打开，设备背景设为 inert，Tab 和 Shift+Tab 在抽屉内循环。演示控制条和并排的另一设备仍接受独立操作，因此原型没有声明整个文档为模态。选择、Esc、关闭按钮或遮罩关闭并回焦。场景或视口切换使入口消失时关闭旧抽屉。页面和系统的减少动态偏好均可即时显隐。[框内结构](prototype/index.html) · [尺寸和遮罩](prototype/scenes.css) · [打开与回焦](prototype/app.js)

当前 huhu 对照以现有源码为依据。外观页保留 ChoiceSwitch 的「紧凑显示」与 36rem 纵排，设置分类仍由工作台侧栏控制，homecli 使用行内侧栏。工作台保留已有的标题栏导航，SSH 在模块宽度不超过 900px 时保留已有的「主机目录」抽屉。并排演示的触摸档只改变目标侧视觉密度，当前侧按默认行高呈现。[AppearancePage](https://github.com/NAMEWTA/huhu/blob/ee8eb4b6f69d6b4a2d022c055a8cd02e89c489ed/packages/workbench/src/settings/AppearancePage.tsx#L88-L105) · [AppShell](https://github.com/NAMEWTA/huhu/blob/ee8eb4b6f69d6b4a2d022c055a8cd02e89c489ed/packages/workbench/src/shell/AppShell.tsx#L333-L396) · [SSH 主机目录](https://github.com/NAMEWTA/huhu/blob/ee8eb4b6f69d6b4a2d022c055a8cd02e89c489ed/plugins/ssh/src/ui/SshModule.tsx#L789-L798)

[`openNavigationDrawer/selectNavigationItem/dismissNavigationDrawer`](prototype/app.js) · [`#navigation-layer/@keyframes navigation-in`](prototype/scenes.css)

## 层级和边界

- `packages/ui` 管共享 tokens、主题生成、组件尺寸与语义、图槽、ARIA、浮层、DataTable、动效。沿用现有层序和既有库，保留 vendor 下的编辑器/终端隔离。
- `packages/workbench` 管 56px 功能栏、侧栏与标签壳、宿主窗控、命令目的地、欢迎/品牌和系统设置入口。业务都从贡献注入。
- `plugins/<id>` 管状态、资源、特定图示和各模块保存、连接、快照、权限。装饰边和公共行为使用 shared UI。作用域内有依据的光学/内容例外留本模块。
- 横跨 Web/桌面的容器与 reduced 策略以 Baseline Widely available 实现。可选 Popover top layer 由能力检测及定位/关闭 JS 适配。原型用 showModal/close 与 CSS 动画以覆盖较广浏览器。现代能力依据及差异在 [reuse.md](reuse.md)。

