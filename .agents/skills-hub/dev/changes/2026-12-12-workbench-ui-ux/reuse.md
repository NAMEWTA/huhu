# 设计依据与复用记录

[工作台 Change](brief.md) 自 2026-12-12 记录，2026-12-13 按用户提供的四段 MP4 和侧栏附件复核。原始设计以 Huhu 4b3e1ad5c 为产品基线，P5 在 275d17084 上对照现有处理器和动效。尺寸、颜色与节奏中属于 Huhu 的适配项见[设计细则](design.md)，确认范围见[原型走查](prototype-review.md)。

## P7 交互来源

2026-12-13 先核对本地 Huhu `bb0e2d7c4`，再查 `temp/sources/` 中固定版本。沿用原型现有组件、图标和主题，未增加外部脚本或依赖。

| 路径 | 当前产品与参考位置 | P7 采用的做法 |
| --- | --- | --- |
| 提交图谱 | [Huhu CommitGraph](https://github.com/NAMEWTA/huhu/blob/bb0e2d7c42b68cca6017396991c1762fffc2007b/packages/ui/src/components/CommitGraph.tsx)、[Git 页](https://github.com/NAMEWTA/huhu/blob/bb0e2d7c42b68cca6017396991c1762fffc2007b/plugins/versioning/src/ui/VersioningModule.tsx)、[同步](https://github.com/NAMEWTA/huhu/blob/bb0e2d7c42b68cca6017396991c1762fffc2007b/plugins/versioning/src/ui/sync/SyncPage.tsx)、[HomeCLI](https://github.com/NAMEWTA/huhu/blob/bb0e2d7c42b68cca6017396991c1762fffc2007b/plugins/homecli/src/ui/WorkbenchChanges.tsx) | 文件比较按提交与路径读取，合并默认对第一父提交。保留范围、父节点跳转、文件树和读取受限状态。后续产品在已有组件中实现，图线数量随仓库实际分支变化。 |
| 图线与详情 | [Orca 分支连线](https://github.com/stablyai/orca/blob/33751fd037a7df75974c99f4668d27ea51c11bdc/src/renderer/src/components/right-sidebar/source-control/sync/git-history-graph-svg.tsx)、[提交详情](https://github.com/stablyai/orca/blob/33751fd037a7df75974c99f4668d27ea51c11bdc/src/renderer/src/components/editor/git-graph/git-graph-details.tsx)、[路径](https://github.com/stablyai/orca/blob/33751fd037a7df75974c99f4668d27ea51c11bdc/src/renderer/src/components/right-sidebar/source-control/sync/git-history-commit-files.tsx) | [原型图谱](prototype/js/core/git.js)按父引用绘图。选中提交后直接列文件，首文件自动展开，换文件只更新比较目标。 |
| 会话返回 | [Huhu 主机选择与连接标签](https://github.com/NAMEWTA/huhu/blob/bb0e2d7c42b68cca6017396991c1762fffc2007b/plugins/ssh/src/ui/SshModule.tsx)、[Electerm 会话切换](https://github.com/electerm/electerm/blob/43ba6c79b4517da9e492527fa2406f4c8a49f1b3/src/client/components/session/sessions.jsx)和[终端与 SFTP](https://github.com/electerm/electerm/blob/43ba6c79b4517da9e492527fa2406f4c8a49f1b3/src/client/components/session/session.jsx)、[Netcatty 活动标签](https://github.com/binaricat/Netcatty/blob/9d579c10ff1895dc6065f95be3b11a5555b59ab7/components/top-tabs/TopTabItems.tsx)和[文件标签](https://github.com/binaricat/Netcatty/blob/9d579c10ff1895dc6065f95be3b11a5555b59ab7/components/sftp/SftpTabBar.tsx) | [原型会话](prototype/js/plugins/ssh.js)按标识恢复当前连接。文件位置与终端输入独立于临时查看的概况和设置。 |
| 档案 | [Huhu 档案列表](https://github.com/NAMEWTA/huhu/blob/bb0e2d7c42b68cca6017396991c1762fffc2007b/plugins/notes/src/ui/archives/ArchiveBrowser.tsx)、[共享文档](https://github.com/NAMEWTA/huhu/blob/bb0e2d7c42b68cca6017396991c1762fffc2007b/plugins/notes/src/ui/archives/ArchiveRecordView.tsx)、[字段与目录操作](https://github.com/NAMEWTA/huhu/blob/bb0e2d7c42b68cca6017396991c1762fffc2007b/plugins/notes/src/ui/archives/ArchivesViews.tsx) | [原型档案](prototype/js/plugins/archives.js)复用已有笔记编辑与离开保护。按类型定义文本、日期、链接和数字，按记录及子目录归属文件。 |

Modern Web Guidance 的检索与全文核对覆盖层级导航、标签切换、展开项、面包屑、图标、表单和无障碍。原生按钮带选中或展开状态，图线由旁边的文字补足语义。按可用容器宽度切换，附件预览按文本或图片读取，禁止在原型里执行文件内容。

## P6 的主题来源

沿用 [Huhu 四套主题源](https://github.com/NAMEWTA/huhu/tree/bb0e2d7c42b68cca6017396991c1762fffc2007b/packages/ui/src/themes)的暖色、蓝、紫和灰阶方向及[生成样式](../../../../../packages/ui/src/styles/themes.generated.css)的明暗与前景配对。依[新反馈](source/sidebar-theme-feedback.png)为全高侧栏和主操作选取[本版具体值](design.md#全高功能栏和局部强调)。复用 P5 的 `setLook`、明暗监听、图标、选中底片与快捷菜单时间线。外观缩略图与工作台共享[颜色定义](prototype/css/tokens.css)，移除脚本中的样例色表。

本轮通过 Modern Web Guidance 检查了明暗模式、颜色、对比度与键盘焦点。按既有外观设置切换，在强制颜色环境保留系统轮廓。未增加依赖。

## P5 交互来源与落点

| 顺序与固定来源 | 复用方式 |
| --- | --- |
| 1　[Huhu 工作台](https://github.com/NAMEWTA/huhu/blob/275d1708476a6d7f2ed82b225fe9344723035466/packages/workbench/src/home/HomeModule.tsx)、[外壳](https://github.com/NAMEWTA/huhu/blob/275d1708476a6d7f2ed82b225fe9344723035466/packages/workbench/src/shell/AppShell.tsx)、[外壳样式](https://github.com/NAMEWTA/huhu/blob/275d1708476a6d7f2ed82b225fe9344723035466/packages/workbench/src/shell/shell.css) | 保留「新建」到知识库、分组导航、未读提示和抽屉。加号从原型已有命令取动作，适配到 M03、M05 |
| 1　[Huhu 令牌](https://github.com/NAMEWTA/huhu/blob/275d1708476a6d7f2ed82b225fe9344723035466/packages/ui/src/styles/tokens.css)、[控件动效](https://github.com/NAMEWTA/huhu/blob/275d1708476a6d7f2ed82b225fe9344723035466/packages/ui/src/styles/components/control-motion.css)、[P4 入口](https://github.com/NAMEWTA/huhu/blob/275d1708476a6d7f2ed82b225fe9344723035466/.agents/dev/changes/2026-12-12-workbench-ui-ux/prototype/index.html) | 沿用现有时长、缓出、退出和回弹采样，新增局部间隔、首字头像及滴形时序。保留普通脚本加载、模块、对象标识、场景、菜单与模拟状态 |
| 2　[Orca 工作区过渡](https://github.com/stablyai/orca/blob/33751fd037a7df75974c99f4668d27ea51c11bdc/src/renderer/src/components/dashboard/board/agent-board-transitions.css) | 在 `temp/sources/orca-latest` 核对局部过渡和位移。P5 依据可见控件的起终位置移动底片、补位或移动首字。终端仍按原布局与会话标识操作 |
| 3　浏览器原生能力 | 复用 CSS 自定义属性、媒体查询、SVG 路径和 Web Animations API。旧动画可取消或反向，缺少能力按最终态展示。无需增加依赖 |
| 用户直接提供的视觉依据 | [分支 0–12s](source/20261213-092054.mp4)、[反馈 0.17–5.5s](source/20261213-092135.mp4)、[加号 1.30–4.44s](source/20261213-092250.mp4)、[分段和头像 1.04–9.38s](source/20261213-092318.mp4)、[侧栏](source/sidebar.png)。按[逐段记录](motion.md)的时间、映射和文件摘要复查 |

P5 使用 `video-tool:video-understanding` 的原生 `video_view` 检查四份上传的原片，按 `dev-ui-design` 与 `dev-prototype` 更新本地演示和评审记录。素材仅用于本次设计参考，原型无需网络或视频播放器。

**Modern Web Guidance**　依照 `zh-modern-web-guidance` 先 search 再 retrieve，版本 `2026_12_03-43a3eefc`。阅读 `motion`、`animate-element-entry-exit`、`natural-interactions`、`menu`、`tooltip`、`responsive-design`、`dark-mode`、`color`、`accessibility`、`css`、`html`、`js`、`performance`。对应处理为按意图触发、减少动效优先、固定热区、菜单键盘返回、提示可关闭、动画与业务结果分开。遮罩合成与弹簧采样分别通过 `@supports` 增强。

## 从公开资料到具体界面

| 可核对的内容 | 这次怎么用 | 应当打开的场景 |
| --- | --- | --- |
| [OpenAI UI guidelines](https://developers.openai.com/plugins/concepts/ui-guidelines) 将内容、直接动作和可预期的层级放在前面，限定对话内卡片上的强操作数量。 | 卡片只突出一个当下最重要的动作。任务勾选与打开仍可直达，参数进入明确的编辑状态。工作台保留可调网格，宽度不足时允许独立滚动和跳转。对话卡片的条数上限不套给桌面管理页面。 | [工作台](prototype/index.html#home) · [编辑布局](prototype/index.html#home-edit) |
| [OpenAI 前端设计指引](https://developers.openai.com/api/docs/guides/frontend-prompt) 建议高频工作工具优先考虑任务、控件位置、符号辨识和信息密度。 | 顶部常用操作固定，主内容减少重复栏位。新建使用文字和图标，搜索、通知等熟悉的动作使用原有图标、名称和提示。主数据区域不加插画、渐变或宣传横幅。 | [任务](prototype/index.html#tasks) · [邮件](prototype/index.html#mail) · [设置](prototype/index.html#settings) |
| [OpenAI Apps SDK UI 按钮说明](https://github.com/openai/apps-sdk-ui/blob/0f00143c7a639906f1621fe58e1b6be7b5bea46d/src/components/Button/Button.mdx#L39-L56) 将高度、横向留白、字号和图标尺寸分开控制。 | 先确定可点区域，再确定画出来多大。图标按钮保持方形，主按钮按文本自然扩展，危险操作保留文字。使用 Huhu 原有 Button 家族，不引入该组件库。 | [工作台](prototype/index.html#home) · [卡片目录](prototype/index.html#home-catalog) |
| [Codex 2026 年 12 月 10 日更新](https://openai.com/products/release-notes/?category=codex) 中的项目折叠保留名称，代码审阅里的未完成评论可在返回时恢复。 | 收起导航后保留能判断当前模块的选中项，展开菜单后仍能回到发起对象。评审时直接检查未提交文字，切换评审样式时不能重新创建输入控件。各插件原本的跨会话恢复规则照旧。 | [HomeCLI](prototype/index.html#homecli) · [任务详情](prototype/index.html#tasks-detail) |
| [OpenAI 的应用体验方法](https://developers.openai.com/blog/what-makes-a-great-chatgpt-app)从用户要获取什么、完成什么、看清什么来判断组件价值。 | 示例任务卡首先展示今天需要处理的对象，完成、打开及筛选在卡片内可用。概览数值关联到可追溯的任务、笔记、收件和自动化页面。保留原桌面软件的完整导航。 | [今日任务](prototype/index.html#home-today) · [任务详情](prototype/index.html#tasks-detail) · [收件](prototype/index.html#inbox) |
| [OpenAI 的前端界面迭代示例](https://developers.openai.com/blog/building-frontend-uis-with-codex-and-figma) 将变量、布局和空状态纳入同一轮设计迭代。 | 本次以产品的实际布局为设计起点，在同一份页面状态上切换局部尺寸对照和 P7，记录失败、搜索无结果、空资料、已填写和打开后的几何。未创建或修改 Figma 文件。 | [空资料](prototype/index.html#empty) · [无匹配卡片](prototype/index.html#home-catalog-empty) · [输入中](prototype/index.html#home-input) |
| [WCAG 2.2 目标尺寸说明](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) 给出 24 CSS px 以及间距、行内等例外。[增强目标](https://www.w3.org/TR/WCAG22/#target-size-enhanced) 使用 44 CSS px。 | 图标可以是 14–16px，工具点击框保持 24–32px，主触屏操作以 44px 为目标。小于 24 的图形先查外层按钮或关联标签，再判断间距和例外。拖动分隔条、行内链接和第三方编辑器分开审。 | [触屏](prototype/index.html#phone-390) · [控件与量尺](design.md) |
| [WCAG 2.2 Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) 和[焦点不被遮挡](https://www.w3.org/TR/WCAG22/#focus-not-obscured-minimum) 要求缩窄后仍能读、能操作。 | 取 320 CSS px 检查标题、主要操作和表单。图谱、电子表格、代码 diff、终端和图表等确需二维空间的区域允许局部滚动。全局窗口不应因此横移。 | [320px](prototype/index.html#phone-320) · [版本历史](prototype/index.html#versioning) |
| [WCAG 2.2 最小对比度](https://www.w3.org/TR/WCAG22/#contrast-minimum)、[非文本对比度](https://www.w3.org/TR/WCAG22/#non-text-contrast) 与[操作引发的动画](https://www.w3.org/TR/WCAG22/#animation-from-interactions) | 普通正文以 4.5∶1 为目标，承担识别作用的边界、图标和状态以 3∶1 为目标。选中同时用字重、文字或图标。减少动效保留最终状态。这里是判据，具体抽测见走查记录。 | [健康中心](prototype/index.html#health) · [外观](prototype/index.html#settings) |

## 项目资料与复用顺序

先核对[本次源码快照](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11)、[复用台账](../../../../../docs/upstream/ledger.md)和真实 UI，再核对本机参考检出和已锁定依赖。产品阶段继续复用现有组件。浏览器原型借用现有控件、交互命名、视觉层次和样例数据，用浏览器原生元素表达可操作的前端状态。下表中的外部项目只用于核对既有来源、布局和交互边界。本次原型没有将新的第三方源码拷入产品。

| 范围 | 固定来源 | 复用与排除 |
| --- | --- | --- |
| 宿主和控件 | [Huhu 应用](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/apps) · [共享 UI](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/packages/ui/src) · [工作台](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/packages/workbench/src) | 核对桌面与网页的操作入口。P5 以原生对话框、本地样例和浏览器指针事件表达，不调用宿主。 |
| 卡片 | [Huhu 默认板](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/packages/contracts/src/home.ts) · [本机 RGL](https://github.com/react-grid-layout/react-grid-layout/blob/ec4ab79c97448947b04601c2237b2861d94a0fcb/src/react/components/GridLayout.tsx) · [RGL 2.3.0 发布源码](https://github.com/react-grid-layout/react-grid-layout/tree/9b01a614bcdd13e7e921cf3f4b1c7e77942421c1) | 沿用六列格点、草稿和保存语义。P5 使用 CSS Grid 与顺序调整，产品保持已有碰撞策略。没有对网格做 transform 缩放，任务列表在卡片内部响应宽度。 |
| 知识库 | [Open Knowledge 文件树](https://github.com/inkeep/open-knowledge/blob/44a2e0a6acce5952da0764746e3693fded5025b4/packages/app/src/components/OkFileTree.tsx) · [Huhu 编辑器](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/packages/editor) | 已有文件树、右键、选区、批注、预览器和撤销历史。外层按钮和滚动区可变，树的虚拟坐标与文档模型不动。 |
| 表单与时间 | [React Aria 日期选择器](https://github.com/adobe/react-spectrum/blob/740c6c5c4a717ca8c82fc4d15d199f6166cd42dc/packages/react-aria-components/src/DatePicker.tsx) · [Huhu 控件定义](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/packages/ui/src/styles/components) | 核对日期段焦点、弹层定位和输入语义。缩小普通工具按钮时避开日期段和数字步进器。 |
| 邮件 | [one-mail 三栏工作区](https://github.com/zhihui-hu/one-mail/blob/d1be24d5bb83c2da7123b167f119d5abd169b0af/src/features/mailbox/mailbox-workspace/mailbox-workspace-view.tsx) · [Huhu 邮件](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/mail/src/ui) | 沿用账户、会话和阅读的层次。草稿和模拟投递只保存在本页。 |
| 账本 | [HomiBook 统计概览](https://github.com/saaangxy/HomiBook/blob/5f477bb96859c86c1c9fb9826ce16c066c220cc9/frontend/src/components/StatsOverview.tsx) · [Huhu 账本](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/ledger/src/ui) | 核对总览、无账本和图表的层次。P5 按整数分值计算演示收支，产品账务以原内核为准。 |
| 远程工作 | [Netcatty 连接配置](https://github.com/binaricat/Netcatty/blob/9d579c10ff1895dc6065f95be3b11a5555b59ab7/components/HostDetailsConnectionSections.tsx) · [Huhu SSH](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/ssh) | 按已有主机表单、首次确认、终端、文件和传输视图建立样例。保留凭据与信任的现有确认顺序。 |
| 交互核查 | [原有 Playwright 场景](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/tests/e2e) · [插件目录](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins) | 参考原有可访问名称和高频路径。P7 量尺与场景目录仅在[评审工具](prototype/js/review/)中。 |

## 方法与约束

初稿使用项目的 `dev-ui-design`、`dev-prototype`、`dev-spec`、`dev-plan` 和 `zh-modern-web-guidance`。先检索布局响应、交互按钮、滚动区、色彩、弹层、对话框、键盘和减少动效，再通过 Modern Web Guidance 的 retrieve 阅读对应指南。复查时可在项目根目录用 `pnpx modern-web-guidance@latest search "style interactive buttons"` 检索，按返回的指南名执行 retrieve。

桌面取实际捆绑 Chromium。Web 采用 Baseline Widely available 为默认范围。较新的文字平衡或卷动边缘留白属于增强，浏览器忽略时由普通换行、原有间距与滚动承接。表单、菜单、工作台落点和宿主调用不依赖这些增强。不能由一次 Chromium 走查推出 Firefox、Safari 或真机全面通过。

[12 月 6 日全仓 UX 与动效记录](../../archive/changes/implemented/feature_2026-12-06-whole-project-ux-and-apple-motion/decisions.md) 的 D17 界定了当时的方向校准用途。这次重新取当前代码，保留每个独立入口和二级页。P7 的完整确认见[用户反馈与决定](prototype-review.md#用户反馈与决定)。

## 模块拆分与本地资产

- [入口](prototype/index.html) 采用本项目已有的工作台样式、布局公式和交互名称。参考 [12 月 6 日 HTML 工作台](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/.agents/dev/changes/2026-12-06-whole-project-ux-and-apple-motion/prototype) 的普通脚本顺序加载、相对资源路径、内存数据、重置和响应式导航思路，重新按当前模块划分。用户没有授权重用旧确认。
- [Huhu 品牌标志](../../../../../assets/brand/huhu-mark-mono.svg) 在文档内以 SVG 路径着色。内联 Lucide React 1.70.0 图形和 Inter 拉丁可变字体来自[共享 UI 包](../../../../../packages/ui/package.json)及[锁定依赖](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/pnpm-lock.yaml)。本地保留[图形字典](prototype/js/icons.js)、[图标](prototype/assets/huhu.svg)、[字体](prototype/assets/inter.css)及[许可声明](prototype/assets/NOTICE.txt)。中文使用本机字体，设备之间可能有字形及换行差异。
- 本次按 **Modern Web Guidance** 搜索并获取了脚本加载、样式、性能和安全指南。为保留双击本地入口的使用方式，采用有序的普通脚本与相对路径，无模块导入和远程依赖。导航、历史与键盘焦点参考 `stack-drill-down`、`accessibility`，表单标签、校验与原生对话框参考 `forms`、`html`，更新方式参考 `js`。目录链接支持片段和常规浏览器前后退。无法使用系统剪贴板时提供选中文本，菜单缺少原生浮层支持时使用常规定位与外点关闭。
- 未增加外部请求、浏览器扩展、在线字体、产品依赖或桌面权限。演示数据与处理器范围见[使用说明](prototype/README.md)。

## P4 多账号与工作目录历史

2026-12-12 按[用户补充](source/request.md)复查当前仓库、`temp/sources/orca-latest` 和 `temp/sources/herdr-app-latest`。下表列出实际读取的固定版本与本轮采纳的操作，便于在同一版本上追溯。

| 复用对象和固定来源 | 采用的交互 | 对应原型与边界 |
| --- | --- | --- |
| Huhu [条目和账号](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/safe/src/ui/PersonalWorkspace.tsx)、[编辑器](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/safe/src/ui/EntryEditor.tsx)、[标签](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/safe/src/ui/SafeTags.tsx)、[保险箱引擎](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/safe/src/engine/personal.ts) | 嵌套主从、多个独立账号、条目与账号分别保存、按备注命中、标签交集、密码保留与清空、最后一个账号确认 | [safe.js](prototype/js/plugins/safe.js) 和 [safe.css](prototype/css/safe.css)。仅复用结构、字段语义与交互，演示值留在页面内存 |
| Huhu [Space 树](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/ui/WorkbenchSpaces.tsx)、[终端画布](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/ui/WorkspaceCanvas.tsx)、[启动器](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/ui/LaunchMenu.tsx)、[会话浏览器](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/ui/SessionBrowser.tsx) | 同机目录归属、工作树、分屏与焦点、全部会话、收起或结束的影响范围 | [spaces.js](prototype/js/plugins/homecli/spaces.js)、[panes.js](prototype/js/plugins/homecli/panes.js)、[agents.js](prototype/js/plugins/homecli/agents.js)、[启动表单](prototype/js/plugins/homecli/launch.js)。图标直接取自 [Huhu 的 Agent 图标目录](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/ui/agent-icons)，本地 [assets/agents/](prototype/assets/agents/) 保留两份许可 |
| Huhu [本机历史](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/ui/history/HistoryPanel.tsx)、[目标机历史](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/ui/TargetHistory.tsx)、[查询与活动判断](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/engine/index.ts#L942-L984)、[启动约束](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/engine/sessions.ts#L465-L474)、[目标机来源](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/engine/history/host-files.ts)、[恢复能力](https://github.com/NAMEWTA/huhu/blob/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11/plugins/homecli/src/engine/history/history-capabilities.ts) | 原机器、工作目录、来源、ID 与活动进程分开，按原目标能力决定可用操作。主目录允许范围内的子目录，显式选择工作树时从检出根启动 | [model.js](prototype/js/plugins/homecli/model.js) 与 [history.js](prototype/js/plugins/homecli/history.js)。浏览器没有扫描器或宿主授权。保留现有四个 Agent，预览内容不读取真实日志 |
| Orca [会话历史文档](https://github.com/stablyai/orca/blob/33751fd037a7df75974c99f4668d27ea51c11bdc/docs/site/content/docs/agents/session-history.mdx)、[工作区身份](https://github.com/stablyai/orca/blob/33751fd037a7df75974c99f4668d27ea51c11bdc/src/renderer/src/components/right-sidebar/ai-vault/scope/ai-vault-panel-workspace.ts)、[路径集合](https://github.com/stablyai/orca/blob/33751fd037a7df75974c99f4668d27ea51c11bdc/src/main/ai-vault-search/scope/session-search-scope-paths.ts)、[查找范围](https://github.com/stablyai/orca/blob/33751fd037a7df75974c99f4668d27ea51c11bdc/src/main/ai-vault-search/scope/session-search-scope-resolution.ts) | 右侧历史、当前工作区/项目/机器三个范围，查询标题、路径、分支、模型和对话，固定、分组、首条指令、最近消息、拖放和恢复 | [工作目录历史](prototype/index.html#homecli-history)。Orca 文档描述的远程浏览与本机恢复限制不直接替代 Huhu 的目标机能力。P4 选择由当前机器决定读取与恢复位置 |
| herdr-app [说明](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/README.md#L42-L70)、[Spaces](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/defaults/mods/spaces/main.js)、[Tabs](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/defaults/mods/tabs/main.js)、[Pane](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/defaults/mods/pane/main.js)、[Worktree](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/defaults/mods/worktree/main.js) | Space 归属一台机器，标签下再分窗格。按焦点目录开新标签，移动、交换、重命名与缩放 | [多窗格](prototype/index.html#homecli-panes)。关闭时额外保留 Huhu 的收起路径，显式选择工作树优先服从 Huhu 目录校验 |
| herdr-app [Agents](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/defaults/mods/agents/main.js) 与 [Peek](https://github.com/herdrdev/herdr-app/blob/f1669660ad4449dd26d99846a347b5d03b118abd/defaults/mods/peek/main.js) | 跨工作区 Agent 状态、子任务、终端地址、无独立窗格的任务可预览和保留 | [预览](prototype/index.html#homecli-peek)。只模拟进程和终端输入，关闭预览不会复制、结束或重启子任务 |

本轮再次使用 Modern Web Guidance 的 search 和 retrieve，阅读 `tabs`、`toolbar`、`menu`、`dialog`、`css-layout`、`responsive-design`、`accessibility`、`forms` 与 `js`。在原生按钮、单选和表单上保留可见名称与键盘路径，分隔线支持指针和方向键，拖放有菜单替代。工作区和保险箱依容器可用宽度调整，避免依赖整页缩放。
