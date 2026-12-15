# 行为契约与验收

[P7 版本和确认范围](prototype-review.md) · [产品目标](brief.md) · [审计编号](audit.md) · [可量测设计](design.md) · [逐段动效](motion.md) · [交互入口](prototype/index.html) · [场景操作索引](screens.md)

## 范围与验收方式

用户希望把 Huhu 打开后第一眼、连续操作和详情展开都做得更轻、更清楚，重点解决工作台按钮过大，同时保留所有功能。本轮只提交一份独立 Change 和原型。下列条款是设计及未来验收依据，已做过的走查和未做的验证在[走查记录](prototype-review.md)中分开列出。 **以下 J01–J20 同时约束后续产品。** HTML 使用模拟资料和本地状态，涉及引擎、跨端、系统、外部服务和专业工具的验收仍须在产品内完成。P7 的实际表达和限制见[原型说明](prototype/README.md)。

- **对照版本**　[4b3e1ad5c](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11) 是原始审计快照。12 月 13 日按 `main@bb0e2d7c4` 复核了七项整合后的能力、宿主和输入约束，差异见[整合决定](decisions.md#d20-跨-change-的体验与功能)。实施以届时可运行代码和已采纳的领域规格保全功能。其他 Change 的可见效果均按本设计和[实际确认范围](prototype-review.md)对齐。
- **用户已明确实施原则**　功能保持一致，布局和交互以用户确认的原型与文档为准。已确认的页面、状态和交互“有就要做”。主路径、打开后的布局、局部反馈、时间次序、返回、异常和减少动效均在范围内。禁止仅交付静态终态、以通用淡入代替指定动作、静默删减或改变原命令。
- **本版已确认**　用户已确认全部原型，[P7 确认记录](prototype-review.md#用户反馈与决定)覆盖 23 组 276 个入口及其交互。尺寸取同一状态的原型实测，动作对照 [M01–M05](motion.md) 与[设计令牌](design.md)。录像用来确定表现，不添加录像中的业务。
- **可重复起点**　直接打开 [prototype/index.html](prototype/index.html)。在「场景」搜索页面或点击下方分节链接。重置数据会还原初始工作台。刷新将重新生成当前场景。
- **证据定位**下文 UI 标识指业务 test id、可访问名称或稳定类名。代码路径相对仓库根。 `W/` 表示 [packages/workbench/src/](../../../../../../../packages/workbench/src/)，`P/模块/` 表示 [plugins/](../../../../../../../plugins/) 内对应模块的 `src/ui/`。通过[入口](prototype/index.html)访问所有场景。[启动逻辑](prototype/js/boot.js)负责初始渲染，[共享控件](prototype/js/core/controls.js)定位页面容器，[场景切换](prototype/js/review/scenes.js)调用各页登记的 `sceneHooks`。下文按职责列出原型脚本与样式。
- 具名示例之外的动态插件菜单、选区工具、拖动、上下文操作和条件分支同样保留。对任意视口，若原入口自然折叠，须存在同等可达路径。不能靠吞掉点击、静态替身、虚假成功、隐藏错误或删除操作来达成视觉一致。

## J01　启动到切换资料库

**入口**　[启动](prototype/index.html#start)、[导览](prototype/index.html#start-tour)、[切库](prototype/index.html#home-switch)。对应 A01、A12。UI 由 `W/launch/LaunchPage.tsx`、`W/shell/VaultSwitchDialog.tsx` 负责。P7 对应文件为[commands.js](prototype/js/core/commands.js)、[home.css](prototype/css/home.css)，定位到 `launchPanel`、`actions.tour`、`changeVault` 和 `.launch-card`。

1. 选择打开文件夹、示例、新建空白或导入包，进入各自原有入口。原型用内置资料库列表代替系统目录选择器。取消不产生新资料库；忙碌期间防止重复操作，读取失败看得到对应提示。
2. 本次运行有最近记录时，名称和可辨识路径同时可见，点击同一项只触发一次打开。没有最近记录时主操作仍居于首位。
3. 导览打开后当前步骤可知。上一步、下一步、圆点、方向键、跳过或完成维持当前逻辑，结束归还焦点。打开真实资料库后由 `engine-state` 反映加载、就绪和异常。
4. 桌面 `vault-name` 可切换。Web 显示当前名称与现有退出路径，不露出桌面专用目录选择能力。切库前依原流程处理编辑、布局草稿和未完成输入。

## J02　外壳、导航与快捷操作

**入口**　[工作台](prototype/index.html#home)、[命令](prototype/index.html#home-command)、[通知](prototype/index.html#home-notifications)、[移动抽屉](prototype/index.html#phone-drawer)。对应 A02、A04、A12、D01–D05。UI 查 `W/shell/AppShell.tsx`、`ShellBars.tsx`、`QuickCapture.tsx`。P7 对应文件为[shell.js](prototype/js/core/shell.js)、[commands.js](prototype/js/core/commands.js)、[shell.css](prototype/css/shell.css)，定位到 `header`、`nav`、`searchCommands`、`actions.capture` 及 `.tabsbar`。

| 触发 | 状态与结果 | 返回、异常与边界 |
| --- | --- | --- |
| M05 顶部标志、上组和底组 | [功能栏](prototype/index.html#home)保持全高，标志开应用菜单，圆角底片定位到当前项。邮件点和未读数同源。悬停、聚焦均可查看名称 | 靠底组独立滚动，键盘可进入。Esc 隐藏提示。切换主题与明暗同步更新栏底、标志、常态与选中图标、底片、焦点和名称提示。栏宽与位置不动，停用模块不留空位。触摸与窄屏分别放大、改用抽屉 |
| 图标栏选择模块或从抽屉选择 | 当前模块、页签和模块内选中项一致；在窄屏先关抽屉，再执行目标的离开检查 | 已打开同一页时沿用现有聚焦策略。模块有草稿时不得跳过保护 |
| 页签、关闭、更多、打开功能标签、侧栏开关、聚焦模式 | 保留已固定状态、顺序、未保存提示与页签溢出；最右工具不覆盖页签 | 多行模式可用，回到单行后仍能找到当前页。焦点不能落在隐藏标签上 |
| 名称搜索、Ctrl + K、键盘导航、Enter | 搜索真实模块、命令和索引内容，当前候选可见，允许定位内容 | 无结果可修改关键词。Esc 先关搜索，再回原控件。合成输入不提前提交 |
| Ctrl + Shift + N 和[快速捕获](prototype/index.html#home-capture) | 空白禁用收集，Shift + Enter 换行，Enter 或收集提交，成功清空并可去收件箱查看 | 取消后重开保留本次草稿。失败说明原因并允许更正重试，已有模态层时不再开第二层 |
| 明暗和通知 | `theme-toggle` 触发原主题更新，`bell` 展开通知。二者有分离的点击框 | 消息空态、已读未读与跳转保留。引擎异常必须露出可读状态和可用恢复动作 |
| 调整宽度与抽屉返回 | 可拖边界只作用于该栏。键盘方向与原步长、最小和最大值一致 | 调窄后不能剪掉关闭入口。恢复默认宽度后重新测量图表、网格和终端 |

## J03　从工作台继续工作

**入口**　[默认板](prototype/index.html#home)、[今日任务](prototype/index.html#home-today)、[计时](prototype/index.html#home-timer)。对应 A03–A08。UI 查 `W/home/HomeModule.tsx`、`HabitsCard.tsx`、`FocusCard.tsx`、插件本身提供的卡片。P7 对应文件为[cards.js](prototype/js/workbench/cards.js)、[widgets.js](prototype/js/core/widgets.js)、[home.css](prototype/css/home.css)，定位到 `pages.home`、`renderCard`、`.metrics`、`.home-entry` 和 `.card-center`。

- 欢迎区打开 HomeCLI、关闭欢迎卡，分别检查跳转与当前可见内容。「新建」直接进入知识库，保留原有不可用条件。关闭单张欢迎卡不能重置其他卡。
- **M03**　[右下加号](prototype/index.html#home-quick)只复用快速捕获、新建任务、新建笔记、记一笔。沿用对应模块的可见性、授权、校验、草稿与保存回调。加号与「新建」共享主色。胶囊常态、悬停、键盘聚焦、按压和反向过程按[当前配色](design.md#全高功能栏和局部强调)显示。关闭入口或表单后焦点有去处。可中途反向，外点不误触已收回选项。编辑、专注、无可用项时收起整组。
- 四个[模拟动作](prototype/js/core/commands.js)与产品入口的对应关系见[M03](motion.md)。复用表单，避免重复创建。以[真实新库](../../../../../../../tests/e2e/workflows/plugin-cold-start.spec.ts)和显式启用全部模块各走一次，分别核对侧栏、加号和卡片。新库只默认启用 Automations、Notes、Tasks，不能照搬演示用的全开状态或固定数量。
- **M02、M04**　工作台和目录只在靠近指针的边界取光，拖拽、触屏和键盘不依赖边光。「全部 / 今天」移动选中底片，标题与行不横移。只让变化的数值和标记反馈，计时依据真实经过时长。卡片文字、选区和控件命中不受装饰层影响。
- `card-open`、`card-notes`、`card-inbox`、`card-plans` 依次进入任务、知识库、收件箱、自动化。数量来自同一资料库，读取中与错误不能误报为零。
- 我的任务中，“全部 / 今天”只改变卡内范围。完成按钮影响对应记录，打开按钮指向该任务，添加与查看所有任务留在原位置。无任务时仍能新建。标题、来源文件夹、到期日、类型与依赖提示不能相互覆盖。
- 最近笔记中点击真实笔记进入相应文档。摘要与路径帮助区分同名文件。标题超长时完整内容可从详情查看，底部“全部笔记”可到知识库。
- 开始专注、暂停、恢复、重置分别更新 `focus-time`、动作与当天次数。暂停时间应保持；重置前有独立确认，取消保持当前计时。不要通过修改系统时钟来演示。
- 习惯来自已添加的卡片。空值不允许新增，输入后回车或添加产生新行，勾选改变真实完成状态。移除、撤销与失败按原组件。最近活动和已安装插件提供的其他卡片仍可从目录加入。

## J04　编辑布局与恢复

**入口**　[自定义](prototype/index.html#home-edit)、[目录](prototype/index.html#home-catalog)、[翻面](prototype/index.html#home-params)、[参数设置](prototype/index.html#home-config)。对应 A09–A11。UI 查 `W/home/{Dashboard,DashboardCatalog,DashboardGrid}.tsx`、`useDashboard.ts`。P7 对应文件为[layout.js](prototype/js/workbench/layout.js)、[home.css](prototype/css/home.css)，定位到 `openCatalog`、`actions.config`、`moveCard`、`checkedLayout`、`beforeLeave.home` 与 `.flip-face`。

| 原状态 | 操作 | 业务结果与验收 |
| --- | --- | --- |
| 已加载、可写 | 自定义 | 建立草稿，卡身不能误点；未修改时保存不可用。不可写、定义加载中、无权时依原规则禁用和解释 |
| 草稿 | 手柄拖动、右下缩放、方向键及 Shift 加方向键 | 保留最小与最大尺寸、边缘和碰撞处理。取消手势恢复起点。窄板允许长按和上移下移，不能只支持拖放 |
| 草稿 | 添加卡片，按名称或来源找，查看参数，再翻回 | 搜索无结果时显示空结果。前后面只激活一面，按钮和焦点不随翻面移动，选中文字不会误翻 |
| 草稿 | 添加、再加一个、恢复隐藏、隐藏、设置、复制、移除 | 依据卡片类型的上限、可用性和插件权限决定可用动作。恢复只恢复目标实例，不把其他同类实例合并 |
| 卡片设置 | 改标题、筛选、恢复推荐尺寸，关闭 | 更新草稿，关闭弹窗不等同取消布局。标题变化后动作名与对象应同步。返回后仍能操作同一卡片 |
| 有改动 | 保存或取消 | 保存后核对引擎返回、界面、重新加载三处一致。取消废弃整轮修改。保存失败保留本轮修改与错误 |
| 有改动且尝试离开 | 继续编辑、放弃、保存并离开 | 各选项作用于同一个草稿；保存失败仍留在当前板。Web 和桌面保留原宿主离开策略 |
| 已有本地布局 | 备份、选择文件、检查预览、取消或确认恢复 | 文件选择可取消，非法文件不写。恢复前核对对象和差异，确认由原版本与摘要检查决定 |
| 冲突或不可读 | 重新读取、比较、采用最新、保留草稿或按当前提示修复 | 不静默覆盖，前置状态变化时重新核对。原型不引入旧格式迁移或额外开关 |

## J05　知识库、阅读与档案

**入口**　[知识库](prototype/index.html#notes)、[编辑](prototype/index.html#notes-editor)、[源码](prototype/index.html#notes-source)、[档案](prototype/index.html#notes-archives)。对应 B01–B03。UI 查 `P/notes/NotesModule.tsx`、`NoteDialogs.tsx`、`archives/ArchivesViews.tsx`、`viewers/`。P7 对应文件为[notes.js](prototype/js/plugins/notes.js)、[modules.css](prototype/css/modules.css)，定位到 `pages.notes`、`noteTree`、`guardNote`、`viewer`、`.doc-canvas` 及 [archiveUI](prototype/js/plugins/archives.js) 的 [列表和详情](prototype/css/archives.css)。

1. 文件树搜索和文件、星标、日记、标签、档案各入口应在压缩后仍可定位。新建、从模板新建、新建文件夹、隐藏项与导入保留原命令。点击文件行加载对应文档，右键只作用于当前对象。长路径可以省略但完整名称有查看路径。
2. 打开“旅行书单”，切编辑、阅读、源码，修改一段再保存。切到另一篇后回来，确认标题、正文和保存状态一致。多标签、查找、选区工具、批注、属性、链接、反链及附件不应被新头部盖住。保存冲突和切页保护沿用原文档控制器。
3. PDF、图片、JSON、未支持或二进制等预览保留真实类型判断和相应工具。可从“参考资料”打开路线图校样和点位文件。预览自身可缩放，外壳不改变命中坐标。
4. “全部资料 / Wiki / 记忆”沿用原活动区。对齐 [Wiki](prototype/index.html#notes-wiki)、[记忆](prototype/index.html#notes-memory)的布局和返回路径。接入[知识规格 S1–S4、S8](../feature_2026-12-12-markdown-wiki-memory/spec.md)时区分资料筛选、通用全文、知识联查和显式原文。展示本主体可见的来源、修订、待审、过期、缺口和失败状态。待审仅限桌面所有者显式进入。不能把星标当作记忆，也不能因覆盖不足自动回查原文。
5. [演示重建](prototype/js/plugins/notes.js)只改本页时间。产品在权限允许时沿用通用 Vault 文本重建及取消，或桌面知识任务的文本阶段。受邀 Web 不得借用桌面写权限。知识词法表自动维护。Wiki 切换时同时撤掉向量设置、状态、重建、降级说明和网关旧工具。
6. [按类型查看档案](prototype/index.html#notes-archives)，支持新建类型、增改字段、按档案名称、字段值和正文搜索。字段类型为文本、日期、链接、数字。修改模板影响同类型记录，值各自保存。字段改名保留原值，失败不能只更新一部分文档。保留已有未定义字段、改名、跨类型移动、回收与恢复能力。
7. [打开一条档案](prototype/index.html#notes-person)即进入 `Archives/<类型>/<名称>/`。档案和 Markdown 共用 `index.md` 会话。任一侧未保存、保存失败或外部改写时不能静默覆盖。正文、字段、反链和批注按原约定加载。实际产品保留档案首页、类型、记录及 Markdown 的原标签与历史。
8. 文件区在当前目录新建笔记、普通文件、文件夹和添加附件。可继续下钻、打开、改名、移除和逐层返回。保留相对路径和同名冲突反馈，拒绝越出目录。文件树、目录视图与[收件转档案](prototype/index.html#inbox-archive)打开同一记录。子笔记返回原档案及子目录。换档案或换库不串值。实机附件按原授权和查看器处理。原型仅在用户点选后读取本页测试文件。

## J06　任务与完成反馈

**入口**　[任务](prototype/index.html#tasks)、[新建](prototype/index.html#tasks-create)、[详情](prototype/index.html#tasks-detail)、[日历](prototype/index.html#tasks-calendar)、[关系图](prototype/index.html#tasks-graph)。对应 B04–B05。UI 查 `P/tasks/{TasksModule,TaskPages,TaskQuickAdd,TaskEditor,TaskGraphView}.tsx`。P7 对应文件为[tasks.js](prototype/js/plugins/tasks.js)、[widgets.js](prototype/js/core/widgets.js)、[modules.css](prototype/css/modules.css)，定位到 `pages.tasks`、`taskEditor`、`toggleTask`、`taskGraph` 及 `.task-row`。

- 快速添加可指定目标目录，空标题不能提交，有效标题按 Enter 后列表只出现一次、输入清空并保留焦点。详细新建保留个人与智能体类型、日期、标签、正文、依赖、提醒和执行配置。只读、不可执行或无可用运行时不能误报成功。
- **M02**　只在实际完成时描勾，反馈和撤销按钮同时可用。撤销恢复原数量与状态，不能把失败、一般提示、依赖待确认或打开详情画成成功。快速连按不叠加同一任务的过期提示。
- 点击勾选区只更改完成状态。在可延迟完成的列表中，行在五秒撤销期内保持原位置，可按 Space 或按钮撤销；到期移至已完成。已完成可重新打开。详情和其他受依赖约束的入口遵守各自的立即完成或提前完成确认。
- 标题打开详情，长标题换行，右侧操作保持可见。按 Esc 收起回到该行。分栏宽度和窄屏返回正常，控制圆圈与装饰线同轴。表单错误、评论、编辑、复制、移位、删除或批量模式沿用原有确认和状态。
- 顶部筛选、搜索、日期组折叠、文件夹展开、创建和目录菜单不能互相触发。切换接下来、已完成、日历、目录和关系图，图节点、连线、滚动和选择由现有渲染器处理。

## J07　收件与整理

**入口**　[收件箱](prototype/index.html#inbox)、[完整编辑](prototype/index.html#inbox-create)、[筛选](prototype/index.html#inbox-filter)、[批量](prototype/index.html#inbox-bulk)。对应 B06–B07。UI 查 `P/inbox/InboxModule.tsx`。P7 对应文件为[inbox.js](prototype/js/plugins/inbox.js)、[modules.css](prototype/css/modules.css)，定位到 `pages.inbox`、`actions.convert`、`archiveMany` 和 `.inbox-detail`。

- 快速捕获、完整编辑和全局快捷捕获分别保留当前字段与草稿语义。未写入时不能提前清空。成功后能在待处理中读取，数量和选中项更新。
- 待处理、已整理和已归档是不同队列。搜索、来源筛选、复选、多选、行内更多和滑动删除均保留。宽屏点记录右侧切换；窄屏进详情再返回，原项可辨。不能把“归档记录”与“转为档案”混成一个入口。
- 选择“转为任务 / 笔记 / 档案”后看到当前记录和目标参数。取消不创建，成功能从原记录到目标。失败时保留输入和原记录。结果待核实则沿用原核实路径，避免重复创建。
- 转为档案时从当前资料库选择类型并按其模板填写，成功后用档案标识回到新目录。返回来源仍指向该收件。重名、未授权和失败不可创建半份记录或错误地标记为已整理。
- 编辑、归档、还原、删除的对象及数量可见。危险确认要保留继续或取消选项。提醒设置和自动化之间按原路径跳转。

## J08　账本

**M04**　切月或记账后，摘要只更新变动的值。整数、小数和币种按视觉层次排在一起，读值与流水、报表一致。负号和两位小数完整，不能为了动画经过错误的中间金额。保持原账本、分类、日期和计算精度。

**入口**　[总览](prototype/index.html#ledger)、[记一笔](prototype/index.html#ledger-create)、[报表](prototype/index.html#ledger-reports)、[备份](prototype/index.html#ledger-backups)。对应 B08–B09。UI 查 `P/ledger/{LedgerLayout,LedgerCanvas,RecordEditor,Records,ReportCharts,Backups}.tsx`。P7 对应文件为[ledger.js](prototype/js/plugins/ledger.js)、[workspaces.css](prototype/css/workspaces.css)，定位到 `pages.ledger`、`entryEditor`、`balance`、`trend` 与 `.summary`。

1. 无账本可创建，已存在可选择、新建、进入管理、财务笔记和卡片设置。账本不同，账户、期间、统计、筛选和表单对象随之改变。
2. “记一笔”中的事项、收支和转账类型、资金账户、金额、业务日期、分类、对方、备注及凭证保持原联动。金额错误不能提交。转账的转入金额与币种不能被截断。保存后明细可检索，返回总览保留原有聚合口径。
3. 流水页筛选、清除、编辑、对账、表格列宽与行操作沿用产品。账户、预算、固定收支、日历、报表、账本和备份可单独访问。调整宽度时保留图表与表格替代阅读方式。
4. 导入、导出、备份恢复等保留文件选择与风险确认，预览不写入个人文件。处理失败后返回原账本，不用视觉稿伪造金额变化。

## J09　邮件

**入口**　[联系人](prototype/index.html#mail)、[读信](prototype/index.html#mail-read)、[写信](prototype/index.html#mail-compose)、[设置](prototype/index.html#mail-settings)。对应 B10–B11。UI 查 `P/mail/{MailModule,MailAccountDialog,MailSearch,MailComposer,MailOutbox}.tsx`。P7 对应文件为[mail.js](prototype/js/plugins/mail.js)、[modules.css](prototype/css/modules.css)，定位到 `pages.mail`、`composeMail`、`deliver`、`.mail-row` 和 `.bubble`。

- 未配置可添加。服务提供方、服务器、认证、收信与 SMTP 开关、测试、文件夹及保存保留原步骤。校验失败能返回修改。原型不执行真实第三方登录。
- 已配置选择全部或单个账户，按时间或搜索限定会话。打开联系人后时间线更新，点击主题查看原邮件。保留刷新、复制地址、阅读、标记、附件、回复与搜索定位。改变分隔宽度不能把写信压到不可达区域。
- 选择写信，填写发件人、收件人、主题与正文。缺少收件人时按原验证回到对应字段。关闭有修改的草稿时安全选项先获焦，继续保留文字，丢弃才清除。本页发送只更新草稿、模拟发件箱和演示会话。
- 草稿、发件箱、邮件设置、定时发送、审批、投递结果和重试继续按对应账号能力出现。只收信、无网、无授权时不能显示真实对外发送成功。

## J10　HomeCLI、终端与工作目录历史

**入口**　[工作空间](prototype/index.html#homecli)、[工作树](prototype/index.html#homecli-worktree)、[Agent 树](prototype/index.html#homecli-agents)、[分屏](prototype/index.html#homecli-split)、[会话历史](prototype/index.html#homecli-history)。对应 C01、C02 和原型修正 E03–E06。

**依据**　Huhu [工作区画布](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/ui/WorkspaceCanvas.tsx)、[会话浏览器](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/ui/SessionBrowser.tsx)、[本机历史](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/ui/history/HistoryPanel.tsx)、[目标机历史](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/ui/TargetHistory.tsx)及[启动校验](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/engine/sessions.ts#L465-L474)。终端组织与预览参考 [herdr-app](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/README.md#L42-L70) 及其 [Peek 模块](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/defaults/mods/peek/main.js)。历史参考 [Orca 的会话历史](https://github.com/stablyai/orca/blob/33751fd037a7df75974c99f4668d27ea51c11bdc/docs/site/content/docs/agents/session-history.mdx)、[工作区身份](https://github.com/stablyai/orca/blob/33751fd037a7df75974c99f4668d27ea51c11bdc/src/renderer/src/components/right-sidebar/ai-vault/scope/ai-vault-panel-workspace.ts)和[路径处理](https://github.com/stablyai/orca/blob/33751fd037a7df75974c99f4668d27ea51c11bdc/src/main/ai-vault-search/scope/session-search-scope-paths.ts)。[复用表](reuse.md)列出来源差异与保留的 Huhu 语义。

**M01、M04**　[Agent 树](prototype/index.html#homecli-agents)按实际父子关系画分支，折叠时后续行就近补位。状态停止变化后不循环装饰动画。仅用户可收起子项，等待操作不自动批准。历史范围用选中底片换位，详情进入和返回只移动局部。切换时核对机器和工作树，键盘焦点留在当前范围，终端缓存、分隔、进程和输入不重置。

### J10.1　机器、工作区与当前目录

1. 一台机器有多个 Space。Space 有主目录和零到多个工作树。每个目录独立保存分屏树、活动标签、焦点、缩放和历史视图。切换机器、工作树或产品模块后返回，可以继续原来的输入。名称相同不会合并状态。
2. [创建工作区](prototype/index.html#homecli-space-new)选择机器、名称、绝对目录及 Git 状态。拒绝同机已绑定目录。工作树明确分支名、检出路径和来源分支。重命名只改展示名，改根目录或移除配置须提示影响。悬空的进程归入[未归属](prototype/index.html#homecli-unassigned)，重新归入仅能选择原机器的 Space。最后一个 Space 保留。移除工作区不删除来源文件。
3. [机器管理](prototype/index.html#homecli-machines)可模拟添加、连接与断开。断开后在对应机器上显示离线、保持原布局和输入，停止展示可执行的恢复入口。恢复连接后重新按当前目标取数。桌面、Web 及远程的实际可用性服从产品的授权和宿主能力。
4. [新建会话](prototype/index.html#homecli-new)中，Shell 与 Codex、Claude Code、Pi、Antigravity 各自显示适用字段。输入名称、首条指令，选择模板或可用模型、推理强度、快速模式和环境。追加参数逐行填写。新标签默认沿用焦点目录，超出范围时回到所属目录。显式选择工作树按其根目录启动。目标变化重新计算可用位置。取消保持原会话与布局。

### J10.2　标签、分屏和 Agent

| 起点与动作 | 可见结果 | 取消、错误与边界 |
| --- | --- | --- |
| 标签切换、重命名、拖动排序、右键菜单 | 同一标签的全部窗格一起切换。取消自定义名称后，标签标题跟随焦点窗格 | 切换不改变进程，位置菜单也可完成左右排序 |
| [嵌套分屏](prototype/index.html#homecli-panes)的标题拖到边缘或中心 | 边缘切分目标，中心交换两个窗格。标题拖至标签栏可单独成为标签。分隔条可拖动、按方向键，双击恢复均分 | 提供移动和交换菜单。仅一个窗格时不提供无效的交换和还原 |
| [放大窗格](prototype/index.html#homecli-zoom)与还原 | 放大只影响可见范围，其他终端继续保留。还原回原分屏树、比例和输入 | 不为同一运行会话另开副本 |
| [关闭标签](prototype/index.html#homecli-close) | 列出所有受影响的标题、地址、目录和状态。关闭窗格只列出该窗格。仅收起保留会话，恢复时重建可用的原布局。结束会话释放相应进程和缓冲，保留已记录的 Agent 消息 | 默认可取消。已结束的叶节点不再随恢复出现。预览关闭不会结束会话 |
| [全部会话](prototype/index.html#homecli-all)与[需要处理](prototype/index.html#homecli-pending) | 按工作区、机器或状态分组，搜索标题、路径、地址。等待输入与未读完成进入需要处理。看过完成结果后显示空闲 | 断线时引导重新连接。已挂载会话定位到原窗格 |
| [预览子任务](prototype/index.html#homecli-peek) | 子任务跟随父 Agent。没有独立窗格时预览，继续输入或保留为标签。输出中的活动终端地址可用 Ctrl 或 ⌘ 点击预览 | 关预览回原工作区，保留为标签才改变视图树。地址以输出机器为准 |
| [等待输入](prototype/index.html#homecli-waiting) | 允许后继续，拒绝回空闲，也可补充说明。输入、查看结果、中断、清屏和退出各有不同结果 | 清屏只清缓冲。输入期间不触发全局收集与命令搜索。真实终端输入、字号、行列与快捷键继续由现有终端处理 |

### J10.3　历史从何处来

正式产品按目标机器和授权读取 Agent 自身的原生来源。Huhu 本机入口为 `homecli.history.local.list`，目标机入口为 `homecli.history.list`，配合对应的读取、固定和启动能力。列表项包含来源身份、Agent、会话 ID、目录、时间、状态与展示信息。读取详情和启动前再次核对来源、目标、工作树与当前会话状态。具体文件路径和配置目录见[目标机读取逻辑](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/engine/history/host-files.ts)。不得从 Git 提交、终端可见文本、相似标题或相同分支推断会话身份。

| 历史范围 | 在「沿海步道 / main」看到的演示记录 | 排除项 |
| --- | --- | --- |
| [工作目录](prototype/index.html#homecli-history) | 本机 `/demo/coast` 及 `manual`、`notes` 等子目录 | `/demo/coast-map` 与工作室 Linux 的同名目录 |
| [项目](prototype/index.html#homecli-project) | 上述内容及同一个 Space 的 `feature/map` 工作树 | 本机 Vault、其他机器 |
| [整台机器](prototype/index.html#homecli-machine-history) | 演示中含本机各 Space 和已解绑样例。产品只呈现当前主体可读的记录 | 其他机器、未授权根和无法验证归属的记录 |
| [远程主目录](prototype/index.html#homecli-remote) | 工作室 Linux 的 `/demo/coast` | 同路径的本机记录 |

- P7 将项目对应到同一 Space。先匹配目标机器，再按绝对路径的完整片段判断相等或子目录，嵌套绑定优先归到最具体的根。原型只模拟 Linux 目录。跨平台路径、真实授权根与符号链接判断仍属现有宿主职责。
- [当前本机历史面板](../../../../../../../plugins/homecli/src/ui/history/HistoryPanel.tsx)按 50 条、单 Space 查询。[宿主](../../../../../../../plugins/homecli/src/engine/index.ts)按允许的根核验，外部工具限单 Space。P7 范围切换不授予全机扫描权。无权访问时说明限制，已解绑来源不能凭旧标题恢复。目标机沿用各自的历史读取和启动检查，禁止改在本机执行。
- [筛选](prototype/index.html#homecli-history-filter)可选择一个或多个 Agent、全选、清空、隐藏空记录、只看固定、按更新或创建时间排序，按日期、项目、目录、Agent 分组或取消分组。[搜索](prototype/index.html#homecli-history-search)覆盖标题、原生 ID、路径、分支、模型与对话示例。固定项置顶。输入变化重置页窗。无匹配可清空筛选，空工作区可新建。P7 每次先展示 12 条再逐页追加。实际翻页须按服务端返回继续，不能据首屏推断总数。
- 刷新历史重新整理所选来源。本机默认目录保留一条首次刷新后可见的外部 Codex 样例，以原生记录为单位显示，不重复生成。原型只操作内存，刷新浏览器会丢弃本页新增记录。正式产品的历史刷新不得创建任何会话或新资料。
- [详情](prototype/index.html#homecli-history-detail)列出目标机、目录、分支、模型、消息数、完整首条指令与最近三条后续事件，允许展开、复制、固定和查看原始记录。菜单还能复制 ID、日志路径和恢复命令，定位模拟日志或打开原目录。文件和 [Git 提交](prototype/index.html#homecli-commits)、[变更](prototype/index.html#homecli-changes)及[审阅](prototype/index.html#homecli-review)各自保留入口。

### J10.4　恢复与分支

1. [正在运行](prototype/index.html#homecli-live)优先定位到原窗格。已收起则恢复视图，不重复启动。不在已有活动会话上直接创建历史分支。产品若无法判断是否运行，需提示先核对会话列表。
2. 已结束且可用时，[在原目录恢复](prototype/index.html#homecli-resume)展示原机器、目录、ID 和打开位置。确认后使用同一原生 ID 和原上下文追加消息。拖动记录到终端的边缘预选方向，投到中心或标签栏预选新标签。跨工作目录先展示实际目标，取消不改变当前视图。
3. [分支为新会话](prototype/index.html#homecli-fork)复制当前已知对话至独立 ID，保留来源关联。新消息仅写入新分支。Codex 与 Claude Code 以原会话 ID 恢复，Pi 使用来源文件，本机 Pi 分支使用所属检出根。Antigravity 只开放恢复。生产路径以[来源与能力核对](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/engine/history/history-capabilities.ts)为准。
4. [部分内容可读](prototype/index.html#homecli-partial)与[来源文件缺失](prototype/index.html#homecli-missing)分别显示。前者只影响可读范围，能否启动另看来源和能力。后者提供已索引内容与可复制的指令，阻止虚假的恢复。来源变化、目标离线、重复活动、权限不足和工具缺失均不得转为本机启动。

**定位**　[页面装配](prototype/js/plugins/homecli.js)与[模块目录](prototype/js/plugins/homecli/)分别负责导航、模型、启动器、终端、分屏、会话浏览、历史和文件。`hc.listFor`、`hc.reopen`、`hc.restoreAll` 与 `hc.consoleBody` 对应上述主要流程。原型不启动实际 Shell、Core 或模型。布局见[设计细则](design.md)。

### J10.5 工作区变更

[变更 → Git 提交](prototype/index.html#homecli-commits)和[审阅 → 提交图谱](prototype/index.html#homecli-review)遵循 [J15](#j15版本git-和同步)。查看图谱期间保留原工作树、已选路径、审阅进度、提交说明及终端输入。机器、Space 修订、实际检出根和仓库引用共同限定读取。即使同名同路径，也不得拿本机图替代远端结果。切回再定位对应工作区的选择。

## J11　远程连接

**入口**　[主机](prototype/index.html#ssh)、[新建](prototype/index.html#ssh-create)、[连接](prototype/index.html#ssh-trust)、[传输](prototype/index.html#ssh-transfer)。对应 C03–C04。UI 查 `P/ssh/{HostSidebar,HostOverview,HostEditorDialog,HostKeyDialog,ConnectionWorkspace,FileWorkspace,ForwardingPanel}.tsx`。P7 对应文件为[ssh.js](prototype/js/plugins/ssh.js)、[workspaces.css](prototype/css/workspaces.css)，定位到 `pages.ssh`、`editHost`、`actions.connect`、`sshSettings` 与 `.facts`。

1. 快速连接、新建、编辑、分组与查找各自保留。当前对象切换后地址、用户、版本、凭据状态、路由、规则与最近会话一起更新。禁止将实际秘密以普通文本写入测量资料。
2. 首次连接进入原始主机确认。显示对象和指纹，拒绝返回，确认仅对页面内的模拟主机生效。实际会话打开后保留断开、重连、终端工具、监控、文件管理、传输中心及原有工作区菜单。
3. SFTP、路由、规则与传输是不同对象。按原流程选择或取消，失败保持可辨的来源、目标与重试。主机配置、授权与访问状态由真实宿主决定，演示不承诺真实网络连通。
4. [已连接](prototype/index.html#ssh-session)按活动会话标识恢复，概况仍可直接进入终端、文件、监控和并排。重选对应主机、从设置返回、关闭传输中心及切换模块后均能回到原会话。保留终端输出、未发送输入、文件路径和最后的工作视图。不重复建连、不追加假的连接日志、不再次询问信任。
5. 分别验证同主机多会话及多主机，保留连接共享偏好、独立窗格、文件标签及工作区生命周期。真实失联明确展示状态，重连按目标重新核对。改地址、端口或用户时不移交已有会话和信任。断开仅结束所选范围，清空相应敏感缓冲。P7 每台主机演示一条活动连接。

## J12　自动化

**入口**　[计划](prototype/index.html#automations)、[详情](prototype/index.html#automations-detail)、[触发记录](prototype/index.html#automations-history)、[运行结果](prototype/index.html#automations-results)。对应 C05–C06。UI 查 `P/automations/{AutomationsModule,NewPlanDialog,OccurrenceHistory,RunsPanel}.tsx`。P7 对应文件为[automations.js](prototype/js/plugins/automations.js)、[shell.css](prototype/css/shell.css)，定位到 `pages.automations`、`actions.jobNew`、`actions.runJob` 及 `.table-wrap`。

- 计划支持搜索、筛选、选择行、列宽调整、更多与新建。保留动作来源、范围、触发方式、下次时间、启用与暂停语义。任务来源计划使用原有任务跳转。
- 新建时按所选动作展示参数与校验。取消不创建。全局暂停、单条暂停、执行一次和删除遵循原确认。打开全局暂停弹窗并取消，状态不能改变。
- 通过详情查看触发记录，再打开执行结果。核对计划、触发记录、结果三者的对应关系、筛选、分页、失败说明与重试。没有执行记录时显示真实空态。
- [Wiki 归档](../feature_2026-12-12-markdown-wiki-memory/archive.md)沿用此详情和知识库任务面板。两处展示同一计划、同一次触发记录及其结果。区分初始暂停、未达门槛、无变化、运行中、已提交、失败与可续。手动一次不能改变排期。插件启用不等于归档计划启用。

## J13　插件中心与网关

**入口**　[插件](prototype/index.html#plugins)、[运行时](prototype/index.html#plugins-runtime)、[网关](prototype/index.html#gateway)、[端口](prototype/index.html#gateway-config)。对应 C07–C10。UI 查 `W/plugins/{PluginCenterModule,DiscoverPanel}.tsx`、`W/gateway/{GatewayModule,ToolPolicyCatalog,McpSourcesPanel,SshHostGrants}.tsx`。P7 对应文件为[plugin-center.js](prototype/js/plugins/plugin-center.js)、[gateway.js](prototype/js/plugins/gateway.js)、[shell.css](prototype/css/shell.css)，定位到 `pages.plugins`、`pages.gateway`、`pluginDetails`、`actions.mcp` 与 `.setting`。

| 对象 | 操作 | 结果边界 |
| --- | --- | --- |
| 已安装扩展 | 切换内置与外部，搜索、按启停过滤、选择插件、固定卡片、刷新 | 分清期望状态和运行结果。权限、原因、版本与来源可读。停用后对应卡片按现有不可用状态呈现 |
| 发现、运行时、权限与依赖 | 浏览本地结果、查看依赖和授权、执行原有允许动作 | 无外网或无可用来源时返回说明。不要模拟真实安装成功。切换资料库覆盖与恢复默认显示作用范围 |
| MCP 本机入口 | 启停、配置端口、复制配置、管理所属插件 | 真实可用性决定是否可点。状态未就绪不发放可用凭据。未启用外部来源的错误与重试保留 |
| 能力目录 | 切换 Tools、Resources、Templates、Prompts。筛选来源和状态、选择、打开更多和检查授权 | 记录可用数、匹配数和当前范围。批量授权、导入、导出和开发者测试台保持各自校验、确认及故障结果 |
| CLI、服务端、桌面宿主 | 选择正确的作用域、查看设置和授权 | 只能看到当前连接允许的能力。取消配置不会更改宿主状态，离线不声称已连通 |

## J14　保险箱、条目、账号与访问记录

**入口**　[初设](prototype/index.html#safe)、[多账号](prototype/index.html#safe-multi)、[一次录入两个账号](prototype/index.html#safe-batch)、[编辑账号](prototype/index.html#safe-account-edit)、[管理标签](prototype/index.html#safe-tags)、[访问记录](prototype/index.html#safe-logs)。对应 C11、E01 和 E02。

**依据**　[PersonalWorkspace](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/safe/src/ui/PersonalWorkspace.tsx)定义两层选择和检索，[EntryEditor](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/safe/src/ui/EntryEditor.tsx)定义创建与编辑边界，[SafeTags](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/safe/src/ui/SafeTags.tsx)与[条目引擎](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/safe/src/engine/personal.ts)管理标签和账号。[SafeModule](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/safe/src/ui/SafeModule.tsx)及[锁定策略](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/safe/src/engine/safe.ts)继续控制真实会话。P7 入口为 [safe.js](prototype/js/plugins/safe.js) 和 [safe.css](prototype/css/safe.css)，关键定位为 `renderEntries`、`renderDetail`、`actions.safeEntry`、`actions.svAccountForm`、`lockVault`。

**M04**　在[账号列表](prototype/index.html#phone-safe-accounts)快速切换，先遮蔽旧密码再更新详情。移动层只含首字，忽略点击且不进可访问树。切换、返回、锁定及开启减少动效都清理上一层。禁止复制原账号 DOM、密码、手机、邮箱、备注或详情截图。最终复制、编辑和删除必须指向当前账号。

### J14.1　字段和保存

| 操作 | 允许修改 | 保存与取消 |
| --- | --- | --- |
| [新建条目](prototype/index.html#safe-new) | 条目名称、网址、多个标签。首个账号必填，可追加多组账号资料 | 每组账号名不能为空，邮箱按类型校验。至少保留一行，新增后聚焦新账号，移除后聚焦相邻账号。一次保存所有有效行 |
| [编辑条目](prototype/index.html#safe-entry-edit) | 名称、可选网址、标签 | 可补 https 协议，只接受有效 HTTP 或 HTTPS 网址。保存后更新条目摘要，不覆盖任何账号 |
| [新增账号](prototype/index.html#safe-account-new) | 账号、密码、手机号、邮箱和备注 | 只追加到选中条目。保存后选中新账号，其他账号资料与密码可见性保持独立 |
| [编辑账号](prototype/index.html#safe-account-edit) | 当前账号五个字段 | 不预填旧密码。留空保留，输入新值替换，显式「清空密码」后输入框停用。取消清空后仍需主动输入才能替换 |
| 删除账号与[最后一个账号](prototype/index.html#safe-last-account) | 只操作确认页指明的对象 | 多个账号时仅删除目标，选择相邻项。最后一个账号先说明约束，再经删除整个条目的独立确认。任一步取消保持原条目 |
| [标签管理](prototype/index.html#safe-tags) | 新增、重命名、蓝绿橙紫四色和删除 | 新建条目内可以新增并选中标签，重名可选用现有项。管理页删除说明受影响条目数，只解除关联，保留条目和账号 |

取消或离开已修改表单时保留「继续编辑」或「放弃」路径。输入错误定位原字段。实际锁定会关闭当前凭据表单。演示不使用真实账户，不写入磁盘。

### J14.2　选择、检索和遮蔽

1. 未初始化时先阅读警告，输入至少 10 个字符的演示主密码、二次确认和知情勾选。也可在尚未创建时选择「打开多账号示例」。已锁定的资料不因场景跳转自动解锁。
2. 选择「地图印刷」同时看到条目网址、两个标签和三个账号。切换到「林可 · 校对」只改变账号详情。切换到「张三 · 交付」时密码标注未填写，没有无效的显示或复制按钮。账号值、网址、电话、邮箱及备注按字段复制。
3. 输入「旧码头」[按备注命中](prototype/index.html#safe-search)第二个账号。搜索包含名称、网址、标签、账号名、手机号、邮箱和备注，排除密码。多个标签采用交集，「无标签」与具体标签互斥，筛掉选中项时关闭旧详情。
4. [窄屏条目下的账号](prototype/index.html#phone-safe-accounts)进入[账号详情](prototype/index.html#phone-safe-detail)后，逐层返回，焦点依次回到原账号和原条目。切换账号、条目、标签、页签、显示对话框、隐藏页面或离开模块时收起明文。锁定清空选中对象与检索词。访问记录显示时间和动作，不写入口令或复制值。
5. 手动锁定、闲置自动锁定（1、5、15、30 分钟，默认 5 分钟）与离开时锁定分开。连续三次错误触发本页 10 秒演示冷却。修改主密码先核对原值。实际产品保留锁定、会话代际、权限、密钥保护、剪贴板清理与冷却规则。浏览器样例不提供加密或安全保证。

## J15　版本、Git 和同步

**入口**　[版本](prototype/index.html#versioning)、[对比](prototype/index.html#versioning-diff)、[Git](prototype/index.html#versioning-git)、[同步](prototype/index.html#versioning-sync)。对应 C12–C13。UI 查 `P/versioning/VersioningModule.tsx` 和 `sync/`。P7 对应文件为[versioning.js](prototype/js/plugins/versioning.js)、[widgets.js](prototype/js/core/widgets.js)、[workspaces.css](prototype/css/workspaces.css)，定位到 `pages.versioning`、`addVersion`、`actions.restoreVersion` 与 `.diff`。

- 选择文件、填版本名、保存。只有对象和名称满足前置条件才允许提交。新快照出现在该文件历史里，切换与当前或前版比较。没有可比版本的动作禁用。
- 选择历史后“编辑当前文件”应跳回当前文件，不误把旧正文写回。恢复动作保留预览、确认和原有保护。长文件名与比较动作不能挤压到不可读。
- 所有具备 Git 历史的变更入口采用同一套[提交图谱](prototype/js/core/git.js)和[详情排版](prototype/css/git.css)。覆盖资料库 Git、同步对比及 HomeCLI 变更和审阅。工作区和暂存区可查看未提交差异，保留原批量暂存、取消、提交确认、分支、范围、刷新、检索与路径树。无仓库、离线、空历史和只读状态说明原因，不能虚构历史或放开写入。
- 图中按父引用连接提交、分支和合并。单击或键盘激活后右侧直接展开元数据与文件清单，默认比较首个文件。显示新增、修改、删除、改名、行数与路径。点击文件读对应提交、路径和旧路径的差异或文件。根提交与空树比较，合并默认与第一父提交比较，可沿各父节点跳转。删除可查看旧内容。二进制、截断、受保护、不可用与读取失败分别提示。
- 窄栏在原面板进入详情，返回恢复节点、筛选、滚动和焦点。快速换提交或文件时，旧请求不得覆盖当前选择。预览不写工作树、索引或引用，不改变同步方向、解决冲突或触发推送。
- P7 只模拟暂存、提交、分支与读取。后续验收使用独立测试仓库。同步对象、认证与配置的失败提示来自真实服务。严禁用原型改动开发仓库或向真实远端推送。

## J16　健康和设置

**入口**　[系统状态](prototype/index.html#health)、[事件日志](prototype/index.html#health-logs)、[通知](prototype/index.html#health-notifications)、[外观](prototype/index.html#settings)。对应 C14–C16。UI 查 `W/health/HealthModule.tsx`、`W/settings/{SettingsModule,AppearancePage,HostAccessPage,StoragePage}.tsx` 和各插件设置页。P7 对应文件为[health.js](prototype/js/plugins/health.js)、[settings.js](prototype/js/plugins/settings.js)、[workspaces.css](prototype/css/workspaces.css)，定位到 `pages.health`、`actions.healthRun`、`settingsContent`、`appearance` 和 `.theme-card`。

- **M01**　[运行诊断](prototype/index.html#health-report)在同一面板展开六条分支。标题与运行或取消按钮稳定，辅助行收回后保留结果和可用定位入口。正常项才画勾，未连接、已锁定、仅演示和断连都保留文字。原型的 760ms 仅用于模拟，实际产品跟随真实检查项和事件，不额外等待。
- 初次进入未检查，点击运行变为实际检查中，结束显示整体结论和逐项结果。取消不能使之前结果继续冒充有效。失败可再试。日志、通知和导出保留现有筛选、详情、定位和文件选择。
- 外观页依次验证四个主题、跟随系统、浅色、深色、默认、紧凑、触摸、字号、动效和侧栏宽度。切换后其他页面、弹窗、菜单、日历及输入焦点同步。恢复默认使用原设置动作。
- [D21](decisions.md#d21-侧栏和按钮跟随主题) 覆盖四主题各自的浅色与深色。预览卡使用当前明暗下该主题的页面底、侧栏、选中块与加号。选择后从「查看工作台」核对实物。切到「跟随系统」再改变系统明暗时，当前页、打开的快捷菜单及键盘焦点保留，日月图标更新。显式选择浅色或深色后不受系统切换影响。危险动作和未读提示保留各自含义。
- 同一位置应能进入当前资料库、编辑器、日期与时间、快捷键、网页与远程访问、数据与存储、关于、保险箱、版本与同步、SSH 设置、智能体及自动化。对应的变更即刻或显式保存沿用各自原行为。禁用或宿主不提供的页面依原描述符处理。

## J17　网页端、触屏与窗口变化

**入口**　[网页](prototype/index.html#web)、[网页任务](prototype/index.html#web-tasks)、[手机](prototype/index.html#phone-390)、[窄屏](prototype/index.html#phone-320)、[导航抽屉](prototype/index.html#phone-drawer)。对应 D01、D02、D04。P7 对应文件为[scenes.js](prototype/js/review/scenes.js)、[shell.js](prototype/js/core/shell.js)、[layers.css](prototype/css/layers.css)、[modules.css](prototype/css/modules.css)，定位到 `showScene`、`setLook`、`resizeShell`、`.dialog-drawer` 和 `.details-grid`。

- P7 提供同一页面的桌面、网页和触摸视图，共享模拟记录。以下跨端要求留给产品验收。通过网页宿主创建本地连接。登录后同一份资料在桌面与网页可见。网页修改任务，桌面应能重新读到。无权限或已失效的会话不得出现虚构内容。桌面专属入口依当前宿主描述符登记与否和权限判断呈现。
- **M03、M05**　[触屏加号](prototype/index.html#phone-quick)与原有快速捕获、明暗、通知在正常工作台底行共存。确认滚到末卡后仍可点击完整内容。短屏菜单独立滚动，开合过程中 44px 触摸目标不缩水，收回时不能挡住下一次操作。
- 触屏打开导航，应能辨认当前模块。依次切换各可用模块，核对标题、关键动作、滚动到底、二级导航、详情与返回。在 [任务详情](prototype/index.html#phone-task-detail) 修改时，屏幕键盘不能挡住最后一个必填项。关闭详情后仍能看见原列表。
- 内容宽度变化时，不改变已输入的表单、选择、草稿或页签。优先让说明换行、把次要操作排到下一行、把主从栏收进抽屉。卡片与专用表格依内部容器宽度判断。有意的时间轴、正文代码、数据表、横向标签可以在自己的范围滚动，不得带动整个页面横滚。
- 按 [P7 外壳](prototype/js/core/shell.js)和[设计](design.md)核对工作台。819、[820](prototype/index.html#window-820) 均为抽屉，821 恢复常驻栏。双向跨越边界后导航焦点、选中项、草稿和已调宽度保留。桌面[最小窗宽 820](../../../../../../../apps/desktop/src/main/index.ts)不变，[800](prototype/index.html#window-800) 和更窄在 Web 或原型核对。回到 1440 再查页签、列表、分隔条和读序。模块内部按各自内容宽度响应。
- 按[本批测试范围](../process_2026-12-13-program-system-alignment/validation.md#本批测试范围)分列浏览器模拟触屏和真机结果。本机无法实测的移动系统键盘、旋转、安全区、滚动回弹、双指缩放和系统返回列未运行，不等待额外设备。

## J18　键盘、焦点、文字和状态可辨性

**入口**　[命令面板](prototype/index.html#home-command)、[工作台编辑](prototype/index.html#home-edit)、[暗色](prototype/index.html#theme-claude-dark)、[紧凑](prototype/index.html#density-compact)、[触摸](prototype/index.html#density-touch)。对应 A03–A11、B01–B11、D02–D06。P7 对应文件为[layers.js](prototype/js/core/layers.js)、[layers.css](prototype/css/layers.css)、[tokens.css](prototype/css/tokens.css)，定位到 `modal`、`dismiss`、`closeMenu`、`restoreTrigger`、`.dialog-footer` 和 `:focus-visible`。

| 场景 | 操作 | 判定 |
| --- | --- | --- |
| 打开一层或多层浮层 | 依次使用 Tab、Shift + Tab、上下键、Enter、Esc 和外点 | 仅最上层按自身语义接收操作。退出后回到仍存在的触发器，触发器消失时落到可继续工作的位置。不能跳到被遮挡内容 |
| 键盘操作列表 | 切换标签、定位选中项、开详情、返回、继续向下 | 焦点与选中状态分别可见。离屏项滚入视口，焦点环不被吸顶栏、遮罩或底部按钮盖住 |
| 编辑和输入法 | 在任务标题、搜索和多行输入里输入中文，组合期间按回车或逃逸键 | 输入尚在组合时不抢先提交或关闭。未命中评审快捷键时不改变产品键盘行为。保留原有撤销、重做、粘贴和快捷命令 |
| 长内容 | 用长中文、英文路径、正负金额、跨时区日期及多行校验信息 | 优先保留动作、状态与单位。被截断的身份、路径和名称在详情或完整文本提示中可读。不可把必要说明只放在鼠标悬停处 |
| 视觉信号 | 逐个看正常、悬停、聚焦、选中、按下、忙碌、禁用、错误 | 选中、完成和失败不能只以颜色表达。控件的语义、可访问名称与状态仍指向对应对象。焦点外沿与内容不重叠 |
| 动画中断与系统偏好 | 分段连续切换、加号反向、头像飞行中返回、开着菜单切到系统减少动效 | 选择落在最后的有效对象，旧层不在 Tab 顺序。终止空间位移与描边，状态和读屏反馈不变。系统与应用任一减少均优先 |
| 主题和偏好 | 四主题浅暗、系统跟随、减少动效、字号放大、触摸与缩窄分别操作 | 主题切换同时作用于页面和浮层。减少动效不延迟业务状态。窄窗无静默丢失的字段或主按钮 |
| 视觉与命中 | 对照 DOM 外框、实际命中区域与键盘激活结果 | 矢量图形、复选圆点和分隔细线可以小于外层按钮。普通鼠标动作目标以不小于 24 × 24 为准，触摸主要操作和粗指针下既有受测控件、分隔条保持至少 44 × 44 CSS px，九点命中且相邻控件互不遮挡。内联文本、原生控件和例外按实际上下文单列检查 |

普通信息文字对背景目标至少 4.5∶1，大字和识别交互必需的非文字信息至少 3∶1。分别检查浅暗色、选中和悬停时的最终合成色。装饰线与禁用状态单独判断。有关 WCAG 2.2 的适用条件和例外见[依据](reuse.md)。单项通过不代表整个应用符合某个无障碍等级。

## J19　像素一致与功能保全

**入口**　[页面索引](screens.md)、[逐项量尺](prototype/index.html#home)、[量尺](prototype/index.html)、[布局常量](design.md)。对应 A–F 与 M01–M05。P7 对应文件为[tools.js](prototype/js/review/tools.js)、[shell.js](prototype/js/core/shell.js)、[tokens.css](prototype/css/tokens.css)、[home.css](prototype/css/home.css)，定位到 `measure`、`setLook`、`.widget` 及 `.btn`。

1. 固定源码、字体、视口、数据、缩放、主题、密度、语言、操作路径及当前滚动位置。使用同一视口逐项测量原产品与已认可的设计。P7 内的对照只显示主要尺寸变化。可变时钟、计时、端口及加载中数据单独识别。内容发生变化时单列差异。
2. 分别读取视口坐标、外框宽高、圆角、左右内距、相邻间距、字体、字重、行高、图标尺寸和实际命中边界。对话框、菜单、打开后的抽屉和首级页面同等核对。不能只看整体缩略图。
3. 逐项比对产品基线与 P7 的可用操作。对被折行、弹窗遮挡、虚拟化、移入菜单、因触屏或权限变化而消失的项，必须注明继续到达它的方式。名称数量相等不代表点击正确。先输入、点击、保存，再从列表或另一个入口读取结果，随后检查撤销、取消或恢复。
4. 未来产品和用户实际确认的设计在相同条件下按 1∶1 对齐。整数控制尺寸相等，小数布局允许浏览器的一次像素栅格舍入。颜色、字号、选中图形、曲线和点击区域使用实际值。差异按具体控件归因，不以大面积空白稀释局部偏差。不得以改基准图、缩放整页、删除按钮或跳过错误通过核验。
5. 对每个已确认场景，从[动效对照](motion.md)和该页操作提取触发点、起止位置、曲线、时长、错开次序、逆向、打断、禁用和返回。对照真实产品走完一次，再快速重复和开启减少动效。记录版本、条件、动作、结果及证据。已确认但缺失的任何一步都记为未完成，静态截图不能代替这项核验。
6. P7 的对照、量尺、示例资料与模拟状态属于评审工具。实施不能把这些工具、隔离开关或假数据带入用户工作区。确认以用户亲自操作的版本为准，后续引用见[确认记录](prototype-review.md)。

## J20　保留业务约束和提交边界

- UI 票本身不改变持久化格式、权限模型、工作台组件定义、模块安装状态、打开资料库的约束、文件读取和撤销逻辑。不能为展示而放宽授权，不能把外部失败改写成成功。新增视觉或交互缺陷要修订原型并复查。基线已有的业务偏差应有独立记录和复现路径。Wiki 规格明确替换的业务和工具由其原票一次切换，UI 票保全切换后的功能，不能为匹配旧画面恢复旧入口。
- 预览期间可在页面内对模拟条目增删改查。重置或刷新清空模拟数据，文件导出和剪贴板内容由用户管理。不可在本原型中使用真实秘密。
- 本轮无正式产品提交、无部署与发布。P7 已确认，实际开发需重新核对当时产品最新代码和本记录的变化范围。未发布阶段直接替换旧定义并删除冗余，同步调用方和文档，无双套路径。后续验证按[实施计划](plan.md)和[本批测试范围](../process_2026-12-13-program-system-alignment/validation.md#本批测试范围)执行。本记录不代替产品回归。
