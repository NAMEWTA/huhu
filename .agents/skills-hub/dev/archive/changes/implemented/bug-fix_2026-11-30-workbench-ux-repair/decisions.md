# 界面修复决策记录

2026-11-30（台北）依据用户批注、main `06684d78` 与参考项目固定提交整理。“用户决定”直接来自[批注原文](source/feedback-2026-11-30.md)；“本次选定”是按项目复用顺序作出的技术选择，其可见效果见 U00 的[确认记录](prototype-review.md)。

## 用户决定

| 决定 | 原话要点 | 影响 |
| --- | --- | --- |
| U-1 删除 Huhu 回收站 | “不需要回收站，当删除之后，就是系统资源的删除，根据系统自身删除文件的去向决定” | 删除 `notes.trash/restore/deletePermanent`、`.huhu/trash` 及“回收站”页签。删除文件交给操作系统回收站，系统拒收（超出容量、网络盘、无回收站的环境）时，先说明后果并请用户确认，再永久删除。 |
| U-2 标签只来自 YAML `tags` | “标签是指 yaml里的 tags 这个字段，这个是一个数组……文件里无需标签， #就是普通的字符” | 索引、搜索、标签云、`@`/建议与编辑器渲染都只认 frontmatter `tags`。“全部标签”只列有标签的文件。 |
| U-3 YAML 以笔记属性形式显示在文档顶部 | “学习类似 obsidian那样的渲染模式，可以直接的查看点击修改”；“yaml的显示，其实就是笔记属性，大概这样子显示就可以了” | 复用截图 4 中 OK 编辑器已有的 `PropertyPanel`，移到正文上方。 |
| U-4 侧栏不再放 Vault 切换块 | “这个是整体的切换，在顶部栏有就可以了” | 只保留顶栏入口。 |
| U-5 邮件先完整迁移参考项目 | “参考我给你参考的那个github开源项目进行复刻复制……第一步只是符合当前项目的完整迁移，无需考虑其他” | 以 one-mail 的邮箱工作区为准，不做自创布局。 |
| U-6 工作台讲究信息密集而有序 | “工作台是讲究信息密集而有序，每个控件都十分宝贵” | 列表、表格、表单全部按规格 §2 的紧凑密度。 |
| U-7 日期组件学习 GitHub 上的成熟实现 | “看看github上有哪些针对这种日期的选项框组件的最佳的交互模式是什么，学习复刻仿造” | 见 C-1。 |
| U-8 标签栏右键菜单与溢出排列 | “右键应该和类似vscode等相关的一样，可关闭左边，关闭右边，全部关闭”；“可以改变上面的这行导航栏tab的排列，是多了的隐藏，或者是可以多行，不隐藏” | 规格 §2.6：统一右键菜单（关闭、关闭其他、关闭左侧、关闭右侧、全部关闭），右端切换“单行收起 / 多行换行”。本次选定：默认单行；排列方式作为全局界面偏好，对所有标签栏生效；批量关闭遇到未保存文档或运行中终端时只确认一次。这三点已随 U00 版本确认。 |

## 技术选择与已确认的界面

