# 把工作台的空间还给正在做的事

**2026-12-16 · 已归档。实现与标签已推送，发行工作流失败。** [交付记录](evidence.md) · [历史会话复盘](retrospective.md)

**设计基线。** 基于 Windows 桌面 v0.0.7，main @ `47cd17f9e0f7c8dd5b6519fcf945cfa38918b79e`。[逐字反馈与原图](source/feedback-index.md)保留了 19 张实机批注。原型指纹 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c` 及 Q1–Q6 推荐方案已于 2026-12-16 14:40 确认。

**[打开离线原型](prototype/index.html)**　[走查路线与版本](prototype-review.md)　[证据与影响面](audit.md)　[产品取舍](decisions.md)　[视觉与交互](design.md)　[行为规格](spec.md)　[实施计划与票据](plan.md)

## 先走三条路线

1. 在任务里改标题、加提醒，再换成 Agent 执行。直接派发后应能找到正在工作的会话，回答问题，读回结果。注意“执行结束”和“我完成了这项任务”是两个动作。
2. 回到 Home CLI，查看变更、关闭最后一个 Pi 标签，再到远程连接并排打开文件。比较同一窗口里可用于输入的高度。机器删除只影响登记。
3. 在任何模块从右上角新建笔记。待办直接进任务，想法直接写入知识库。核对自动化计划和任务提醒指向同一份排期，健康中心承接本机资源。

## 反馈索引

| 原图 | 看到的问题 | 走查目标 | 契约 |
|---|---|---|---|
| [S00](source/screenshots/00-tasks-reminder-block.png) 提醒列表 | 同一提醒在底部出现本地、英文和 UTC 三份时间。 | [在一行读时间和规则，就地操作，任务底部不再展开编辑器。](prototype/index.html#S00) | [R](spec.md#r) |
| [S01](source/screenshots/01-tasks-summary-reminder-row.png) 提醒入口 | 「提醒 1 个计划」静态行与下方编辑分离。 | [点击计数看完整列表，零条也能创建。](prototype/index.html#S01) | [R](spec.md#r) |
| [S02](source/screenshots/02-tasks-redundant-start-and-sort.png) 任务属性 | 时间空框和 1797396988713 抢占首屏。 | [删 startAt 全链，order 内部保序。](prototype/index.html#S02) | [T](spec.md#t) |
| [S03](source/screenshots/03-tasks-autosave-and-dependencies.png) 自动保存与依赖 | 保存与取消下方的灰色前后置按钮脱离上下文。 | [失焦写入，依赖分方向可读、可增删。](prototype/index.html#S03) | [E](spec.md#e) |
| [S04](source/screenshots/04-tasks-activity-more-info.png) 活动记录 | 评论后「更多信息」只为显示源文件。 | [保留评论和业务操作，删源文件披露。](prototype/index.html#S04) | [E](spec.md#e) |
| [S05](source/screenshots/05-tasks-execution-mode-top.png) 执行方式 | 模式下拉压在表单尾部。 | [首项直接决定余下表单。](prototype/index.html#S05) | [E](spec.md#e) |
| [S06](source/screenshots/06-tasks-agent-target-density.png) Agent 目标 | CLI 与模型串排，目录按钮隔着时区和派遣时间。 | [说明目录归属、作用范围和可用性。](prototype/index.html#S06) | [A](spec.md#a) |
| [S07](source/screenshots/07-tasks-agent-execution-and-resources.png) 派遣资源 | 一整屏十个全局计数挤在派发与授权之间。 | [详情只显示这次运行，容量在健康中心统一管理。](prototype/index.html#S07) | [A](spec.md#a) |
| [S08](source/screenshots/08-tasks-agent-dispatch-failure.png) 派发到 Home CLI | 第 1 次失败、第 2 次已取消，原因同为不支持，未见会话。 | [让可用目标能产生可跟踪会话，不支持时提前解释。](prototype/index.html#S08) | [D](spec.md#d) |
| [S09](source/screenshots/09-homecli-header-bloat-and-orca-drawer.png) 终端主区 | 路径出现在标题下、标签前和窗格内，终端从画面约第 370 像素才开始。 | [两行工作区，路径一个来源，工具只占右侧。](prototype/index.html#S09) | [H](spec.md#h) |
| [S10](source/screenshots/10-homecli-pi-unpinned-bar-ux.png) Pi 会话 | Pi 待命与三个大按钮挤在标签下面。 | [授权会话直接打开唯一真标签，变更走工具侧栏。](prototype/index.html#S10) | [C](spec.md#c) |
| [S11](source/screenshots/11-homecli-pi-bar-cannot-close.png) 无窗格关闭 | 当前标签不可用，左边仍选着 Pi，点叉不能结束。 | [关闭有可核实结果，旧选择不会复活。](prototype/index.html#S11) | [C](spec.md#c) |
| [S12](source/screenshots/12-homecli-close-tab-dialog-remove.png) 终止并关闭 | 单个 Pi 标签被迫选择收起或终止。 | [一次操作终止、核对、移除，受控与外部进程按权属处理。](prototype/index.html#S12) | [C](spec.md#c) |
| [S13](source/screenshots/13-ssh-header-bloat-and-main-area.png) 远程连接 | 主机重复显示，动作列竖排，模式另占一行，Shell 从约 280 像素处开始。 | [合并控制栏，Shell 与 SFTP 不重复占头部。](prototype/index.html#S13) | [S](spec.md#s) |
| [S14](source/screenshots/14-automations-plan-drawer-systemic-ux.png) 计划与触发记录 | 窗控压到抽屉关闭角，三个折叠与多套时间挤成一列。 | [避开窗控，按计划权限显示时间与可执行动作。](prototype/index.html#S14) | [P](spec.md#p) |
| [S15](source/screenshots/15-inbox-remove-feature.jpg) 任务与速记 | 独立收集页需要先捕获再转换，首页还为它保留一格。 | [整域删除，直接建任务或普通笔记。](prototype/index.html#S15) | [I](spec.md#i) |
| [S16](source/screenshots/16-homecli-drawer-typography-orca.png) 字阶与变更 | 工具标题、面板分组和工作区变更在窄栏内多次争夺标题层级。 | [只保留一个分组头，统一全软件字阶。](prototype/index.html#S16) | [V](spec.md#v) |
| [S17](source/screenshots/17-homecli-machines-delete-button.png) 删除机器 | ubuntu26 连接失败行只露出重连、刷新。 | [把已有移除动作放到行上，保留安全确认。](prototype/index.html#S17) | [M](spec.md#m) |
| [S18](source/screenshots/18-workbench-global-fab-top-right.jpg) 全局快捷新建 | 箭头从右下浮球指向第二排展开和主题之间。 | [全局同位，保留任务、笔记与记账。](prototype/index.html#S18) | [G](spec.md#g) |

## 归档范围

2026-12-16 按用户要求归档工作台功能改造。原目录为 `.agents/skills-hub/dev/changes/2026-12-16-workbench-ux-overhaul/`，归档目录为 `.agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/`。本次保留设计和实施时的记录，并修复因移动失效的引用。

[六项产品决定](decisions.md#open)和[原型确认](prototype-review.md#confirmation)对应设计版本。离线原型使用内存数据。实际实现、已知偏差、未执行项目和后续 CI 结果见[交付记录](evidence.md)。
