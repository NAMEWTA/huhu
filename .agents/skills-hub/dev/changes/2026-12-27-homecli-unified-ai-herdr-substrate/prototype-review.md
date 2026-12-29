# C1 · HomeCLI 原型走查

[打开原型](prototype/index.html) · [行为规格](spec.md) · [实施计划](plan.md) · [全部场景](../2026-12-27-huhu-next-architecture-program/prototype-review.md)

## P5 一次关闭视图

2026-12-29 · [打开 P5](prototype/index.html) · [复刻源码与设计尺寸](core-workbench.md) · [统一调用路径](design.md#统一调用路径) · [工作区](prototype/core/desk.js) · [终端](prototype/core/terminal.js) · [动作](prototype/core/controls.js) · [样式](prototype/core/desk.css)

当前候选已完成离线自检，待用户评审。保留上一轮直开 CLI 的选择路径。本轮重点是关闭手势、回焦和 HUHU 视觉一致性。单独打开 `prototype/index.html`，无需服务或登录。换一台机器时解压整个目录，保留其相对路径。

### 批注与前后对照

用户在原图 `review-p5/annotation-01.png` 上标出「关闭标签」弹窗，涉及同一标签里的「外部终端」`t42` 和「终端 10」`t10`。要求直接关闭。沿[第 5 组步骤](core-workbench.md#操作走查)复现，工作区数据保持一致。下列文件均为原型演示画面，非用户现场。

| 检查项 | P5 行为 | 本机证据 |
| --- | --- | --- |
| 标签 × | 两个窗格一起消失，无遮罩、确认或第二次选择。回到本检出刚使用的「时区样本」`t4`。侧栏可再次打开原地址 | `mixed-before.png`、`mixed-after.png`。核对活动终端、焦点、创建次数和无终止记录 |
| 单窗格、后台与最后一个标签 | 关闭窗格只收对应分栏。关后台标签不切走。标签获焦后 Delete 回到最近使用的标签。最后一个关闭后聚焦启动入口 | `reviewP5.cjs` 覆盖中键、Delete、断线与待核对。`touchP5.cjs` 通过触控菜单分别关窗格和标签 |
| 保留能力和权限 | 释放本视图输入权，草稿、外部进程与存活子项仍在。重开默认只读。只有“结束进程…”执行单独确认。影响未明时禁用结束，历史再关不重发 | 检查输入权、同代草稿、原意图、归档只读和示例日志。CLI 内的权限选择仍在字符网格中完成 |
| 字体、主题和布局 | 默认侧栏 232 px、标签带 36 px、窗格头 32 px、列表行 34 px、终端内边距 8 px。Noto Sans SC 与 JetBrains Mono 加载成功，终端字号 13 px | `desk.png`、`dark.png`、`mobileNav.png`、`size-320.png`。核对计算值、终端主题、长标题、滚动、四分栏和减弱动效 |

### P5 版本与实测

- 基于 `integrate/workbench-completion-20261226` 的 `9d63106c4` 和本次 Change 工作区差异。`prototype/` 共 15 个文件，资源指纹 SHA-256 为 `9608e765c20fc49bc201cc5beb32871b5cf5ec95e26f8366ea39fd7ec437e274`。`view.js` 供旧总览场景读取，独立 P5 只加载 `core/` 下的本地资源。
- 本机留存根目录为 `temp/skills-hub/dev/2026-12-27-homecli-unified-ai-herdr-substrate/`。`prototype-candidate-05/prototype/` 已用 `dev-prototype/scripts/fingerprint.mjs --expect` 比对，`prototype-candidate-05.zip` 已逐文件回读比对。截图、原始批注和走查脚本位于 `review-p5/`。
- Windows 无头 Chromium，仓库根目录将 `TEMP`、`TMP` 和 `TMPDIR` 指向上述 D 盘 `review-p5`。依次运行 `node "$env:TEMP/reviewP5.cjs"` 和 `node "$env:TEMP/touchP5.cjs"`。主走查通过 71 项，最终失败 0 项。附加触控、标签拖排、输入中断、恢复分栏与四套主题明暗切换通过。主视口 1440 × 900，另查 1280、1130、1024、768、390、320 px 和 375 px 触控。首次断言错把刚提交的 `t4` 预期为已完成。根据提交后的实际状态改为验证关闭后仍在工作中，重新走通。
- `hc 0.1.23` 仅核对本机帮助与 OpenRPC 方法。没有运行真实会话、接入 PTY 或改动产品。`hc connect` 的真实握手、输入、流控、回收仍须在实施阶段验证。未跑产品测试、构建、安装包或原生宿主视觉对照。Skill 编排和自绘会话仍暂缓。

## P4 工作区直开终端

历史候选。下列行为、页面与实测对应本机冻结副本 `prototype-candidate-04/prototype/`。本轮关闭方式、字体和布局改用上方 P5。

### 批注 1

截图原件在 `review-p4/annotation-01.png`。用户标注左栏「核对回归范围」下的「时区样本」，要求点击便在操作区域打开，并补充所有会话先显示 CLI。按此反馈复核 P3 与 P4 的同一初始样本。

| 核对项 | P4 行为和定位 | 验收观察 |
| --- | --- | --- |
| 整行直达 | `agentLine` → `openTerminal` → `reveal` 或 `addTab` | 点击未读的「时区样本」后直接在订单服务的工作区新增一个 Pi 标签，显示 `t4` 并聚焦。没有预览弹窗和二次保留。再次从树或优先级选择仍只有这一张标签 |
| 只看 CLI | `pane` → `mountTerminals` → `transcript`，样式见 `.terminalSlot` 和 `.termBar` | 两个初始窗格都是 xterm.js 网格。原始输出、命令和选项保留在终端。无眼睛入口、对话模式、审批卡、独立消息框或发送按钮 |
| 保留控制边界 | `terminalBar`、`canTake`、`typeIn` | 旁观无写入，接管后在当前终端键入。手动选项通过方向键或数字选择，再按 Enter。别处已答后原确认失效。设备归还后回到只读 |
| 保留布局和恢复 | `workspace`、`renderTree`、`closing` | 复用原窗格、分栏、文件、变更、历史、失联重连和回执核对。只移出后点原行仍直开，已退出历史仅显示只读终端。窄屏选行后露出目标，宽屏恢复原布局 |

### P4 版本与实测

基于 `integrate/workbench-completion-20261226` 的 `bf578cf45` 与当前 Change 工作区差异。完整 `prototype/` 目录 13 个文件，SHA-256 为 `6896d3d298aeed6ac2c7304b5d0798099bc4cd5a7e6a9a035acda904241ada01`。独立入口只加载 `core/` 下的本地资源。总览依赖的 `view.js` 仍计入目录指纹，不在 P4 页面执行。

留存根目录为 `temp/skills-hub/dev/2026-12-27-homecli-unified-ai-herdr-substrate/`。`prototype-candidate-04/prototype/` 使用 `dev-prototype/scripts/fingerprint.mjs --expect` 复核通过，`prototype-candidate-04.zip` 逐文件核对通过。解压后打开 `prototype/index.html`。截图和脚本在 `review-p4/`，均使用样例数据。

- Windows 无头 Chromium，浏览器缓存和临时文件放在 D 盘。仓库根目录下将 `TEMP` 指向本次 `review-p4`，依次运行 `node "$env:TEMP/reviewP4.cjs"` 和 `node "$env:TEMP/touchP4.cjs"`。主流程 55 项通过，0 项失败。另通过触控模拟、标签拖排、键盘调宽、Ctrl+C、宽窄往返及四主题明暗切换。两次脚本无页面异常。
- 同屏对照用 `desk.png`、`pi.png`、`control.png` 和 `permission.png`。另看 `size-1280.png`、`size-1024.png`、`size-768.png`、`size-390.png`、`size-320.png` 及 375 × 812 触控的 `touch-tree.png`、`touch-pi.png`。
- 首轮发现终端下方黑边和标题滚出首屏，修正终端底色、行距和样本行数。检查移除审批卡后的事件处理时发现手机归还动作遗漏，补回并验证占用时不能接管，归还后恢复入口、保留草稿且未自动取得输入权。
- 这是本地原型。终端渲染和键盘输入由 xterm.js 处理，输出、控制权和回执来自样例。未启动真实 CLI、未连接 PTY 或改动产品，未运行产品测试、构建和实机验收。对话式渲染和 Skill 编排均未进入 P4。

## P3 历史走查

下列函数和结果仅对应本机 `prototype-candidate-03/prototype/` 冻结副本，保留供批注追溯。P3 中的预览、网页会话和审批交互已被上方 P4 取代。

### P3 资源与实测

本次以 `integrate/workbench-completion-20261226` 上 `f1bb10b0f` 的工作区差异走查。当时的 `prototype/index.html` 与 `prototype/core/` 自包含。按 `dev-prototype/scripts/fingerprint.mjs` 核对整个 `prototype/`，7 个文件的目录 SHA-256 为 `703dd05a91fd38017dfdd1105c4e8f836d99687e5fd47450dc6fca597070ef10`。包含供总览使用的 `view.js`，独立 P3 入口不加载它。

本机留存位置为 `temp/skills-hub/dev/2026-12-27-homecli-unified-ai-herdr-substrate/`。`prototype-candidate-03/prototype/` 使用 `--expect` 与源目录比对通过，`prototype-candidate-03.zip` 解压后打开 `prototype/index.html`。已检查压缩包及逐文件内容。`review-p3/` 下保留无头脚本和截图，材料均为测试样本。指纹和截图用于定位，尚未取得用户确认。

| Windows 无头 Chromium 操作 | 此次结果 |
| --- | --- |
| 在仓库根目录将 `TEMP` 指向上述 `review-p3`，运行 `node "$env:TEMP/reviewP3.cjs"` | 53 项通过，0 项失败。含现有终端聚焦和预览、菜单选择与禁用、取消空分栏、移入复用、四窗格定位、改名、拖动比例、放大还原、仅移出、结束和历史、过期问题、一次答复、断线与原回执、机器同号、检出、休眠唤醒、减弱动效。桌面用 1440 × 900，并检查 1280、1024、768、390、320 px 宽 |
| 接着运行 `node "$env:TEMP/touchP3.cjs"` | 375 × 812 触控模拟通过，覆盖点击和返回、复用、接管发送和中断、变更、原文、取消及拒绝答复。桌面补测通过，含拖排、键盘调节两侧宽度、宽窄往返保留草稿和选择、四主题明暗切换。两次脚本无页面异常 |
| 对照截图 | `desk.png` 默认双栏、`launch.png` 启动菜单、`peek.png` 仅旁观、`control.png` 接管、`confirm.png` 单次答复、`changes.png` 深色变更面板、`size-390.png` 窄屏和 `touch.png` 触控终端 |

以上均为离线 HTML 样本。未运行产品单测、E2E 或构建。没有遗留待跑的原型脚本。

### 页面位置与验收动作

以下按原页面打开顺序列出，定位函数在 P3 归档内。

| 画面 | HTML 生成和样式 | 操作与结果 |
| --- | --- | --- |
| 左栏与顶部 | `sidebar`、`spaceRows`、`agentLine`、`.seg`、`.checkout` | `reveal` 同址回到原窗格，`peek` 临时旁观，`addTab` 复用已有终端。优先级下仅保留一个活动行 |
| 标签和空位 | `tabs`、`welcome`、`attachList`、`.tabStrip`、`.landing` | `newMenu` 与 `custom` 展示目标。`start` 新开，`insert` 移入或旁观，取消不创建 |
| 对照和缩放 | `renderTree`、`workspace`、`.partition`、`.paneNav` | `transplant` 只改布局树，`resize` 改本地比例。窄屏用标签菜单与窗格条，放宽恢复布局 |
| 会话与原文 | `cleanView`、`original`、`compose`、`.askPanel`、`.composer` | `answerDialog` 核对本次问题，`send` 仅向已接管的当前目标提交，`verify` 按原意图读回 |
| 工具与退出 | `toolView`、`.toolPanel`、`.historyRow`、`#sheet` | `closing` 分离移出和结束。`commandLog` 可核对操作是否对应创建或输入 |

### 迭代记录

- 首次渲染的图标完整性检查失败，发现调用记录缺少 Activity 路径。补上图形，并修正浅色 Pi 对比度、工作状态颜色和树行缩进。
- 早期脚本在预览后保留、移出、新建的顺序中错误复用了旧标签号。按真实标签顺序复测。另一次自动化在更多菜单已打开时选到了遮罩后的同名放大按钮，后续将选择器限定到弹层。
- 390 px 截图中第二个标签只露出一部分。当前窄屏只显示当前标签，所有标签从排列菜单和方向键切换。重复分栏预留最小可读空间，放不下时在局部滚动，定位时滚回目标。

### 尚需实机验证

页面没有启动真实程序、上传文件或写用户配置。示例原文、状态、提供方选项和回执是固定数据。不能用这些截图证明真实 PTY 渲染、协议兼容、进程恢复、输入租约、可靠投递、多机授权、跨设备同步或持久化。未在 HUHU 桌面宿主、产品 Web 入口、手机真机或安装包验收，未做像素一致性或性能结论。此前协作入口仍按 P2 原记录，P3 未演示 Skill 编排。

## P2 协作走查记录

本节保留 2026-12-29 较早的走查证据。通过[总览](../2026-12-27-huhu-next-architecture-program/prototype/index.html)切到 HomeCLI 查阅，仍使用 [view.js](prototype/view.js)。以下指纹与步骤只对应当时的五目录快照。

P2 快照中 C1 的 `prototype/` SHA-256 为 `9877d87053f2c138c029d8ff64d3d2270faf7dddc69616d05be5e1d5c1c57ca8`。P2 总览同时加载总览与 C1–C4 的脚本。五个目录共同确定版本，见[资源、动效与走查证据](../2026-12-27-huhu-next-architecture-program/prototype-review.md#p2-候选)。切换顶部标签保留示例状态，刷新重置。

### 先看协作，再试普通会话

| 走查入口 | [页面源码](prototype/view.js) | 应看到的结果 |
| --- | --- | --- |
| 工作台 → 规则实现 | `sidebar`、`showNode`、`inspector` | 工作区、检出、机器、角色与状态分别显示。问题、左树和图中节点进入同一只读现场。窄屏关闭检视返回图，未读完成不改变验收。 |
| Agent 看板 → 任务依赖 → 共享目录 | `graph`、`board`、`files` | 本机父指针只画 t1 → t2。独立的 build/t7 在构建机分区，依赖视图保留首次报告。清单三列，不写入 Lead。时间线单独列退回和审查。 |
| 规则实现 → 到原问题回复 | `sideControls`、[任务](../2026-12-27-tasks-omni-inbox-issue-console-refactor/prototype/view.js) 的 `answer`、`advance` | 受控节点回到 #27。模拟交回后有报告且清单仍为 active，退回换号，Lead 验收后等待人确认。 |
| 协作模式 → 另存 → 用此模式新建会话 | `modesView`、`launch`、`dispatchList` | 预览角色约束、范围、预算和目录。取消无副作用。修改模板不改变已启动版本。进入新会话的「查看本轮派发」，模拟收到两次派生，核对左树和清单。 |
| 运维手册 → 发布记录 → 接管输入 | `session`、`lab`、`homeAction` | 试草稿、手机借用 42 列、归还 90 列、已提交与未提交的核对。模拟权限选择，取消后由别处答复。中断仍可输入，结束进程先确认。 |
| 订单服务 → 场景模拟、未归类、工作区管理 | `lab`、`impactDialog`、`claim`、`create`、`resolve` | 图失败保留列表，断线或同址换代先核对。父进程影响未知时不可批量终止。认领只归类，第二个仓库冲突只续未完成步骤。 |

[完整目标 W1–W7](walkthrough.md)仍含真实宿主特有行为。样本只保存在当前文档，工作区挂载和终端尺寸是状态模拟。模拟派生显示已知的一级分工与清单，未演示任意深度的实时布局、真实文件监听、启动参数探测、窗口分栏、重启持久化、切库与跨机授权。

### 本次检查

Windows 本地文件，覆盖派生与依赖切换、清单选读、草稿、权限、42/90 列、接管、离线、换代、列表降级、结束影响、路由、多仓续建、自定义模式版本与两次模拟派生。图见总编排本机证据中的 `review-01.png`、`dependency.png`、`manifest.png`、`launch.png`、`branches.png`，深色窄屏见 `narrow-h.png`、`narrow-tree.png` 和 `narrow-inspect.png`。与实际宿主的差异按上文另验。

## 历史候选 P1

下列链接现指向工作区文件。原内容以总编排 P1 快照为准。

2026-12-27 候选 P1，待用户确认。资源目录 `prototype/` 的 SHA-256 为 `bf37c9462091e5d1855a43b16c18813a3a183c32539d4c1874ed47bbfa53673d`。[页面行为](prototype/view.js)与总览共用[样式](../2026-12-27-huhu-next-architecture-program/prototype/ui.css)和[外壳](../2026-12-27-huhu-next-architecture-program/prototype/shell.js)。共同版本 SHA-256 为 `781c438d824d50f73a33a3b5e9287aeb0b60d7586f97cea19fa55ce7a0d71742`。两处都要匹配，恢复方式见[合并记录](../2026-12-27-huhu-next-architecture-program/prototype-review.md)。

| 走查位置 | 本地源码 | 关注行为 |
| --- | --- | --- |
| 机器与会话 | `homeView`、`.terminal`、`#draft` | 两台机器独立草稿，投递结果待核对时保留文本，确认未提交后才允许再次发送。休眠、离线及移动端借用宽度可切换。 |
| 默认 AI CLI | `#p0` 至 `#p2`、`homeAction` | 修改路由后保存并在页内回看。真实引擎可用性和结构化输出按规格验证。 |
| 工作区 | `create`、`resolve` | 让第二个仓库重名，核对已创建进度，解除冲突后仅继续剩余仓库。 |

### 更新 P2 前识别的缺口

[文字线框与走查 W1–W7](walkthrough.md)记录多工作区、模式、关系图、检视和控制。P1 未表达共享目录、版本冻结、三列 TSV、退回换号、缺失状态、子进程权限及跨端同题答复。P1 的“模拟未提交”只代表已核实未交，不能覆盖未知结果。新增场景在 P2 中的覆盖程度见上文，旧指纹与下方历史走查均只对应 P1。

### P1 已走查范围

Windows 无头 Chromium，以本地文件和模拟数据运行。待核对投递、保留草稿和一次提交，42 / 90 列切换，路由保存，第二个仓库冲突后续建。另在 390 × 844 深色视口逐页检查主要容器横向溢出。 仅验证所列模拟操作。真实宿主、数据、权限和存储以规格及后续定向验证为准。

### P1 确认记录

P1 没有用户确认。后续记录实际反馈的日期、来源、场景及对应指纹。体验变化只重核受影响范围，未表达的行为仍以规格为准。
