# UI 审计：Windows 截图批注与代码取证

**范围、版本与环境。** 桌面端 0.0.3-rc.1，Windows（用户截图，缩放比例未知），中文界面，浅色主题。代码基线是 main `06684d78`。证据包括用户截图和本次静态读取的源码。本轮没有运行应用，也没有截图复验。

**覆盖情况。** 已覆盖知识库侧栏/编辑器/标签、任务列表与新建对话框、共享日期组件、账本总览与报表、邮件首页、新建自动化、发现扩展、网关能力目录。Agent 工作区与 SSH 页面转给 #19、#20。未覆盖：收件箱、保险箱、版本同步、设置中心、首页小组件、深色模式、窄窗与 200% 文字放大。这些由 U00 补一轮路由清单巡检，发现同类问题并入对应票。

优先级：**P0** 阻断任务或有数据风险；**P1** 能完成任务但交互错误、需要绕行；**P2** 版式和视觉失序。

| ID | 位置与状态 | 复现、实际结果与证据 | 影响与优先级 | 修复位置 | 复验 |
| --- | --- | --- | --- | --- | --- |
| K1 | 知识库侧栏顶部 | 侧栏头再放一个“20261130 / 知识库 · 本地文件”切换块，与顶栏的 Vault 切换重复。[截图 1](source/screenshots/01-knowledge-sidebar.png) · [NoteExplorer.tsx L91](../../../../plugins/notes/src/ui/NoteExplorer.tsx#L91) | 占掉侧栏首屏约 80px，两个入口做同一件事。P2 | 删除侧栏头及 `vaultSub` 文案，只留顶栏入口 | U03 |
| K2 | 知识库分类页签“回收站”及所有删除 | 删除笔记移入 Vault 内的 `.huhu/trash`，有恢复和永久删除两个能力。Tasks、Inbox 也走这套回收站。[截图 1](source/screenshots/01-knowledge-sidebar.png) · [Trash](../../../../packages/vault/src/trash.ts) · [notes.trash](../../../../plugins/notes/src/engine/index.ts#L192) | 用户要求删除就是系统层面的删除，Huhu 不另设回收站。自建回收站还让被删文件留在 Vault 里，会被同步和备份带走。P1 | 删除 Huhu 回收站及其能力、页签和数据；删除改为调用系统回收站，系统拒收时明确确认永久删除 | U03 |
| K3 | 笔记编辑器顶部 | YAML 不显示在文档里，只在右侧检查器里有属性面板。[截图 2](source/screenshots/02-editor-frontmatter.png) · [截图 4](source/screenshots/04-note-properties.png) · [NoteEditorSurface.tsx L283](../../../../plugins/notes/src/ui/documents/NoteEditorSurface.tsx#L283) 传入 `properties={false}` 和 `propertiesTarget` | 用户想在正文上方直接看到并点击修改属性（Obsidian 式）。P1 | 在文档顶部渲染 OK 编辑器已有的 `PropertyPanel`（截图 4 就是它），检查器不再重复 | U03 |
| K4 | 标签视图 | 选“全部标签”后列出所有笔记，包括没有标签的。标签由 YAML `tags` 与正文 `#xx` 合并而来。编辑器还把正文 `#入门` 渲染成标签块。[截图 3](source/screenshots/03-tags-view.png) · [vault-index.ts L176–L177](../../../../packages/vault/src/index/vault-index.ts#L176) · [parseTags](../../../../packages/vault/src/index/links.ts#L33) · [NotesModule.tsx L140](../../../../plugins/notes/src/ui/NotesModule.tsx#L140) · OK 编辑器 `tag-view` 扩展 | 标签含义与用户的 Obsidian 习惯相反，正文里的 `#` 被误当标签。P1 | 标签只取 YAML `tags`（字符串数组，兼容单个字符串）；“全部标签”只列有标签的文件；编辑器不再把 `#xx` 当标签渲染；示例 Vault 改为 YAML 写法 | U03 |
| D1 | 共享日期输入 | 日期：原生输入框加一个日历图标，图标弹出的不是日历，而是“年（数字框）/月（下拉）/日（下拉）”，三个控件高度、宽度都不一致。[截图 6](source/screenshots/06-date-parts.png) · [DateCalendar.tsx](../../../../packages/ui/src/components/DateCalendar.tsx) | 选日期要分三步填，看不到星期和月历。P1 | 换成统一的日期组件（见决定 D3） | U02 |
| D2 | 共享日期时间输入 | 日期时间直接用 Chromium 原生 `datetime-local`，弹出系统蓝色日历和时刻列，显示 `mm/dd/yyyy --:-- --` 的美式占位。[截图 5②](source/screenshots/05-task-dialog.png) · [截图 7](source/screenshots/07-native-datetime.png) · [DateTimePicker.tsx L114](../../../../packages/ui/src/components/DateTimePicker.tsx#L114) | 风格与主题脱节，格式随系统区域设置变化，中文界面出现英文占位。P1 | 同 D1 | U02 |
| D3 | 模块里的原生日期框 | 16 处直接写 `<input type=date/time/datetime-local>`：账本 12 处（Recurring、FinancialNotes×2、Budgets×2、Accounts×2、Reports×2、Records×2、RecordEditor）、自动化 3 处（OccurrenceHistory、RuleEditor、PlanScheduleControls）、Tasks 1 处（TaskFollowUp）。另有 6 个模块通过共享 `DateTimePicker` 用到 D1/D2 的控件。[截图 10](source/screenshots/10-ledger-report.png) 的开始/结束日期即为此类 | 同一产品里有三种日期控件。P1 | 全部改用共享组件，lint 禁止模块直接写原生日期输入 | U02 |
| F1 | 新建任务对话框 | 单栏长表单，要滚动才能看到“任务执行方式”和保存按钮。[截图 5①](source/screenshots/05-task-dialog.png) · 两栏规则在 [tw.css L249](../../../../packages/ui/src/styles/components/tw.css#L249) 要求容器 ≥660px，而 [`.shell-modal-wide`](../../../../packages/workbench/src/shell/shell.css#L1122) 只有 680px，扣掉内边距后达不到（推断，U00 实测确认） | 常用的新建操作需要拖动滚动条。P1 | 修共享表单对话框版式（规格 §2.3），再调整任务字段分组 | U01、U04 |
| F2 | 新建自动化对话框 | 20 多个字段堆成一列；cron 原文和时区输入框直接暴露；“做什么”既是分组标题又是字段名。[截图 15](source/screenshots/15-automation-dialog.png) · [RuleEditor.tsx L239–L544](../../../../plugins/automations/src/ui/RuleEditor.tsx#L239) | 同 F1，而且用户看不出规则什么时候触发。P1 | 共享表单版式，按“做什么 / 何时 / 高级”分区，用一句话摘要代替 cron 原文 | U07 |
| T1 | 任务列表状态列 | 每行左端是原生 `<select>` 下拉，用来改状态。[截图 8①](source/screenshots/08-task-list.png) · [TaskViews.tsx L21–L29](../../../../plugins/tasks/src/ui/TaskViews.tsx#L21) | 完成一项任务要“点开下拉→选已完成”两步，下拉占 104px。P1 | 改为行首圆形勾选（完成/重开），状态用图标菜单，参考 Super Productivity | U04 |
| T2 | 任务列表分组与列宽 | 分组标题、组计数和“没有进行中的任务”只占第一列；名称列吃掉剩余宽度，名称与日期之间大片空白；行高 60px。[截图 8②](source/screenshots/08-task-list.png) · [tasks.css L25–L29](../../../../plugins/tasks/src/ui/tasks.css#L25) | 一屏只能看到约 10 条，空白没有信息。P1 | 分组行跨整行；元数据靠右紧排；行高按密度变量取 36px | U04 |
| L1 | 账本空态与页头 | “当前账本”标签、选择框和“新建账本”按钮不在一条基线上；空态标题和按钮顶到内容区左边缘，没有页边距。[截图 9](source/screenshots/09-ledger-empty.png) · [ledger index.tsx L149](../../../../plugins/ledger/src/ui/index.tsx#L149) | 第一次打开就是这一屏。P2 | 共享页面骨架（规格 §2.1）：页头、工具栏、内容区页边距 | U05 |
| L2 | 账本报表 | “账本已创建。”提示贴边；筛选控件高度不一，复选框与按钮混排；三个汇总数字没有卡片；`<details>` 原样显示三角；两个图表标题一左一右悬空，没有图。[截图 10](source/screenshots/10-ledger-report.png) · [Reports.tsx L128–L215](../../../../plugins/ledger/src/ui/Reports.tsx#L128) | 整个账本都是这种裸 HTML 拼法：`ledger.css` 只覆盖图表和预算，页面大量 `<p role=status>` 直接输出。P1 | 账本各页按 HomiBook 页面结构重排（决定 D5） | U05 |
| M1 | 邮件首页 | 只有标题、三个页签、四个按钮和一张空卡片，没有采用参考项目的三栏邮箱工作区。[截图 11](source/screenshots/11-mail.png) · [MailModule.tsx L45](../../../../plugins/mail/src/ui/MailModule.tsx#L45) | 用户要求先完整迁移参考项目的交互。P1 | 按 one-mail 的邮箱工作区迁移（决定 D6） | U06 |
| X1 | 发现外部扩展 | 卡片内文字、徽标和安装按钮贴着卡片边框，标题和版本挤在同一行，权限标签与分类标签样式相同。[截图 16](source/screenshots/16-discover-extensions.png) · [DiscoverPanel.tsx L80](../../../../packages/workbench/src/plugins/DiscoverPanel.tsx#L80) 用内联 grid，[`.hu-card-alt`](../../../../packages/ui/src/styles/components/small-etc.css#L20) 没有内边距 | 所有直接用 `.hu-card-alt` 当卡片的地方都有这个问题。P2 | 共享卡片补内边距与结构（规格 §2.2），扩展卡片参考 MCPHub | U08 |
| G1 | 网关能力目录与授权 | 表头下只有一行空态；“允许外部工具访问的 SSH 主机”“内置工具授权”“授权对象”“批量开放策略”逐段堆叠，复选框、“开启所选/关闭所选”和“预览批量操作”分散在不同段落。[截图 17](source/screenshots/17-mcp-catalog.png) · [ToolPolicyCatalog.tsx L162–L243](../../../../packages/workbench/src/gateway/ToolPolicyCatalog.tsx#L162) | 用户看不出怎么开放一个能力。P1 | 一张表：搜索、来源/状态多选筛选、每行开关、勾选后出现批量开放/关闭（规格 §8） | U08 |
| S1 | 共享组件与密度 | 上述问题有同一个根：页面直接用原生元素和无内边距的容器拼装，没有页面骨架、卡片、表单对话框和数据表的统一规则。 | 模块各自排版，用户在不同页面看到不同控件。P1 | 规格 §2 的共享原语，加 lint 防回退 | U01 |

## 转交的问题

| 截图 | 归属 | 已写入 |
| --- | --- | --- |
| 12、13 Agent 工作区与 herdr-app | #19 | [规格 §4 逐区对照](../2026-11-30-issue-19-homecli/spec.md#4-herdr-app-交互对照与验收) · [07 原型票](../2026-11-30-issue-19-homecli/tasks/07-workbench-prototype.md) |
| 14 SSH 页面 | #20 | [信息架构表](../2026-11-30-issue-20-ssh-workbench/decisions.md#2026-11-30-用户截图反馈信息架构) · [03 原型票](../2026-11-30-issue-20-ssh-workbench/tasks/03-experience-prototype.md) |
