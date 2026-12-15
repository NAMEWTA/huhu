# 全界面审计

以下内容区分了早期基线观察和本版设计目标。当前交付没有逐页验收。审计对象为 [Huhu 4b3e1ad5c](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11)。[可操作原型和实际走查](prototype-review.md) · [工作台试用与场景导航](prototype/index.html) · [操作索引](screens.md) · [设计约定](design.md)。

先用真实资料长度检查桌面工作台，再依次打开模块。桌面观察基准为 1440 × 900、1 倍、14px 默认密度、Claude 浅色、左侧图标栏展开、系统导航默认宽度。触屏按 390 × 844 观察，另列 320 × 640 的待检查目标。资料来自隔离样例。原始界面有多处颜色接近、信息挤压和留白失衡。下表的影响属于设计判断，未经用户访谈或线上统计验证。

## 先解决的三个问题

1. **首屏看不到足够的工作内容。** 当前工作台第一条任务要到窗口下半部才出现。即使按钮小几像素，重复栏头、欢迎卡和多列笔记仍会让用户在多个滚动区间来回移动。让动作归属到标题、卡片、行三个层级，检查同一画面能直接读完的任务和笔记。
2. **打开后容易丢失上下文。** 同一对象在列表、焦点态、详情和弹窗之间跳转。入口高度变化、紧邻另一动作、提交后焦点落到空处，都会让下一次操作困难。检查动线时连着看打开、输入、取消、确认和回到列表。
3. **图标和命中区域缺少明确区分。** 桌面主要问题是过多按钮都显得同样重要。另一些微型按钮却仅 20px 高。分别收小高频图标、主动作和外观边框，增加过小目标的点击框，按鼠标与触屏分别验收。

## A　启动、框架和工作台

优先级中，“先”表示首轮应该一起处理，“随后”表示依赖基础控件稳定，“核验”表示保持已有行为并针对风险复测。在「场景」选择「尺寸对照」检查局部差异，完整产品对照留到实施阶段。

