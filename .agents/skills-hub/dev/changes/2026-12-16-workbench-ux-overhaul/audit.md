# 2026-12-16 实机问题与代码审计

工作树 `47cd17f9e0f7c8dd5b6519fcf945cfa38918b79e`，实机图见[索引](source/feedback-index.md)。逐张查看批注和画面，再反查代码。行号用于此次比对，路径均相对仓库根。Tasks、Home CLI、SSH、Automations、Notes 默认指 `plugins/<小写模块名>/src/ui`，engine、shared 为其同级。UI 指 `packages/ui/src/components`，workbench 指 `packages/workbench/src`，CSS 在同包 styles 或模块目录。这里只报告静态可证路径和只读命令，未运行实机故障复现。

## 每张图对应什么

| 原图 | 可见证据 | 首个定位点及直接消费者 | 处理目标 |
|---|---|---|---|
| [S00](source/screenshots/00-tasks-reminder-block.png) 提醒列表 | 同一提醒在底部出现本地、英文和 UTC 三份时间。 | Tasks · TaskReminderPlans.tsx:35,71–131、workbench · AutomationPlanFields.tsx:458（SourcePlanFields），UI · ScheduleSummary.tsx:65 | [在一行读时间和规则，就地操作，任务底部不再展开编辑器。](spec.md#r) |
| [S01](source/screenshots/01-tasks-summary-reminder-row.png) 提醒入口 | 「提醒 1 个计划」静态行与下方编辑分离。 | Tasks · TaskDetail.tsx:205–206,277,343、engine/automation-plans.ts:59,86 | [点击计数看完整列表，零条也能创建。](spec.md#r) |
| [S02](source/screenshots/02-tasks-redundant-start-and-sort.png) 任务属性 | 时间空框和 1797396988713 抢占首屏。 | Tasks · TaskEditor.tsx:418,593–645、TaskDetail.tsx:253、shared/task-board.ts:8–30,151 | [删 startAt 全链，order 内部保序。](spec.md#t) |
| [S03](source/screenshots/03-tasks-autosave-and-dependencies.png) 自动保存与依赖 | 保存与取消下方的灰色前后置按钮脱离上下文。 | Tasks · TaskDetail.tsx、TaskEditor.tsx、TasksModule.tsx、TaskGraphView.tsx:392 | [失焦写入，依赖分方向可读、可增删。](spec.md#e) |
| [S04](source/screenshots/04-tasks-activity-more-info.png) 活动记录 | 评论后「更多信息」只为显示源文件。 | Tasks · TaskDetail.tsx:350–385、TaskDispatchPanel.tsx | [保留评论和业务操作，删源文件披露。](spec.md#e) |
| [S05](source/screenshots/05-tasks-execution-mode-top.png) 执行方式 | 模式下拉压在表单尾部。 | Tasks · TaskEditor.tsx:126,650–698、TaskDetail.tsx | [首项直接决定余下表单。](spec.md#e) |
| [S06](source/screenshots/06-tasks-agent-target-density.png) Agent 目标 | CLI 与模型串排，目录按钮隔着时区和派遣时间。 | Tasks · TaskEditor.tsx:188,228–239,265–282,698–789 | [说明目录归属、作用范围和可用性。](spec.md#a) |
| [S07](source/screenshots/07-tasks-agent-execution-and-resources.png) 派遣资源 | 一整屏十个全局计数挤在派发与授权之间。 | Tasks · TaskDispatchPanel.tsx:342–408、TaskFollowUp.tsx，workbench · health/HealthModule.tsx | [详情只显示这次运行，容量在健康中心统一管理。](spec.md#a) |
| [S08](source/screenshots/08-tasks-agent-dispatch-failure.png) 派发到 Home CLI | 第 1 次失败、第 2 次已取消，原因同为不支持，未见会话。 | Tasks · TaskDispatchPanel.tsx:45,488、engine/agent-dispatch-executor.ts:119–154、engine/dispatch.ts:1457,1597，Home CLI · engine/dispatch.ts:82–101,290–433 | [让可用目标能产生可跟踪会话，不支持时提前解释。](spec.md#d) |
| [S09](source/screenshots/09-homecli-header-bloat-and-orca-drawer.png) 终端主区 | 路径出现在标题下、标签前和窗格内，终端从画面约第 370 像素才开始。 | Home CLI · HomecliModule.tsx:2314–2357,2515–2566、WorkspaceCanvas.tsx:427 | [两行工作区，路径一个来源，工具只占右侧。](spec.md#h) |
| [S10](source/screenshots/10-homecli-pi-unpinned-bar-ux.png) Pi 会话 | Pi 待命与三个大按钮挤在标签下面。 | Home CLI · HomecliModule.tsx:1426–1456,2603–2652，homecli.css:148–168 | [授权会话直接打开唯一真标签，变更走工具侧栏。](spec.md#c) |
| [S11](source/screenshots/11-homecli-pi-bar-cannot-close.png) 无窗格关闭 | 当前标签不可用，左边仍选着 Pi，点叉不能结束。 | Home CLI · HomecliModule.tsx:367–387,602–641,825–835,2611–2615,2748–2758 | [关闭有可核实结果，旧选择不会复活。](spec.md#c) |
| [S12](source/screenshots/12-homecli-close-tab-dialog-remove.png) 终止并关闭 | 单个 Pi 标签被迫选择收起或终止。 | Home CLI · WorkspaceCloseDialog.tsx、HomecliModule.tsx:2533,2711–2712,2937–2961、engine/workspace-layout.ts:319,379–413 | [一次操作终止、核对、移除，受控与外部进程按权属处理。](spec.md#c) |
| [S13](source/screenshots/13-ssh-header-bloat-and-main-area.png) 远程连接 | 主机重复显示，动作列竖排，模式另占一行，Shell 从约 280 像素处开始。 | SSH · ConnectionWorkspace.tsx:211–216,362–371,465 起、workbench.css:480–523,666,766 | [合并控制栏，Shell 与 SFTP 不重复占头部。](spec.md#s) |
| [S14](source/screenshots/14-automations-plan-drawer-systemic-ux.png) 计划与触发记录 | 窗控压到抽屉关闭角，三个折叠与多套时间挤成一列。 | Automations · PlanDirectory.tsx:369,650–692、OccurrenceDetail.tsx:71–92，workbench · AutomationPlanFields.tsx:434–440，UI · overlays.css:142 | [避开窗控，按计划权限显示时间与可执行动作。](spec.md#p) |
| [S15](source/screenshots/15-inbox-remove-feature.jpg) 任务与速记 | 独立收集页需要先捕获再转换，首页还为它保留一格。 | plugins/inbox/huhu-plugin.json:13–18、apps/engine/src/boot.ts:169,407,543–564、workbench-app · workbench.tsx:125,243,444、Notes · shared/templates.ts | [整域删除，直接建任务或普通笔记。](spec.md#i) |
| [S16](source/screenshots/16-homecli-drawer-typography-orca.png) 字阶与变更 | 工具标题、面板分组和工作区变更在窄栏内多次争夺标题层级。 | UI · tokens.css:11–18，Home CLI · HomecliModule.tsx、workbench-tools.css | [只保留一个分组头，统一全软件字阶。](spec.md#v) |
| [S17](source/screenshots/17-homecli-machines-delete-button.png) 删除机器 | ubuntu26 连接失败行只露出重连、刷新。 | Home CLI · HcMachinesDialog.tsx:57,244,299–378,602–628、engine/hc-machines.ts:248–261 | [把已有移除动作放到行上，保留安全确认。](spec.md#m) |
| [S18](source/screenshots/18-workbench-global-fab-top-right.jpg) 全局快捷新建 | 箭头从右下浮球指向第二排展开和主题之间。 | workbench · home/HomeQuickActions.tsx:109、shell/AppShell.tsx、shell/QuickCapture.tsx:7–10，UI · FloatingActionMenu.tsx:125–168 | [全局同位，保留任务、笔记与记账。](spec.md#g) |

## S08 的失败链

**最早的可证断点是发现与受理用两套条件。** 图中是本机、新建、Codex。可见“原输入重试已受理”只表示调度接受重试，不能证明 Agent 已读。截图缺少当次 Engine 的配置、目标枚举原因和具体原生凭证，不能锁定那次进程命中了哪个分支。

1. `TaskEditor.tsx:49–92,188,228–233` 虽查 `tasks.dispatch.targets`，选择器只拼 existing/resume，静态加入 new。本机候选依据 `homecli.runtime.catalog.detect` 的 installed 和 headless，远程反而按 new + available 筛。`detect.ts:175–176` 的 headless 只取决于 catalog 有无配置。`shared/catalog.ts:68–175` 只有 Claude 和 Codex 声明 headless，Pi、AGY 走普通交互启动，在正常本机表单甚至不会同样出现。`plugins/tasks/src/engine/index.ts:867 起` 对已保存执行配置的校验不能保证 Provider 原生受理。
2. `apps/desktop/src/main/engine-supervisor.ts:193` 注入 helper 路径。`apps/engine/src/boot.ts:452–457` 从 HUHU_CODEX_DISPATCH_HELPER、BIN、HOME 等环境项组装配置。普通 CLI 在 PATH 不会自动补齐三者。`homecli/src/engine/index.ts:122,211–234` 只在 configured 时登记 `codex-app-server-v1`，其余依赖 opts.dispatchProviders 注入，生产 boot 没有这样注入 Claude、Pi、AGY。测试的注入不能算产品能力。进一步核对发现 `dispatch-capabilities.ts:11–29` 的列表允许任意 provider 字符串并区分 interactive/dispatch，而 `dispatch-store.ts:12,29–33` 的目标枚举只有 claude、codex、pi。`packages/contracts/src/native-history.ts:5` 的历史枚举也只有三者。AGY 即便能出现在交互目录，也不能直接通过 new 目标解析。远端另走 `remote-task-dispatch.ts:161–162,222`，也没有四家通路。
3. `homecli/src/engine/dispatch.ts:82–101,108–119` 无适配器或 new 模式先给 provider_acceptance_unavailable。有适配器还须通过 locate、Space、权限、freezeLaunch。`sessions.ts:472–504` 调 CodexDispatch.prepare。`codex-dispatch.ts:190–255` 要求绝对路径、隔离且不与默认或全局 CODEX_HOME 交叠的目录、Windows .exe、可接受的设置参数与环境。linuxNative 另查所有者和权限。`HEADLESS_UNSUPPORTED` 在目标枚举时折叠成同一原因。
4. `codex-dispatch.ts:19–22,262–302` 对普通 Windows 要求 `codex-cli 0.171.0`，x64 摘要 `cefea4ffee1fff04983a99c0dda99944d8b380e891e740a28b32f4b815a6e0b7` 决定 nativeChoiceBridge。**Windows 新建仅哈希不同不会在 L278 被直接拒绝**。Linux 非夹具走 `codex-cli 0.170.0`，且要 x64 命中 `880819aab735adcf16f36cd628940b9f1e652a36c01d10a5d32f83cc84902971`，否则提前返回 null。Darwin 走非 Linux 版本比较，无上述原生桥证明。workspace-write 和原生恢复还有更窄边界。helper L106、151、613–616 二次核验、开选项与建 thread。删除两个常量不能解决端到端问题。
5. `plugins/tasks/src/engine/agent-dispatch-executor.ts:12,119–154` 解析 new/已有/恢复。三种不支持原因在未冻结时归为 unsupported，已冻结则保守 busy，缺配置也可能是 unavailable。`dispatch.ts:854,1457,1597` 分别有拒绝、准入和发送结果分支，最终 `TaskDispatchPanel.tsx:45` 只显示 target_unsupported 中文总称。不能把 busy、已发送未知、明确未发送合并重试。
6. **已有 hc 通路可复用**。通过后 `homecli/src/engine/dispatch.ts:290–433` 选择 adapter、launchNew，用 dispatch key 派生 requestId。`sessions.ts:625–663,742–770` 先记 session、launchReceipt 和标签再 terminal.run，findLaunch 处理响应丢失，L1053 控制权，executionSession 对进程代际。首写重新检查配置、Space、授权、租约和 finalAdmission，L457 起与原生路径核对受理。该流程不会像 `index.ts:522` 的 workspaceLayout.launch 那样保证一个已定位标签。`TaskDispatchPanel.tsx:488` 已有“定位原会话”，`HomecliModule.tsx:602–641` 可定位已有分栏或切到预览。需要打通目标判定、提供者受理、可见会话投影和定向导航四步，不能再次启动一个同目录 Shell。

**复核路径**　在独立测试 Vault 记录按 Space 修订及选项查询的三类目标、provider 探测阶段和脱敏拒绝码。分三组对比普通目录启动、缺受控配置、已握手的真实提供者。一次派发按 dispatchId 跟踪冻结、sessionId、coreAddress、generation、nativeTurnId、首写回执、列表和布局。首个不存在的边决定归属。保存测试机器与版本，不采集用户 prompt、密钥、全局配置或真实任务正文。详见[架构和失败恢复](spec.md#d)。

## S10–S12 的关闭链

- `HomecliModule.tsx:363–371` 从可见标签、记忆或首叶计算 currentLeaf。L825、834–835 用 `active ?? currentLeaf?.sessionId` 和是否已 placement 推导 preview。L2603–2616 的 × 只重设 active/焦点/Web 位置。不请求关闭，不终止，不清理导航请求，Pi 仍是 live。L2605 仅套 pane-header，缺少真窗格 L427 的 panel-heading 布局，`homecli.css:154–168` 只给前者最小高和 touch-action，按钮直接挤在一起。
- **无叶本身不足以证明 React 不关闭**。没有其他写入时两侧均空，L2748 以后应进入空态或 ParkedWorkspaceNotice。重新点 Space 经 lastLive，延迟到达的 requestedSession L602–641、browserRestore L373–392、liveTerminal L1426–1456、commitWorkspace L883–888 均有重选路径。旧 × 未像 selectSpace L1167–1185 递增导航代次或撤销这些写者。5 秒刷新本身只失效查询，不能凭截图断言一定回弹。要区分未命中、关闭后立刻回选与进程未终止，捕获命中目标、代次和列表时间线。`workbench-motion.test.tsx:658` 关的是子 Agent 的 peek 弹层，未证明此分支。
- `HomecliModule.tsx:2533,2711–2712,2937–2961` 分别走 requestClose、hidePane 和两处旧对话框。`workspace-layout.ts:304–339,379–413` 会把无权项降为 hide，终止分支**先保存布局**再 kill，中途失败后才查 results。若直接把 terminate 改成 true，仍可能丢掉活会话。目标为显式选择、版本化关闭、按对象核实结束后再收敛布局。本地与 target-workspaces、TargetWorkspaceCanvas 一并改。外部观察与查看历史不冒充可杀进程的标签。

## S17 已有能力

本机 `hc --version` 为 0.1.23。`hc machine --help` 与 `hc machine rm --help` 给出 `rm <MACHINE>`，远端终端继续运行。`hc machine remove --help` 返回 unrecognized subcommand。未执行移除。`HcMachinesDialog.tsx:57,244–245,299–378,602–628` 已有 desktop 且非只读、展开再点维护操作的“移除”、安全焦点和确认。`hc-machines.ts:248–261` 已 selected 核对、revokeRelay、RPC machine.rm 和 platforms 清理。问题是可发现性和刷新闭环。应前移原按钮，复用 `homecli.machines.change`，失败后重连中继并重读，不创建第二套 CLI 封装。

## S15 从入口查到存储

以 `rg -i 'inbox|收件箱|等待整理|quick.?capture|inboxConversionId|inboxCaptureId'` 起查，再查 `KINDS.capture`、capture 类型、模板、测试名、清单与包依赖。功能删除范围以调用链为准。`plugins/inbox/huhu-plugin.json:7` 实为 **defaultEnabled false**。实机可见说明该库启用了插件；要删的是注册和既有默认列表里的引用，不能只改一个默认开关。

| 层次 | 同一次删除或替换的对象 |
|---|---|
| 功能包 | 整个 `plugins/inbox` 含 manifest、共享 widget、UI、样式、引擎、测试、说明。`src/engine/index.ts` 中 list、capture、update、convert、dismiss、restore、undo、delete 八个 descriptor、绑定和转换事务全部退出。 |
| 注册和分发 | apps/engine/package.json、src/boot.ts:62,94,100,169,405–407,539–564,609 的声明、激活、首页计数和 enabled；packages/workbench-app/package.json、src/workbench.tsx 的插件注册、capture 导航和 open 回调；apps/desktop/electron.vite.config.ts、锁文件、示例库欢迎页、包内技能和启停/冷启动夹具。默认启用表、展示顺序、插件数从剩余清单重算。 |
| 壳与入口 | workbench/src 下 shell/AppShell、QuickCapture、shell.css、shortcuts、index、home/HomeModule:247–264 与 HomeQuickActions、command-palette/{CommandPalette,palette-model}、notifications/NotificationList、launch/WorkbenchTourDialog、settings/{StoragePage,VaultPage}、i18n/zh-CN、engine-client/query 的 capture 查询与时区失效。拆出保留三项的全局新建，删旧浮球、首页重复新建和标题捕获笔，不影响打开模块的标签页加号。 |
| 类型与索引 | packages/contracts/src/kinds/{common,index,capture,task} 删除 KIND_NAMES、capture schema、路径、TaskOrigin。**先保住同文件 CommentFrontmatterSchema**，分到评论定义并更新全部引用。contracts/{public-host,home,archives} 中路由、widget 映射、INBOX_ARCHIVE_COMMIT 与 lookup。kernel/src/{permissions,event-log,capabilities/health,capabilities/vault} 的 inbox.write、实体名与诊断统计。vault/src/semantic/repository.ts:33 的 cap 前缀、index/vault-index.ts:204 的捕获分支、versioning/src/engine/sync.ts:90 的 captures 路径。 |
| 直接消费者 | Tasks engine/index.ts:346,694,1194–1205 与 TaskDetail.tsx:31，Notes engine/index.ts:629、service.ts:50,307 的转换标识/专属回执，archives/{service,capabilities} 的提交和查重服务。自动化 NewPlanDialog 的收件整理模板、InboxScheduleDialog 导出与 workbench/task-automation-views，查清通用排期调用保留普通提醒。 |
| 外部与示例 | apps/cli/src/main.ts:303 删除 inbox capture。引擎 descriptor 经网关派生 CLI/MCP，撤销权限、可发现性、样例与授权 fixture。examples/plugins/quick-clip、skills/huhu-dev/assets/meeting-inbox、其 SKILL、agents/openai.yaml、references/{install-and-test,builtin-plugins,external-commands} 改为独立笔记示例或移除。同步 README、skills/README、huhu-guide/references/cli、当前领域说明、CSS 清单、演示和脚本输入。 |
| 验证 | 删 inbox-ux08、inbox-u06、inbox-selection-resize、inbox-long-list、compact-inbox、helpers/inbox-selection-probe 等专属用例；重写 helpers/inbox-task、shell、p7、u02/u03、automation、motion、插件启停、导入导出、Web、packaged、视觉与无障碍里的直接消费者。检查脚本 check-css-classes、css-*-exceptions、css-duplicates-baseline、ui-author、启动测量和动效比较。不能通过删掉跨模块回归来消除失败。 |

**同名排除**　`TaskReceiptInbox`、receipt-inbox.ts、外部邮件 IMAP INBOX、Home CLI SessionBrowser 的机器会话分类、图标名 Inbox、健康诊断容器、知识处理“等待整理”、事件捕获和编辑器第三方内容不代表该插件。保留语义并单独核查图标与类名引用。不得扫描或删除用户磁盘旧数据。现有 Notes `shared/templates.ts` 与 `engine/index.ts:119` 只有 blank、meeting、project、daily，另有本地模板文件；本次需新增真正的速记模板。

## S02 就绪、排序与日期

- `packages/contracts/src/kinds/task.ts:97`、dto/task.ts:57,91，删除 TaskStartAtSchema 与所有输入输出。`plugins/tasks/src/engine/{service,task-batch,task-dependencies,task-sync-validation}.ts` 同步去默认、更新/克隆、解析与依赖结构摘要，`plugins/versioning/src/engine/index.ts:60` 不再回填。`shared/{dependency-index,draft,task-board}.ts` 去掉 startReached、等待原因及二次查询；拓扑、循环、坏文件、有效截止传播和 compareNextTasks 保留。order 继续参与顺序，删编辑器 L418,625–645 的数字输入与校验。
- `ui/{TaskDetail,TaskEditor,TaskRows,format,i18n,useTaskToday}` 去开始日历、计时唤醒和字面原因。保留按 Vault 日界更新和 Agent availableAt。CLI main.ts:273,281 去 --start-at，MCP 校验派生输入，技能 huhu-guide/references/mcp.md 与 CLI 文档同步。更新 service、persistence-http、task-board、tasks-module、task-status-changes、task-today、ui-shared、ui-task-fixture、dispatch-panel、cli、versioning/history 与 a09-screen-pairs 的受影响断言。

## 全仓披露处置表

在 apps、packages、plugins、scripts、skills 搜索 `<details\b|<summary\b|<DisclosureSummary`，排除测试、静态文本与 CSS。以 TSX 打开标签计数，共 **53 处**，其中 51 处产品界面和 2 处文档组件。共享 `packages/ui/src/components/ui.tsx:121` 的 summary 渲染器不重复计数，替换使用方后移除孤立实现、样式及选择器。解析器 details-accordion-promoter、内置 Markdown 序列化和 fixture 属于内容协议。X 删除噪音，D 统一按钮披露，P 锚定浮层，R 结构化属性或行操作，K 保留作者内容。每行归属见[计划](plan.md)。

| 位置 | 处理 |
|---|---|
| `packages/editor/src/vendor/open-knowledge/app/src/editor/components/Accordion.tsx:26` | K 用户正文折叠块 |
| `packages/editor/src/vendor/open-knowledge/app/src/editor/components/Callout.tsx:118` | K 用户正文提示块 |
| `packages/ui/src/components/Dialog.tsx:322` | D 高级字段，保留校验焦点 |
| `packages/workbench/src/AutomationPlanFields.tsx:434` | R 只显示限制操作的具体原因 |
| `packages/workbench/src/AutomationPlanFields.tsx:439` | X 技术字段移出业务面 |
| `packages/workbench/src/gateway/GatewayModule.tsx:162` | D 能力测试器是显式工具，保留权限和结果 |
| `packages/workbench/src/gateway/SshHostGrants.tsx:225` | R 各主体实际权限，拒绝原因直读 |
| `packages/workbench/src/settings/AboutPage.tsx:85` | D 第三方声明，保留完整文本 |
| `packages/workbench/src/settings/HostAccessPage.tsx:123` | D 高级选项 |
| `packages/workbench/src/settings/HostAccessPage.tsx:296` | X 不常显技术 ID，保留按需核对指纹 |
| `plugins/automations/src/ui/NewPlanDialog.tsx:56` | P 从模板填入 |
| `plugins/automations/src/ui/NewPlanDialog.tsx:317` | D 更多动作选项，错误自动展开 |
| `plugins/automations/src/ui/OccurrenceDetail.tsx:91` | R 运行结果摘要与逐项回执，失败动作直达 |
| `plugins/automations/src/ui/PlanDirectory.tsx:682` | X 计划编号和修订仅内部校验 |
| `plugins/homecli/src/ui/HcMachinesDialog.tsx:299` | R 机器摘要、状态和行级删除，维护用 P |
| `plugins/homecli/src/ui/HcMachinesDialog.tsx:586` | D 近期终端 |
| `plugins/homecli/src/ui/HcRuntimeStatus.tsx:90` | X 日常页隐藏诊断，保留可复制脱敏错误 |
| `plugins/homecli/src/ui/history/HistoryDetail.tsx:117` | D 原始记录按需读，保留隐私提示 |
| `plugins/homecli/src/ui/LaunchMenu.tsx:289` | D 启动选项，复开保留输入 |
| `plugins/homecli/src/ui/WorkbenchSpaces.tsx:429` | D 已隐藏 Space 与恢复入口 |
| `plugins/inbox/src/ui/InboxModule.tsx:112` | X 插件整删 |
| `plugins/ledger/src/ui/Backups.tsx:265` | R 导入来源时区，区别业务日 |
| `plugins/ledger/src/ui/Records.tsx:480` | P 更多筛选，回显已选数 |
| `plugins/ledger/src/ui/Recurring.tsx:210` | D 期次与回执 |
| `plugins/ledger/src/ui/ReportCharts.tsx:53` | D 图表对应数据表与评分依据，键盘可读 |
| `plugins/ledger/src/ui/ReportCharts.tsx:105` | D 图表对应数据表与评分依据，键盘可读 |
| `plugins/ledger/src/ui/ReportCharts.tsx:163` | D 图表对应数据表与评分依据，键盘可读 |
| `plugins/ledger/src/ui/ReportCharts.tsx:220` | D 图表对应数据表与评分依据，键盘可读 |
| `plugins/ledger/src/ui/ReportCharts.tsx:256` | D 图表对应数据表与评分依据，键盘可读 |
| `plugins/ledger/src/ui/ReportCharts.tsx:294` | D 图表对应数据表与评分依据，键盘可读 |
| `plugins/ledger/src/ui/Reports.tsx:225` | D 每日收支数据表 |
| `plugins/mail/src/ui/mail-html.tsx:86` | D 正文引用，不改来信原文 |
| `plugins/mail/src/ui/MailAccountDialog.tsx:504` | D 收发服务器，自定义时直接显示 |
| `plugins/mail/src/ui/MailAccountDialog.tsx:522` | P 配置指南 |
| `plugins/mail/src/ui/MailAiSettings.tsx:75` | D 邮件 AI 设置 |
| `plugins/mail/src/ui/MailCacheSettings.tsx:42` | D 邮件缓存 |
| `plugins/mail/src/ui/MailComposer.tsx:518` | R 地址与主题，紧凑模式按需展开 |
| `plugins/mail/src/ui/MailDraftPlans.tsx:24` | R 定时发送，接计划编辑 |
| `plugins/mail/src/ui/MailOutbox.tsx:127` | X 技术详情，保留失败原因及重试 |
| `plugins/mail/src/ui/MailReader.tsx:33` | D 引用与签名 |
| `plugins/mail/src/ui/MailSubsetSettings.tsx:159` | D 邮件备份和恢复 |
| `plugins/mail/src/ui/MailSyncSettings.tsx:29` | D 同步设置 |
| `plugins/mail/src/ui/MailSyncSettings.tsx:42` | D 按账户配置 |
| `plugins/notes/src/ui/KnowledgeJobs.tsx:158` | X 技术详情，保留当前步骤、错误和重试 |
| `plugins/notes/src/ui/KnowledgeSearch.tsx:498` | X 技术详情，保留匹配来源 |
| `plugins/notes/src/ui/KnowledgeWiki.tsx:246` | X 技术详情，保留来源与更新时间 |
| `plugins/ssh/src/ui/ConnectionWorkspace.tsx:120` | D 连接日志，故障时直达并脱敏 |
| `plugins/ssh/src/ui/SshModule.tsx:864` | X 技术详情，摘出用户可修复的原因 |
| `plugins/ssh/src/ui/SshModule.tsx:888` | X 技术详情，摘出用户可修复的原因 |
| `plugins/ssh/src/ui/TerminalActions.tsx:64` | P 终端动作，焦点回触发点 |
| `plugins/tasks/src/ui/TaskDetail.tsx:384` | X 删除源文件与取数状态 |
| `plugins/tasks/src/ui/TaskGraphView.tsx:392` | D 查看连线，保留定位和可访问列表 |
| `plugins/versioning/src/ui/conflicts/ConflictView.tsx:325` | D 三方比较的基线，保留内容选择 |

## 时间、标题与开发字段

`plugins/automations/src/shared/schedule-summary.ts:29–61` 拼 shortOffset 与 cron zone，`packages/ui/src/components/ScheduleSummary.tsx:65` 又写 UTC。TaskReminderPlans:75、TaskDispatchPanel:285、PlanPreviewSave:82 用系统语言，TaskDispatchPanel:134,212 缺 zone 时退 UTC。相同的 instant 因此以多种方式出现。入口改用 `settings.get` 的 dateTime.zone 与 WorkbenchTimeZone 的有效状态，规则见[统一时间](spec.md#v)。

下列是日期格式化、显式时区和字面量复查点（含正常用法）。对用户可见 instant 一律应用统一策略。MonthCalendar 与 DateFields 的纯日期内部基准、WorkbenchTimeZone 选项、账本 Backups/ImportWizard 的第三方来源时区不能盲删。SshHostGrants:254,293–294 涉及权限真实到期边界，保留后端绝对失效时刻，按 Vault 投影并明确展示生效截止时分。不可只去括号后改变授权时长。

- `packages/ui/src/components/DateFields.tsx:197,206,315,437`
- `packages/ui/src/components/MonthCalendar.tsx:63,64,65,132`
- `packages/ui/src/components/ScheduleSummary.tsx:65`
- `packages/workbench/src/PlanPreviewSave.tsx:82`
- `packages/workbench/src/gateway/McpSourcesPanel.tsx:400`
- `packages/workbench/src/gateway/SshHostGrants.tsx:254,293,294`
- `packages/workbench/src/health/HealthModule.tsx:68`
- `packages/workbench/src/home/HomeModule.tsx:313`
- `packages/workbench/src/settings/HostAccessPage.tsx:305`
- `packages/workbench/src/settings/StoragePage.tsx:288`
- `packages/workbench/src/settings/WorkbenchTimeZone.tsx:26`
- `plugins/homecli/src/ui/HomecliSettingsPage.tsx:31`
- `plugins/homecli/src/ui/WorkbenchSpaces.tsx:54,55`
- `plugins/homecli/src/ui/history/HistoryDetail.tsx:104`
- `plugins/homecli/src/ui/history/HistoryPanel.tsx:48,337,338`
- `plugins/mail/src/ui/MailPresentation.tsx:15,16`
- `plugins/notes/src/ui/HomeWidget.tsx:89`
- `plugins/notes/src/ui/KnowledgeAgent.tsx:163`
- `plugins/notes/src/ui/KnowledgeJobs.tsx:139,144,149,154`
- `plugins/notes/src/ui/KnowledgeLifecycle.tsx:273`
- `plugins/notes/src/ui/KnowledgeMemory.tsx:1327`
- `plugins/notes/src/ui/KnowledgeWiki.tsx:26`
- `plugins/notes/src/ui/viewers/FileViewer.tsx:64,113`
- `plugins/notes/src/ui/viewers/ImageAndUnknown.tsx:283,341`
- `plugins/safe/src/ui/SafeModule.tsx:420`
- `plugins/ssh/src/ui/AuthenticationDialog.tsx:120`
- `plugins/ssh/src/ui/Authorizations.tsx:108,200`
- `plugins/ssh/src/ui/ConnectionWorkspace.tsx:125`
- `plugins/ssh/src/ui/FilePropertiesDialog.tsx:6`
- `plugins/ssh/src/ui/FileTable.tsx:20,22,183`
- `plugins/ssh/src/ui/FilesPanel.tsx:668`
- `plugins/ssh/src/ui/HostOverview.tsx:259`
- `plugins/ssh/src/ui/MonitorSidebar.tsx:46`
- `plugins/ssh/src/ui/ReconnectSchedule.tsx:8`
- `plugins/ssh/src/ui/SshModule.tsx:118`
- `plugins/ssh/src/ui/SshSharedTools.tsx:167`
- `plugins/ssh/src/ui/TerminalRecordings.tsx:143,256`
- `plugins/tasks/src/ui/TaskDetail.tsx:25,277`
- `plugins/tasks/src/ui/TaskDispatchPanel.tsx:134,212,285,316,344`
- `plugins/tasks/src/ui/TaskFollowUp.tsx:98`
- `plugins/tasks/src/ui/TaskReminderPlans.tsx:75`
- `plugins/tasks/src/ui/format.ts:14,16`
- `plugins/versioning/src/ui/VersioningModule.tsx:186,349`

| 模块与源码锚点 | 当前结构与处置 |
|---|---|
| shell/AppShell、HomeModule:170–189、MetricsCard、Workspace 标签 | 壳标题、模块标签和页面各有操作。保留窗控和模块切换，建内容归全局 +，欢迎提示可收起。 |
| TasksModule、TaskDetail、TaskEditor | 列表创建与长编辑混排，底部重复提醒。维持三栏，属性直接改，标题和正文只出现一次。 |
| HomecliModule:1731–1781,2357、WorkspaceCanvas:427、workbench-tools.css | Space、路径、工具、目录、标签和 pane heading 串接。终端内容中的 cwd 由程序生成，不改写。只合并宿主重复层。 |
| SSH ConnectionWorkspace 与 workbench.css | 身份、路由、actions 和 session-views 独立伸展，模式进入同一控制行，路由移到连接信息。 |
| PlanDirectory、OccurrenceDetail、NewPlanDialog、SlideDrawer | overlays.css 仅从 0 到 100dvh 加 safe-area，桌面按钮仍占据角落；共用安全矩形，内置计划只读约束直述。 |
| MailModule:652,904,1609、Ledger Records:299、Reports、Recurring | 邮箱导航与时间线功能不同，保留语义压到单行，发件人与主题按行，账本筛选和报表数据按需展开，不删合计。 |
| Notes 及档案、KnowledgeWiki/Search/Jobs、VersioningModule:396,850 | 文档标题与编辑内容保留阅读字级。来源、版本比较路径只保留一次，诊断不混入阅读区。 |
| GatewayModule:276,300,350,384,523、SafeModule:263,387,424、健康、设置与插件中心 | 页面标题和列表工具合行，配置/测试器下沉。保留授权主体、锁定与风险、凭据访问记录及故障处置。去常显原始 ID、JSON、修订、堆栈和重复环境描述。 |

## Orca 固定源码与复用台账

本地 `temp/sources/orca` 的 HEAD 经 git rev-parse 核对。以下为同一提交，单位为 CSS px，Tailwind 常规 text-xs 按 12/16，medium 500，semibold 600，bold 700，leading-4/5 为 16/20。无显式字重的项继承，不声称测得运行时像素。复用 Huhu 的主题、抽屉、表单、分隔器与状态管理，在这些参考结构上做局部适配。

| 来源 | 核对值与范围 |
|---|---|
| [样式与字阶](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/assets/main.css#L43-L52) | 2xs 11/16、3xs 10/14、settings-detail 12.5 × 1.35、settings-heading 15 × 1.4、chat-code 12/16。按根 16px 换算。 |
| [紧凑顶栏](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/assets/main.css#L299-L308) | 间隙与内缩各 6，胶囊 26、拆分标签条 36、窗格头 24、应用头 36。另见 L2623–2625 和 L2832–2846 的 36 高与品牌 12/24、600。 |
| [系统操作](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/app-shell/chrome/TitlebarMainStrip.tsx#L32-L56) | titlebar-tabs、标题栏按钮、独立 window-controls-titlebar-spacer。 |
| [终端工作区](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/terminal/workbench/TerminalTitlebarTabs.tsx) | 由工作区控制器提供标签，不在终端内容上重复工具。 |
| [真实终端标签](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/tab-bar/terminal-tabs/SortableTab.tsx#L208) | h-pill、px-2、text-xs。文件标签也用这组类。 |
| [标签溢出](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/tab-bar/strip/tab-bar-surface.tsx#L129-L223) | 容器窄时隐藏次要控件，新建入口用 26 方形命中。 |
| [终端默认设置](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/shared/settings/default-global-settings.ts#L84-L89) | 字号 14，xterm lineHeight 因子 1，字族与常规字重由参数提供，不能换算成固定 14px CSS 行盒。 |
| [设置页邻接标题](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/settings/navigation/SettingsHeader.tsx#L47-L95) | h-12 的设置头，13px，当前项 font-medium。 |
| [宽设置页例外](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/settings/section-layout/SettingsSection.tsx#L72-L79) | text-2xl font-semibold leading-tight，条件窄版才用 text-settings-heading，不能称桌面全站上限 15px。 |
| [抽屉宽度](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/layout/right-sidebar-width.ts#L4-L47) | 最小 220，保留中间 320，侧置活动栏 40，扣已占空间后限宽。 |
| [状态初值](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/store/slices/right-sidebar/right-sidebar-state.ts#L58) | slice 初值 280。startup/startup-ui-hydration.ts:51 另有 350，不能把初值说成所有用户实际宽度。 |
| [文件](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/file-explorer/panel/FileExplorerRow.tsx#L150-L261) | 行高 26，文件名 text-xs，标记 10px semibold。 |
| [变更](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/source-control/listing/uncommitted-entry-row.tsx#L180-L215) | 名称 text-xs，次路径与冲突说明 11px，增减 10px，状态字母 10px bold。 |
| [历史面板](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/ai-vault/panel/AiVaultPanelHeader.tsx#L82-L94) | 头部 text-xs semibold，说明 11px。 |
| [历史记录](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/right-sidebar/ai-vault/session-list/AiVaultSessionRow.tsx#L197-L252) | 标题 13px medium leading-5，摘要 12px leading-4，最多两行。 |

[视觉映射与尺寸](design.md)　[产品决定](decisions.md)　[验收契约](spec.md)
