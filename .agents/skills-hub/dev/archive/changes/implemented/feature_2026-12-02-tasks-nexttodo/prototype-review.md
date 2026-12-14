# Tasks 待办原型走查

直接用浏览器打开 [交互原型](prototype/index.html)。默认从「接下来」开始。如果要与原件的三栏画面对照，可直接进入 [已选中「核对首页文案」的页面](prototype/index.html?task=copy)。打开后无需运行 Huhu、安装依赖或启动服务。右上「演练」可以模拟外部录入、推进时钟、执行器回执和错误。刷新页面或选「重置示例」可重新开始。

**固定版本。** 当前为 v2，共九个本地文件：HTML、布局与主题 CSS、页面、交互和动效脚本、示例模型、图标与 Huhu 标志。目录 SHA-256 为 `022fdffd2baf0d07a1817063aa99077914c6a9d1db04e93ef019894ea4886c02`。本机保留了可解压重放的 [v2 快照](../../../../../../../temp/skills-hub/dev/2026-12-02-tasks-nexttodo/tasks-nexttodo-v2.zip)和 [v1 快照](../../../../../../../temp/skills-hub/dev/2026-12-02-tasks-nexttodo/tasks-nexttodo-v1-db617bfc.zip)。核对目录或解压后的 `prototype` 可用下面命令。

**v2 相对 v1 的变化。** 按用户「动效是针对所有的」的要求，[motion.js](prototype/motion.js) 把工作台动效接到 Tasks，页面布局和业务交互不变：