| 选择 | 理由 | 被比较的方案 |
| --- | --- | --- |
| **C-1 日期组件采用 React Aria Components 1.22.1 的 DatePicker / DateRangePicker / TimeField**（[固定提交 `740c6c5c`](https://github.com/adobe/react-spectrum/tree/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc)，Apache-2.0）。交互：分段输入框（年/月/日/时/分各一段，可直接键入、方向键增减）＋右侧日历按钮，弹出月历格＋时刻段。参考代码：[DatePicker](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/src/DatePicker.tsx) · [DateField](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/src/DateField.tsx) · [Calendar](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/src/Calendar.tsx) · 样式起点 [starters/tailwind DatePicker](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/starters/tailwind/src/DatePicker.tsx)、[Calendar](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/starters/tailwind/src/Calendar.tsx) | Huhu 的 `HostDateField` 有 date、instant、带时区和 `disambiguation`（earlier/later）的 local-date-time 三种值。[@internationalized/date 的 `toZoned`](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/%40internationalized/date/src/conversion.ts#L358) 原生支持同一组消歧规则，可以一一映射，不用自写时区逻辑。分段输入在中文区域按“年/月/日”排列，键盘和读屏支持完整。一个组件族覆盖日期、日期时间、时刻和区间，可替换6 个文件中的 9 处共享组件调用和 15 处原生输入。 | react-day-picker 10.0.2 + Radix Popover（shadcn 做法，one-mail 也用它）只有日历格，时刻、时区和消歧都要自己写，违反复用优先；原生 `<input>` 正是现在的问题；Mantine Dates 会带入整套 Mantine 主题。 |
| **C-2 任务列表参考 Super Productivity**（[固定提交 `718aed4c`](https://github.com/johannesjo/super-productivity/tree/718aed4ce834705deb990a51e70785a87f2f3d76)，MIT）：行首圆形勾选完成，标题占主列，截止日期、类型、标签以紧凑元数据靠右，悬停显露次要操作。[task.component.html](https://github.com/johannesjo/super-productivity/blob/718aed4ce834705deb990a51e70785a87f2f3d76/src/app/features/tasks/task/task.component.html) · [task.component.scss](https://github.com/johannesjo/super-productivity/blob/718aed4ce834705deb990a51e70785a87f2f3d76/src/app/features/tasks/task/task.component.scss) · [task-list](https://github.com/johannesjo/super-productivity/blob/718aed4ce834705deb990a51e70785a87f2f3d76/src/app/features/tasks/task-list/task-list.component.html) | 用户要的是“todolist 到底怎么交互”。勾选完成是待办应用的通行做法，一步完成，可撤销。三态中的“进行中”用状态图标菜单设置。许可证允许复制。 | Plane（AGPL-3.0）的列表分组与状态下拉也可直接复制（许可证不构成限制，见用户裁定），以 Super Productivity 为主。 |
| **C-3 账本参考 HomiBook v1.2.4**（[固定提交 `5d3d7171`](https://github.com/saaangxy/HomiBook/tree/5d3d71713de805c95245378408b73f101f69659a)，MIT，已在[复用台账](../../../../../../../docs/upstream/ledger.md)登记）的页面结构：[MainLayout](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/layouts/MainLayout.tsx)、[HomePage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/HomePage.tsx)、[RecordsPage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/RecordsPage.tsx)、[AccountsPage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/AccountsPage.tsx)、[BudgetsPage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/BudgetsPage.tsx)、[StatsPage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/StatsPage.tsx)、[CalendarPage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/CalendarPage.tsx)、[RecurringTransactionsPage](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/pages/RecurringTransactionsPage.tsx)、[RecordFormDialog](https://github.com/saaangxy/HomiBook/blob/5d3d71713de805c95245378408b73f101f69659a/frontend/src/components/records/RecordFormDialog.tsx) | Huhu 账本的业务合同与图表配置本来就来自 HomiBook，它的前端同样基于 Radix，组件能直接对应。MIT 许可允许复制，按台账惯例保留出处。 | 自行设计账本版式：用户已明确反对“自己的想法”。 |
| **C-4 能力目录与扩展卡片参考 MCPHub**（[固定提交 `f4aad3de`](https://github.com/samanhappy/mcphub/tree/f4aad3de1857385b234887bb46f81fbc2fbf8816)，Apache-2.0，已在台账登记）：[ServerToolConfig](https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/frontend/src/components/ServerToolConfig.tsx)、[ToolCard](https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/frontend/src/components/ui/ToolCard.tsx)、[ToolPolicyPanel](https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/frontend/src/components/ToolPolicyPanel.tsx)、[MarketServerCard](https://github.com/samanhappy/mcphub/blob/f4aad3de1857385b234887bb46f81fbc2fbf8816/frontend/src/components/MarketServerCard.tsx) | 用户描述的就是“表单 + 多选筛选 + 点击开放/关闭”，MCPHub 的工具列表正是每项一个开关、按服务筛选、批量启停。 | 保持现状逐段说明：用户已判定“完全违背了易用”。 |
| **C-5 共享原语先行** | 截图里的问题大多来自同一类缺失：页面骨架、卡片、表单对话框、数据表和日期组件。先在 `packages/ui` 补齐，再让模块迁移，并用 lint 禁止模块直接写原生日期输入和无内边距卡片。 | 逐页修补：#19、#20 和其余模块还会各自再犯一次。 |
| **C-6 回收站的实现路径** | Engine 运行在 Electron `utilityProcess` 中，拿不到 `shell`。[监管器](../../../../../../../apps/desktop/src/main/engine-supervisor.ts#L195) 已有 `MessageChannelMain` 与 `shell`，由主进程执行 `shell.trashItem`。Engine 不在桌面宿主下运行时，用 `trash@10.1.1`（MIT）。都不可用时只提供“永久删除”，并要求确认。U03 实施前先按复用顺序核对这两条路径。 | 继续自建回收站：违背 U-1。 |

## 2026-11-30 用户补充：不做兼容

用户在本轮中途强调：“目前所有的change的改动都无需考虑兼容性等问题，你当我这个软件还没有正式发布，故无需任何的兼容，不需要无用冗余代码”。本 Change 的所有修改直接替换旧实现：删除旧组件、旧能力、旧 CSS 和旧测试，不留别名、迁移器或双路径。已有 `.huhu/trash` 按此决定处理：不写任何迁移或读取代码，回收站相关代码、能力与测试整体删除，磁盘上已有的 `.huhu/trash` 目录不由程序处理。

## 2026-11-30 用户裁定

| 问题 | 裁定 |
| --- | --- |
| Q1 邮件是否复制 one-mail 源码 | 可以直接复制复刻，许可证不需要考虑（用户原话：“本代码是我安全无任何条件的开发「但是前提是需要符合当前的项目规范」”）。U06 直接移植 one-mail 的界面组件，改为 Huhu 的命名、样式层、宿主接口与能力调用。该规则已写入根 `AGENTS.md`，适用于所有参考项目，包括 C-2 中原定只作行为参考的 Plane。 |
| Q2 Tasks、Inbox 的删除是否也改走系统回收站 | 同意，与知识库一致。 |

## 变更后要同步的现役资料

- [设计系统](../../../../notes/context/design-system.md)：补“共享原语与密度”一节，写明页面骨架、卡片、表单对话框、数据表、日期组件的用法和 lint。
- [知识库编辑器](../../../../notes/context/knowledge-editor.md)：属性面板位置与标签来源。
- [复用台账](../../../../../../../docs/upstream/ledger.md)：新增 React Aria、Super Productivity、MCPHub（界面部分）条目；HomiBook、one-mail 补界面迁移范围。
- [#18 对接决定](../feature_2026-11-29-issue-18-knowledge-memory/decisions.md#2026-11-30-与-homecli界面修复的对接)：回收站删除与标签来源已同步。
