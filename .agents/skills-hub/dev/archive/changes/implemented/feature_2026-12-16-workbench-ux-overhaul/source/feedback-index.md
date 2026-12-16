# 实机反馈来源索引（2026-12-16）

- 来源类型：用户在本会话中提交的 19 张带批注实机截图（Windows 桌面端，基于仓库 `main@47cd17f9` / v0.0.7）
- 收集时间：2026-12-16 13:22（UTC+08:00）
- 原始附件留存目录：`./screenshots/`
- 阶段要求：仅建立新 Change，完善全部文档、方案、规格、计划、票据与可交互原型，**先不开发业务代码**。

## 逐图原文与定位台账

| 编号 | 截图文件 | 所属模块 / 界面位置 | 用户批注原文（逐字记录） | 归类与核心诉求 |
| --- | --- | --- | --- | --- |
| S00 | [00-tasks-reminder-block.png](screenshots/00-tasks-reminder-block.png) | 任务（Tasks）详情右侧栏 · 底部「提醒」区块 | `[1]` 这里的整体的布局和渲染方式太丑了。很多显示很乱又突兀，例如这个时区「应该全局的，没必要每个地方都撰写」，然后下拉这种，以及对应的例如 添加提醒 和中心管理的按钮，就很奇怪突兀 | UI/UX 重构：消除分散时区（全局 Vault 时区）、去掉中英混排与 UTC/原生折叠、重塑提醒展示与操作按钮 |
| S01 | [01-tasks-summary-reminder-row.png](screenshots/01-tasks-summary-reminder-row.png) | 任务（Tasks）详情顶部属性卡 · 「提醒 · 1 个计划」行 | `[1]` 这个既然有提醒计划，是否可以这里有一个类似子项，点击之后就弹出一个list，然后显示每一个计划，然后可以点击添加提醒计划，这个方式是否更加的合适 | 交互架构重构：将提醒收敛到顶部属性卡的「提醒」子项，点击弹出/展开提醒计划列表并支持直接添加与管理 |
| S02 | [02-tasks-redundant-start-and-sort.png](screenshots/02-tasks-redundant-start-and-sort.png) | 任务（Tasks）详情表单 · 「最早可做时间」与「排序优先级」 | `[1]` 这个时间是多余的<br>`[2]` 这个无需显示出来，是属于内部逻辑 | 字段精简（直接删除不做兼容）：删除冗余「最早可做时间」（含顶部「可做时间」）；前端隐藏/移除内部「排序优先级」表单字段 |
| S03 | [03-tasks-autosave-and-dependencies.png](screenshots/03-tasks-autosave-and-dependencies.png) | 任务（Tasks）详情表单底部 · 「取消 / 保存任务」与「+ 添加前置 / + 添加后续」 | `[1]` 填写完成之后，是要失焦了，应该就是默认保护。不需要这两个按钮，看着很奇怪<br>`[2]` 这两个按钮同样很突兀，也很不引人注意 | 交互重构：「默认保存」（失焦/变更即自动保存），删除突兀的「取消 / 保存任务」按钮；重构「前置 / 后续」依赖关系入口，融入详情卡片体系 |
| S04 | [04-tasks-activity-more-info.png](screenshots/04-tasks-activity-more-info.png) | 任务（Tasks）详情底部 · 「活动」区「▶ 更多信息」 | `[1]` 这里更多信息只是显示源文件，很多余。注意这一切都是以用户的角度，他只需要操作他需要操作以及需要查看的。其他多余的他都不需要管理 | 核心设计原则 + 清理：删除「更多信息（源文件）」等面向开发者的内部元信息；全应用坚持用户视角，只呈现用户需查看与操作的内容 |
| S05 | [05-tasks-execution-mode-top.png](screenshots/05-tasks-execution-mode-top.png) | 任务（Tasks）详情 · 「任务执行方式（个人待办 / Agent）」 | `[1]` 这个任务执行方式应该是最顶部，这个是很重要的 | 信息层级重排：将「任务执行方式」提升至任务详情最顶部（核心模式切换位） |
| S06 | [06-tasks-agent-target-density.png](screenshots/06-tasks-agent-target-density.png) | 任务（Tasks）详情 · 「Agent 执行目标」配置区 | `[1]` 这里的显示，是否可以信息密度更高一些，例如 AGENT CLI 和 模型这个可以是同一行 选择本地目录这个也需要说明到底是什么意思 | 高密度布局 + 语义澄清：Agent CLI 与模型同行并排；「选择本地目录…」与工作目录同组并明确说明其含义与作用；去掉重复 `Asia/Taipei` 标注 |
| S07 | [07-tasks-agent-execution-and-resources.png](screenshots/07-tasks-agent-execution-and-resources.png) | 任务（Tasks）详情 · 「Agent 执行」区块与「本机派遣资源」 | `[1]` 这里整体的UI设计应该要统一<br>`[2]` 这种派遣资源是公共的，而不是某个具体任务的，所以是否其实不应该显示？应该在类似系统监控这种地方显示更加合适 | 视觉统一 + 职责迁移：统一 Agent 执行区卡片/按钮/排版；将全局公共的「本机派遣资源」移出单任务详情，迁至健康中心 / 系统监控等全局位置 |
| S08 | [08-tasks-agent-dispatch-failure.png](screenshots/08-tasks-agent-dispatch-failure.png) | 任务（Tasks）详情 · Agent 派发记录（「此 Agent 或会话目标不支持受控派遣。」） | `[1]` agent cli 派遣会失败，无法正确到达 home cli这个插件模块里 | 功能缺陷修复：排查并打通任务 Agent CLI 派发到 Home CLI 的完整路径（含 Windows / 新建会话 / Codex 等），解决「不支持受控派遣」导致无法落地 Home CLI 会话的问题 |
| S09 | [09-homecli-header-bloat-and-orca-drawer.png](screenshots/09-homecli-header-bloat-and-orca-drawer.png) | Home CLI 主工作区 · 顶栏与终端区域 | `[1]` 这部分占用太多了，应该尽可能的压缩，精简，或者一行尽可能显示更多的，而不是多行。例如这些「文件、变更、历史可以放置到右侧抽屉，学习orca」<br>`[2]` 这个才是主操作区域，应该尽可能的大，你可以参考 orca这种形式，更加的合理 | Orca 化空间重构：彻底压缩多行臃肿顶栏与重复 3 次的路径行，将「文件 / 变更 / 历史」收进右侧抽屉，最大化主终端操作区 |
| S10 | [10-homecli-pi-unpinned-bar-ux.png](screenshots/10-homecli-pi-unpinned-bar-ux.png) | Home CLI · Pi 会话顶部操作条（「放入当前标签 / 放入新标签 / 变更审查」） | `[1]` 这里的UI显示和布局十分难看，请你结合你的审美进行全面的优化处理调整 | 视觉与布局全面重设计：重构会话挂载/临时查看操作条的层级、按钮密度与视觉美感 |
| S11 | [11-homecli-pi-bar-cannot-close.png](screenshots/11-homecli-pi-bar-cannot-close.png) | Home CLI · Pi 会话操作条上的关闭按钮 `×` | `[1]` 这种我也无法关闭 | 交互缺陷修复：查清该会话条关闭按钮失效根因，确保任意打开的会话视图/标签均可可靠关闭 |
| S12 | [12-homecli-close-tab-dialog-remove.png](screenshots/12-homecli-close-tab-dialog-remove.png) | Home CLI · 「关闭选中的标签?（取消 / 仅收起视图 / 终止并关闭）」弹窗 | `[1]` 不需要有这个视图，点击关闭，就是终止并关闭，不存在收起视图这样的问题，你可以认为就是一个一个的TAB | 产品模型简化（取代旧决定）：取消「仅收起视图」概念与该二选一弹窗，Home CLI 标签页回归标准 Tab 心智——点关闭即终止并关闭 |
| S13 | [13-ssh-header-bloat-and-main-area.png](screenshots/13-ssh-header-bloat-and-main-area.png) | 远程连接（SSH）工作区 · 顶部信息栏与主操作区 | `[1]` 很多类似这种问题，这种区域占用太多<br>`[2]` 主操作区域不够大 | 系统性空间压缩：压缩 SSH 顶部多行状态/信息栏与工具条，释放终端与 SFTP 主操作区高度；并延伸巡检全软件类似头部臃肿页面 |
| S14 | [14-automations-plan-drawer-systemic-ux.png](screenshots/14-automations-plan-drawer-systemic-ux.png) | 自动化（Automations）· 右侧「计划详情」抽屉 | `[1]` 同样的问题，这种展开收起，以及相关的UI UX 和整体都不搭配，十分突兀。整体整个软件这种设计权限十分多，请你注意 | 抽屉重构 + 全软件系统性巡检：重构计划详情抽屉（顶栏窗控避让、去掉原生 `<details>` 折叠、去掉时区/UTC/技术详情/固定属性等开发态噪音），并系统盘点全软件同类设计缺陷（原文「设计权限」按上下文理解为「设计缺陷」） |
| S15 | [15-inbox-remove-feature.jpg](screenshots/15-inbox-remove-feature.jpg) | 收件箱（Inbox）插件整页 | `[1]` 感觉收件箱这个功能好像十分多余，现在的这样的涉及模式，应该是 任务 这个插件是相关信息内容的汇总，如果有相关的想法，应该在笔记直接创建或按模板创建即可。收件箱应该类似笔记里的一个模板。所以需要完整删除这个收件箱的功能能力 | 能力整块移除（未发布阶段零兼容）：完整删除「收件箱（Inbox）」插件、引擎、入口、首页统计卡、命令、MCP/CLI 与测试；随手记/收集场景回归知识库笔记新建与模板 |
| S16 | [16-homecli-drawer-typography-orca.png](screenshots/16-homecli-drawer-typography-orca.png) | Home CLI 右侧「工作区工具」抽屉 · 「工作区变更」标题字号 | `[1]` 例如这种字，应该都是整体需要克制，不要太大突兀，可以小一些，你认真查看一下 orca里针对字号的设计，复制仿造复刻 | 全局字阶体系复刻：深入对照 Orca 源码的字号/字重/行高/层次设计，完整复刻一套克制紧凑的桌面字阶到 Huhu 设计系统与全部模块 |
| S17 | [17-homecli-machines-delete-button.png](screenshots/17-homecli-machines-delete-button.png) | Home CLI 设置 · 「机器」管理列表（含 `ubuntu26` 连接失败项） | `[1]` 添加了机器，应该提供能够 删除该机器的按钮 | 功能补齐：为已添加的远端机器提供清晰的「删除机器」按钮与安全删除流程 |
| S18 | [18-workbench-global-fab-top-right.jpg](screenshots/18-workbench-global-fab-top-right.jpg) | 工作台全局 · 右下角悬浮 `+` 按钮（红箭头指向顶栏右侧图标区） | `[1]` 这个按钮请你放置到我红色箭头的位置，点击之后，现在一样的动画效果，但是是向下这样子动画弹出。这是全局的。 | 全局交互重定位：将全局悬浮 `+` 快捷新建按钮移至顶栏右侧工具区（展开/主题/通知按钮旁），保持现有弹性动效但改为向下动画弹出，全工作台统一生效 |
