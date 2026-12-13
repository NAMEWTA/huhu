# P7 场景与操作索引

[打开原型](prototype/index.html) · [Change](brief.md) · [操作说明](prototype/README.md) · [设计](design.md) · [动效与反向操作](motion.md) · [实际验证](prototype-review.md)

共 **276 个入口，23 组**。点击表格第一列，或在 HTML 右上角「场景」中搜索相同名称。片段名是这个文件内的定位标识，包含页面、操作中状态、菜单、表单、视口和主题组合。保留整个 `prototype/` 目录，只打开其中的 `index.html`，即可在同一页面里继续操作。入口数不等于完成验收的数量。

[P7 连续操作](prototype/README.md#从四张反馈图开始)从 [Git](prototype/index.html#versioning-git)、[HomeCLI 提交](prototype/index.html#homecli-commits)、[SSH 会话](prototype/index.html#ssh-session)和[档案目录](prototype/index.html#notes-person)进入。清单计入原有入口，点击后的路径与反向操作见 [J05、J10、J11、J15](spec.md)。

P7 配色从[外观](prototype/index.html#settings)开始。可从[配色表](design.md#全高功能栏和局部强调)进入八种工作台，再点加号或切换模块。回到「场景」可直接选择明暗模式和主题。

[场景表](prototype/js/review/catalog.js)中定义 `scenes` 和 `catalog`，[入口分派](prototype/js/review/scenes.js)中的 `showScene` 选择页面。[工作台](prototype/js/workbench/cards.js)和[各模块](prototype/js/plugins/)在 `sceneHooks` 登记对应的操作。直接打开片段会用样例数据构造界面。已经改变的数据可能影响后续场景，选择「重置数据」即可还原。触屏和网页使用模拟展示，终端与发送不会连接真实服务。

[启动](#section-1) · [空资料库](#section-2) · [工作台](#section-3) · [知识库](#section-4) · [任务](#section-5) · [收件箱](#section-6) · [账本](#section-7) · [邮件](#section-8) · [HomeCLI](#section-9) · [远程连接](#section-10) · [自动化](#section-11) · [插件中心](#section-12) · [能力网关](#section-13) · [保险箱](#section-14) · [版本历史](#section-15) · [健康中心](#section-16) · [设置](#section-17) · [窗口尺寸](#section-18) · [外观主题](#section-19) · [交互密度](#section-20) · [字号](#section-21) · [网页端](#section-22) · [触屏](#section-23)

<a id="section-1"></a>

## 启动

比较打开、新建、示例和导览的主次，退出系统选择器要能回到原处。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [选择资料库](prototype/index.html#start) | `#start` | 启动桌面，暂不打开资料库 |
| [导览 · 资料库](prototype/index.html#start-tour) | `#start-tour` | 工作台导览 |
| [导览 · 收件箱](prototype/index.html#start-tour-inbox) | `#start-tour-inbox` | 工作台导览 → 下一页 |
| [导览 · 知识库](prototype/index.html#start-tour-notes) | `#start-tour-notes` | 工作台导览 → 第三页 |

<a id="section-2"></a>

## 空资料库

默认布局不依赖演示数据。检查没有条目时是否能找到第一次新建或添加动作。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [首次使用](prototype/index.html#empty) | `#empty` | 打开空资料库 |
| [编辑默认卡片](prototype/index.html#empty-edit) | `#empty-edit` | 自定义 |

<a id="section-3"></a>

## 工作台

辨认当前资料库、待推进任务和最近文档。比较标题与卡片的左右边界、首屏可完整阅读的行数。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [继续今天的工作](prototype/index.html#home) | `#home` | 打开山海工作室 |
| [快捷操作 · 加号展开](prototype/index.html#home-quick) | `#home-quick` | 工作台右下角 → 快捷操作 |
| [切换资料库](prototype/index.html#home-switch) | `#home-switch` | 标题栏 → 山海工作室 |
| [通知](prototype/index.html#home-notifications) | `#home-notifications` | 右上角 → 通知 |
| [命令面板](prototype/index.html#home-command) | `#home-command` | Ctrl + K |
| [快速捕获](prototype/index.html#home-capture) | `#home-capture` | Ctrl + Shift + N |
| [新建进入知识库](prototype/index.html#home-new) | `#home-new` | 新建 → 知识库 |
| [打开功能标签](prototype/index.html#home-open-tab) | `#home-open-tab` | 标签栏 → 打开功能标签 |
| [专注模式](prototype/index.html#home-focus) | `#home-focus` | 专注模式 |
| [主按钮悬停](prototype/index.html#home-hover) | `#home-hover` | 将鼠标指向新建 |
| [键盘焦点](prototype/index.html#home-keyboard) | `#home-keyboard` | Tab → 自定义 |
| [自定义布局](prototype/index.html#home-edit) | `#home-edit` | 自定义 |
| [恢复布局备份](prototype/index.html#home-backup) | `#home-backup` | 自定义 → 恢复布局备份 |
| [恢复默认布局](prototype/index.html#home-reset) | `#home-reset` | 自定义 → 恢复默认布局 |
| [添加卡片](prototype/index.html#home-catalog) | `#home-catalog` | 自定义 → 添加卡片 |
| [卡片背面与参数](prototype/index.html#home-params) | `#home-params` | 自定义 → 添加卡片 → 专注 → 参数 |
| [输入与焦点](prototype/index.html#home-input) | `#home-input` | 自定义 → 添加卡片 → 搜索“任务” |
| [目录筛选](prototype/index.html#home-catalog-filter) | `#home-catalog-filter` | 自定义 → 添加卡片 → 搜索“专注” |
| [无匹配卡片](prototype/index.html#home-catalog-empty) | `#home-catalog-empty` | 自定义 → 添加卡片 → 搜索“未安装的卡片名称” |
| [任务卡设置](prototype/index.html#home-config) | `#home-config` | 自定义 → 设置 我的任务 |
| [隐藏任务卡](prototype/index.html#home-hidden) | `#home-hidden` | 自定义 → 我的任务 → 隐藏 |
| [恢复隐藏卡片](prototype/index.html#home-catalog-restore) | `#home-catalog-restore` | 自定义 → 隐藏我的任务 → 添加卡片 → 搜索任务 |
| [离开前处理草稿](prototype/index.html#home-leave) | `#home-leave` | 自定义 → 隐藏任务卡 → 切换知识库 |
| [无法读取备份](prototype/index.html#home-invalid) | `#home-invalid` | 自定义 → 恢复布局备份 → 选择损坏样例 |
| [今天的任务](prototype/index.html#home-today) | `#home-today` | 我的任务 → 今天 |
| [专注计时](prototype/index.html#home-timer) | `#home-timer` | 开始专注 |
| [暂停专注](prototype/index.html#home-pause) | `#home-pause` | 开始专注 → 暂停 |
| [确认重置](prototype/index.html#home-reset-timer) | `#home-reset-timer` | 开始专注 → 暂停 → 重置 |
| [今日习惯](prototype/index.html#home-habits) | `#home-habits` | 滚动到习惯卡 |
| [日常工作台](prototype/index.html#home-return) | `#home-return` | 关闭欢迎卡片 |

<a id="section-4"></a>

## 知识库

从文件树或档案打开正文。核对选中记录、字段、笔记、子目录与附件归属，返回同一层。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [资料与文件树](prototype/index.html#notes) | `#notes` | 打开知识库 |
| [编辑笔记](prototype/index.html#notes-editor) | `#notes-editor` | 旅行书单.md |
| [阅读模式](prototype/index.html#notes-read) | `#notes-read` | 旅行书单.md → 阅读 |
| [源码模式](prototype/index.html#notes-source) | `#notes-source` | 旅行书单.md → 源码 |
| [文件](prototype/index.html#notes-all) | `#notes-all` | 文件 |
| [星标](prototype/index.html#notes-favorites) | `#notes-favorites` | 星标 |
| [日记](prototype/index.html#notes-daily) | `#notes-daily` | 日记 |
| [标签](prototype/index.html#notes-tags) | `#notes-tags` | 标签 |
| [Wiki](prototype/index.html#notes-wiki) | `#notes-wiki` | Wiki |
| [记忆](prototype/index.html#notes-memory) | `#notes-memory` | 记忆 |
| [档案分类](prototype/index.html#notes-archives) | `#notes-archives` | 档案 |
| [通讯录](prototype/index.html#notes-directory) | `#notes-directory` | 档案 → 通讯录 |
| [档案字段与文件](prototype/index.html#notes-person) | `#notes-person` | 档案 → 通讯录 → 张三 |
| [新建笔记](prototype/index.html#notes-new) | `#notes-new` | 新建笔记 |
| [新建文件夹](prototype/index.html#notes-new-folder) | `#notes-new-folder` | 新建文件夹 |
| [从模板新建](prototype/index.html#notes-template) | `#notes-template` | 从模板新建 |
| [文档菜单](prototype/index.html#notes-context) | `#notes-context` | 右键旅行书单.md |
| [JSON 文本](prototype/index.html#notes-json) | `#notes-json` | 参考资料 → 点位.json |
| [PDF 校样](prototype/index.html#notes-pdf) | `#notes-pdf` | 参考资料 → 路线图校样.pdf |
| [在 PDF 中查找](prototype/index.html#notes-pdf-find) | `#notes-pdf-find` | 参考资料 → 路线图校样.pdf → 查找 |

<a id="section-5"></a>

## 任务

区分打开任务与完成任务。核对标题、日期、目标目录、完成圆点及撤销入口的相对位置。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [接下来](prototype/index.html#tasks) | `#tasks` | 打开任务 |
| [筛选分类和任务](prototype/index.html#tasks-filter) | `#tasks-filter` | 筛选分类和任务 |
| [新建文件夹](prototype/index.html#tasks-folder-new) | `#tasks-folder-new` | 新建文件夹 |
| [新建任务](prototype/index.html#tasks-create) | `#tasks-create` | 新建任务 |
| [任务详情](prototype/index.html#tasks-detail) | `#tasks-detail` | 任务详情 |
| [已完成](prototype/index.html#tasks-completed) | `#tasks-completed` | 已完成 |
| [日历](prototype/index.html#tasks-calendar) | `#tasks-calendar` | 日历 |
| [选择录入位置](prototype/index.html#tasks-target) | `#tasks-target` | 选择录入位置 |
| [完成与撤销](prototype/index.html#tasks-undo) | `#tasks-undo` | 完成与撤销 |
| [项目文件夹](prototype/index.html#tasks-folder) | `#tasks-folder` | 山海计划 |
| [文件夹操作](prototype/index.html#tasks-folder-menu) | `#tasks-folder-menu` | 山海计划 → 文件夹操作 |
| [任务关系图](prototype/index.html#tasks-graph) | `#tasks-graph` | 山海计划 → 关系图 |
| [搜索无结果](prototype/index.html#tasks-empty) | `#tasks-empty` | 搜索 → 当前目录没有的任务 |
| [收起导航](prototype/index.html#tasks-collapse) | `#tasks-collapse` | 收起导航 |

<a id="section-6"></a>

## 收件箱

区分收集、编辑、归档、转为档案与转为任务。选择范围和目标名称应始终明确。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [待处理](prototype/index.html#inbox) | `#inbox` | 打开收件箱 |
| [筛选](prototype/index.html#inbox-filter) | `#inbox-filter` | 筛选 |
| [展开完整编辑](prototype/index.html#inbox-create) | `#inbox-create` | 展开完整编辑 |
| [选中条目](prototype/index.html#inbox-read) | `#inbox-read` | 周五之前确认展架尺寸 |
| [编辑收集条目](prototype/index.html#inbox-edit) | `#inbox-edit` | 选择展架记录 → 编辑收集条目 |
| [转为任务](prototype/index.html#inbox-task) | `#inbox-task` | 选择展架记录 → 转为任务 |
| [转为笔记](prototype/index.html#inbox-note) | `#inbox-note` | 选择展架记录 → 转为笔记 |
| [转为档案](prototype/index.html#inbox-archive) | `#inbox-archive` | 选择展架记录 → 转为档案 |
| [批量操作](prototype/index.html#inbox-bulk) | `#inbox-bulk` | 勾选收集记录 |
| [已整理](prototype/index.html#inbox-organized) | `#inbox-organized` | 已整理 |
| [已归档](prototype/index.html#inbox-archived) | `#inbox-archived` | 已归档 |

<a id="section-7"></a>

## 账本

金额、币种、时期与账户在摘要、明细和报表中可互查。空表单不得提交。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [收支总览](prototype/index.html#ledger) | `#ledger` | 打开账本 |
| [记一笔](prototype/index.html#ledger-create) | `#ledger-create` | 记一笔 |
| [新建账本](prototype/index.html#ledger-new-book) | `#ledger-new-book` | 新建账本 |
| [调整总览卡片](prototype/index.html#ledger-arrange) | `#ledger-arrange` | 调整总览卡片 |
| [财务笔记](prototype/index.html#ledger-journal) | `#ledger-journal` | 财务笔记 |
| [流水](prototype/index.html#ledger-records) | `#ledger-records` | 流水 |
| [账户](prototype/index.html#ledger-accounts) | `#ledger-accounts` | 账户 |
| [预算](prototype/index.html#ledger-budgets) | `#ledger-budgets` | 预算 |
| [固定收支与贷款](prototype/index.html#ledger-recurring) | `#ledger-recurring` | 固定收支与贷款 |
| [日历](prototype/index.html#ledger-calendar) | `#ledger-calendar` | 日历 |
| [报表](prototype/index.html#ledger-reports) | `#ledger-reports` | 报表 |
| [账本设置](prototype/index.html#ledger-books) | `#ledger-books` | 账本设置 |
| [导入与恢复](prototype/index.html#ledger-backups) | `#ledger-backups` | 导入与恢复 |
| [新增账户](prototype/index.html#ledger-account-new) | `#ledger-account-new` | 账户 → 新增账户 |
| [新增字典条目](prototype/index.html#ledger-dictionary-new) | `#ledger-dictionary-new` | 账户 → 新增字典条目 |
| [新增预算](prototype/index.html#ledger-budget-new) | `#ledger-budget-new` | 预算 → 新增预算 |
| [新建固定收支](prototype/index.html#ledger-recurring-new) | `#ledger-recurring-new` | 固定收支 → 新建固定收支 |
| [导入账单](prototype/index.html#ledger-import) | `#ledger-import` | 流水 → 导入账单 |

<a id="section-8"></a>

## 邮件

联系人、主题与未读状态分开。写信时填写演示数据，离开前核对保留与放弃草稿。仅在本页模拟。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [会话列表](prototype/index.html#mail) | `#mail` | 打开邮件 |
| [联系人时间线](prototype/index.html#mail-contact) | `#mail-contact` | 选择最后一条会话 |
| [阅读邮件](prototype/index.html#mail-read) | `#mail-read` | 林可 → 周五的校对安排 |
| [搜索邮件](prototype/index.html#mail-search) | `#mail-search` | 搜索邮件 |
| [写信](prototype/index.html#mail-compose) | `#mail-compose` | 写信 |
| [添加邮箱](prototype/index.html#mail-account) | `#mail-account` | 添加邮箱 |
| [草稿](prototype/index.html#mail-drafts) | `#mail-drafts` | 草稿 |
| [发件箱](prototype/index.html#mail-outbox) | `#mail-outbox` | 发件箱 |
| [邮件设置](prototype/index.html#mail-settings) | `#mail-settings` | 邮件设置 |
| [离开写信](prototype/index.html#mail-discard) | `#mail-discard` | 写信 → 输入主题 → Esc |

<a id="section-9"></a>

## HomeCLI

切换机器、主目录与工作树。检查任务树、分屏与原目录历史。点 Git 提交进入图谱，逐文件核对差异。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [工作空间](prototype/index.html#homecli) | `#homecli` | 打开 HomeCLI |
| [新建会话](prototype/index.html#homecli-new) | `#homecli-new` | 新建会话 → 程序、目标、打开位置 |
| [机器管理](prototype/index.html#homecli-machines) | `#homecli-machines` | 机器与连接状态 |
| [工作区操作](prototype/index.html#homecli-space-menu) | `#homecli-space-menu` | 沿海步道 → Space 操作 |
| [新建工作区](prototype/index.html#homecli-space-new) | `#homecli-space-new` | 本机 → 新建 Space |
| [新建 Git 工作树](prototype/index.html#homecli-worktree-new) | `#homecli-worktree-new` | 沿海步道 → 新建工作树 |
| [分支工作树](prototype/index.html#homecli-worktree) | `#homecli-worktree` | 沿海步道 → feature/map → 历史 |
| [同路径的另一台机器](prototype/index.html#homecli-remote) | `#homecli-remote` | 工作室 Linux → 预览站 → 历史 |
| [终端与标签](prototype/index.html#homecli-terminal) | `#homecli-terminal` | 沿海步道 → 终端 |
| [左右分屏](prototype/index.html#homecli-split) | `#homecli-split` | 终端 → 向右分屏 → Shell |
| [嵌套三窗格](prototype/index.html#homecli-panes) | `#homecli-panes` | 左右分屏 → 右侧向下分屏 |
| [放大窗格](prototype/index.html#homecli-zoom) | `#homecli-zoom` | 分屏 → 放大窗格 |
| [收起或结束会话](prototype/index.html#homecli-close) | `#homecli-close` | 分屏 → 关闭标签 |
| [工作区命令](prototype/index.html#homecli-commands) | `#homecli-commands` | 终端底部 → 命令 |
| [跨工作区 Agent 树](prototype/index.html#homecli-agents) | `#homecli-agents` | 工作区侧栏 → Agents |
| [预览子任务](prototype/index.html#homecli-peek) | `#homecli-peek` | 整理步道导览 → 核对地图编号 |
| [等待输入的 Agent](prototype/index.html#homecli-waiting) | `#homecli-waiting` | Agents → 审阅地图校样 |
| [全部会话](prototype/index.html#homecli-all) | `#homecli-all` | 全部会话 → 按工作区分组 |
| [需要处理](prototype/index.html#homecli-pending) | `#homecli-pending` | 需要处理 → 等待输入与未读完成 |
| [未归属的会话](prototype/index.html#homecli-unassigned) | `#homecli-unassigned` | 全部会话 → 未归属 → 归入 |
| [工作目录会话历史](prototype/index.html#homecli-history) | `#homecli-history` | 沿海步道 → main → 历史 |
| [项目会话历史](prototype/index.html#homecli-project) | `#homecli-project` | 历史 → 项目 |
| [机器会话历史](prototype/index.html#homecli-machine-history) | `#homecli-machine-history` | 历史 → 整台机器 |
| [筛选 Agent 和分组](prototype/index.html#homecli-history-filter) | `#homecli-history-filter` | 历史 → 显示与筛选 |
| [按对话内容查找](prototype/index.html#homecli-history-search) | `#homecli-history-search` | 历史 → 搜索旧码头 |
| [历史详情与首条指令](prototype/index.html#homecli-history-detail) | `#homecli-history-detail` | 历史 → 北入口无障碍路线 |
| [在原目录恢复](prototype/index.html#homecli-resume) | `#homecli-resume` | 历史详情 → 在原目录恢复 |
| [分支为新会话](prototype/index.html#homecli-fork) | `#homecli-fork` | 历史详情 → 分支为新会话 |
| [定位活动会话](prototype/index.html#homecli-live) | `#homecli-live` | 历史 → 整理步道导览 → 定位终端 |
| [部分对话可读](prototype/index.html#homecli-partial) | `#homecli-partial` | 历史 → 旧码头补拍计划 |
| [来源缺失与受限恢复](prototype/index.html#homecli-missing) | `#homecli-missing` | 历史 → 归档的访谈摘录 |
| [文件](prototype/index.html#homecli-files) | `#homecli-files` | 打开工作目录工具 → 文件 |
| [变更](prototype/index.html#homecli-changes) | `#homecli-changes` | 变更 → 工作区 |
| [Git 提交图谱](prototype/index.html#homecli-commits) | `#homecli-commits` | 变更 → Git 提交 |
| [变更审阅](prototype/index.html#homecli-review) | `#homecli-review` | 审阅 → 查看差异或添加意见 |

<a id="section-10"></a>

## 远程连接

核对主机名称、地址和指纹。在两台演示主机上切换终端、SFTP、概况和设置，返回原会话。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [主机概况](prototype/index.html#ssh) | `#ssh` | 打开远程连接 |
| [快速连接](prototype/index.html#ssh-quick) | `#ssh-quick` | 快速连接 |
| [新建主机](prototype/index.html#ssh-create) | `#ssh-create` | 新建主机 |
| [传输中心](prototype/index.html#ssh-transfer) | `#ssh-transfer` | 传输中心 |
| [更多操作](prototype/index.html#ssh-host-more) | `#ssh-host-more` | 更多操作 |
| [新建规则](prototype/index.html#ssh-rule) | `#ssh-rule` | 新建规则 |
| [编辑主机](prototype/index.html#ssh-edit) | `#ssh-edit` | 编辑 |
| [首次连接确认](prototype/index.html#ssh-trust) | `#ssh-trust` | 工作室 · 资料站 → 连接 |
| [终端与 SFTP 会话](prototype/index.html#ssh-session) | `#ssh-session` | 连接资料站 → 信任并连接 |
| [SSH 命令](prototype/index.html#ssh-palette) | `#ssh-palette` | 主机目录 → 命令 |
| [授权](prototype/index.html#ssh-settings-grants) | `#ssh-settings-grants` | 主机目录 → 设置 → 授权 |
| [已知主机](prototype/index.html#ssh-settings-known) | `#ssh-settings-known` | 主机目录 → 设置 → 已知主机 |
| [跳板路由](prototype/index.html#ssh-settings-routes) | `#ssh-settings-routes` | 主机目录 → 设置 → 跳板路由 |
| [密钥](prototype/index.html#ssh-settings-keys) | `#ssh-settings-keys` | 主机目录 → 设置 → 密钥 |
| [会话日志](prototype/index.html#ssh-settings-logs) | `#ssh-settings-logs` | 主机目录 → 设置 → 会话日志 |
| [快捷命令](prototype/index.html#ssh-settings-shortcuts) | `#ssh-settings-shortcuts` | 主机目录 → 设置 → 快捷命令 |
| [监控与工作区模板](prototype/index.html#ssh-settings-tools) | `#ssh-settings-tools` | 主机目录 → 设置 → 监控与工作区模板 |
| [分组管理](prototype/index.html#ssh-settings-directory) | `#ssh-settings-directory` | 主机目录 → 设置 → 分组管理 |
| [设备与连接](prototype/index.html#ssh-settings-device) | `#ssh-settings-device` | 主机目录 → 设置 → 设备与连接 |

<a id="section-11"></a>

## 自动化

筛选范围、计划启停、模拟触发和执行结果应有不同的状态说明。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [计划目录](prototype/index.html#automations) | `#automations` | 打开自动化 |
| [筛选计划](prototype/index.html#automations-filter) | `#automations-filter` | 筛选计划 |
| [新建计划](prototype/index.html#automations-create) | `#automations-create` | 新建计划 |
| [触发记录](prototype/index.html#automations-history) | `#automations-history` | 触发记录 |
| [运行结果](prototype/index.html#automations-results) | `#automations-results` | 运行结果 |
| [暂停自动运行](prototype/index.html#automations-pause) | `#automations-pause` | 暂停自动运行 |
| [计划详情](prototype/index.html#automations-detail) | `#automations-detail` | 打开首条计划 |
| [计划操作菜单](prototype/index.html#automations-actions) | `#automations-actions` | 通用提醒 → 更多操作 |

<a id="section-12"></a>

## 插件中心

区分已安装、启用、依赖满足与可运行。检查切换状态后的列表与导航。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [已安装](prototype/index.html#plugins) | `#plugins` | 打开插件中心 |
| [任务插件详情](prototype/index.html#plugins-detail) | `#plugins-detail` | 已安装 → 任务 |
| [发现插件](prototype/index.html#plugins-discover) | `#plugins-discover` | 发现插件 |
| [运行时](prototype/index.html#plugins-runtime) | `#plugins-runtime` | 运行时 |
| [权限与依赖](prototype/index.html#plugins-permissions) | `#plugins-permissions` | 权限与依赖 |
| [按名称筛选](prototype/index.html#plugins-filter) | `#plugins-filter` | 搜索账本 |
| [没有匹配的插件](prototype/index.html#plugins-empty) | `#plugins-empty` | 搜索不存在的插件 |
| [恢复默认配置](prototype/index.html#plugins-restore) | `#plugins-restore` | 恢复插件默认 |

<a id="section-13"></a>

## 能力网关

检查服务状态、配置及受限能力的实际提示。外部服务不可达时保留错误反馈。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [服务概览](prototype/index.html#gateway) | `#gateway` | 打开能力网关 |
| [配置本机端口](prototype/index.html#gateway-config) | `#gateway-config` | 配置端口 |
| [Resources](prototype/index.html#gateway-resources) | `#gateway-resources` | Resources |
| [Templates](prototype/index.html#gateway-templates) | `#gateway-templates` | Templates |
| [Prompts](prototype/index.html#gateway-prompts) | `#gateway-prompts` | Prompts |
| [CLI](prototype/index.html#gateway-cli) | `#gateway-cli` | CLI |
| [服务端](prototype/index.html#gateway-server) | `#gateway-server` | 服务端 |
| [桌面宿主](prototype/index.html#gateway-desktop) | `#gateway-desktop` | 桌面宿主 |
| [添加服务](prototype/index.html#gateway-source) | `#gateway-source` | 添加服务 |
| [导入 JSON](prototype/index.html#gateway-import) | `#gateway-import` | 导入 JSON |

<a id="section-14"></a>

## 保险箱

一个条目可有多个账号。分别修改条目和账号，按备注找到第二个账号，再核对密码遮蔽与最后一个账号的删除确认。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [初始设置](prototype/index.html#safe) | `#safe` | 打开保险箱 |
| [解锁后](prototype/index.html#safe-list) | `#safe-list` | 完成演示初设 |
| [一个条目多个账号](prototype/index.html#safe-multi) | `#safe-multi` | 打开多账号示例 → 地图印刷 → 林可 · 校对 |
| [新建条目](prototype/index.html#safe-new) | `#safe-new` | 个人条目 → 新建条目 → 新增账号 |
| [一次录入两个账号](prototype/index.html#safe-batch) | `#safe-batch` | 新建条目 → 新增账号 → 分别填写 |
| [编辑条目](prototype/index.html#safe-entry-edit) | `#safe-entry-edit` | 地图印刷 → 编辑条目 |
| [新增账号](prototype/index.html#safe-account-new) | `#safe-account-new` | 地图印刷 → 新增账号 |
| [编辑账号](prototype/index.html#safe-account-edit) | `#safe-account-edit` | 林可 · 校对 → 编辑账号 |
| [搜索命中第二个账号](prototype/index.html#safe-search) | `#safe-search` | 个人条目 → 搜索旧码头 → 地图印刷 |
| [删除最后一个账号](prototype/index.html#safe-last-account) | `#safe-last-account` | 个人相册 → 删除账号 |
| [标签管理](prototype/index.html#safe-tags) | `#safe-tags` | 保险箱 → 管理标签 |
| [新增标签](prototype/index.html#safe-tag-add) | `#safe-tag-add` | 管理标签 → 新增标签 |
| [访问记录](prototype/index.html#safe-logs) | `#safe-logs` | 保险箱 → 访问记录 |
| [手动锁定](prototype/index.html#safe-locked) | `#safe-locked` | 锁定 → 填入演示口令 |

<a id="section-15"></a>

## 版本历史

区分文件快照和 Git 提交。从图谱点进提交和文件，沿父提交回看。演示操作只影响本页。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [文件历史](prototype/index.html#versioning) | `#versioning` | 打开版本历史 |
| [保存版本与比较](prototype/index.html#versioning-diff) | `#versioning-diff` | 输入“校对前” → 保存当前版本 |
| [Git 变更与提交图谱](prototype/index.html#versioning-git) | `#versioning-git` | Git |
| [同步](prototype/index.html#versioning-sync) | `#versioning-sync` | 同步 |

<a id="section-16"></a>

## 健康中心

未检查、检查中和有结论必须可区分。验证日志、通知及问题定位。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [尚未检查](prototype/index.html#health) | `#health` | 打开健康中心 |
| [运行诊断](prototype/index.html#health-report) | `#health-report` | 运行检查 |
| [事件日志](prototype/index.html#health-logs) | `#health-logs` | 事件日志 |
| [通知](prototype/index.html#health-notifications) | `#health-notifications` | 通知 |

<a id="section-17"></a>

## 设置

切换外观、字号和密度后检查当前页与浮层。窗口缩小时路径、危险操作和取消仍可读。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [外观](prototype/index.html#settings) | `#settings` | 打开设置 |
| [当前资料库](prototype/index.html#settings-vault) | `#settings-vault` | 当前资料库 |
| [编辑器](prototype/index.html#settings-editor) | `#settings-editor` | 编辑器 |
| [日期与时间](prototype/index.html#settings-date-time) | `#settings-date-time` | 日期与时间 |
| [快捷键](prototype/index.html#settings-shortcuts) | `#settings-shortcuts` | 快捷键 |
| [网页与远程访问](prototype/index.html#settings-host-access) | `#settings-host-access` | 网页与远程访问 |
| [数据与存储](prototype/index.html#settings-data) | `#settings-data` | 数据与存储 |
| [关于](prototype/index.html#settings-about) | `#settings-about` | 关于 |
| [保险箱](prototype/index.html#settings-safe) | `#settings-safe` | 保险箱 |
| [版本与同步](prototype/index.html#settings-versioning) | `#settings-versioning` | 版本与同步 |
| [SSH 设置](prototype/index.html#settings-ssh) | `#settings-ssh` | SSH 设置 |
| [智能体](prototype/index.html#settings-homecli) | `#settings-homecli` | 智能体 |
| [自动化](prototype/index.html#settings-automations) | `#settings-automations` | 自动化 |

<a id="section-18"></a>

## 窗口尺寸

核对窄屏导航、主题、通知和页签的点击区域，逐档改变窗口后仍能在原处操作。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [1440 × 900](prototype/index.html#window-1440) | `#window-1440` | 工作台 → 调整窗口至 1440 × 900 |
| [1280 × 800](prototype/index.html#window-1280) | `#window-1280` | 工作台 → 调整窗口至 1280 × 800 |
| [1024 × 768](prototype/index.html#window-1024) | `#window-1024` | 工作台 → 调整窗口至 1024 × 768 |
| [820 × 680](prototype/index.html#window-820) | `#window-820` | 工作台 → 调整窗口至 820 × 680 |
| [819 × 680](prototype/index.html#window-819) | `#window-819` | 工作台 → 调整窗口至 819 × 680 |
| [800 × 680](prototype/index.html#window-800) | `#window-800` | 工作台 → 调整窗口至 800 × 680 |

<a id="section-19"></a>

## 外观主题

进入同一工作台看背景、选中、焦点和灰阶，切到其他模块再次核对。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [Claude · 浅色](prototype/index.html#theme-claude-light) | `#theme-claude-light` | 设置 → 外观 → Claude → 浅色 → 工作台 |
| [Claude · 深色](prototype/index.html#theme-claude-dark) | `#theme-claude-dark` | 设置 → 外观 → Claude → 深色 → 工作台 |
| [Apple · 浅色](prototype/index.html#theme-apple-light) | `#theme-apple-light` | 设置 → 外观 → Apple → 浅色 → 工作台 |
| [Apple · 深色](prototype/index.html#theme-apple-dark) | `#theme-apple-dark` | 设置 → 外观 → Apple → 深色 → 工作台 |
| [Notion · 浅色](prototype/index.html#theme-notion-light) | `#theme-notion-light` | 设置 → 外观 → Notion → 浅色 → 工作台 |
| [Notion · 深色](prototype/index.html#theme-notion-dark) | `#theme-notion-dark` | 设置 → 外观 → Notion → 深色 → 工作台 |
| [Vercel · 浅色](prototype/index.html#theme-vercel-light) | `#theme-vercel-light` | 设置 → 外观 → Vercel → 浅色 → 工作台 |
| [Vercel · 深色](prototype/index.html#theme-vercel-dark) | `#theme-vercel-dark` | 设置 → 外观 → Vercel → 深色 → 工作台 |

<a id="section-20"></a>

## 交互密度

检查常规、微型、图标按钮和输入的真实目标。减少动效仍保留操作结果。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [紧凑 · 减少动效](prototype/index.html#density-compact) | `#density-compact` | 设置 → 外观 → 减少 → 紧凑 → 工作台 |
| [触摸 · 减少动效](prototype/index.html#density-touch) | `#density-touch` | 设置 → 外观 → 减少 → 触摸 → 工作台 |

<a id="section-21"></a>

## 字号

放大后标题与元信息可以换行，不能截断最终确认按钮。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [12 px](prototype/index.html#font-12) | `#font-12` | 设置 → 界面字号 12 → 工作台 |
| [18 px](prototype/index.html#font-18) | `#font-18` | 设置 → 界面字号 18 → 工作台 |
| [大字号卡片目录](prototype/index.html#font-18-catalog) | `#font-18-catalog` | 设置 → 界面字号 18 → 工作台 → 自定义 → 添加卡片 |

<a id="section-22"></a>

## 网页端

切换到同一演示库的网页视图。在网页输入，切回桌面核对结果。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [网页工作台](prototype/index.html#web) | `#web` | 打开网页预览 |
| [网页录入](prototype/index.html#web-tasks) | `#web-tasks` | 任务 → 快速录入 |

<a id="section-23"></a>

## 触屏

390 × 844 触屏模拟。实际点击、长按、上下移、打开和返回。系统键盘与安全区仍需真机核对。

| 直接打开 | 片段 | 操作路径 |
| --- | --- | --- |
| [工作台 · 390](prototype/index.html#phone-390) | `#phone-390` | 调整为 390 × 844 |
| [工作台 · 320](prototype/index.html#phone-320) | `#phone-320` | 调整为 320 × 640 |
| [工作台 · 768](prototype/index.html#phone-768) | `#phone-768` | 调整为 768 × 1024 |
| [导航抽屉](prototype/index.html#phone-drawer) | `#phone-drawer` | 左上角 → 功能导航 |
| [移动导览](prototype/index.html#phone-tour) | `#phone-tour` | 导航抽屉 → 工作台导览 |
| [编辑卡片](prototype/index.html#phone-edit) | `#phone-edit` | 自定义 |
| [添加卡片](prototype/index.html#phone-catalog) | `#phone-catalog` | 自定义 → 添加卡片 |
| [翻面看参数](prototype/index.html#phone-params) | `#phone-params` | 自定义 → 添加卡片 → 专注 → 参数 |
| [通知](prototype/index.html#phone-notifications) | `#phone-notifications` | 通知 |
| [快捷操作 · 触屏](prototype/index.html#phone-quick) | `#phone-quick` | 手机工作台 → 快捷操作 |
| [知识库 · 触屏](prototype/index.html#phone-notes) | `#phone-notes` | 导航抽屉 → 知识库 |
| [任务 · 触屏](prototype/index.html#phone-tasks) | `#phone-tasks` | 导航抽屉 → 任务 |
| [收件箱 · 触屏](prototype/index.html#phone-inbox) | `#phone-inbox` | 导航抽屉 → 收件箱 |
| [账本 · 触屏](prototype/index.html#phone-ledger) | `#phone-ledger` | 导航抽屉 → 账本 |
| [邮件 · 触屏](prototype/index.html#phone-mail) | `#phone-mail` | 导航抽屉 → 邮件 |
| [HomeCLI · 触屏](prototype/index.html#phone-homecli) | `#phone-homecli` | 导航抽屉 → HomeCLI |
| [远程连接 · 触屏](prototype/index.html#phone-ssh) | `#phone-ssh` | 导航抽屉 → 远程连接 |
| [自动化 · 触屏](prototype/index.html#phone-automations) | `#phone-automations` | 导航抽屉 → 自动化 |
| [插件中心 · 触屏](prototype/index.html#phone-plugins) | `#phone-plugins` | 导航抽屉 → 插件中心 |
| [能力网关 · 触屏](prototype/index.html#phone-gateway) | `#phone-gateway` | 导航抽屉 → 能力网关 |
| [保险箱 · 触屏](prototype/index.html#phone-safe) | `#phone-safe` | 导航抽屉 → 保险箱 |
| [版本历史 · 触屏](prototype/index.html#phone-versioning) | `#phone-versioning` | 导航抽屉 → 版本历史 |
| [健康中心 · 触屏](prototype/index.html#phone-health) | `#phone-health` | 导航抽屉 → 健康中心 |
| [设置 · 触屏](prototype/index.html#phone-settings) | `#phone-settings` | 导航抽屉 → 设置 |
| [条目下的账号 · 触屏](prototype/index.html#phone-safe-accounts) | `#phone-safe-accounts` | 个人条目 → 地图印刷 |
| [账号详情 · 触屏](prototype/index.html#phone-safe-detail) | `#phone-safe-detail` | 地图印刷 → 林可 · 校对 |
| [工作目录历史 · 触屏](prototype/index.html#phone-homecli-history) | `#phone-homecli-history` | HomeCLI → 历史 |
| [会话详情 · 触屏](prototype/index.html#phone-homecli-detail) | `#phone-homecli-detail` | 历史 → 北入口无障碍路线 |
| [Agent 导航 · 触屏](prototype/index.html#phone-homecli-agents) | `#phone-homecli-agents` | HomeCLI → 展开导航 → Agents |
| [任务详情](prototype/index.html#phone-task-detail) | `#phone-task-detail` | 导航抽屉 → 任务 → 首条详情 |
| [设置二级导航](prototype/index.html#phone-settings-nav) | `#phone-settings-nav` | 导航抽屉 → 设置 → 展开设置导航 |
