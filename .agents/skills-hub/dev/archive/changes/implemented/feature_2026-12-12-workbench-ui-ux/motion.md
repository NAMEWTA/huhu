# P7 · 四段录像与侧栏的交互对照

[双击进入工作台](prototype/index.html) · [版面和尺寸](design.md) · [全部场景](screens.md) · [评审决定](prototype-review.md)

2026-12-13。四份 MP4 已逐个上传至 OpenAI Video Understanding 并用原生 `video_view` 查看。先看全段，再提高关键区间采样密度，核对开合次序、重心和中间帧。时间按片头计，取近似值。下文分别列出画面中能看到的事实与为 Huhu 选择的节奏。原型运行时不加载视频。

**实施约束**　用户确认的原型中有的效果就要实现。核对时同时打开已确认版本和产品，从相同入口操作，检查起点、过程、终点、中断、返回及减少动效。仅终态长得相像不能销项。原片中的业务、品牌和示例数据不进入 Huhu。页面上的真实功能、快捷键、数据关系、权限、草稿与错误恢复全部保留。

## M01　分支说明正在发生的事

[原片 09:20:54](source/20261213-092054.mp4)　568 × 640，约 13.1 秒。先看 [运行诊断](prototype/index.html#health-report)，再打开 [Agent 树](prototype/index.html#homecli-agents)。

| 原片时间 | 可见变化 | Huhu 对应操作 |
| --- | --- | --- |
| 0–1 秒 | 浅灰圆角外框里出现白色内层。规划文字让位给细竖线，弧形分出三支，右边时间对齐 | 健康中心在同一块面板展示六个检查项。标题、按钮、上下文保持位置。每项左侧是弯线和状态图形，右侧是结果与定位动作 |
| 2–4 秒 | 分支下面补充搜索、阅读等说明。中间一支短暂报错再恢复，其余支继续 | 开始检查时展开辅助行。连接中断、未连接宿主、已锁定、仅演示和正常分别有明确文案。原型沿用 760ms 模拟检查，不编造进度、重试、耗时或成功 |
| 5.47–6.33 秒 | 首尾先出现绿色对勾。辅助行逐条收回，中间一支仍在工作，标题不消失 | 等待行按实高收展 240ms，结果文字相隔 25ms 出现。只有正常项画勾。HomeCLI 父子关系复用细弯线，点父节点的折叠键后下方行补位，等待输入仍需用户处理 |
| 8–12 秒 | 结果汇总，生成正文，底部停止切换为重新运行 | 诊断完成保留六项结果、导出和重新运行。取消后不得迟到写回。Agent 完成不自动关窗格、改会话或隐藏子任务 |

**逆向走查**　重新运行后立即取消，等一秒，确认没有导出结果。切到[等待输入](prototype/index.html#homecli-waiting)，收起再展开父项，原来等待的会话和输入仍在。检查折叠动作与打开预览各自命中。

## M02　光沿边界传递，图形说明结果

[原片 09:21:35](source/20261213-092135.mp4)　488 × 626，约 5.8 秒。打开[深色工作台](prototype/index.html#theme-claude-dark)，沿相邻两张卡中间移动，再试[卡片目录](prototype/index.html#home-catalog)。

- **0.17–0.55 秒**　深色方格内，空圈、验证、通知和收件图标陆续收成勾。同步环转动，连续天数用弧线补齐。Huhu 在完成任务时描勾 240ms、局部回弹 280ms，任务移出筛选时由「已完成任务」反馈接住，撤销恢复原数。一般提示用信息图形。习惯、开关、专注进度只响应各自状态。
- **0.55–2.5 秒**　亮点从中右移向左侧，白色中心、暖边和冷紫色余光穿过相邻格。**3.5–5.5 秒**　亮点移过上下边缘，卡片主体始终可读。原片无法确定输入设备。原型选用指针位置作为共同光源，邻边在同一坐标取光，最外圈半径 96px，只显现约 1.5px 的边线。
- **停止条件**　静止时不持续请求帧。离开、滚动、失焦、拖动和布局编辑中清掉亮边，退出用 140ms。键盘用独立焦点环，触摸、强制颜色、减少动效或缺少遮罩合成时保留边框和文字。强调色的变化不能充当操作结果。

**逆向走查**　完成一条任务并点「撤销」，观察概览数字及原列表。再改一个筛选词，只更新匹配结果，周围卡片和图标不重复入场。

## M03　从同一个圆心展开快捷动作

[原片 09:22:50](source/20261213-092250.mp4)　692 × 524，约 6.43 秒。[桌面展开](prototype/index.html#home-quick) · [触屏展开](prototype/index.html#phone-quick)

| 原片时间 | 可见变化 | P7 可重放的动作 |
| --- | --- | --- |
| 3.08–3.15 秒 | 白色加号转为关闭符号，圆底轻收 | 加号旋转 45°，内圆缩到 90%。按钮本身保持 40px，触摸 44px。圆底和加号沿用「新建」的主色与前景色 |
| 3.22–3.35 秒 | 小白滴从同一点先后飞出，最远一颗先发 | 色滴取当前主色。由远到近依次为快速捕获、新建任务、新建笔记、记一笔。每颗相隔 55ms，从圆心向上抛，越过目标 3px 后停下 |
| 3.42–3.62 秒 | 亮滴横向展开成深色胶囊，字稍后显现 | 单项 320ms。前 48% 上行，65% 开始显字，84% 时底片宽度约 102.5%，最后收齐右边。四项共 485ms。底片展开为带主题色的浮层。只拉伸底片，字和图标始终等比 |
| 4.44 秒 | 一项反白，其他项保持深色 | 鼠标经过或键盘聚焦时切到主色实底和对应前景，其他项保留浅染或深染底。焦点有轮廓。按下使用主色按压态并收紧图文，命中区不变 |
| 1.30–1.89 秒 | 近端先收，字先淡出，胶囊变回亮滴落回按钮 | 再点、外点或 Esc 都能关闭。按当前进度反向，完整收回约 359ms。开始收回就禁止命中，连按可从中途折返 |

[原型动作](prototype/js/core/commands.js)为 `capture`、`taskNew`、`noteNew`、`entryNew`。停用对应模块就移除该项，全部不可用时隐藏按钮。原工作台「新建」仍进入知识库。原片中的上传、分享和扫描没有新增为产品能力。工作台编辑与专注模式让出该位置。窄屏把加号放回底部工具行，短屏菜单可滚动。

产品中，[任务](../../../../../../../plugins/tasks/src/ui/index.tsx)和[账本](../../../../../../../plugins/ledger/src/ui/index.tsx)已有 `tasks.new` 和 `ledger.record`。快速捕获沿用[外壳挂载的 QuickCapture](../../../../../../../packages/workbench-app/src/workbench.tsx)，新建笔记沿用[NotesModule 的 NewNoteDialog](../../../../../../../plugins/notes/src/ui/NotesModule.tsx)。这两项在原入口接通共用的打开动作，不能假设四个原型名已注册成产品命令。[标题栏新建](../../../../../../../packages/workbench/src/home/HomeModule.tsx)继续仅导航至 Notes。

**逆向走查**　连续两次开合，按方向键、Home、End，再按 Enter。取消表单应回到加号。Esc 只收当前层。用 Tab 离开时没有可再次落入的透明菜单。切到减少动效后复做，四项仍能直接调用。

## M04　将选择、对象与数值连在一起

[原片 09:23:18](source/20261213-092318.mp4)　704 × 514，约 12.29 秒。[目录历史](prototype/index.html#homecli-history) · [账本](prototype/index.html#ledger) · [多账号](prototype/index.html#safe-multi) · [手机账号列表](prototype/index.html#phone-safe-accounts)

| 原片时间 | 可见变化 | P7 的布局和连续性 |
| --- | --- | --- |
| 1.04、2.08 秒 | 顶部选择器改变位置，省略号旁出现菜单，危险项单列红色 | 普通菜单从触发点附近以 0.93 倍展开，180ms 落位，边缘自动避让。危险操作保留原有确认与取消 |
| 3.13–4.56、8.11 秒 | 金额主数字明显大于币种和小数，选人后金额重算 | 账本摘要突出有效数值，降低币种和小数的字重，保留两位精度、正负号和单位。只让值变化的数字移动 6px，直接写入新值，不滚过虚假金额 |
| 4.75–5.15、6.95–7.28 秒 | 分段白底从 Amounts 滑到 Shares，不同宽度的文字位置稳定 | HomeCLI 范围与通用分段共用一个选中底片，240ms 平移并适配宽度。下划线式页签只移动底线。历史详情向内 12px，返回时标题反向 8px。选择、结果与焦点同步更新 |
| 7.45–7.95、9.38 秒 | 头像从候选行移动到已选区域，数量 3 变 4，随后国家选择有明确标记 | 在同一条目选另一个账号，29px 首字头像向 36px 详情头像移动 380ms。先遮蔽原密码，详情立即对应新账号。移动层只带首字，不复制表单、密码、邮箱或旧画面。连续换项只保留最近目标 |

**逆向走查**　显示演示密码后快速换两个账号，检查密文、备注和复制对象，返回原列表。取消删除最后一组账号。切换历史范围再回工作目录，核对机器、路径、筛选和会话归属。保留原有记账与账号关系，原片的分摊和付款逻辑未引入。

## M05　全高侧栏随主题切换

[用户附件原图](source/sidebar.png)　37 × 660。深色底贯穿上下，顶部为标志。第一块选中底约从 (5, 40) 起，宽高约 28，相邻中心距约 30。上组图标紧凑，下方大段留白，最底两项独立，橙点只占图标右上角。

[后续反馈](source/sidebar-theme-feedback.png)要求颜色跟随外观。参考图只约束分组、尺度和位置。[打开工作台](prototype/index.html#home)并切到知识库，再切到[设置](prototype/index.html#settings)。P7 采用 Huhu 标志和原有功能顺序。演示资料的桌面上组九项、下组六项，系统组靠底。高度不足两组分别可滚，当前项自动可见。邮件确有未读才显示橙点，悬停或键盘聚焦能读到名称和数量。当前项用主题色图标、圆角底片和左侧短线区分。相邻项的底片与短线一起沿纵向移动，跨组或相距超过四个行框时就地出现，避免扫过空白。图标保持原位。

默认宽 37，图标按钮 28，图形 15，半径 8，组内间距 2。触摸布局放大到 53 / 44 / 18。宽度 ≤820 时使用同底色的导航抽屉。当前行显示主色图标、正文色名称和末端圆点。完整分层与可用宽度见[设计细则](design.md)。以[手机工作台](prototype/index.html#phone-390)回查同一功能的可达性。

## 原型定位

| 动作 | 结构和事件 | 样式和时序 |
| --- | --- | --- |
| M01 | [健康中心](prototype/js/plugins/health.js) `checkTree`、`actions.healthRun`、`actions.stopHealth`，以及 [Agent 分支](prototype/js/plugins/homecli/agents.js) `hcAgentFold` | [诊断](prototype/css/workspaces.css) `.check-tree`、`.check-wait` 和 [Agent](prototype/css/homecli.css) `.hc-child`。`afterMotion` 在阶段变化或手动折叠时处理实高与行位置 |
| M02 | [卡片](prototype/js/workbench/cards.js) `renderCard`、`changes.habit` 和 [任务](prototype/js/plugins/tasks.js) `toggleTask` | [工作台](prototype/css/home.css) `.widget`、`.metric-value`、`.focus-progress`。`[data-lit]` 标记相邻边，`.mark-change` 只标记本次目标 |
| M03 | [工作台](prototype/js/workbench/cards.js) `quickDock`、`actions.quickMenu` 和 [菜单](prototype/js/core/layers.js) `closeMenu` | `.quick-dock`、`.drop-shape`、`.drop-label` 与 `animateQuick` 分离热区、底片和图文。`#home-quick` 和 `#phone-quick` 可直接访达 |
| M04 | [共用分段](prototype/js/core/controls.js) `segment`、[账本](prototype/js/plugins/ledger.js) `pages.ledger`、[账号](prototype/js/plugins/safe.js) `actions.svAccount` | `selectionPositions` 读取 `.selection-mark`，`afterMotion` 对照 `[data-count]`。[账号布局](prototype/css/safe.css) `.sv-person` 提供 `flyIdentity` 的起终位置。临时层在[入口](prototype/index.html) `#motion-overlay` |
| M05 | [外壳](prototype/js/core/shell.js) `moduleRail`、`header`、`setLook`，提示由 `showTip`、`hideTip` 处理 | [外壳样式](prototype/css/shell.css) `.rail`、`.rail-group`、`.rail-system`、`.rail-dot` 和 `#tooltip`。[抽屉样式](prototype/css/layers.css)查 `.drawer-links`。预览及四主题明暗组合见[设计](design.md#全高功能栏和局部强调) |

## 实施与复核

动作时长与缓动曲线在 [tokens.css](prototype/css/tokens.css) 定义。[motion.css](prototype/css/motion.css)处理状态图形、光和按压，[motion.js](prototype/js/core/motion.js)处理实测起终点、可逆时间线和中断，[layers.js](prototype/js/core/layers.js)处理关闭、焦点与避让。局部变化按对象标识判断，持续输入和重绘不能重播页面。产品实施优先复用现有控制器，不将原型的整页重绘方式带入产品。

1. 以[确认记录](prototype-review.md)中的版本、页面与具体决定为准，实施票逐条列明 M01–M05 在该处的适用动作。保留触发入口、命令、结果、失败和撤销语义。用户确认的每一项都要有落点。
2. 对每个落点复做正常操作、快速反向、切换对象、取消、键盘、触摸和系统减少动效。系统或应用任一要求减少动效就直接切换，不播放空间位移、描边、旋转或扫光，必要变色最多 80ms。焦点、结果、读屏提示和计时独立于动画。
3. 同一版本记录场景、视口、前置状态、触发动作、预期与实况、证据和差异。产品技术限制需写明具体未落实项，保持未完成状态，不能用静态截图代替动态核对。

### 素材指纹

按原文件字节计算 SHA-256。视频和图片放在 `source/`，原型单独存档。

| 资料 | SHA-256 |
| --- | --- |
| 092054 | `93dd930db2a70e8d1bc6665de84e607a204211a7adcba858ee6dbb954c7461be` |
| 092135 | `e16d780d31daa711c7ae28f9058c052a607a9c03f67ec1c799f6bc8b06d6b6e1` |
| 092250 | `ec8f5a0f234c9e0c65e9294a91aaa916e8047a7cb1fd3f4606c20756ba0f0414` |
| 092318 | `6317f2b934a2ec7e41b58a81eba9acccf5d0a891a4f609c6561abc1e1cda57bd` |
| sidebar.png | `15ff4ccdc556eb362a3d353dfafb8b663c700034be90b0e184f1e68fb6ca9f0d` |
| sidebar-theme-feedback.png | `51262eb8112f0a949d767836cdb79624cffc0ea829052e033133679079379b41` |
