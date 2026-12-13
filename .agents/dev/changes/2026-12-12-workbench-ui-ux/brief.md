# Huhu 工作台与全模块交互设计

**[打开 P5 工作台原型](prototype/index.html)**　双击本 Change 中的 `prototype/index.html`，直接进入山海工作室的工作台。如需移动，请一起复制整个 `prototype/` 目录，保留入口旁的 `css/`、`js/` 与 `assets/`。无需终端、安装依赖、启动服务或登录。

2026-12-12 新建，2026-12-13 更新至 **P5，待实看确认**。本轮只改文档和可操作的本地原型。原有模块、工作台「新建」、多账号与终端工作区的功能约束保留。用户确认的布局、交互和动效必须在后续产品逐项实现。

## 先按这五条路线看

| 参考与入口 | 试着这样操作 |
| --- | --- |
| [分支进度](source/20261213-092054.mp4) → [运行诊断](prototype/index.html#health-report) | 看六项沿细弯线展开和收束。再运行一次，中途取消。到 [Agent 树](prototype/index.html#homecli-agents)折叠一组子任务 |
| [图标与边光](source/20261213-092135.mp4) → [深色工作台](prototype/index.html#theme-claude-dark) | 沿卡片间隙缓慢移动，完成一条任务再撤销，观察边缘、勾和数量 |
| [加号开合](source/20261213-092250.mp4) → [桌面](prototype/index.html#home-quick) · [手机](prototype/index.html#phone-quick) | 关闭后再点加号，展开到一半就反向。选「新建任务」，按 Esc 返回 |
| [分段与对象移动](source/20261213-092318.mp4) → [历史范围](prototype/index.html#homecli-history) · [账本](prototype/index.html#ledger) · [多账号](prototype/index.html#safe-multi) | 连切三个范围，核对选中底片。切换账本月份和账号，留意金额与首字头像 |
| [窄侧栏](source/sidebar.png) → [默认板](prototype/index.html#home) | 从工作台切到知识库，再到设置。用 Tab 读图标名，观察当前项、邮件未读点和底部系统组 |

[录像时间点、原型落点与逆向走查](motion.md)记录每个动作的开始、中断和结束。右上角「场景 → 工作台 → P5 更新」也能直达重点页面。首次打开建议保持系统和原型的动效开启，再复核减少动效模式。

## 继续核对原有工作区

| 直接打开 | 建议操作 |
| --- | --- |
| [保险箱 · 一个条目多个账号](prototype/index.html#safe-multi) | 「地图印刷」下切换三个账号，单独编辑「林可 · 校对」，再从[两组录入](prototype/index.html#safe-batch)创建另一条目 |
| [HomeCLI · 终端与 Agent](prototype/index.html#homecli-panes) | 在同一标签拖动分隔线，切换工作树再回来。点左侧「核对地图编号」预览子任务，保留为标签后收起或结束它 |
| [HomeCLI · 工作目录历史](prototype/index.html#homecli-history) | 比较工作目录、项目、整台机器。打开「北入口无障碍路线」，查看首条指令并恢复。再对比[远端同名目录](prototype/index.html#homecli-remote)与[Git 提交](prototype/index.html#homecli-commits) |

[此次修订与待确认范围](prototype-review.md) · [操作细节](spec.md) · [设计尺寸](design.md) · [Orca、herdr-app 和 Huhu 的源码依据](reuse.md)。所有终端、历史和账号都来自虚构示例。页面不会扫描真实 CLI 或读取保险箱。

## 工作台及跨模块体验

1. **打开和收起卡片设置**　从[工作台](prototype/index.html#home)点「自定义」，再点「添加卡片」。在[专注卡背面](prototype/index.html#home-params)看参数，再回到正面。关闭目录，修改任务卡标题，先取消，再尝试保存。确认主要和次要操作能否区分，工具条和内容是否对齐。
2. **把收件变成可以继续的工作**　在[收件详情](prototype/index.html#inbox-read)点「转为任务」，指定日期、标题和目录。保存后点开目标任务，回到工作台核对数量。试完成、撤销和[查看日历](prototype/index.html#tasks-calendar)。
3. **在不同视觉条件下复核**　切换[深色](prototype/index.html#theme-claude-dark)、[紧凑密度](prototype/index.html#density-compact)、[大字号卡片目录](prototype/index.html#font-18-catalog)或[手机任务详情](prototype/index.html#phone-task-detail)。在「场景 → 量尺寸」里指向需要核对的控件。点击「实际窗口」退出尺寸模拟。

## 本次新建的内容

| 文件 | 使用方式 |
| --- | --- |
| [原型与使用说明](prototype/README.md) | 一个 HTML 入口，配套 CSS、JS、图标和字体。包括 15 个主要模块、启动窗口和预览工具 |
| [操作索引](screens.md) | 23 组共 276 个直接入口，包括页面、状态、菜单、表单和不同视口 |
| [现状审计](audit.md) | 45 条产品现状记录，另列 6 条原型遗漏与 5 条动作风险 |
| [设计细则](design.md) | 尺寸与间距、圆角、字号、颜色、动效、断点和交互层次 |
| [动效逐段对照](motion.md) | 四段 MP4、侧栏、动作时序、取消与实施检查 |
| [交互与验收规格](spec.md) | 20 组约束，明确模拟与产品验收的边界 |
| [本版走查与待确认范围](prototype-review.md) | 版本、实际检查、未验证部分与反馈位置 |
| [实施计划](plan.md) | 17 张任务票，用户认可具体范围后才启用 |
| [原始要求](source/request.md) · [决策](decisions.md) · [复用与参考](reuse.md) | 用户补充、改版原因、项目设计来源及公开资料 |

## 评审范围

原型以 [4b3e1ad5c](https://github.com/NAMEWTA/huhu/tree/4b3e1ad5c200dc8cd71d6c5d2baaa5b405d83c11) 的产品结构为起点。当前页面内的操作共享一份虚构资料，刷新或「场景 → 重置数据」可还原。不要输入真实账号、口令或私人文档。文件选择、复制和下载只在你明确操作时发生。

邮件投递、主机、终端、插件权限、同步、访问控制和诊断使用演示状态。浏览器预览不连接真实服务或用户工作区。专业编辑器、动态插件、原生窗口及持久化等能力在产品实施和验收时按规格保留。已写出的入口数量、实际验证程度和用户认可范围分别记录。