- 接下来、已完成、日历、文件夹、搜索之间切换时，内容 200ms 渐变；
- 容器窄于 980px 时，详情从右侧推入，返回时列表从左侧回位；
- 所有弹窗（筛选、详细新建、分类操作、删除确认）居中微缩放淡入；
- 拖动任务或分类时浮起；
- 触屏左滑任务行只揭示「删除」，点击后照常确认；右滑超过 90px 完成任务，可以照常 5 秒撤销。用户已按[批次 Q4](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#q4) 选定这一做法。

```sh
node .agents/skills/dev-prototype/scripts/fingerprint.mjs .agents/dev/archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/prototype --expect 022fdffd2baf0d07a1817063aa99077914c6a9d1db04e93ef019894ea4886c02
```

## 走一遍日常操作

1. **今天可以从哪一项开始。** 顶部先看「今天」。选「核对首页文案」会在右侧看到它自身没有截止。行内的「后续 今天」来自后面的 Agent 任务「生成首页预览」。点行尾箭头展开后续。此时从「演练 → 扫描预览并模拟排队」核对，预览任务显示「等待前置」。
2. **完成、撤销、解锁。** 勾选文案，5 秒内点「撤销」，预览任务仍在等。再勾选并等到提交，文案移到「已完成」，「生成首页预览」补入今天组。这个动作只改变可做资格。打开预览，再手动触发演练扫描、模拟受理、模拟返回结果，观察详情的派发标记按阶段更新。收到结果后，预览仍在未完成列表。
3. **确认一次派发的边界。** 刷新后重复勾选文案并模拟排队，先到「已完成」重开文案，再模拟受理。页面会报资格已变化、未投递，且详情记录「发送前复核：等待前置」。另可打开已有回执的「整理评审纪要」，改正文，观察旧输入继续占用、当前输入显示未派发。返回旧结果后，占用解除。
4. **整理分类和关系。** 点「工作 / 网站改版」路径标签打开该文件夹。在「…」里可以改名、换图标与颜色、移动、排序、复制到指定位置或新建子夹。复制后任务和夹为新对象，副本内的边按新 ID 重连。列表切到「关系图」查看先后，点「连线」依次选前置、后续。尝试把「发布预览链接」连回文案时会看到成环原因。批量模式可按当前顺序串联和跨夹移动，删除确认会列出涉及数量。
5. **在其他入口接着做。** 从「演练」模拟 CLI 创建或收件箱转换，直接在当前任务页打开新任务，详情可见来源。进入月历选日，快速添加会带入该日。12 月 1 日的「归档访谈素材」同日截止且完成，只显示一行。在详情添加指定时刻的提醒后推进一天，查看提醒记录。
6. **换屏幕或遇到失败。** 桌面拖两侧分隔线或用方向键调宽，双击恢复默认。窄屏点导航换分类，点任务进入详情，返回时回到原行。右上可切深浅色、切只读、模拟写入冲突或读取失败。重新读取有加载提示，创建冲突保留草稿可重试。
7. **动效。** 在左栏切换「接下来」「已完成」「日历」，内容会渐变。把窗口缩到 980px 以下，打开一项任务，详情从右侧推入；按 Esc 返回。用触屏或浏览器的触屏模拟左滑一行，会露出「删除」；右滑一行则完成它。

## 实际浏览器检查

2026-12-02 在 Linux 用 Playwright 驱动 Chromium 158.0.8127.18 打开 `file://` 入口。示例时钟为台北 2026-12-02 10:00。逐步断言看得见的行、详情、禁用状态、焦点、回执文字及数量，最终七组均通过，页面异常和外部 HTTP(S) 请求均为零。[本机走查脚本](../../../../../../../temp/skills-hub/dev/2026-12-02-tasks-nexttodo/walk.cjs) · [原始结果](../../../../../../../temp/skills-hub/dev/2026-12-02-tasks-nexttodo/walkthrough.json)

| 已走查的路径 | 直接观察或恢复 | 对应规格、源码、后续验收 |
| --- | --- | --- |
| 五个非空截止组、有效截止、展开后续、撤销、解锁和重开 | 撤销后 B 仍隐藏。A 真正完成后 B 入「今天」。B 已收到结果仍有未完成圆圈。 | S1/S3/S5。[首页与行](prototype/app.js) 的 `nextPage`、`row`、`chain` 和[动作](prototype/actions.js)的 `commitDone`。[04](tasks/04-next-workspace.md) · [07](tasks/07-dispatch-admission.md) |
| CLI/Inbox、分类筛选、搜索、输入冲突、只读及读取失败 | 两种来源落在同一列表，输入在冲突后保留，再按回车仅出现一项。只读禁写。重读显示忙碌后恢复。 | S4/S6。[演练、重读与表单](prototype/actions.js) · [09](tasks/09-external-entry.md) |
| 分类与关系图 | 建空夹、拒绝同父重名和移入自身、改外观、复制、移动、批量串联。删除先显示跨夹边数量，取消后原任务可见。 | S2/S3/S4。[分类图与轨道](prototype/app.js) 的 `folderRails`、`graphPage`，以及[复制](prototype/model.js) 的 `copyFolder`。[02](tasks/02-folder-library.md) · [05](tasks/05-relations-view.md) · [06](tasks/06-folders-and-batch.md) |
| 提醒、完成日和未知回执 | 模拟提醒到点、日历按选日新建、跨月、同日两种标记、按原请求核实未知投递。 | S4/S5/S6。[月历](prototype/app.js) 与[提醒动作](prototype/actions.js)。[08](tasks/08-calendar-reminders.md) |
| 小屏与键盘 | 390×844 的列表、纵向关系图、深色详情可操作。Esc 关闭对话框及详情，焦点回原任务。 | S4。[布局与键盘](design.md) · [窄屏三种状态](../../../../../../../temp/skills-hub/dev/2026-12-02-tasks-nexttodo/narrow-states.png) |
| 源资源、分类路径、尚未发送和旧输入占用 | 点正文引用看到目标 Vault 路径，点行内路径进入对应文件夹，可给副本命名。排队后重开前置会拦住首发，旧版结果不会替新版勾完。 | S2/S5/S7。[动作](prototype/actions.js) 的 `deliver`、`demoAction` 和[准入](prototype/model.js) 的 `eligibility`。[07](tasks/07-dispatch-admission.md) |
| 桌面、平板与长标题 | 1440×900 下拖动、双击和键盘调宽、左栏开合均可用。1024×768 三栏中间保留至少 320px。820×900 时列表/详情切换，长标题可读，返回焦点正确。 | S4。[栏宽计算](prototype/app.js) 的 `sizeColumns` 与[容器断点](prototype/style.css)。[10](tasks/10-integrated-acceptance.md) |

**与原件并排。** 左边是固定提交的浅色实图，右边是 Huhu 原型的真实浏览器画面。两边都打开「接下来」并选中一个有后续的任务。逐项对照了导航、树缩进、日期与标题、添加栏、完成圆圈/第二行信息、选中态和详情属性区。Huhu 沿用自己的主题和工作台顶栏，正文接 Huhu 文件引用、提醒和运行记录。另留有展开后续、文件夹图和深色的实际画面。[桌面并排图](../../../../../../../temp/skills-hub/dev/2026-12-02-tasks-nexttodo/compare-next.png) · [展开后续](../../../../../../../temp/skills-hub/dev/2026-12-02-tasks-nexttodo/02-desktop-chain.png) · [文件夹图](../../../../../../../temp/skills-hub/dev/2026-12-02-tasks-nexttodo/03-folder-graph.png) · [深色三栏](../../../../../../../temp/skills-hub/dev/2026-12-02-tasks-nexttodo/07-desktop-dark.png) · [上游桌面原图](https://github.com/JunieXD/NextTodo/blob/6d9f93169e39d186b02be752bd1e374c4bd7dcb7/docs/images/desktop-light.webp)

**v2 回归（2026-12-02）。** 同一脚本对 v2 重跑七组，全部通过，页面异常和外部请求均为零。另补了动效检查：页面切换出现渐变，390px 下打开详情出现推入，左滑露出删除且确认后取消不会删除。[v2 原件](../../../../../../../temp/skills-hub/dev/2026-12-02-tasks-nexttodo/v2/walkthrough.json) · [动效检查脚本](../../../../../../../temp/skills-hub/dev/2026-12-02-tasks-nexttodo/v2/proto-check.cjs)

走查过程中修正了窄屏页头换行、分类路径的独立点击区域、发送前资格变化时的反馈，以及从详情深链返回的焦点。上表和截图对应修正后的 v1。栏宽和分类数据在这份演示中随页面重置。真实宿主的偏好持久化、时区切换、Vault 写入/崩溃恢复、系统删除、MCP 授权、实际 Agent 投递和系统提醒由 [整合票](tasks/10-integrated-acceptance.md) 在产品候选上核对。

## 用户确认范围

用户已就「首页与自动派发均等前置」和「复刻多级分类、删除项目字段」给出明确答复。[决策原文](source/request.md)

**v2 已确认（2026-12-02）。** 用户在三个 Change 修订完成后走查 v2，答复：

> 两份 V2 确认；Q4 按你的推荐

确认对象是指纹 `022fdffd…` 的 v2 全部九个文件，覆盖首页、左侧分类、详情、关系图、批量、月历及走查第 7 步的动效；触屏行滑动按批次 Q4 的方案 A。界面票以此为可见行为依据，实现与原型不一致时先改实现。（[批次 Q1](../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#q1)）实现票及状态分别见 [计划](plan.md) 与 [实时进度](progress.md)。