| 编号与优先级 | 入口及现场 | 提案与判断方式 |
| --- | --- | --- |
| A01 随后 | [启动](prototype/index.html#start) 左边解释存储方式，右边包含打开、示例、新建、导入和导览。等强的动作会迫使用户先读完整页。 | 主动作用实色，辅助动作保持文本与短图标。最近资料库显示名称和路径。验证三个导览分页、退出、取消选择及焦点回原位。 |
| A02 先 | [桌面](prototype/index.html#home) 顶部资料库、功能页签和面包屑三行在就绪时重复资料库名和模块名。右侧只有两个常用动作，正文要从 y≈120 才开始。 | 满足条件时将明暗与通知移入页签右侧，保留语义路径。确认页签溢出、系统侧栏开关、直接切换模块、全屏及引擎异常时不会相互盖住。 |
| A03 先 | [工作台](prototype/index.html#home) 欢迎、鼓励语、工作台标题重复。现状欢迎卡约 126px 高，打开 HomeCLI 单占一行。 | 标题与按钮同一基线，保留可关闭的欢迎卡、资料库名与 HomeCLI。宽屏欢迎内容并排。窄屏允许自然换行。关闭欢迎卡后检查标题和内容位移。 |
| A04 先 | [新建](prototype/index.html#home-new) “自定义”和“新建”原高 36px，两个按钮都像页面主任务。左栏单项约 40px，顶部图标、边框和底色同时抢眼。 | 主次动作区分实色和描边。普通操作保持短标签，图标按钮方形，“新建”按当前源码进入知识库。任务卡的加号才是直接添加任务。 |
| A05 先 | [概览](prototype/index.html#home) 一排四个值分别占两个文字基线，分割线过长，数字与去向之间缺少联系。 | 每项整块点击。小图形提供辨识，数字字号、单位与基线一致，短分隔线仅标示边界。任务、笔记、收件箱和计划四条去向各核一次。 |
| A06 先 | [我的任务](prototype/index.html#home-today) 原标题、数量、过滤及添加占两层，第一条任务在 y≈612。3 × 3 卡片内首屏通常完整显示 3 行，底部还要向下滚才能到全部任务。 | 宽卡一行标题，全部和今天仍是页签。勾选、打开与添加有独立目标。默认样例目标 5 行与底部入口均出现。长标题可进详情。 |
| A07 先 | [最近笔记](prototype/index.html#home) 原稿将四份文档排成三列加一份，长名称和摘要都很窄，日期重复抢视线。 | 固定单列，左侧图标、标题和一行摘要。文件夹及日期靠右，窄卡转到下一行。末尾入口对齐相邻任务卡。核对文档名、长路径与标题点击。 |
| A08 随后 | [计时](prototype/index.html#home-timer) 和习惯在较低位置，进入计时后出现暂停与重置，可能挤压卡片。 | 时间数字等宽，主动作与重置分开。暂停后时间保持，重置须确认。勾选习惯后保留条目和删除能力，输入框有独立提交。 |
| A09 先 | [编辑](prototype/index.html#home-edit) 编辑条、每卡控件和内容内的按钮全部可见，阅读态与可拖动态容易混淆。 | 编辑控件放在独立顶边，沿用卡身 inert。拖动手柄、尺寸手柄、隐藏、设置、保存、取消各有固定位置。检查方向键、Shift 加方向键和触屏排序。 |
| A10 先 | [目录](prototype/index.html#home-catalog) 与[参数](prototype/index.html#home-params) 中每个条目都有操作，已添加状态与可添加状态视觉过近。 | 卡片说明与底部操作组成一个边框。无效添加为中性状态，恢复入口保留。切换参数不移动按钮、不篡改焦点。取消编辑后不落盘。 |
| A11 核验 | [卡片设置](prototype/index.html#home-config)、[备份](prototype/index.html#home-backup)和[恢复默认](prototype/index.html#home-reset)涉及推荐尺寸、复制、移除与布局草稿。 | 标题和插件参数置前，危险动作与常规项分开。对照状态切换不清空输入。预览恢复和确认恢复必须有区别，文件无效时保持原板。 |
| A12 核验 | [快速捕获](prototype/index.html#home-capture)、[命令](prototype/index.html#home-command)、[通知](prototype/index.html#home-notifications)和[切库](prototype/index.html#home-switch)需要从任意模块进入。 | 短弹层靠近锚点，独立表单有标题和关闭。确认与取消顺序一致。反馈不能覆盖输入、计时或当前已打开的弹窗。 |

## B　日常工作

| 编号与优先级 | 入口及现场 | 提案与判断方式 |
| --- | --- | --- |
| B01 先 | [知识库](prototype/index.html#notes) 264px 左栏的“档案”单独掉到第二行，目录统计的最后两个字也掉行。空态挤在顶部工具栏下。 | 按侧栏实际宽度组合图标和文字。五个入口全部保留，窄栏留文字。统计补语整体换行。空态接近阅读区视觉中心。 |
| B02 核验 | [编辑](prototype/index.html#notes-editor)、[阅读](prototype/index.html#notes-read)、[源码](prototype/index.html#notes-source)共享文档。选区、工具条和标题切换需要连续性。 | 保留原编辑器、页签、预览、搜索和撤销。只收紧外围栏位。对同一笔记切模式、输入并保存，核对返回后内容与未保存提示。 |
| B03 随后 | [Wiki](prototype/index.html#notes-wiki)、[记忆](prototype/index.html#notes-memory)、[档案](prototype/index.html#notes-archives)是三种不同的内容组织方式。 | 保持每种内容独立入口。档案从类型到记录再返回。检查空态、来源、记录名称和字段换行，不把档案误当成笔记筛选器。 |
| B04 先 | [任务](prototype/index.html#tasks) 日期与折叠、标题与筛选、输入与目标目录层层堆叠。输入表面套在长胶囊中，完成圆圈和标题之间的留白不均。 | 宽栏把日期和标题合并为一个头部。输入只有一个外框，目标目录、详细新建和发送独立。保留逾期、等待、依赖关系和标签。 |
| B05 核验 | [长标题详情](prototype/index.html#tasks-detail)、[关系图](prototype/index.html#tasks-graph)与[日历](prototype/index.html#tasks-calendar)对目标坐标敏感。 | 标题可换行。勾选和开详情仍是两个动作，完成有原有撤销窗口。折叠与展开、筛选、图谱连线、狭窄栈式返回分别检查。 |
| B06 先 | [收件箱](prototype/index.html#inbox) 原详情标题是 27–44px，正文与两行按钮被推到下面。左侧每条记录接近 100px。 | 标题随阅读区宽度变化，日期、来源和状态降一级。宽度足够且没有错误时并列两组动作。窄屏分行，保留归档、删除、编辑与三种转化。 |
| B07 核验 | [筛选](prototype/index.html#inbox-filter)、[完整编辑](prototype/index.html#inbox-create)、[批量选择](prototype/index.html#inbox-bulk)与[转任务](prototype/index.html#inbox-task)容易混淆选择、删除和转换对象。 | 保留勾选、行内菜单、独立删除确认和批量状态。成功后检查目标模块能否读取。转换待核实时保留提示和再次核实动作。 |
| B08 随后 | [账本总览](prototype/index.html#ledger) 账本工具栏和总览工具栏承担不同作用，金额、标题和业务时间难以顺序扫描。 | 账本选择、记一笔位置稳定。上方汇总起点对齐，明细金额末端对齐并用等宽数字。图表保留数据表入口和本身的响应式测量。 |
| B09 核验 | [记一笔](prototype/index.html#ledger-create)、[流水](prototype/index.html#ledger-records)、[报表](prototype/index.html#ledger-reports)需要跨期、跨账户或长表单。 | 保持账户、日期、转账、分类、附件、定期、预算、备份各自入口。真实保存再查流水。验证数字、币种和空值没有因布局变化被隐藏。 |
| B10 先 | [邮件](prototype/index.html#mail) 发送入口被搜索挤到下一行，时间标签和选择框又占两行。时间线中“未读”直接连着主题。 | 搜索可收缩，“写信”保留固定文字。时间筛选和账号按栏宽换行。头像、时间与主题分层，未读同时使用文本和记号。 |
| B11 核验 | [写信](prototype/index.html#mail-compose)、[草稿](prototype/index.html#mail-drafts)与[添加邮箱](prototype/index.html#mail-account)有连续输入和离开保护。 | 先看必填与错误，再看关闭时的继续编辑或丢弃。账户权限、收信、发信和重试状态使用原服务判断。 |

## C　会话、运行与管理

| 编号与优先级 | 入口及现场 | 提案与判断方式 |
| --- | --- | --- |
| C01 先 | [HomeCLI](prototype/index.html#homecli) 的原页面标题可到 30px，空态和页头有两个强度相近的新建动作。 | 机器、Space 与分支集中在目录切换器。日常用标签栏加号，空态另显示有文字的启动入口。切换器和命令面板均保留工作区定位。 |
| C02 核验 | [会话选择](prototype/index.html#homecli-new)、[文件](prototype/index.html#homecli-files)、[变更](prototype/index.html#homecli-changes)和[历史](prototype/index.html#homecli-history)涉及面板与终端的实际几何。 | 原分栏、终端格子和操作菜单不受普通按钮覆盖。查看机器、目录、全部会话，检查新建取消后焦点回触发按钮。 |
| C03 先 | [远程连接](prototype/index.html#ssh) 两张信息卡使用可容纳三张的网格，右边空出一列。连接、添加、规则创建三个主按钮抢注意力。 | 主机摘要与路由等宽。连接保留主位，新建规则降为次级，规则区保持整行。确认窄栏只有一列。 |
| C04 核验 | [快速连接](prototype/index.html#ssh-quick)、[编辑主机](prototype/index.html#ssh-edit)和[首次确认](prototype/index.html#ssh-trust)不能因为压缩而少展示对象。 | 地址、端口、用户、指纹、路由、信任和拒绝必须可见。传输与会话切换保留名称和状态，不连接个人服务器。 |
| C05 随后 | [自动化](prototype/index.html#automations) 计划、触发和运行三层状态容易被误作同一含义。筛选与暂停是并排的图标按钮。 | 新建保持唯一最强动作。保留筛选、全局暂停确认、行菜单和检查面板。时间、来源低一级，运行结果仍用文字和状态标签。 |
| C06 核验 | [计划详情](prototype/index.html#automations-detail)、[触发记录](prototype/index.html#automations-history)和[运行结果](prototype/index.html#automations-results)需要能从同一计划追溯。 | 打开详情后可到关联记录。回到列表保持可辨识的当前导航。空态、执行中、暂停和失败都不能用静止绿色代替。 |
| C07 随后 | [插件中心](prototype/index.html#plugins) 顶部功能页签、局部页签、内置和外部、启停筛选四层都像同一组选项。 | 功能页签用表面，局部页签用下划线，行选择用局部底色。详情卡缩短图标与解释之间的距离。权限代码允许换行。 |
| C08 核验 | [发现](prototype/index.html#plugins-discover)、[运行时](prototype/index.html#plugins-runtime)、[权限与依赖](prototype/index.html#plugins-permissions)中的“已启用”和“可运行”是不同事实。 | 保留默认策略、当前资料库覆盖、运行失败原因和恢复入口。搜索或筛选结果为空时仍可清除过滤。 |
| C09 先 | [能力网关](prototype/index.html#gateway) 启停、端口、外部来源与目录分散，默认未启用外部 MCP 时会出现不可用提示与目录读取错误。 | 压低概览，近邻显示端口状态和可调用量。保留错误、重试与所属插件入口。错误的上游语义需单独确认，不用 CSS 隐藏。 |
| C10 核验 | [配置端口](prototype/index.html#gateway-config)、[CLI](prototype/index.html#gateway-cli)、[服务端](prototype/index.html#gateway-server)及[桌面宿主](prototype/index.html#gateway-desktop)有不同授权边界。 | 保留工具、资源、模板、提示词四类目录。识别本机授权和当前资料库的范围，确认取消不会更改开放状态。 |
| C11 随后 | [保险箱](prototype/index.html#safe) 主密码页有约 78px 装饰锁，提示、输入与提交分离。 | 缩小装饰，警告与两次输入相邻。保留确认框、密码掩码、校验和解锁冷却。检查[新建条目](prototype/index.html#safe-new)、[标签](prototype/index.html#safe-tags)和[访问记录](prototype/index.html#safe-logs)。 |
| C12 随后 | [版本历史](prototype/index.html#versioning) 56px 模块栏与大约 59px 文件对比栏叠在全局标题下。无版本时主体大面积空白。 | 文件、版本名和保存放在同一侧。比较模式与编辑、恢复保留在正文顶栏。以真实快照呈现[当前对比](prototype/index.html#versioning-diff)，零版本保持真实空态。 |
| C13 核验 | [Git](prototype/index.html#versioning-git)、[同步](prototype/index.html#versioning-sync)有列表、历史、差异、远端动作和不可逆风险。 | 保留分支、待变更、历史、目标及失败详情，差异区自己滚动。危险操作的确认上下文不折叠，不对真实仓库进行写操作。 |
| C14 先 | [健康中心](prototype/index.html#health) 初次打开时绿色大图标与“尚未检查”同时出现。72px 图标、较大的行高使部分结果落在屏幕外。 | 中性待检查，检查中用实际状态，结束后根据结果着色。逐条可读，保留导出、重新诊断、日志和通知。 |
| C15 先 | [设置](prototype/index.html#settings) 当前字号、主题和密度控制同时可见，但主题样例和配置项间距偏大。导航高度与其他模块不统一。 | 主题卡渲染局部主题，选中同时用勾选和边框。设置行按栏宽切单列。切换主题、密度、字号、动效与导航宽度都必须即时反馈。 |
| C16 核验 | [远程访问](prototype/index.html#settings-host-access)、[数据](prototype/index.html#settings-data)、[快捷键](prototype/index.html#settings-shortcuts)及五个插件设置入口含长路径、权限和破坏性操作。 | 保留系统与插件分组，关键说明不可按全局规则隐藏。确认标题、当前值、单位、警告和取消能在小窗口访问。 |

## D　跨页面条件

| 编号与优先级 | 风险 | 复核动作 |
| --- | --- | --- |
| D01 先 | 手机首行留单字、资料库名被过早省略、重复空白栏位。 | [390px](prototype/index.html#phone-390) 看标题、资料库名、触发导航、工作台操作和卡片。再缩至 [320px](prototype/index.html#phone-320) 看全文与滚动。 |
| D02 先 | 把桌面控制高度同步到触摸后可能难以命中。 | 仔细区分 SVG、按钮和标签。对粗指针、用户主动切换到触摸、真实窄视口分别量尺寸。分栏调整还要检查键盘路径。 |
| D03 核验 | 输入法候选、快捷键和系统提示可能被评审工具拦截。 | 评审键避开现有命令，拼写组合时不接管。测试 Ctrl + K、Ctrl + Shift + N、Esc、Tab、Enter、Space、方向键以及 F8。 |
| D04 先 | 小屏菜单定位、弹窗底栏和外部滚动层叠加。 | 每次只关闭最上层。检查按钮、输入光标、滚动末尾和错误位置。若必须滚动，确保可滚到最后一个动作。 |
| D05 核验 | 颜色、字重或位移动画被当成唯一提示。 | 暗色、减少动效、大字号、窄栏分别查看。没有颜色仍能由文字或选中语义理解，关闭动画不能延误保存或返回。 |
| D06 核验 | 外观合并改变功能的实际点击路径。 | 对照两版控件树和命中位置，另以实际输入、保存、跨页读取与重开检验。本轮只保留代码与说明。已观察及待测范围在[走查记录](prototype-review.md)单列。 |

## E　P4 对多账号和工作区遗漏的复核

前述 A–D 关注产品现状。下列六项针对 P3 在压缩层级时漏掉的操作，来源为[原始反馈](source/request.md)和[固定版本对照](reuse.md)。P4 已写入相应源文件，实际渲染与功能结果仍待确认。

| 编号 | 前稿遗漏及用户影响 | P4 入口与复核动作 |
| --- | --- | --- |
| E01 | 一个条目只放一组账号、密码和标签。不同身份只能拆成多条，重命名和改网址无法共享。 | [同一条目三个账号](prototype/index.html#safe-multi) → 切换到校对，编辑手机号 → 切到交付。主账号不受影响。另试[一次录入两个账号](prototype/index.html#safe-batch) |
| E02 | 单条详情混合条目与账号编辑，搜索遗漏联系方式与备注。没有只清空当前密码、删除最后一个账号和多标签交集的路径。 | [搜索](prototype/index.html#safe-search) → 单独编辑 → 清空或保留密码 → [最后一个账号](prototype/index.html#safe-last-account)两次取消。手机端逐层返回，核对遮蔽与焦点 |
| E03 | 只列出 Space 与会话名，工作树和焦点目录没有独立状态，切换机器后难辨同一路径属于哪一端。 | [主目录](prototype/index.html#homecli) → [工作树](prototype/index.html#homecli-worktree) → [远端同路径](prototype/index.html#homecli-remote)。核对分支、终端、历史与启动目标 |
| E04 | 把终端等同于一个标签，无法在同一任务里并行摆放工具，也无法区分收起视图与结束进程。 | [嵌套分屏](prototype/index.html#homecli-panes) → 改比例 → 交换 → 放大还原 → 仅收起 → 恢复。再对比[关闭影响列表](prototype/index.html#homecli-close) |
| E05 | 缺少跨工作区的 Agent 树，等待确认的任务、无窗格子任务和未读完成状态难以发现。 | [需要处理](prototype/index.html#homecli-pending) → [回应等待](prototype/index.html#homecli-waiting) → [子任务预览](prototype/index.html#homecli-peek) → 保留为标签。核对原进程只出现一次 |
| E06 | 历史页显示固定的 Git 提交，找不到实际工作目录里的 Agent 会话，更无法保留上下文。 | [历史](prototype/index.html#homecli-history)和[Git 提交](prototype/index.html#homecli-commits)分开。试同一记录的定位、原 ID 恢复、新 ID 分支、仅部分可读和来源缺失。确认其他目录的记录不越界 |

## F　P6 对照录像后的操作风险

四段素材和附件的关键画面见 [M01–M05](motion.md)。下列风险和预期用于后续对照，实际走查范围另见[版本记录](prototype-review.md)。

| 编号 | 可能受影响的操作 | 对照方法 |
| --- | --- | --- |
| F01 | 状态收束过早会把等待或未连接画成完成 | [运行诊断](prototype/index.html#health-report)重跑后取消，再试断连。检查已锁定和未连接各有文字。[Agent 树](prototype/index.html#homecli-agents)收起再展开仍能处理等待输入 |
| F02 | 亮边盖住内容、装饰层抢走点击、输入重播动画 | [深色工作台](prototype/index.html#theme-claude-dark)跨缝移动并点文字或勾，分别核对打开、完成与撤销。改用键盘与减少动效，仍可读可用 |
| F03 | 加号与「新建」混淆，收回阶段有透明热区，窄屏盖住最后一张卡 | [桌面](prototype/index.html#home-quick)和[手机](prototype/index.html#phone-quick)快速反向、取消表单、停用插件。确认热区不缩小、焦点返回和四项命令归属，保留原「新建」去向 |
| F04 | 换项后旧值滞留，金额错读，动画复制敏感字段 | 切[历史范围](prototype/index.html#homecli-history)和[账本月份](prototype/index.html#ledger)，核对标识和金额。切换[账号](prototype/index.html#safe-multi)时检查遮蔽和复制目标，移动层只有首字 |
| F05 | 窄侧栏丢入口、当前项不清楚、未读点脱离来源 | [工作台](prototype/index.html#home)在短窗滚动两组，用 Tab 和 Esc 查看并关闭提示。切换主题、[触摸](prototype/index.html#density-touch)和[抽屉](prototype/index.html#phone-drawer)，回查模块与邮件状态 |
| F06 | [用户反馈](source/sidebar-theme-feedback.png)指出功能栏和按钮固定为黑色。P5 的快捷项、加号和外观缩略图各取不同颜色 | 在[外观](prototype/index.html#settings)选取四主题和两种明暗，比较缩略图、侧栏、主按钮、加号与悬停菜单。核对系统切换、焦点、触屏抽屉和恢复默认，见[走查](prototype-review.md) |

## G　P7 对四张反馈图的复核

以下问题可在 P6 原型代码中定位。产品实现按 [Huhu 当前源码和复用对照](reuse.md#p7-交互来源)单独核实。

| 反馈 | 原型缺口与代码差异 | 复验路径 |
| --- | --- | --- |
| [版本页](source/git-feedback.png)、[变更侧栏](source/homecli-git-feedback.png) | 旧 Git 页只有本次模拟提交，HomeCLI 把固定三行映射到两份无关差异。产品同步与工作区已共用 `CommitGraph`，资料库 Git 页另读日志。 | [J15](spec.md#j15版本git-和同步)统一显示合并线、父提交、路径和内容。回看两个不同提交中同名文件。 |
| [SSH 概况](source/ssh-feedback.png) | P6 切到概况便不再渲染页签，重新选择主机又强制回概况。产品已有连接标签，不据此认定实机会话丢失。 | [会话](prototype/index.html#ssh-session)留输入、进子目录，经概况、设置、另一台主机和其他模块返回。核实没有重复连接。 |
| [档案](source/archives-feedback.png) | P6 目录和主区都只列通讯录，记录弹窗没有持有文件的目录。产品本来就维护类型和 `index.md` 会话。 | [档案](prototype/index.html#notes-person)改字段、编辑正文、创建子项，再由文件树、收件目标和子笔记返回，核对同一标识和路径。 |

## 读数边界

- 卡片的布局外框与内部按钮分开量。笔记列表行的高度不等于标题按钮的命中高度。圆角和阴影不计入布局宽高。
- 初次观察的近似位置用于描述症状。[场景索引](screens.md)给出定位方法。待核对各组件的真实外框时，以运行中的量尺和浏览器元素边界为准。文字、日期、主题或滚动条不同会导致局部换行。
- 页面滚动、嵌套表格、虚拟行和溢出页签可能让 DOM 中的控件暂时不在视口。数量差异要结合滚动和断点归因，不能直接解释为功能增加或删除。

## 逐项复核可能被隐藏的内容

按 P6 样式中的 `display: none`、`clip-path`、点击穿透和条件选择器回查原始 DOM。下面列出需要特别关注的收缩点，实际可见与可达性还要按 [J19](spec.md) 在相同前置条件操作。

| 变化 | 原始内容与风险 | 留在界面的对应入口 |
| --- | --- | --- |
| 宽窗把位置行与页签对齐 | [AppShell.tsx](../../../../../../../packages/workbench/src/shell/AppShell.tsx) 的 `.hu-breadcrumb` 仅含文件夹图形、库名、箭头和当前页签名。引擎与按钮是同级相邻项。 | [框架布局](prototype/index.html) 仅在可替代位置足够时收起文字路径。顶部可切库，页签带当前名称，右侧仍可切主题、开通知。引擎异常时重新核对独立状态行 |
| 欢迎卡出现时收起重复鼓励语 | [HomeModule.tsx](../../../../../../../packages/workbench/src/home/HomeModule.tsx) 的标题、额外说明、欢迎内容与操作各自渲染。 | [工作台](prototype/index.html#home)的 `pages.home` 保留标题、自定义、新建、HomeCLI 和关闭。收起后卡片上移，其他操作不因此重置 |
| 窄卡片不再画右箭头 | [HomeModule.tsx](../../../../../../../packages/workbench/src/home/HomeModule.tsx) 的末尾 ChevronRight 是按钮内部装饰。 | 概览仍为完整按钮。用鼠标点击空白内距或在键盘聚焦后回车，应打开对应模块 |
| 窄文件树省略筛选图形 | 文件、星标、日记、标签与档案的图形会挤压标签文字。 | [模块区域](prototype/index.html) 限定在文件树筛选容器内，保留标签文本、顺序、选择语义与切换动作 |
| 窄邮件栏不常驻键帽提示 | [MailModule.tsx](../../../../../../../plugins/mail/src/ui/MailModule.tsx) 中 `.hu-mail-search-shortcut` 是按钮内带 `aria-hidden` 的 kbd。 | 保留“搜索邮件”按钮、原图形与该模块的快捷处理。与写信和窄列表一起检查 |
| 手机编辑栏移除弹性占位 | [Dashboard.tsx](../../../../../../../packages/workbench/src/home/Dashboard.tsx) 的 `.hu-flex-fill` 只是分隔工具组的无内容 span。 | 活动和不可用的备份、恢复、添加、取消、保存均按现有状态排列。小屏可换行触达 |
| 轻量标尺与装饰线 | 容易截走目标按钮的实际点击。 | [评审工具](prototype/index.html) 的量尺读数、边光、头像移动层以及概览分隔线不接收指针事件。图标说明允许指针移入阅读，Esc 可关闭，不能遮住相邻触发器 |
