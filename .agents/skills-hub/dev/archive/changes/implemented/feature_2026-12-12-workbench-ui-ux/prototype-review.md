# P7 工作台布局与交互确认记录

**[打开 Huhu 工作台](prototype/index.html)**　从文件管理器双击 `prototype/index.html`，或将文件拖进浏览器。只打开这个入口即可，移动时请保留旁边的 `assets/`、`css/` 和 `js/`。打开后用「场景」搜索页面、动作或下表给出的场景名。[试用路线](prototype/README.md) · [完整目录](screens.md) · [设计细则](design.md) · [交互规格](spec.md)

**2026-12-13，用户已确认所有原型。P7 为完整实施基准，产品待实施及验收。** 本版按[四张反馈图](source/request.md#2026-12-13-提交图谱与会话和档案)补齐提交图谱、SSH 会话返回和档案目录。沿用[侧栏与按钮配色](decisions.md#d21-侧栏和按钮跟随主题)。本版可从[四个入口](prototype/README.md#从四张反馈图开始)直接操作。[处理决定 D22–D24](decisions.md#d22-git-提交图谱) · [动效和交互](motion.md)

2026-12-13 的[整体编排要求](../process_2026-12-13-program-system-alignment/source/request.md)已指定工作台设计为其他 Change 的 UI 对照来源。整体审查时核对的版本为 P5。P6 处理主题配色。当前评审改用下方的 P7 资源包。代码差异按[整合决定](decisions.md#d20-跨-change-的体验与功能)和[补验安排](../process_2026-12-13-program-system-alignment/validation.md)处理。

## 版本与边界

- 设计基线为 [4b3e1ad5c](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11)。P5 对照 [Huhu 275d17084](https://github.com/NAMEWTA/huhu/tree/275d1708476a6d7f2ed82b225fe9344723035466) 的工作台、命令和令牌。P6 复核了 [bb0e2d7c4 的主题源](https://github.com/NAMEWTA/huhu/tree/bb0e2d7c42b68cca6017396991c1762fffc2007b/packages/ui/src/themes)。P7 复核同一提交中的[图谱、会话与档案](reuse.md#p7-交互来源)。本地入口使用相对路径装载本地脚本和样式。工作台、知识库、任务、收件箱、账本、邮件、HomeCLI、远程连接、自动化、插件中心、能力网关、保险箱、版本历史、健康中心和设置共用一份虚构资料。
- 场景共 23 组、276 个入口。数目包含 15 个主模块的子页面、编辑中、错误、确认、模拟视口、文字、密度和颜色变化。同一场景可以继续操作。某些入口需要相应插件启用或数据存在。需要可重复的起点时刷新当前场景，或回到「场景 → 重置数据」。
- 点击、输入、取消、保存、模拟失败和本页内跨模块更新属于评审范围。邮件、连接、凭据、命令、插件、权限、引擎、诊断和同步均限于演示。演示资料只在当前页面内存中保留，请勿输入任何真实密码或私人资料。文件导出和剪贴板是由你主动触发的本机操作。
- [设计决策 D12–D24](decisions.md)区分了 Huhu 已有约束、参考项目的交互及本次设计选择。[复用来源](reuse.md)包含采用的固定提交。P7 继续使用 P3 建立的单入口和独立资源目录。

## P7 重点体验路线

在「场景 → 工作台 → P7 更新」直达十二个重点入口。也可以从下表打开，按顺序操作，留意连续性和原有功能。刷新会重建当前场景的演示资料。

| 范围 | 从这里开始 | 观察与反向操作 |
| --- | --- | --- |
| Git 图谱 | [版本 Git](prototype/index.html#versioning-git) · [同步](prototype/index.html#versioning-sync) | 点第一条，再点不同文件。看红绿差异、改名与二进制提示。选择父提交，回到图中。暂存一项并模拟提交，核对图首与原工作区 |
| 工作区侧栏 | [变更](prototype/index.html#homecli-commits) · [审阅](prototype/index.html#homecli-review) | 同一提交点击不同文件，右栏展开。调窄再返回图谱，回到工作区查看未提交内容。对照另一台机器 |
| SSH | [资料站](prototype/index.html#ssh-session) · [首次确认](prototype/index.html#ssh-trust) | 输入 `pwd`，留一行草稿，进「文件 · SFTP → 手册」。切并排、概况、设置，再切预览站和其他模块。重选资料站能回到原目录和输入。断开一台，另一台仍在 |
| 档案 | [张三](prototype/index.html#notes-person) · [文件](prototype/index.html#notes-all) · [收件转档案](prototype/index.html#inbox-archive) | 改模板和字段值。通过 `index.md` 更新正文。进「校样」，新建笔记、文件、文件夹及添加测试附件。返回同一档案和子目录，换到林可核对隔离 |
| 主题配色 | [设置 → 外观](prototype/index.html#settings) · [八种配色](design.md#全高功能栏和局部强调) | 切换主题和明暗，点击「查看工作台」。对照预览卡、左栏、标志、「新建」和加号。试悬停、Tab、方向键、Esc 与恢复默认 |
| M01 分支 | [运行诊断](prototype/index.html#health-report) · [Agent 树](prototype/index.html#homecli-agents) | 等结果后重跑、取消。收起子任务再展开，检查等待状态和输入 |
| M02 卡片与图形 | [深色工作台](prototype/index.html#theme-claude-dark) · [目录](prototype/index.html#home-catalog) | 沿卡缝移动，完成任务再撤销。观察相邻边、图标与数字 |
| M03 快捷菜单 | [桌面](prototype/index.html#home-quick) · [手机](prototype/index.html#phone-quick) | 反复开合，键盘选「新建任务」，Esc 返回。标题「新建」仍进知识库 |
| M04 连续选择 | [历史](prototype/index.html#homecli-history) · [金额](prototype/index.html#ledger) · [账号](prototype/index.html#safe-multi) | 切范围、切月份、快速换账号。确认焦点与数据一致，旧密码已遮蔽 |
| M05 侧栏 | [默认](prototype/index.html#home) · [触摸](prototype/index.html#density-touch) · [抽屉](prototype/index.html#phone-drawer) | 上下两组间切换，用 Tab 和 Esc 看名称，检查图标、触摸热区、底部入口与返回 |

本表用于用户实际评审。下方的浏览器读数只描述局部结果。用户的确认范围和修改意见记录在文末，不能由演示结果推断。

## 延续核对多账号与终端工作区

| 范围 | 起点 | 本轮交互目标 |
| --- | --- | --- |
| 同一条目多个账号 | [地图印刷](prototype/index.html#safe-multi)、[一次录入两组](prototype/index.html#safe-batch)、[编辑账号](prototype/index.html#safe-account-edit) | 共享条目资料和独立账号资料分别修改。账号留空密码保留原值，明确勾选才清空。切换后遮蔽旧值 |
| 选择与返回 | [备注命中](prototype/index.html#safe-search)、[最后一个账号](prototype/index.html#safe-last-account)、[触屏详情](prototype/index.html#phone-safe-detail) | 直接定位匹配账号。从详情返回账号，再回条目。最后一个账号须经独立的条目删除确认 |
| 工作区与终端 | [三窗格](prototype/index.html#homecli-panes)、[关闭范围](prototype/index.html#homecli-close)、[工作树](prototype/index.html#homecli-worktree) | 切换工作树不丢草稿。交换、调比例、放大和恢复保持会话引用。收起标签后可恢复，结束会话仅影响列出的目标 |
| Agent 管理 | [需要处理](prototype/index.html#homecli-pending)、[子任务预览](prototype/index.html#homecli-peek)、[未归属](prototype/index.html#homecli-unassigned) | 从跨工作区列表定位任务，回应等待请求，按需保留子任务。预览关闭不会创建第二份进程 |
| 历史读取 | [工作目录](prototype/index.html#homecli-history)、[项目](prototype/index.html#homecli-project)、[整台机器](prototype/index.html#homecli-machine-history)、[远端同路径](prototype/index.html#homecli-remote) | 先按目标机器，再按完整路径片段归属。面板首次刷新可发现额外的模拟记录。Git 提交和 Shell 输出不参与 |
| 历史操作 | [定位](prototype/index.html#homecli-live)、[继续](prototype/index.html#homecli-resume)、[分支](prototype/index.html#homecli-fork)、[来源丢失](prototype/index.html#homecli-missing) | 活动记录定位原终端。已结束的记录按原 ID 继续或用新 ID 分支。受限时说明原因，可复用首条指令 |

以上是供用户评审的目标与入口。具体逻辑见[交互规格 J10 与 J14](spec.md)，对应文件见[组件说明](prototype/README.md)，设计尺寸见[第 06 节](design.md)。

## 历史版本的首屏问题与处理

P2 曾在文档头部写入 `<style id="shell">`，正文又定义了 `<div id="shell">`。脚本使用 `document.querySelector('#shell')` 取到前者，导致工作台标记写进样式元素，真正的内容容器保持空白。上一版替身检查直接按选择器返回预设对象，没有还原头部和正文中的重名元素，因此无法发现这个问题。

- [入口骨架](prototype/index.html)与[外壳样式](prototype/css/shell.css)分别保存。页面只在 `#device` 下定义一个 `div#prototype-app`。[共享控件](prototype/js/core/controls.js)在设备区域内部寻找该节点，[外壳](prototype/js/core/shell.js)负责绘制内容。
- [启动逻辑](prototype/js/boot.js)提前接收资源错误，等页面和业务脚本就绪后再调用 [`showScene`](prototype/js/review/scenes.js)。若资源缺失、模块没有登记或启动失败，界面保留问题说明和重新加载操作。脚本被禁用时，入口仍含使用浏览器打开的提示。
- [工作台卡片](prototype/js/workbench/cards.js)与[布局编辑](prototype/js/workbench/layout.js)独立管理。其他页面在 [js/plugins/](prototype/js/plugins/) 中按模块拆分，入口与 [场景表](prototype/js/review/catalog.js)保持一致。详见[文件说明](prototype/README.md)。

## 工作台体验路线

| 先做什么 | 再检查什么 |
| --- | --- |
| 打开[工作台](prototype/index.html#home) | 先看任务和最近笔记，再看「自定义」与「新建」是否足够清楚。默认字号时桌面常规按钮高度目标 30px，图标按钮 28px，卡片小操作 24–26px |
| 点击[自定义](prototype/index.html#home-edit)，再进[添加卡片](prototype/index.html#home-catalog) | 搜索、筛选、参数与添加保持在同一个上下文。对比[正反面](prototype/index.html#home-params)的高度、圆角和操作位置。关闭时应回到发起操作的位置 |
| [设置任务卡](prototype/index.html#home-config)，改标题后退出 | 在工作台草稿里确认变化，先取消整次布局，再保存一次。试[改动后离开](prototype/index.html#home-leave)和[损坏备份](prototype/index.html#home-invalid)。失败后原布局仍应可用 |
| 打开[任务](prototype/index.html#tasks-detail)再返回，或在[快速捕获](prototype/index.html#home-capture)里输入 | 核对详情占宽、任务完成与打开的独立目标、撤销位置及输入内容是否保留。工作台显示同一批数据 |
| 在「场景」打开量尺 | 指向或用 Tab 聚焦控件，核对外框、字号、行高、圆角和内边距。尺寸对照只改变部分控件及留白。桌面基准为 1440 × 900、100% 缩放、14px、Claude 浅色，详见[尺寸表](design.md) |

## 需求与反向路径

| 对应条款 | 可直接打开的页面 | 继续操作与反向路径 |
| --- | --- | --- |
| J01–02 | [导览](prototype/index.html#start-tour)、[资料库](prototype/index.html#home-switch)、[搜索与命令](prototype/index.html#home-command) | 前后翻页、退出导览、取消切库，搜索任务后按 Esc。切换标签页并返回原位置 |
| J03–04 | [今天](prototype/index.html#home-today)、[专注](prototype/index.html#home-timer)、[习惯](prototype/index.html#home-habits)、[恢复卡片](prototype/index.html#home-catalog-restore) | 切换范围、暂停或重置、勾选后撤回。编辑中的移动和大小支持键盘路径 |
| J05 | [笔记](prototype/index.html#notes-editor)、[档案](prototype/index.html#notes-directory)、[PDF 查找](prototype/index.html#notes-pdf-find) | 修改后切换模式、取消离开、保存、切换文档再读回。PDF 仅提供页码、缩放和查找样例 |
| J06–07 | [日历](prototype/index.html#tasks-calendar)、[依赖](prototype/index.html#tasks-graph)、[收件转任务](prototype/index.html#inbox-task) | 新建、选择日期、检查前置任务，完成并撤销。转换后检查「已整理」和目标记录 |
| J08–09 | [记一笔](prototype/index.html#ledger-create)、[报表](prototype/index.html#ledger-reports)、[离开写信](prototype/index.html#mail-discard) | 金额输入失败后更正，检查流水和统计。保留草稿、继续编辑或丢弃，模拟提交后看发件箱 |
| J10–12 | [新建会话](prototype/index.html#homecli-new)、[首次连接](prototype/index.html#ssh-trust)、[暂停计划](prototype/index.html#automations-pause) | 演示输入、取消、信任、断开。暂停后恢复，执行一次并查看结果。不会操作外部进程 |
| J13 | [插件详情](prototype/index.html#plugins-detail)、[端口](prototype/index.html#gateway-config)、[导入](prototype/index.html#gateway-import) | 停用任务后检查导航，再从插件中心启用。用错误端口和不完整 JSON 核对反馈 |
| J14–16 | [保险箱](prototype/index.html#safe)、[文件版本](prototype/index.html#versioning)、[健康检查](prototype/index.html#health)、[外观](prototype/index.html#settings) | 填入演示口令、锁定和解锁，选择版本与差异，取消再执行模拟检查，切换主题、字号和密度 |
| J17–18 | [网页](prototype/index.html#web)、[手机导航](prototype/index.html#phone-drawer)、[320px](prototype/index.html#phone-320)、[大字号卡片](prototype/index.html#font-18-catalog) | 核对二级导航、返回路径、长标题、窄屏滚动、焦点和确认按钮。实际视口比目标小时只使用可用空间 |
| J19–20 | [桌面](prototype/index.html#window-1440)、[深色](prototype/index.html#theme-claude-dark)、[触控](prototype/index.html#density-touch)、[空库](prototype/index.html#empty) | 对照[审计](audit.md)和[规格](spec.md)核对完整性。宿主、持久化、异步失败和设备像素留待产品验收 |

## 版本凭据

本次评审依据为 **P7 · 2026-12-13**。当前 [prototype/](prototype/) 共 63 份文件，包括一个 [HTML 入口](prototype/index.html)、[说明](prototype/README.md)和配套的样式、业务脚本及资产。整体版本按目录摘要识别。仅保存入口不足以恢复交互和外观。

| 对象 | SHA-256 |
| --- | --- |
| P7 原型目录 | `e4c2e1970ba2bb0f1c5cb01d9634e1daf434f6ff8d87d6714438889d85bb20b4` |
| P7 入口 | `463d3a749b54f9eb594d2f007305d080aeebd5dd1bfaae924600a1ee64b9b050` |
| P6 原型目录 | `64919fd06d28458e70f01816c5b6719ef423f92d8005fc7cb2558c4cd7408cc1` |
| P6 入口 | `5ecc77516f281251977a355aeff2e9d6394f830f844e6f3a3d8fe535fde7fbb9` |
| P5 原型目录 | `b7472652de32e2cb9b4bf1d943f8135acacc7c59969c8958f44cc5ad1b56b446` |
| P5 入口 | `daee952802b9b75a70827b5dbf87508ac106f3c06543551ef874a4e00f1911e8` |
| P4 原型目录 | `41453b7670266df1fc3911b5ab98fa1f24db20f5ed8e1d48f6446fee65a4767c` |
| P4 入口 | `983cf5875df1878b2e7901d12cc18b35fbf344b63319e2097337951ac3162f0c` |
| P3 原型目录 | `42d4b9267720bc47873eaf13061ea4375173d9520e60b94366e481fda9f761ab` |
| P3 入口 | `810411a1680f622370b722ad12662abe51ce1cf57ba329d207782184338b1968` |
| P2 原型目录 | `22efad0088c738f16bdab4d8c9e122bd521e94d94429773ca4375481a9147453` |
| P1 原型目录 | `b9dc89c904ce28373d5a5d3f3d8b45012bcb7dbb6c8f0ae8db8a399c7036ec60` |

本机追溯副本存放在 `temp/skills-hub/dev/2026-12-12-workbench-ui-ux/` 下的 `P7-e4c2e1970ba2/prototype/`、`P6-64919fd06d28/prototype/`、`P5-b7472652de32/prototype/`、`P4-41453b767026/prototype/`、`P3-42d4b9267720/prototype/`、`P2-22efad0088c7/prototype/` 与 `P1-b9dc89c904ce/prototype/`。同级各版 `.sha256.txt` 为资源清单。使用当前入口无需依赖临时目录。

P7 只读追溯副本与当前目录的 63 份资源逐文件一致，目录指纹分别按 `--expect` 核对。源视频、侧栏和 Change 文档独立于该资源包。要复核此版，可在项目根目录执行以下只读命令，双击体验无需执行命令。

```sh
node .agents/skills/dev-prototype/scripts/fingerprint.mjs .agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-12-workbench-ui-ux/prototype --expect e4c2e1970ba2bb0f1c5cb01d9634e1daf434f6ff8d87d6714438889d85bb20b4
```

## P7 交互走查

2026-12-13，Linux 无头 Chromium 158.0.8127.18，`file:` 本地入口，默认 1440 × 900、设备像素比 1。可按[操作路线](prototype/README.md#从四张反馈图开始)复走。使用虚构输入和内存附件，未操作真实仓库或主机。

| 实际检查 | 结果 |
| --- | --- |
| 启动 | 23 组 276 个入口逐个独立加载，主区域均出现，片段正确，未捕获脚本错误或资源加载失败。与 [screens.md](screens.md) 核对名称、键和路径。评审面板有 12 条快捷入口。仅检查各入口启动，没有逐个执行其全部分支。 |
| 图谱 | 暂存、换分支、切回读草稿、模拟提交、读文件、沿双父提交和根提交回看、预览删除前内容、改名与二进制提示均按选择更新。同步、审阅和工作区可达同一组件。桌面右栏 324 → 600 → 324px。本地与预览站同路径读到不同样例。键盘激活和返回焦点正确。 |
| 返回路径修正 | 连续试用时，重开图谱场景曾带入上次的提交，窄栏直接停在详情。场景直达现从图谱开始，正常切模块再回则保留文件。复测两条路径。首次连接取消的测试独立重载，避免把正在使用的会话当作未连接主机。 |
| SSH | 终端运行模拟 `pwd`，保留输入，SFTP 进入手册，切概况、设置、监控、模块及两台主机后并排读回。原主机只有一条连接日志。测试首次确认取消、模拟传输来源和连接中改目标提示。断开再连仅清理对应输入。 |
| 档案 | 新增数字字段、填值并验证模板共享和记录隔离。档案正文与 Markdown 双向更新。二级目录创建笔记、文件和文本附件，保存草稿并返回。重命名档案后子路径跟随，重复字段和名称被拒绝。文件树修改后档案读回一致，附件内容按文本展示。从收件转入自定义类型并打开正确记录。 |
| 布局与主题 | 320、390、820、1024、1280、1440px 宽，逐档试档案目录、SSH 并排、Git 详情与返回。检查对应容器横向溢出。390px 另查触摸密度。四主题各两种明暗下核对侧栏、「新建」与加号底色，并试图谱键盘操作和档案打开。 |

**未运行。** 未做截图、逐帧或实机像素验收。未运行 Electron 产品、产品单测、E2E、类型检查、构建、打包、Firefox、Safari 和实体设备测试。原型每台主机演示一个会话，不验证真实 SSH 共享、并发或重连。Git 历史、分支和暂存均为内存样本。档案未验证真实落盘、外部写入、回收站、跨库权限、二进制下载及全部附件格式。产品补验分别归[联合清单](../process_2026-12-13-program-system-alignment/validation.md)与 [U17](tasks/17-integration.md)。

## P6 配色走查

2026-12-13，在 Linux 无头 Chromium 158.0.8127.18 通过 `file:` 打开本地入口。桌面基准 1440 × 900，设备像素比 1、14px 默认密度。以下为操作与计算样式核对。颜色按最终静止状态换算为 8 位 sRGB，以[设计中的相对亮度公式](design.md#关键色的对比度预算)计算。

| 项目 | 观察结果 |
| --- | --- |
| 四主题 × 两种明暗 | 从外观页选择再回工作台，逐一核对页面底、栏底、选中块、加号前景与底色，均与对应预览卡一致。八个主题直达入口均打开正确的主题和明暗。 |
| 控件对比度 | 主按钮常态、悬停和按压文字最低 5.06∶1。常态栏图标最低 5.26∶1，当前图标对选中块最低 3.54∶1，焦点线对栏底最低 5.18∶1。邮件点对栏底最低 4.50∶1。 |
| 抽屉 | 初查 Apple、Notion 浅色选中名称分别为 4.37∶1、4.24∶1。改用正文色后分别为 11.76∶1、8.38∶1。全部八组在 820px 与 821px 间往返，栏底一致，抽屉选中名称最低 8.38∶1。 |
| 切换与恢复 | 跟随系统打开 Notion 快捷菜单，模拟切到深色，日月图标、侧栏与菜单颜色同步更新，焦点留在「记一笔」。显式改浅色后系统再切换不影响选择。恢复默认回到 Claude 浅色。 |
| 桌面与触屏 | Apple 浅色下依次进入 15 个模块，选中项和页面一致。默认栏宽 37、按钮 28、加号 40。触摸密度 53 / 44 / 44。在 320、390、768、820、821、1024、1280、1440px 核对四张预览的内框，无内部溢出。在手机模拟视口中从场景菜单切 Apple 深色，再由抽屉进入任务。 |
| 快捷动作与焦点 | 反向打断再展开，四项分别打开表单并按 Esc 返回加号。复核方向键选项和未读提示。模拟减少动效时无滴形位移动画。强制颜色下检查了选中轮廓、未读点与加号边界。 |

本轮未截图，未做逐帧像素比较、帧率测试或 276 个场景的全部操作。未运行 Electron 产品、Firefox、Safari、实体触屏、真实服务、产品单测、E2E、构建和打包。需要用户实看的重点是侧栏与页面的深浅关系、当前项辨识度和主按钮的强调程度。

## P5 历史走查

2026-12-13，使用 OpenAI Video Understanding 原生 `video_view` 分别查看四段上传的 MP4，复看关键帧段。保留原件、侧栏附件和[素材摘要](motion.md)。更新设计令牌、共享控件、页面示例、操作索引、规格、实施计划和 17 张待确认任务票。

### 已做的本地原型走查

在 Linux 上用无头 Chromium 158.0.8127.18，直接通过 `file:` 打开本地 HTML，读取 DOM、控件外框和动画状态。默认窗口 1440 × 900，14px，另试设备模拟。以下是本轮修改过程中的定向观察。

| 范围 | 实际观察 |
| --- | --- |
| 外壳 | 逐一点击 15 个模块入口，当前项与主区页面对应，未捕获脚本错误。默认功能栏 37px，九项与六项分组，选中框取整约 (5, 40, 28, 28)。邮件提示显示「2 封未读」，Esc 可关闭。触摸密度为 53px 栏、44px 目标 |
| 空间 | 工作台主区域 1403 × 792，默认样例没有额外横纵滚动。保险箱详情 795px，HomeCLI 中央 846px、历史栏 324px |
| 快捷操作 | 核对四个原表单的打开、Esc 和焦点返回。用加号新建任务后数字从 8 到 9。试同帧开关、途中反向、方向键、Home、End 和 Tab。320、390、768、820 宽度下检查菜单位置。320 × 640 模拟触屏中按钮保持 44px，最后一项可打开「记一笔」，撤销提示和菜单外框分开 |
| 局部反馈 | 指针靠近卡缝可同时标记相邻卡，任务完成后可撤销并回到原数量。切换账本月份时四个摘要中三个金额变化，账户总额未重播。检查范围选择与 Agent 折叠的 240ms 动画，键盘换段后焦点和选中项相同 |
| 诊断 | 六项结果分别显示正常、仅演示、未连接宿主和已锁定等状态。模拟断连时六项均报告中断。运行后立即取消，超过模拟等待期仍为「已取消」 |
| 账号与减少动效 | 桌面和手机可取得 380ms 头像移动，触屏返回焦点落在原账号。先显示演示密码，再连续切换，旧密码恢复遮蔽，移动层只有一个首字节点。切系统减少动效后临时层清空，菜单仍可直接开合 |

最后复核默认入口、标题栏应用菜单、七个 P5 场景捷径、加号开合、任务表单取消、原「新建」入口、账本小数及手机快捷菜单。核对 276 个场景与文档的名称、顺序、片段和路径一致，本地链接与入口资源均可定位。

### 未运行的验证

未启动 Huhu 正式产品或 Electron，未运行单测、产品 E2E、类型检查、构建、打包、截图、逐帧像素比对或帧率测试。未在 Firefox、Safari 和实体触屏环境验证，未穷举 276 个场景的全部操作和组合。没有连接真实 Agent、终端、SSH、邮件或保险箱。产品行为与跨设备验收仍按[交互规格](spec.md)处理。

## 用户反馈与决定

| 版本 | 用户反馈 | 处理 |
| --- | --- | --- |
| P1 | 希望直接从 Change 打开 HTML，无需运行 SH | 移除 Linux 启动入口 |
| P2 | 页面不显示，已有 HTML 代码可以沿用，希望拆分 CSS 和 JS | 定位到重复的 `shell` 标识，改成唯一挂载点并分离模块 |
| P3 | 用户明确要求保留保险箱一条多账号，参考 Orca 和 herdr-app，恢复终端、Agent 管理和按工作目录读取的历史 | 沿用模块化入口，重做交互结构，见 [E01–E06](audit.md) |
| P4 | 补充四段 MP4 和侧栏附件，要求深度参考，功能保持不变，先完成文档和原型 | 原工作区逻辑继续保留，新增 P5 评审版本 |
| P5 | [用户截图](source/sidebar-theme-feedback.png)指出侧栏和按钮总是黑色，希望与所选主题呼应 | 固定深色方案已被 D21 取代。保留 P5 的原始证据、动作和尺寸 |
| P6 | [四张反馈图](source/request.md#2026-12-13-提交图谱与会话和档案)指出两个 Git 入口、会话返回和档案缺口 | 保留配色，按 D22–D24 修订。反馈未构成对其余场景的确认 |
| P7 | 2026-12-13，用户明确表示[“我确认所有原型”](source/request.md#2026-12-13-全部原型确认) | 覆盖 23 组 276 个入口及其可操作状态，按当前版本实施全部布局、主题、交互和动效 |

本次确认对应[版本凭据](#版本凭据)中的 P7 完整资源目录，SHA-256 为 `e4c2e1970ba2bb0f1c5cb01d9634e1daf434f6ff8d87d6714438889d85bb20b4`。包含 D21–D24 的主题配色、统一提交图、SSH 会话返回与档案目录，M01–M05 的中间态、打断、逆向和减少动效，以及其他现行场景。各版有差异时以 P7 为准。无需重复确认同一范围。后续如有实质变更，只记录变更涉及的版本和范围。

确认的是设计。产品仍须按[实施计划](plan.md)落实真实功能、权限与错误路径，按[本批测试范围](../process_2026-12-13-program-system-alignment/validation.md#本批测试范围)核验。原型演示数据和评审工具不进入正式产品。
