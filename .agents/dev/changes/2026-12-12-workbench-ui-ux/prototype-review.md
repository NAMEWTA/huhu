# P4 多账号与终端工作区原型确认记录

**[打开 Huhu 工作台](prototype/index.html)**　从文件管理器双击 `prototype/index.html`，或将文件拖进浏览器。只打开这个入口即可，移动时请保留旁边的 `assets/`、`css/` 和 `js/`。打开后用「场景」搜索页面、动作或下表给出的场景名。[试用路线](prototype/README.md) · [完整目录](screens.md) · [设计细则](design.md) · [交互规格](spec.md)

**等待用户确认 P4。** 根据[这次反馈](source/request.md)修正了多账号、终端布局、Agent 管理和工作目录历史。当前仅更新 Change 内的原型与设计材料，尚未进入产品实施。浏览器操作、测试、截图及设备像素核对均未执行。

## 版本与边界

- 设计基线为 [4b3e1ad5c](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11)。P4 使用相对路径装载本地脚本和样式。工作台、知识库、任务、收件箱、账本、邮件、HomeCLI、远程连接、自动化、插件中心、能力网关、保险箱、版本历史、健康中心和设置共用一份虚构资料。
- 场景共 23 组、274 个入口。数目包含 15 个主模块的子页面、编辑中、错误、确认、模拟视口、文字、密度和颜色变化。同一场景可以继续操作。某些入口需要相应插件启用或数据存在。需要可重复的起点时刷新当前场景，或回到「场景 → 重置数据」。
- 点击、输入、取消、保存、模拟失败和本页内跨模块更新属于评审范围。邮件、连接、凭据、命令、插件、权限、引擎、诊断和同步均限于演示。演示资料只在当前页面内存中保留，请勿输入任何真实密码或私人资料。文件导出和剪贴板是由你主动触发的本机操作。
- [设计决策 D12–D15](decisions.md)区分了 Huhu 已有约束、参考项目的交互及本次设计选择。[复用来源](reuse.md)包含采用的固定提交。P4 继续使用 P3 建立的单入口和独立资源目录。

## P4 重点体验路线

从工作台打开「场景 → P4 更新」，可直接进入多账号、终端分屏、Agent 预览或会话历史。各链接指向同一 HTML 的片段。直接刷新会重建初始样例，连续操作请在页面内切换。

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

本次评审依据为 **P4 · 2026-12-12**。当前 [prototype/](prototype/) 共 57 份文件，包括一个 [HTML 入口](prototype/index.html)、[说明](prototype/README.md)和配套的样式、业务脚本及资产。整体版本按目录摘要识别。仅保存入口不足以恢复交互和外观。

| 对象 | SHA-256 |
| --- | --- |
| P4 原型目录 | `41453b7670266df1fc3911b5ab98fa1f24db20f5ed8e1d48f6446fee65a4767c` |
| P4 入口 | `983cf5875df1878b2e7901d12cc18b35fbf344b63319e2097337951ac3162f0c` |
| P3 原型目录 | `42d4b9267720bc47873eaf13061ea4375173d9520e60b94366e481fda9f761ab` |
| P3 入口 | `810411a1680f622370b722ad12662abe51ce1cf57ba329d207782184338b1968` |
| P2 原型目录 | `22efad0088c738f16bdab4d8c9e122bd521e94d94429773ca4375481a9147453` |
| P1 原型目录 | `b9dc89c904ce28373d5a5d3f3d8b45012bcb7dbb6c8f0ae8db8a399c7036ec60` |

本机追溯副本存放在 `temp/dev/2026-12-12-workbench-ui-ux/` 下的 `P4-41453b767026/prototype/`、`P3-42d4b9267720/prototype/`、`P2-22efad0088c7/prototype/` 与 `P1-b9dc89c904ce/prototype/`。同级各版 `.sha256.txt` 为资源清单。使用当前入口无需依赖临时目录。

## 本轮工作与未运行项

2026-12-12 在 P3 的入口和样式基础上，复查 Huhu、Orca 与 herdr-app 源码，更新两块工作区及其场景。记录了 P4 资源目录摘要和本地追溯副本。来源与场景的静态整理仅用于设计交接。

**未运行的验证**　遵照用户指示，未启动 Linux 产品或浏览器，未跑单元测试、E2E、构建、截图与逐像素比对。未连接真实 Agent、终端、SSH 或保险箱。刷新、切换、表单提交、拖放、窄屏、焦点和跨设备渲染均未实机确认。原型演示采用有限的合成数据与回复，实际原生能力见[产品规格](spec.md)。

## 用户反馈与决定

| 版本 | 用户反馈 | 处理 |
| --- | --- | --- |
| P1 | 希望直接从 Change 打开 HTML，无需运行 SH | 移除 Linux 启动入口 |
| P2 | 页面不显示，已有 HTML 代码可以沿用，希望拆分 CSS 和 JS | 定位到重复的 `shell` 标识，改成唯一挂载点并分离模块 |
| P3 | 用户明确要求保留保险箱一条多账号，参考 Orca 和 herdr-app，恢复终端、Agent 管理和按工作目录读取的历史 | 沿用模块化入口，重做交互结构，见 [E01–E06](audit.md) |
| P4 | 待用户实际确认 | 尚未授权产品实现，保留当前原型版本 |

收到反馈后，记录对应版本、场景、用户原话或忠实摘要、认可范围和需调整范围。后续实施只覆盖用户明确认可的范围，详见[计划](plan.md)。
