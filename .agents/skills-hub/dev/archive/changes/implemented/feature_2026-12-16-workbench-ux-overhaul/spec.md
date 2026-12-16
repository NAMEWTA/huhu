# 行为规格与验收

用户需要从任意模块迅速记录工作，在任务里安排和交付它，并把主要屏幕留给正在操作的会话。本文描述待实现的目标，基线、原始批注和当前代码断点见[简报](brief.md)和[审计](audit.md)。所有交互以[同一已确认版本及范围](prototype-review.md#confirmation)定位（2026-12-16 用户已确认原型 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c` 及 [Q1–Q6](decisions.md#open) 全部推荐方案）。模拟成功不能替代下述真实验证。

## 场景与源代码定位

| 反馈 | 预期操作 | Huhu 现状锚点（缩写见审计） | 验收条款 |
|---|---|---|---|
| [S00 提醒列表](prototype/index.html#S00) | 点一条提醒改到 19:30，暂停，再恢复或删除。 | Tasks · TaskReminderPlans.tsx:35,71–131、workbench · AutomationPlanFields.tsx:458（SourcePlanFields），UI · ScheduleSummary.tsx:65 | [R](#r) |
| [S01 提醒入口](prototype/index.html#S01) | 从属性进入，添加每日提醒，回自动化核对同一条。 | Tasks · TaskDetail.tsx:205–206,277,343、engine/automation-plans.ts:59,86 | [R](#r) |
| [S02 任务属性](prototype/index.html#S02) | 检查分类、标签、截止与接下来分组，修改任务名称。 | Tasks · TaskEditor.tsx:418,593–645、TaskDetail.tsx:253、shared/task-board.ts:8–30,151 | [T](#t) |
| [S03 自动保存与依赖](prototype/index.html#S03) | 编辑描述后移走焦点，给任务加前置，解除后看就绪变化。 | Tasks · TaskDetail.tsx、TaskEditor.tsx、TasksModule.tsx、TaskGraphView.tsx:392 | [E](#e) |
| [S04 活动记录](prototype/index.html#S04) | 发表一条评论，检查活动仅显示人物、动作和时间。 | Tasks · TaskDetail.tsx:350–385、TaskDispatchPanel.tsx | [E](#e) |
| [S05 执行方式](prototype/index.html#S05) | 在最上方切换个人待办与 Agent 执行，观察字段和保存态。 | Tasks · TaskEditor.tsx:126,650–698、TaskDetail.tsx | [E](#e) |
| [S06 Agent 目标](prototype/index.html#S06) | 核对双列，试选本机临时目录，再换回已注册 Space。 | Tasks · TaskEditor.tsx:188,228–239,265–282,698–789 | [A](#a) |
| [S07 派遣资源](prototype/index.html#S07) | 从执行卡进入健康中心，刷新资源，再返回任务。 | Tasks · TaskDispatchPanel.tsx:342–408、TaskFollowUp.tsx，workbench · health/HealthModule.tsx | [A](#a) |
| [S08 派发到 Home CLI](prototype/index.html#S08) | 立即派发，在对应 Space 回答问题，回任务读结果。 | Tasks · TaskDispatchPanel.tsx:45,488、engine/agent-dispatch-executor.ts:119–154、engine/dispatch.ts:1457,1597，Home CLI · engine/dispatch.ts:82–101,290–433 | [D](#d) |
| [S09 终端主区](prototype/index.html#S09) | 收放侧栏，在工具抽屉选文件，拖分隔条。 | Home CLI · HomecliModule.tsx:2314–2357,2515–2566、WorkspaceCanvas.tsx:427 | [H](#h) |
| [S10 Pi 会话](prototype/index.html#S10) | 从会话树打开 Pi，切换到变更，再回 Pi。 | Home CLI · HomecliModule.tsx:1426–1456,2603–2652，homecli.css:148–168 | [C](#c) |
| [S11 无窗格关闭](prototype/index.html#S11) | 从仅剩 Pi 的状态点 ×，看空态，切模块再回来。 | Home CLI · HomecliModule.tsx:367–387,602–641,825–835,2611–2615,2748–2758 | [C](#c) |
| [S12 终止并关闭](prototype/index.html#S12) | 关闭选中的标签，检查相邻标签、会话数与焦点。 | Home CLI · WorkspaceCloseDialog.tsx、HomecliModule.tsx:2533,2711–2712,2937–2961、engine/workspace-layout.ts:319,379–413 | [C](#c) |
| [S13 远程连接](prototype/index.html#S13) | 切 Shell、并排和文件，进子目录，收起，再断开与重连。 | SSH · ConnectionWorkspace.tsx:211–216,362–371,465 起、workbench.css:480–523,666,766 | [S](#s) |
| [S14 计划与触发记录](prototype/index.html#S14) | 编辑排期，暂停，打开触发记录，再回来源任务。 | Automations · PlanDirectory.tsx:369,650–692、OccurrenceDetail.tsx:71–92，workbench · AutomationPlanFields.tsx:434–440，UI · overlays.css:142 | [P](#p) |
| [S15 任务与速记](prototype/index.html#S15) | 检查首页与全局新建，去知识库用速记收集模板写想法。 | plugins/inbox/huhu-plugin.json:13–18、apps/engine/src/boot.ts:169,407,543–564、workbench-app · workbench.tsx:125,243,444、Notes · shared/templates.ts | [I](#i) |
| [S16 字阶与变更](prototype/index.html#S16) | 切变更和历史，比较四主题浅深与窄宽。 | UI · tokens.css:11–18，Home CLI · HomecliModule.tsx、workbench-tools.css | [V](#v) |
| [S17 删除机器](prototype/index.html#S17) | 先取消再删除 ubuntu26，关管理窗看侧栏。 | Home CLI · HcMachinesDialog.tsx:57,244,299–378,602–628、engine/hc-machines.ts:248–261 | [M](#m) |
| [S18 全局快捷新建](prototype/index.html#S18) | 观察下落动画，Esc 后换到任务页，再从同一位置创建笔记。 | workbench · home/HomeQuickActions.tsx:109、shell/AppShell.tsx、shell/QuickCapture.tsx:7–10，UI · FloatingActionMenu.tsx:125–168 | [G](#g) |

<a id="v"></a>
## V　全局密度、披露与时间

[字阶、变更与抽屉](prototype/index.html#S16) · css/shell.css、pages.css、layers.css，js/review.js 的 measure 及 js/plans.js 的 dateEntry。复刻依据为 Orca [样式与字阶](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/assets/main.css#L43-L52)、[真实终端标签](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/tab-bar/terminal-tabs/SortableTab.tsx#L208)、[文件](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/file-explorer/panel/FileExplorerRow.tsx#L150-L261)、[变更](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/source-control/listing/uncommitted-entry-row.tsx#L180-L215)、[历史记录](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/ai-vault/session-list/AiVaultSessionRow.tsx#L197-L252)。尺寸按[设计规范](design.md)。

- V1　桌面默认字号下检查各模块标题、面板、分组、列表、辅助文字分别为 15、13、12、12、11px。编辑器正文、终端和用户文件内容独立。覆盖主页、任务、知识库及档案、邮件、账本、自动化、Home CLI、SSH、保险箱、版本、网关、插件中心、健康与设置。四主题浅深、字体 12/14/18、紧凑/普通/触摸、长中英文和 200% 缩放下，主要动作始终可到达；正文不裁字，只有明确单行槽位省略，可读完整值。
- V2　审计表每个 X、D、P、R 均有对应替换。X 不再从可视树和无障碍树泄漏源路径、原始编号、内部队列或固定规则 JSON。D 有文字按钮、aria-expanded/controls、键盘切换、焦点和内容保留，校验失败自动展开并聚焦。P 按 G2，R 直接显示当前值、原因、业务操作。文档 K 项保留导入、编辑、导出往返和可访问语义。安全风险、授权范围、失败原因、查看关键记录与导出能力不可删。逐项记录旧定位、截图状态和替代入口。
- V3　共享时刻格式化消费有效 Vault 时区。以 Vault 当地 2026年12月16日 19:09 测试，在系统英文且设备时区不同时，任务、自动化、通知、历史和监控同时读为“12月16日 19:09”。切区后主动失效查询与派生文本；时间戳仍指同一 instant，日历重复按调度器下一次结果重算，纯截止日保持原日期。无有效区时保留草稿，禁用有歧义的时间提交，引导设置，禁止把系统区当作库区。DST 春季跳时拒绝不存在的时刻，秋季重叠显式选择较早/较晚。SshHostGrants 从后端精确边界显示本库失效时间，回传时仍按权限契约验证，不增减授权。
- V4　共享 SlideDrawer 内容的上界至少为实际桌面标题区下缘，Web 用安全区；遮罩可覆盖整窗，但窗控、关闭和首项不能互相抢命中。窗口大小、系统缩放、全屏、浏览器软键盘改变后重算。原生模态用 showModal 和原生焦点约束，无多余角色；危险确认初始落在取消；Esc 逐层恢复焦点。验收使用真实窗控位置和 elementFromPoint、键盘、触屏，不能只检查 CSS。
- V5　按 Modern Web Guidance 管理内容优先级、字色对比、焦点、表单与动效。Windows/macOS/Linux Electron 经现有 preload 接口，独立浏览器按 Baseline Widely available 回退。生产真菜单配齐方向键、首尾、选择及退出，普通按钮组走 Tab。UI 不阻塞等待动画。Web 无 position-area、Popover 或离散过渡时，仍可达、边界内、无误提交。

<a id="i"></a>
## I　移除收件箱并承接速记

[S15](prototype/index.html#S15) · js/workbench.js 的 home、newNote、notesPage，css/pages.css 的 .paper。来源为 inbox manifest、contracts/kinds、workbench-app 和 notes/shared/templates。删除清单和保留同名对象以[审计](audit.md)为准。

1. 新建资料库、打开模块与插件管理、设置、看板编辑、全局搜索、通知、快捷键帮助、CLI help、工具发现和 MCP tools/list，均无收件箱模块、路由、capture 类型、权限、Widget 或转换选项。首页统计仅有任务、笔记、启用计划。删包、引擎注册、调用方、测试和现行文档一次完成。旧请求作为未知能力拒绝，不注册兼容入口。旧目录不被当作插件数据读取，不删除用户文件。
2. 想法从“新建笔记”选择空白或“速记收集”。使用 notes.create 和现有模板渲染，速记生成标题、想法、来源、下一步，文件可搜索、链接、编辑与版本管理，退出再进入读到原文。重复名保留输入可改，取消无文件。速记与普通笔记同权，无待处理状态、隐式转换或额外同步。
3. 待办直接建任务。保留邮件收件夹、普通评论、派遣回执、档案创建、独立知识处理状态和第三方插件权限校验。对未装插件、只读库及访问受限的 Web 验证无幽灵入口。

<a id="g"></a>
## G　全局快捷新建

[S18](prototype/index.html#S18) · js/workbench.js 的 shell、quick、positionPop 与 css/layers.css 的 .drop。对照 HomeQuickActions 和 FloatingActionMenu.flights。

- G1　壳层只有一个内容 +，常驻第二排展开与明暗之间。任意模块点击从按钮中心向下依次出现“新建任务、新建笔记、记一笔”，按启用、写权限和已注册命令过滤，空集合隐藏或解释不可用。无首页右下角残留。点击后只执行一次，创建后直接进入对象，取消回到原模块和触发点。标签加号仍只处理模块。速记快捷键见 Q5。
- G2　普通快捷操作和提醒用具名 popover + 按钮组，保持 expanded 真实；Tab 可离开，Esc、外点和再点触发器关闭，返回不抢已主动转移的焦点。锚定支持时用 @supports 与 position-area，回退按可视矩形计算，必要时翻转或限制高度并滚动。加号始终向下。检查 320ms、55ms、top right、交错顺序及中途反复点按。披露和抽屉使用 @starting-style、transition-behavior: allow-discrete；prefers-reduced-motion 下无位移动画。无支持时即时切换。

<a id="t"></a>
## T　保留真实的就绪条件

[S02](prototype/index.html#S02) · js/tasks.js 的 tasksPage、blocked；真实算法由 shared/task-board.ts 的 computeReadiness、compareNextTasks 等负责。

- T1　去掉 startAt 字段、TaskStartAtSchema、--start-at、旧原因、文案、日历、拷贝与默认值。新建、更新、批量、依赖投影、同步校验、版本还原、文件解析、草稿、CLI/MCP 描述与输出同批切换。旧参数不得悄悄成功或复写到元数据。UI 不显示或回传用户编辑的 order，未改排序的更新保留已有 order。
- T2　给定同类同有效截止、order 不同的两个任务，仍按原顺序；跨分类、后续截止向前传播与稳定 ID 决胜不变。前置未完成、断链、坏文件、环、已完成各按现有规则阻止或排除。唯一前置完成后立即进入“接下来”，重开后回到等待。availableAt 只影响 Agent 何时可派遣，不掩盖个人待办；提前派遣仅越过该时间，不能绕过依赖、权限、占用或输入变化。
- T3　点当天切换、跨日、外部编辑、同步冲突和历史恢复后重新算同一结果。验证 `plugins/tasks/test/task-board.test.ts`、CLI 创建与 tools/list、真实文件重开和计划扫描预览。

<a id="e"></a>
## E　执行方式、自动保存和依赖

[S03](prototype/index.html#S03) · [S04](prototype/index.html#S04) · [S05](prototype/index.html#S05) · js/tasks.js 的 tasksPage、saveTask、relation，js/review.js 的 composition 与 focusout。沿用 TaskEditor.tsx:296–318,370–387,442–443 及 engine/service.ts:455–487 的 expectedVersion、baseEditHash、intentKey 与操作查询。

1. 详情首个业务控件是“个人待办／Agent 执行”，有选择态和键盘入口。切换个人时不提交隐藏的 Agent 配置。未就绪的新目标保留在草稿，给出所缺项，不能让上一次配置被误派。运行中禁止换执行目标，直接定位该运行。完成仍由用户显式决定。
2. 文本、标题和 Markdown 在焦点离开逻辑字段时提交差异，工具栏、提及、日期弹层等内部移焦不提交半成品；选择与开关变更立即入队。空标题、无效时间等在离焦后就地提示，编辑中无阻塞报错。compositionstart 至 compositionend 及 isComposing 回车不提交；组合期间失焦只记一次待提交，结束后取最终值。同任务按序单飞，相同值不写。成功展示轻量 role=status，列表与摘要同步，无整页“取消／保存任务”。
3. 按 Vault、任务 ID 和字段修订隔离草稿。每次提交冻结字段快照和基线，晚到成功只清理未再改动的字段，后续差异用新的版本提交；不覆盖另一任务或新输入。网络失败保留文本与重试；响应丢失先按原 intentKey 查操作，已写则收敛，未知不重复提交。远端只改不相交字段时合并基线，同字段冲突展示双方内容和差异，选择保留我的修改时基于新版本重交，采用新版只放弃冲突字段。
4. 切换任务、卸载、切库、派发、完成前 flush，未确定的写入登记到现有草稿恢复链。不可安全离开时保留原编辑并明确原因。任务被外部删除或只读时不重建，允许复制输入。失焦时点击派发应等待最后一写完成，失败保持在原处，不能按旧内容发。
5. 依赖卡列出前置／后续数量、名称、状态、添加和解除。前置 A 意味着 A→本任务，后续 B 意味着本任务→B。过滤自身、重复和成环对象，服务端按最新 graphVersion 再校验；并发失败还原并刷新。移除只解关系。关系图、列表、详情、“接下来”同时更新。活动只留评论、来源主体、时间与业务结果，普通评论不转发为执行输入。

<a id="r"></a>
## R　提醒一处编辑、两处一致

[S00](prototype/index.html#S00) · [S01](prototype/index.html#S01) · js/plans.js 的 reminders、submitPlan、syncPlan。TaskReminderPlans、AutomationPlanFields、plan registry 共用一份计划。

- 以 reminderTaskId 查完整计划集。现有分页上限 20 不得误作总数；服务给同筛选总数或按游标完整读取、按 ID 去重。0、1、21 项，加载、失败重试、只读、禁用自动化分别测试。暂停计入存量，删除和已结束非活动项的口径在来源与中心保持一致。入口行显示“提醒 · N 个计划”，底部不再重复。
- 打开查看每条本地时间、一次性／每日／每周、开关和操作。新增、改期、暂停、恢复、删除均按计划 ID 和 revision，按钮忙时防双击。改期先验证未来合法时间和策略，再提交。删除安全确认，取消不写，成功只删目标，最后一项删除仍能添加。冲突保留草稿，重读新排期后让用户核对，旧列表响应不得覆盖新状态。来源、中心和首页用同一失效事件更新。
- 当前 `plugins/tasks/src/engine/automation-plans.ts:59,86` 仅 once。按 Q4 为 reminder 单独开放 PlanTriggerSchema 的 calendar daily/weekly，限制可选频率与时分；跟进保持 once。每周从选择日定星期，按 Vault 推算下一次，错过不补发，重叠跳过，按 occurrence/effect 去重。任务完成时停止后续提醒，重开不补发；删除任务后不能继续通知。验证下次跨日、跨区、重复回执、最后一条删除，严禁 UI 虚构调度。

<a id="a"></a>
## A　执行配置与健康中心

[S06](prototype/index.html#S06) · [S07](prototype/index.html#S07) · js/tasks.js 的 agentFields、js/plans.js 的 healthPage。生产入口 TaskEditor.chooseLocalDir、TaskDispatchPanel.TaskResources、HealthModule。

- A1　Agent CLI、模型同一行，模型/推理强度/快速选项从当前提供者能力生成。切换 CLI、Space、权限或目标即失效无效选择并重新探测。给出新建、现有、原生历史三类的实时可用性，禁用原因可读；不把恢复降级成新建。已选已有目标失效时要求重选。最早派遣时间单列，未来时点需明确提前确认。
- A2　已注册 Space 显示名称、可辨识路径及机器。桌面经 host().pickOpenPath 选临时目录，取消无写入；同机同规范路径复用注册项。新目录按 Q1 由引擎保存本机限定的任务引用，冻结真实目录、机器、权限和变更代次，派遣使用临时 Space 身份参与正常校验，登记与会话可见性分离。更换目录不能改变已运行的 cwd。引用失效、目录替换、撤权、跨机、Web 无本地选择能力时不可把输入路径直接送进 CLI。运行结束且任务解除引用才能回收登记，不动文件。
- A3　卡片展示资格、最早派遣、派发、授权、一次性跟进、每次尝试及定位。MCP 初始无授权，明确列出工具、有效期和撤回，原有受控 Codex 新建限制在新适配器另有证明前保留。失败、等待回答、停止与重试正文区分，重试原输入不等于受理成功。
- A4　详情仅留状态和去健康中心链接。健康中心单独查询 `tasks.dispatch.resources`。本机活动和保留上限、当前库活动和保留、排队数和最早等待、待核实数和最早等待、原生问答数和最早等待共十项。区分 0、未配置、无记录和不可用。刷新不改调度，失败保留上次值并标时；无任务能力隐藏卡。等待回答释放活动名额并保留原进程。切库不得泄漏前库任务。

<a id="d"></a>
## D　任务派发进入同一 Home CLI 会话

[S08](prototype/index.html#S08) · [S12](prototype/index.html#S12) · js/terminal.js 的 launchTask、session、settle、endSession 只模拟用户可见部分。引擎定位见[审计中的六段链路](audit.md)，分工沿用 Tasks 的 dispatch.ts、agent-dispatch-executor.ts，Home CLI 的 dispatch-capabilities.ts、dispatch-store.ts、dispatch.ts、sessions.ts、codex-dispatch.ts、index.ts 和 Engine boot。以下为拟定契约，涉及新增字段与状态的地方以行为命名，实施时复用现有契约名。

### D1 相同条件决定可选、可发和首写

1. Engine 按实际执行机器、平台架构、Vault、Space 身份及版本、有效配置、模型、权限、目标模式和二进制身份枚举。新建、已有、原生恢复分列。结果分别标示交互可用、可受控、隔离策略、结构化问答、取消、恢复与受限原因。UI、CLI、MCP、自动化预览和扫描取同一决策，不能再静态补 new 或用 installed/headless 代替。发现时不启动付费回合。探测过期、机器重连、替换程序、权限或工作目录变化即失效。
2. 本机由 Host 解析选定程序、绝对路径、可信分发物、私有运行根与版本，执行最小协议握手，注册经验证的 adapter。生产 boot 与打包清单需能找到它及所需 helper；配置缺失时精确提示缺哪一类条件。按平台和协议维护已验证的组合，摘要绑定准确二进制与特权桥，校验文件及权限后才能启用。替换两处各自硬编码为引擎与 helper 共用的准入结果和独立复核，不能接受任意版本、跳过隔离或把未知桥当作可靠。默认 CLI 的全局目录仍不写入。
3. 远程仅接受执行端认证后的能力、权限和代际。UI 不借用本机 PATH，不透传任意目标路径。现有远程受限分支保持受限语义；各组合另行取证后才开放。不支持时提示到机器/配置修复入口，不误派本机。已有会话另验空闲、所有权和可接收下一轮；恢复另验原生身份、同目录作用域和租约。缺一项只禁对应模式，手动打开普通会话不得生成受控回执。
4. 询问与授权都按本轮能力判断。需要人工确认却没有可证明的回答通道时不派；MCP 工具严格按任务授权、目标和到期约束发放。不得向日志或浏览器下发令牌、完整环境和原始本机命令。确认前置或目标变化时，返回具体、可翻译、可操作的失败原因。

### D2 从意图到结果

| 时点 | 唯一写者和持久事实 | 可观察动作与失败行为 |
|---|---|---|
| 点击或扫描 | Tasks 完成 E 的 flush。按库、任务、输入修订与摘要冻结输入及范围，生成唯一尝试和 dispatch key。资格、容量、前置、到时、重复和重试规则照旧。 | 同一操作重放查原回执，重复点击不多开会话。排队只提示排队；未通过时没有伪造的“正在执行”。 |
| 预留与启动 | Home CLI 选 adapter 并冻结确定的目标，保存 launchReceipt、sessionId 和带请求标识的 Core 标签。通过 dispatch.ts 的 launchNew 与 sessions.ts 创建一次 terminal.run，绑定 Core 地址和 processGeneration。 | Core 响应丢失先按 requestId、findLaunch 与标签重查。已建实例进入所属机器/Space 列表，未确认时只读展示待核实。禁止第二次 terminal.run 补 UI。 |
| 首写 | 绑定到这个终端的受控进程由 adapter 管理。dispatch 在首写前再查租约、最终准入、inputRevision/inputHash、目录、运行代际、授权和协议身份。写前持久化意图，向结构化通道送一次冻结输入。 | 任何失配在未发送时拒绝并回收本次空实例。写出后未明保持占用和待核实，不按超时盲发。Core/Xterm 粘贴、回车、输出回显、进程 PID 都不能证明受理。 |
| 受理 | adapter 提交关联本轮会话、代际、原生会话/回合标识和发送意图的 ProviderAcceptance。Engine 核实一致才写受理事实并关联执行会话。 | 手动发起成功定向导航一次；用户已另选对象时保留“定位会话”入口。扫描和后台运行只更新状态。两边共享同一运行、相同问题与动作。 |
| 问答与追加 | 任务持有写租约。提问使用本轮 requestId、过期时间和修订，受控视图及任务面板共用回答命令，首个有效回答获胜。等待期间释放活动槽但保留会话和保留槽，续跑先重获容量。 | 受控终端展示原生输出和可答操作，不允许原始键入、粘贴、其他客户端或历史重放绕过租约。普通评论只记活动。一次性跟进独立按规则消费一次，不能代答权限确认。 |
| 返回或停止 | 持久化结果引用、原因、时间和来源，停止走 Tasks 停止意图与 adapter 取消，核实 Core 进程终态后释放租约及占用。结果与停止竞态按受理回执和终态单次结算，保留事件顺序。 | 任务可回看结果、返回原会话、选择是否完成。停止不完成待办，失败不丢输入。迟来的事件不可复活已结束的代际。× 遵循 C，已结束进程只关闭布局。 |

**显示和交互。** 受控实例复用 Home CLI 会话注册和 Core 终端。在同一进程树内由宿主启动已验证的桥，结构化协议和普通终端呈现分开，进度、回答与结果按带序号的事件投影到同一标签，保留现场，不能把原始协议流混入用户输入。断线重连从最后确认序号补读，按事件身份去重。若协议不能恢复，保留记录、最后输出及待核实入口。输入所有权仅在原任务确实释放且会话支持继续交互时经显式接管转移。

**导航。** 成功事件携带库、机器、Space、sessionId、generation、attemptId 和导航意图。先取最新布局，按已放置则聚焦、未放置则插入唯一标签、修订冲突则重读并重试的顺序处理。投影失败保留运行和定位操作。禁止切错库、切到别的同名目录、覆盖当前分屏或因刷新重新派遣。任务返回链接按关联 ID 定位，任务被删则只读查看历史。跨端不抢焦点。

### D3 四家可实现性与交付矩阵

下列是待验证的接入设计。除审计明确指出的已有代码外，不推断某个安装版已提供所需事件。先在各系统可复现地取到最小握手、实际受理、问题、取消与结果样本，再冻结映射。

| Provider | 复用入口与拟议接入 | 受理校验与独立风险 |
|---|---|---|
| Codex | 复用 app-server helper，隔离 profile。按实测初始化、thread 创建与 turn 启动响应关联；原生恢复独立调用。 | 必须核对 thread、turn、请求所属 generation。原生选择桥、写工作区、resume 分别验证。Win .exe、macOS 签名分发路径、Linux 权限和架构各自取证。 |
| Claude Code | 在同一 Core 管理的会话中接入结构化双向流，解析初始化、提交确认、工具询问、回答、取消及终态，映射 session 与父消息。 | 单有 session 初始化不算受理；需本次输入对应的回合证明。只有单向输出时拒绝需要交互的任务。 |
| Pi | 单独的 RPC adapter 绑定进程与会话，按请求标识关联提示、回合事件、交互和中断。 | RPC 连通或命令排队不足。必须证明该输入进入这轮执行，区分取消前后迟到事件，恢复不复用陈旧 id。 |
| AGY | 先补 new 目标 schema、注册与能力探测，独立验证受支持的结构化协议或官方可核验的受理通道。将原生确认、交互和结束事件映射到同一租约。 | 仅有 TUI、脚本注入、朴素回显或无归属完成文本时标明“只能手动启动”。不伪造 native-history 类型。没有可信通道则此项阻塞，回到 Q6，不能判为通过。 |

Windows、macOS、Linux 各跑上述四家，共十二格 **本地新建**。每格记录 OS/架构、包来源与版本、探测、首次受理、问答、被拒后无重复输入、断线重连、结果、停止和定位。至少一次从真实任务发到真实受控 CLI，同一 Space、唯一会话、回到同一任务。另测缺配置、不可执行、版本/摘要不符、授权过期、目录被换、目标忙、容量满、崩溃重启、远端拒绝与已写未知。已有/恢复及远端按宣称支持范围另表逐格列明。未装、不支持、模拟和跳过均不算该格成功。

### D4 可恢复的失败

记录脱敏的阶段、目标种类、原因码与追踪 ID，详情优先显示可采取的操作。如“这台机器未配置受控 Codex”“任务内容已更改，请核对后重新派发”“会话已启动，正在核实受理”。未写且已确认安全才可重试，重试创建可追踪的新尝试。写后未知按原尝试查原生回执和终端，明确未受理再允许重试；无法证明时保持待核实，提供原会话、停止及人工核查。重启后从引擎事实重建投影，不能仅靠 UI 缓存宣称已停止。

<a id="h"></a>
## H　Home CLI 把高度留给会话

[S09](prototype/index.html#S09) · [S16](prototype/index.html#S16) · HomecliModule、WorkspaceCanvas、homecli.css，对照 js/terminal.js 的 cliPage、rightPanel 和 css/terminal.css。尺寸及 Orca 固定来源见[设计](design.md)。

- Space 操作条 36px，标签条 34px。单窗格没有第三行头，路径只在 Space 处出现一次。1366×850 默认密度、无额外警告、隐藏评审栏，终端外框至少高 680px。切换机器、Space、分屏和工作树后只显示所属会话，未归属对象提供授权范围和明确的定位方式。
- 右栏文件、变更、历史共用宽度和开关。鼠标、触屏和键盘均可调，分隔条有方向、范围、当前值及名称。宽度 220 至 min(560,可用宽−320)，默认 310；方向键 16，Home/End 到边界。窄屏用覆盖层，Esc 返回工具开关，收起后终端重算尺寸且保持滚动位置、输入、焦点和连接。按设备与工作区记忆展开和宽度，恢复时再夹取。
- 文件按当前授权根读取，变更按当前工作树显示，历史区分本次运行与原生历史。切换作用域时撤销旧读，迟到数据不串目录；加载、无匹配、无权限、离线和过期各有恢复入口。查看文件、差异、历史不启动新会话；恢复有独立动作和准入条件。

<a id="c"></a>
## C　一个会话只放一次，关闭具有实际后果

[S10](prototype/index.html#S10) · [S11](prototype/index.html#S11) · [S12](prototype/index.html#S12) · js/terminal.js 的 endSession、settle。生产对应 HomecliModule.tsx:602–641,825–835,2603–2616、workspace-layout.ts:304–413、sessions.ts:1053 及远端 target-workspaces。

1. 从树、搜索、任务、恢复或链接打开同一活会话时，以机器、Space、会话和进程代际为键。已有 placement 直接聚焦，无 placement 的受权对象原子插入并选中真实标签，无 currentLeaf 也可建首个。删除 workspace-session-preview、放入两组动作及仅关闭预览的 ×。历史预览、子 Agent 观察和文件查看仍各有自身退出操作。
2. 所有会话标签与窗格 ×、快捷键和上下文关闭使用同一命令。普通会话提示“终止并关闭〈名称〉”，任务会话提示“停止任务运行并关闭〈名称〉”。处理单次点击，按下时不启动拖动，禁用重复提交。先登记关闭意图，递增导航代次，撤销旧 requestedSession、restore、lastLive 与延迟选中。移除 WorkspaceCloseDialog、hide 选项和隐式降级。关闭其他模块、切换 Space、分离窗口或断开浏览器不触发此命令。
3. Engine 按最新布局版本、根及其受影响子进程、终端代际、输入所有权和终止权限核对整个集合。存在不可终止成员时整体拒绝，说明原因。普通手动会话经 Core 请求终止，任务持有会话走 D2，已退出仅整理布局。外部 `hc run` 无终止权时只读观察、可返回，无会话 ×；明确授权接管并重查后才能转为普通标签。身份或代际不符不得杀新进程。
4. 先按对象取证已结束，再提交布局、清除绑定和持久焦点。进程结果部分成功时仅移除已证终态的叶，其余保持可见并逐条说明，不将失败伪装成收起。超时、断网或响应丢失标待核实，重查同代，明确仍活且可终止才可重试。布局提交冲突重读最新布局只删除已结束者，不重发 kill。崩溃重启按关闭意图与 Core 状态对账。
5. 焦点优先同标签相邻叶，再右邻、左邻，最后空态“新建会话”。无叶、无兄弟、多个分屏、最后一项、跨窗口、远端断线、关闭与打开同时、迟到的导航请求及 5 秒刷新都必须覆盖。验证终端列表、任务状态、布局持久结果和重进后的焦点，不能只断言 DOM 消失。

<a id="m"></a>
## M　机器删除

[S17](prototype/index.html#S17) · HcMachinesDialog.tsx:244–378,602、hc-machines.ts:248–261，js/terminal.js 的 machineList、removeMachine。

- 本机无删除动作，伪造请求在引擎拒绝。可管理远端行直接显示“删除机器”，无需展开维护。只读和无桌面管理能力时说明限制。二次确认带机器名、解除连接和远端任务仍运行的后果，默认取消。Esc 与取消无写入。
- 确认后重取机器核对 id 与名称、防双击，先撤销中继，再以现有 homecli.machines.change 调用 machine.rm，清理该机平台映射、订阅、定位与缓存。当前机器被删时回本机有效 Space。弹层、树、派遣候选和状态一次刷新；远端运行记录保留最后可知状态，不自动报停。不删远端文件、项目或 SSH 主机。
- 同名替换、中继失败、Core 不可用、移除响应丢失与本地清理失败按真实列表重查。仍在册时保留入口、恢复允许的中继并可重试，确认已移除则只重试剩余清理。验收用临时测试机，禁止删除用户真实登记。

<a id="s"></a>
## S　远程连接

[S13](prototype/index.html#S13) · ConnectionWorkspace.tsx:465、workbench.css:480 起，js/terminal.js 的 sshPage、rightPanel。

- 36px 同行放主机、连接状态、Shell／并排／SFTP、详情与断开，次级信息按需展开。Shell 仅多一行 34px 标签。默认高度同 H，SFTP 独占时取消空终端标签占位。宽屏并排默认 350px 文件栏，可调规则沿用 H，窄屏默认 Shell，可切入文件或返回。长地址可复制，工具不压到窗控。
- 模式切换、改宽、进入目录、返回上级、筛选和翻看传输队列均不重连、不重复建 Shell、不丢终端滚动、未完成传输与远端当前目录。SSH 设备、凭据、路由和信任仍由 SSH 宿主管理，工作台不保存密码。新指纹、指纹变化、仅 SFTP 可用、连接失败、重连、断线时写入及活动传输中断开须保留现有确认和恢复语义。确认后仍按原会话权限操作，不连接其他同名主机。

<a id="p"></a>
## P　自动化计划与触发记录

[S14](prototype/index.html#S14) · AutomationPlanFields.tsx:434–440，PlanDirectory.tsx:369,650–692，OccurrenceDetail.tsx:71–92，SlideDrawer。对照 js/plans.js 的 showPlan、historyRecord、plansPage 与 css/layers.css。

1. 从目录打开约 420px 详情，头部和关闭按钮遵守 V4。顺序为状态、对象、下一次、来源、触发记录、可编辑排期、启停与末端删除。可写项就地编辑和明确提交，固定属性直接显示业务含义，锁定原因紧邻对应字段。无原生三角、原始编号、修订、UTC 或技术堆栈。跨年、无下次、已暂停和结束都给清楚文本。跳转来源后返回保留筛选、滚动和焦点。
2. 复用 R 的时间、修订、权限和失效协议。计划禁用、内置不可删、只读、授权失效或任务已删除时明确允许的动作。改期未保存就关闭、切记录或启停时先保留草稿或确认放弃，不能静默覆盖。并发时展示新旧排期，暂停不抹历史，删除只作用于该计划。不能利用中心更改任务源锁定的执行目标。
3. 触发记录按计划和发生实例读取，展示计划时间、实际时间、状态、结果、业务原因及允许的下一步。无触发、失败、跳过、未知、已送达和来源缺失均可返回列表；不得把当前计划排期套到旧记录。重试仅对引擎明确允许且可去重的实例开放。抽屉切换不得叠两个焦点锁。快捷键、外点和 Esc 关闭最顶层，回到有效触发点。

## 验收边界

以[计划及票据](plan.md)中的定向命令和行为断言为入口。所有删除项同时清扫 API、文案、类型、调用者、测试、当前文档和技能，保留来源与历史。新增设计没有旧格式读写、兼容开关或吞错分支。验收需区分离线原型、合成宿主、各系统实机和独立 Web。原型未接真实进程、磁盘与通信，不给产品签收。结果须列执行环境、版本、实际观察、未跑项和阻塞项。完整范围确认与生产实施另行进行。
