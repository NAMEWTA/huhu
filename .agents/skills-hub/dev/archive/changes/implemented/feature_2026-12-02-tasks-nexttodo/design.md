# 把 NextTodo 的待办页放进 Huhu 工作台

桌面上保留原件「左侧找范围，中间选任务，右侧处理当前项」的走向。打开「接下来」时先读日期与截止分组。打开任务后仍看得见前后的列表。两种动作始终分得清楚，行首完成圆圈操作任务，点标题只开详情。可把[原件桌面画面](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/docs/images/desktop-light.webp)与[原型入口](prototype/index.html)并排，点「核对首页文案」进入相同三栏状态。

| 原件可见特征 | Huhu 的界面落点 | 原型 v1 定位 |
| --- | --- | --- |
| 日期在标题上一行，筛选在标题右侧，胶囊形快速添加紧贴标题下方 | 添加栏与分组列表独立。根/当前分类按钮显示录入归属，详细新建用现有任务编辑器承接 | [renderHeader、nextPage](prototype/app.js) · [快速添加、分区滚动](prototype/style.css) |
| 左上搜索，主导航接下来/已完成/日历。下面可折树及计数 | 宿主名称 Huhu、插件名任务。左树标题「分类文件夹」，根目录就是无 folderId 的归属。点击父项看本层，筛选父项含子树 | [renderNav、folderPage](prototype/app.js) · [分类操作 alterFolder](prototype/actions.js) |
| 组标题整行可折，行首圆圈、单行标题、次行路径/截止/关系。行尾看后续 | 逾期红、今日警示色、可做实圈、等待虚圈、完成打勾划线。分类色用在夹图标，状态同时有形状或文字。可派发项多一个短的 Agent 摘要 | [check、row、chain](prototype/app.js) · [行样式](prototype/style.css) |
| 右栏顶部勾选和标题，下面圆角属性区和描述、前后关联 | 点击分类定位左树，点击属性编辑，滚动见提醒、Agent、评论和创建来源。只给 Agent 执行对象显示执行资源和受理信息 | [renderDetail](prototype/app.js) · [编辑、提醒与回执](prototype/actions.js) |
| 文件夹页列表和关系图切换，批量选择替换工具条 | 列表侧画依赖轨道，图中横排或纵排。两点连线、自环/长环提示、跨夹节点点开同一详情。选择模式点行选中、可取消 | [folderRails、graphPage、drawLines](prototype/app.js) · [batchAction、attachLink](prototype/actions.js) |
| 日历月格和选中日的内容在同一页面 | 截止日、完成日分别有标记，选日添加即带入，选一行仍开相同详情 | [calendarPage、renderHeader](prototype/app.js) |
| 表单、筛选或删除确认占焦点，返回后继续工作 | 只读禁写，冲突保留输入。有「看全部」的筛选空态、错误重读、撤销和按原回执核实。原型「演练」提供外部写入及时间推进 | [dialog、filterDialog、demoPanel](prototype/actions.js) · [实际操作记录](prototype-review.md) |

### 尺寸、主题与键盘

NextTodo 左栏标准 272、范围 200–400，右栏标准 400、范围 320–600，中栏至少 320。Huhu 现有 `--sidebar-w` 为 220、`--detail-w` 为 400。本稿把插件的实际容器宽度作为断点。≥980px 支持三栏。680–979px 保留左树，中栏在列表/详情之间切换。<680px 一次显示列表、树或详情之一，返回定位原任务。桌面可收起左栏、拖动分隔线、双击复位。方向键每次调 16px，Home 还原标准宽度。窄屏沿用 Huhu 单栏返回，代替原件手机的半屏手势。分隔线见 [原型布局](prototype/index.html) 的 `#sidebar-edge` 和 `#detail-edge`、[宽度计算](prototype/app.js) 的 `sizeColumns` 与[指针及键盘处理](prototype/actions.js)。长标题在行内截断、详情允许换行，标签与辅助动作可折行，过多图节点在图内滚动。[上游栏宽](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/views/columns.ts) · [Huhu 尺寸](../../../../../../../packages/ui/src/styles/tokens.css)

复刻原件的行层次、圆角组、轨道和疏密。色值和字体来自 Huhu 主题，原型使用 Claude 的 `--bg`、`--sidebar`、`--panel`、`--selection`、`--success-text`、`--warning-text`、`--danger-text`。图标来自仓库使用的 Lucide，标志取自现有 Huhu 资产。原型资源在本目录内，无远端字体或脚本依赖。产品实施用 `@huhu/ui` 和 `@layer modules`，Web 使用宿主接口，Electron 桌面能力经现有 preload。[主题源](../../../../../../../packages/ui/src/styles/themes.generated.css) · [原件行和分组样式](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/styles/lists.css)

完成圆圈与标题可分别聚焦。Space 勾选，Enter 打开，Esc 逐层退回。新增、删除、连线与移动都提供键盘可达入口。只读或加载失败时保留说明，主题切换保留任务选择，减少动效模式可直接看到终态。全局时区未就绪时，产品呈现现有工作台时区状态与重试。不把未知日期归为今日。[可打开的页面](prototype/index.html) · [当前宿主入口](../../../../../../../plugins/tasks/src/ui/TasksModule.tsx)

### 动效

Tasks 采用[工作台动效规格](../feature_2026-12-02-workbench-interaction-motion/spec.md#全工作台适用规则)，调用动效 Change 在 `packages/ui` 交付的原语，不另写一套（[批次 B1](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b1)）。具体落点如下：

- 接下来、已完成、日历、文件夹、搜索之间，以及文件夹内列表/关系图之间切换时，200ms 交叉渐变（03）；
- 容器窄于 980px 时，列表到详情推入，返回时回位，并保留原行焦点和滚动（01/15）；
- 筛选、详细新建、分类菜单与外观设置居中弹出，快速添加仍是行内胶囊（05）；删除分类、删除任务和批量删除走居中确认（07）；
- 夹内排序和分类树拖放沿用上游逻辑，拿起时浮起、其余行让位，触屏长按手柄 280ms（14）；
- 触屏左滑只揭示删除（13），右滑超过 90px 完成并照常可撤销，不设开关（[批次 Q4](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#q4)，规格 S4「触屏行手势」）。

减少动效时直接到终态。[原型 v2 动效层](prototype/motion.js)

### 分类操作的复刻尺度

空夹、嵌套、改名、移动、排序，以及将整套流程复制为重新打开的任务，都是本期分类能力。14 种预设色、自定义色、40 个图标和默认外观来自原件。在 Huhu 保留分类可辨性，并用文字路径支持相同颜色的分类。现有纯文本标签继续用作跨分类的自动化筛选。工程验收时对照原件的分类菜单、模板内 ID 映射及边的去留。[颜色与图标](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/views/folder-look.tsx) · [复制子树](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/apps/web/src/domain/copy.ts) · [分类行为契约](spec.md)

### 需要实际产品承接的地方

原型里模拟一个 Vault 和一台 Agent。真实目标选择、绑定、问答、结果递送、MCP 授权、Markdown 编辑/双链导航、原生回收站、提醒中心依旧有现成产品页面，未来实施要从新详情继续可达。原型可以审阅入口和数据变化。这些系统的真实运行证据须由各自票据提供。参考与本版的对照方法在 [原型走查](prototype-review.md)，复用代码的具体出处在 [复用台账](reuse.md)。
