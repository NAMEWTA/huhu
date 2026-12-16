# 工作台交互原型走查

**用户已确认（2026-12-16）**　[直接打开](prototype/index.html) · [操作说明](prototype/README.md) · [逐张批注](source/feedback-index.md) · [行为边界](spec.md) · [已确认取舍](decisions.md#open)

## 候选版本

2026-12-16，基于 Huhu v0.0.7，main `47cd17f9e0f7c8dd5b6519fcf945cfa38918b79e`。目录包含 22 个文件，含 README、主题、字体、图标与资源声明。资源包 SHA-256 为 **`248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`**（经 Lead 审美终审与交互微调后更新；Codex 初版为 `5c97de78cc65ba1598f32e75da538d96b2f596d2261ac5caf87b4f69d649a490`）。指纹只表示这组文件的内容。临时截图、当前文档和操作输入不参与计算。

在仓库根目录校验，不向原型目录写输出。

```powershell
node .agents/skills/dev-prototype/scripts/fingerprint.mjs .agents/skills-hub/dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/prototype --expect 248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c
```

评审栏是演示工具，收起后再判断真实工作高度。默认首页，Claude 浅色。推荐先从 [S03](prototype/index.html#S03) 改内容，自己点属性、模式和派发，接着进 Home CLI 回答并看结果；再走 [S11](prototype/index.html#S11) 的最后一个标签、[S13](prototype/index.html#S13) 的文件切换和 [S17](prototype/index.html#S17) 的误删取消。用 [S18](prototype/index.html#S18) 从不同模块新建，最后核对 [S14](prototype/index.html#S14) 与任务提醒的一致性。场景选择会重置样例，跨模块联动时请用工作台自身的导航。

## 19 项走查

入口和样例定位由 [index.html](prototype/index.html) 与 [review.js](prototype/js/review.js) 的 scene 负责。每行给出可以重复的操作。右栏尺寸和拖动见 review.js 的 measure、resizeTools；活动、通知与导航还用 [workbench.js](prototype/js/workbench.js)。场景对应的产品判据比演示范围更广。

| 链接 | 操作 | 行为代码与样式 | 条款 |
|---|---|---|---|
| [S00 提醒列表](prototype/index.html#S00) | 点一条提醒改到 19:30，暂停，再恢复或删除。 | [reminders、submitPlan](prototype/js/plans.js) · [layers](prototype/css/layers.css) | [R](spec.md#r) |
| [S01 提醒入口](prototype/index.html#S01) | 从属性进入，添加每日提醒，回自动化核对同一条。 | [reminders、syncPlan](prototype/js/plans.js) · [pages](prototype/css/pages.css) | [R](spec.md#r) |
| [S02 任务属性](prototype/index.html#S02) | 检查分类、标签、截止与接下来分组，修改任务名称。 | [tasksPage、blocked](prototype/js/tasks.js) · [pages](prototype/css/pages.css) | [T](spec.md#t) |
| [S03 自动保存与依赖](prototype/index.html#S03) | 编辑描述后移走焦点，给任务加前置，解除后看就绪变化。 | [saveTask、relation](prototype/js/tasks.js) · [pages](prototype/css/pages.css) | [E](spec.md#e) |
| [S04 活动记录](prototype/index.html#S04) | 发表一条评论，检查活动仅显示人物、动作和时间。 | [tasksPage、评论](prototype/js/tasks.js) · [pages](prototype/css/pages.css) | [E](spec.md#e) |
| [S05 执行方式](prototype/index.html#S05) | 在最上方切换个人待办与 Agent 执行，观察字段和保存态。 | [tasksPage、agent](prototype/js/tasks.js) · [pages](prototype/css/pages.css) | [E](spec.md#e) |
| [S06 Agent 目标](prototype/index.html#S06) | 核对双列，试选本机临时目录，再换回已注册 Space。 | [agentFields、directory](prototype/js/tasks.js) · [pages](prototype/css/pages.css) | [A](spec.md#a) |
| [S07 派遣资源](prototype/index.html#S07) | 从执行卡进入健康中心，刷新资源，再返回任务。 | [healthPage、refresh](prototype/js/plans.js) · [pages](prototype/css/pages.css) | [A](spec.md#a) |
| [S08 派发到 Home CLI](prototype/index.html#S08) | 立即派发，在对应 Space 回答问题，回任务读结果。 | [launchTask、settle](prototype/js/terminal.js) · [terminal](prototype/css/terminal.css) | [D](spec.md#d) |
| [S09 终端主区](prototype/index.html#S09) | 收放侧栏，在工具抽屉选文件，拖分隔条。 | [cliPage、rightPanel](prototype/js/terminal.js) · [terminal](prototype/css/terminal.css) | [H](spec.md#h) |
| [S10 Pi 会话](prototype/index.html#S10) | 从会话树打开 Pi，切换到变更，再回 Pi。 | [cliPage、session](prototype/js/terminal.js) · [terminal](prototype/css/terminal.css) | [C](spec.md#c) |
| [S11 无窗格关闭](prototype/index.html#S11) | 从仅剩 Pi 的状态点 ×，看空态，切模块再回来。 | [endSession](prototype/js/terminal.js) · [terminal](prototype/css/terminal.css) | [C](spec.md#c) |
| [S12 终止并关闭](prototype/index.html#S12) | 关闭选中的标签，检查相邻标签、会话数与焦点。 | [endSession、settle](prototype/js/terminal.js) · [terminal](prototype/css/terminal.css) | [C](spec.md#c) |
| [S13 远程连接](prototype/index.html#S13) | 切 Shell、并排和文件，进子目录，收起，再断开与重连。 | [sshPage、rightPanel](prototype/js/terminal.js) · [terminal](prototype/css/terminal.css) | [S](spec.md#s) |
| [S14 计划与触发记录](prototype/index.html#S14) | 编辑排期，暂停，打开触发记录，再回来源任务。 | [showPlan、historyRecord](prototype/js/plans.js) · [layers](prototype/css/layers.css) | [P](spec.md#p) |
| [S15 任务与速记](prototype/index.html#S15) | 检查首页与全局新建，去知识库用速记收集模板写想法。 | [home、newNote、notesPage](prototype/js/workbench.js) · [pages](prototype/css/pages.css) | [I](spec.md#i) |
| [S16 字阶与变更](prototype/index.html#S16) | 切变更和历史，比较四主题浅深与窄宽。 | [rightPanel](prototype/js/terminal.js) · [shell](prototype/css/shell.css) | [V](spec.md#v) |
| [S17 删除机器](prototype/index.html#S17) | 先取消再删除 ubuntu26，关管理窗看侧栏。 | [machineList、removeMachine](prototype/js/terminal.js) · [layers](prototype/css/layers.css) | [M](spec.md#m) |
| [S18 全局快捷新建](prototype/index.html#S18) | 观察下落动画，Esc 后换到任务页，再从同一位置创建笔记。 | [shell、quick](prototype/js/workbench.js) · [layers](prototype/css/layers.css) | [G](spec.md#g) |

## 本机观察

2026-12-16 在 Windows 的仓库根串行运行。脚本以 PowerShell here-string 送入 `node -`，使用本地 `@playwright/test` 的 `chromium.launch({headless:true})` 与 `pathToFileURL` 打开 index.html。实际浏览器 Chromium **158.0.8127.18**，语言 zh-CN。无开发服务器、桌面切换或业务测试文件改动。下表是本轮自检，不是用户验收。

| 检查 | 实际动作与观察 |
|---|---|
| 加载 | 对 js 下六个文件逐一 `node --check`，全部通过。监听 pageerror、console.error、request，最终四组独立运行各 0 错误、0 条 file/data 以外的请求。 |
| 任务与提醒 | 1366×850。添加每日提醒、暂停、改到 20:00、取消删除、确认删除，计数 1→2→1，Esc 回 remind。标题 Tab 保存，增删双向依赖、检查就绪与评论，保存失败重试与修订冲突选择保留草稿均更新。合成 compositionstart→失焦→compositionend 验证期间不更新列表，结束后才更新。 |
| 从任务到运行 | 选择本机临时目录，定位“本机 · 文档”，回答、查看结果、回任务仍可做。单独模拟 Codex、Claude Code、Pi、AGY 新建与停止，Pi 走 ×。无法受理和只读均禁派发。健康中心刷新次数加一。 |
| Home CLI | 分栏从 310 拖至 370，再按右键至 354，变更可预览、历史可打开、工具栏可收。关最后一个后重进仍空，异常重查再关保留一个相邻标签，无打开的确认弹窗。1366×850 下 .console 高度随评审栏展开/隐藏为 645/680px。 |
| 机器与 SSH | 初始焦点在取消，取消保留 ubuntu26，确认后树移除。注入失败保留记录。自检初次按主按钮样式查找删除确认未命中，改按 submit 语义后成功。SSH 进入 backups、上级、SFTP 独占、Shell、pwd、断开与重连通过。 |
| 自动化、笔记、全局 + | 改期到 20:55、暂停、查看尚未触发、返回、删除、打开已送达记录。创建速记改正文，首页出现新内容。七个模拟模块均可展开三个快捷动作，方向键移到新建笔记，Esc 回到 quick。 |
| 视口和主题 | 开启 reduced motion，在 1440×800、1024×800、768×800、390×844 分别打开 19 个场景。对可见主容器、任务详情、会话区、卡、浮层和对话框等做边界与 scrollWidth 检查，容差 2px，76 组均未检出横向溢出。1280×800 下 S16 四主题各切深浅，读取右栏背景确认切换。画布调 390 时边界 445–835，提醒面板 454–814。 |
| Lead 审美终审与微调 | 逐屏检查全部 19 个场景截图后完成 10 项视觉与交互精修：① 将 Agent「执行目标」纳入统一白底卡片并全量替换为克制自定义下拉箭头（统一任务详情视觉语言）；② 将健康中心「本机派遣资源」10 项网格改为对称 5×2（窄屏 2×5），消除底行空白灰洞；③ 修正已完成任务删除线误穿过副标题的问题；④ 区分 Home CLI 标签状态点（「运行中」绿点 vs「待命」静默灰点 vs「等待回答/待核实」警示点）；⑤ 优化「计划详情」抽屉为贴边原生滑出面板并配固定底部操作栏，修正触发记录页「返回计划」按钮拉伸；⑥ 机器管理弹窗收敛为单一「关闭」主操作；⑦ SSH 清空终端改用非破坏性图标；⑧ 任务顶部补充「⋯（复制/删除）」菜单；⑨ 优化 Popover/抽屉初始焦点容器与鼠标静息态观感（消除未按键盘时的突兀焦点框，同时复测 `ArrowDown`/`Esc` 键盘导航 100% 正常）；⑩ 复跑全量 76 组视口溢出、全流程交互、折叠评审栏 680px 终端高度与 0 报错/0 外网请求检查，最终指纹 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c` 校验通过。 |

临时 PNG 在 `temp/skills-hub/dev/2026-12-16-workbench-ux-overhaul/`，如 home.png、s0.png、s8.png、running.png、s9.png、s13.png、s14.png、s18.png、mini13.png、dark.png。只辅助此次走查，不属于交付基线。自检用 D 盘的浏览器、仓库、临时目录及缓存，串行且无其他重任务。C 盘余量不足，不在该卷启动验证。

## 已知边界及未运行

- 固定日期和内存样例，不持久化。进程、受理、问答、空间、文件变更、SSH、健康数字、权限和错误均为模拟。目录选择用示例代替宿主文件选择。重试/冲突说明界面意图，没有多端事务或真实取消。未连接外部 hc、实际机器或任何供应商。
- 这轮查看桌面和窄屏关键状态，未对所有输入排列、整套应用、真实系统输入法、辅助技术、无 Popover 的旧浏览器、DST、权限矩阵和后台恢复逐项实测。边界扫描不能证明每个文字和焦点均无截断。宿主真实窗控与 Electron 内置 Chromium 152.0.7977.167 仍需单独验证。
- 未运行 Huhu 单测、E2E、构建、打包或全仓检查。三系统四家受控派发、生产关闭竞态及 SSH 验收留在[实施计划](plan.md)。未在原型中重建全仓其余模块；字阶、时间与各披露替代逐项见[审计](audit.md)和[设计](design.md)。

<a id="confirmation"></a>
## 用户确认

- **确认状态**：**已确认（2026-12-16 14:40 UTC+08:00）**
- **确认版本**：原型目录 22 份文件，SHA-256 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`
- **确认范围**：全部 S00–S18 场景原型、[视觉与交互规范](design.md)、[行为规格](spec.md) 及 [Q1–Q6](decisions.md#open) 全部推荐方案。
- **用户原话**：`Q1-Q6 按你的推荐确认即可，原型我也确认。所有都完整确认之后，你帮我先将当前的 commit push到远端。然后 激活 D:/Document/code/huhu/.agents/skills/tools-herdr-core/SKILL.md D:/Document/code/huhu/.agents/skills-hub/dev/context/team/huhu-development-gpt.md 这个团队进行相关的派遣开发，完成D:/Document/code/huhu/.agents/skills-hub/dev/changes/2026-12-16-workbench-ux-overhaul change的开发，然后 commit push relase+0.0.1 。注意不要进行全量测试和e2e。`
- **验证边界约定**：本轮开发与发布不执行全量单测与全量 E2E；保留定向单测、静态检查（lint/typecheck/build）与独立 Diff 审查，未运行项在验收报告中单列。
