# 工作台 UX 优化与缺陷修复实施计划

**2026-12-16 14:40 用户已确认原型（`248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`）及 Q1–Q6 全部推荐方案，授权激活全 GPT 团队（`huhu-development-gpt.md`）经 Herdr Core 派发开发并发布 v0.0.8（不执行全量测试与 E2E）。** 目标是把快捷新建、任务编辑、计划排期和实际执行连成可验证的流程，并让主画布取回高度。

<a id="shared"></a>
## 共享上下文与接续

- [简报](brief.md) · [反馈原文](source/feedback-index.md) · [代码与 Orca 定位](audit.md) · [决定和 Q1–Q6](decisions.md#open) · [规格](spec.md) · [设计](design.md) · [原型及确认状态](prototype-review.md#confirmation)。
- 对照 main `47cd17f9e0f7c8dd5b6519fcf945cfa38918b79e`。候选原型 SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。按[评审记录](prototype-review.md)复算。用户确认要明确版本和范围，Q1 影响 06、09，Q2–Q3 影响 08–12，Q4 影响 05、15，Q5 影响 02，Q6 影响 09–12。若选择变动先修订事实和受影响的方案、票、原型与指纹。
- 依[根约束](../../../../../../../AGENTS.md)和[环境记录](../../../../context/environment.md)执行。未发布阶段一次替换，旧格式、入口、开关、旧断言、当前说明和弃用资源同批清除。禁止清理用户项目或外部程序数据，历史决定只注明取代。开发从现有组件、契约和审核过的 Orca 片段开始，前端按 zh-modern-web-guidance 先 search 再 retrieve。Electron 用 window.huhuHost，Web 保持可独立启动。
- 确认后由 Lead 核对实际基线、每项直接前置的可恢复提交与可观察结果。进展以各票为准。各票负责同一行为的 UI、接口、宿主、数据、测试、现行知识与导航。行号会漂移，先按符号重新定位。命令为实施时的验证入口，本次没有运行产品测试。

## 切片与直接依赖

| 票据 | 可验收结果 | 需要前票提供的产物 |
|---|---|---|
| [01 共享字阶、时间与抽屉安全区](tasks/01-surface.md) | 在工作台、通用对话框和计划抽屉看到克制字阶、统一库时间和可点击的安全标题区。 | 无 |
| [02 从任意模块直接建任务或速记](tasks/02-create.md) | 全局右上角向下新建，任务与笔记直接落到目标，工作台和对外接口完整移除 Inbox。 | 无 |
| [03 删最早可做时间，保留依赖排序](tasks/03-readiness.md) | 任务无需填写开始门槛，接下来列表只受真实就绪条件影响，内部排序保持稳定。 | 无 |
| [04 详情首项切执行方式，失焦保存与依赖联动](tasks/04-task-edit.md) | 详情切模式、编辑、评论和维护前后关系无需整页保存，冲突可恢复。 | [03](tasks/03-readiness.md) 交付的已去 startAt 的任务读写及就绪结果 |
| [05 提醒属性直接管理排期](tasks/05-reminders.md) | 在任务顶部看齐所有提醒并增改停删，自动化中心以同一 ID 和修订读取。 | [01](tasks/01-surface.md) 交付的 Vault 时间投影、焦点与弹层规则 |
| [06 Agent 与模型同排，解释目录授权](tasks/06-target.md) | 并排选择执行工具和模型，能区分已注册 Space 与任务临时目录，切换不会误用旧授权。 | [04](tasks/04-task-edit.md) 交付的按字段保存、模式锁定及派发前等待写入的接口 |
| [07 任务状态简明，健康中心显示容量](tasks/07-health.md) | 执行卡能区分排队、问答、失败和结果，十项派遣指标集中到健康中心。 | [01](tasks/01-surface.md) 交付的时间与排版规则 |
| [08 Home CLI 双行主区与真实标签关闭](tasks/08-sessions.md) | 文件、变更、历史在可调右栏，打开活会话只出现一个标签。点 × 真正终止，最后一项可关到空态。 | [01](tasks/01-surface.md) 交付的工作台字阶与布局度量 |
| [09 Codex 受控派发后进入唯一可交互会话](tasks/09-codex.md) | 三系统发起 Codex 新建后，任务与 Home CLI 追踪同一运行，可回答、回看、定位及停止。 | [06](tasks/06-target.md) 交付的有效目录引用、切换失效和最终草稿提交、[07](tasks/07-health.md) 交付的尝试、等待与健康投影入口、[08](tasks/08-sessions.md) 交付的唯一标签放置、代际关闭及导航命令 |
| [10 Claude Code 新建、问答与结果回链](tasks/10-claude.md) | 在三系统用 Claude Code 从任务打开受控实例，验证双向结构化流与权限询问，受理证据与同一实例关联。 | [09](tasks/09-codex.md) 交付的生产目标发现、受理与会话投影契约，Codex 端到端样本 |
| [11 Pi 新建、问答与结果回链](tasks/11-pi.md) | 在三系统用 Pi 从任务打开受控实例，验证RPC 提示、问答与停止，受理证据与同一实例关联。 | [09](tasks/09-codex.md) 交付的生产目标发现、受理与会话投影契约，Codex 端到端样本 |
| [12 AGY 新建、问答与结果回链](tasks/12-agy.md) | 在三系统用 AGY 从任务打开受控实例，验证可核验的结构化受理，受理证据与同一实例关联。 | [09](tasks/09-codex.md) 交付的生产目标发现、受理与会话投影契约，Codex 端到端样本 |
| [13 远端机器行直接删除并刷新](tasks/13-machines.md) | 用户能在机器行找到删除入口，确认后树和候选同步，不能删除本机。 | 无 |
| [14 SSH 合一控制栏与可调文件区](tasks/14-ssh.md) | 同一连接切 Shell、并排与全宽文件，终端高度恢复，文件与传输状态不丢。 | [01](tasks/01-surface.md) 交付的标题、尺寸及可访问披露 |
| [15 计划和触发记录可读可改](tasks/15-automation.md) | 计划抽屉打开即见下一次和可执行动作，改期、暂停、查看记录与安全删除形成闭环。 | [05](tasks/05-reminders.md) 交付的共享排期字段、提醒规则与失效协议 |
| [16 邮件阅读、发信与账户配置减噪](tasks/16-mail.md) | 阅读引用、写信、定时发送和设置邮件账户时按需展开，失败仍能找到下一步。 | [01](tasks/01-surface.md) 交付的共享时间、按钮披露和浮层 |
| [17 账本筛选、期次与报表数据可读](tasks/17-ledger.md) | 账本在筛选、备份和图表中保留完整业务含义与键盘访问。 | [01](tasks/01-surface.md) 交付的统一字阶、披露与日期约束 |
| [18 网关、主机和设置显示有效权限](tasks/18-permissions.md) | 用户能直接读到授权主体、到期与拒绝原因，敏感内容不随诊断字段出现。 | [01](tasks/01-surface.md) 交付的库区投影和安全披露组件 |
| [19 知识库、历史与冲突保留可操作内容](tasks/19-knowledge.md) | 知识检索、作业和版本冲突的状态可追溯，作者写的正文折叠保持原意。 | [01](tasks/01-surface.md) 交付的统一披露、日期与标题规则 |

## 依赖图与交接

```mermaid
flowchart LR
  s01["01 共享界面"] --> r05["05 提醒"] --> p15["15 计划与记录"]
  s01 --> a07["07 健康中心"]
  s01 --> h08["08 会话与关闭"]
  s01 --> s14["14 SSH"]
  s01 --> e16["16 邮件"]
  s01 --> l17["17 账本"]
  s01 --> g18["18 网关与设置"]
  s01 --> k19["19 知识与版本"]
  t03["03 就绪"] --> e04["04 编辑"] --> a06["06 执行配置"]
  a06 --> d09["09 受理与 Codex"]
  h08 --> d09
  a07 --> d09
  d09 --> c10["10 Claude Code"]
  d09 --> p11["11 Pi"]
  d09 --> a12["12 AGY"]
  i02["02 新建与速记"]
  m13["13 机器"]
```

确认后的首批候选为 01、02、03、13。图中互不依赖只表示不等待产物，实际启动由 Lead 按资源逐个放行。先排 01 与 03 有利于解锁两条最长路径。有真实 CLI 环境时尽早做 D3 的只读能力核对；发现某家缺少受理协议就单列阻塞，继续可验证的其他项。探测不冒充受控运行。

1. **共享写入。** 01 负责公共样式、时间与覆盖层。02 只移交内容 + 和 Inbox 全链删除。02、03 都涉及任务契约与工具描述，合并由同一人复核。04 负责详情保存和关系，05 持有提醒与共享排期，06、07 分别持有配置和健康。相同 TaskDetail、TaskEditor、NewPlanDialog 与工作台壳的修改逐批合入，在最新合并树复核消费者。无理由把文件交叠升级为产品依赖。
2. **执行归属。** 08 先打通已有会话布局、外部观察和停止。09 负责目标发现到实际可见、输入租约、故障恢复和 Codex 真实闭环，10–12 分别只扩展自己的注册、适配器、状态映射和证明。共同的 dispatch-store、Engine boot、打包入口与测试夹具由集成人逐项合并，不能共享可写 profile 或绕过执行机准入。
3. **验证容量。** 由本机 Lead 统一预留。派发前核对 `hc ls --all`、进程、`git worktree list --porcelain` 和磁盘内存。主检出加额外检出合计最多 4，CLI 总数最多 7。定向单测前至少 12 GiB，重任务至少 20 GiB，相关卷至少 40 GiB 且使用率与 inode 分别不超过 85% 与 90%。共享重任务名额为一。运行时按根规则复测和停机。不得用新增检出、其他代理或不同命令绕过上限，已验收的临时资源及时释放。
4. **校验职责。** 实施者补同票单测和 Playwright 用例，只按票一次运行一个定向单测文件。Lead 在隔离桌面或无头环境逐条执行指定 spec 和命名用例，无法隔离交 CI。按已授权的交付要求决定最终验收套件，在同一候选串行完成，Vitest 最多 3 workers，E2E 1 worker。没有实际平台或真实授权就记录未执行，不以“模拟成功”填充缺失格。

## 需求反查

每行最后一列同时指向责任与验证命令。单票由实施者补断言，跨票由 Lead 在集成版本验证下节旅程。

| 截图与走查 | 目标和判据 | 实施及定向验证 |
|---|---|---|
| [S00 提醒列表](prototype/index.html#S00) | [R](spec.md#r) · 在一行读时间和规则，就地操作，任务底部不再展开编辑器。 | [05](tasks/05-reminders.md) |
| [S01 提醒入口](prototype/index.html#S01) | [R](spec.md#r) · 点击计数看完整列表，零条也能创建。 | [05](tasks/05-reminders.md)、[15](tasks/15-automation.md) |
| [S02 任务属性](prototype/index.html#S02) | [T](spec.md#t) · 删 startAt 全链，order 内部保序。 | [03](tasks/03-readiness.md) |
| [S03 自动保存与依赖](prototype/index.html#S03) | [E](spec.md#e) · 失焦写入，依赖分方向可读、可增删。 | [04](tasks/04-task-edit.md) |
| [S04 活动记录](prototype/index.html#S04) | [E](spec.md#e) · 保留评论和业务操作，删源文件披露。 | [04](tasks/04-task-edit.md) |
| [S05 执行方式](prototype/index.html#S05) | [E](spec.md#e) · 首项直接决定余下表单。 | [04](tasks/04-task-edit.md) |
| [S06 Agent 目标](prototype/index.html#S06) | [A](spec.md#a) · 说明目录归属、作用范围和可用性。 | [06](tasks/06-target.md)、[09](tasks/09-codex.md) |
| [S07 派遣资源](prototype/index.html#S07) | [A](spec.md#a) · 详情只显示这次运行，容量在健康中心统一管理。 | [07](tasks/07-health.md)、[09](tasks/09-codex.md) |
| [S08 派发到 Home CLI](prototype/index.html#S08) | [D](spec.md#d) · 让可用目标能产生可跟踪会话，不支持时提前解释。 | [06](tasks/06-target.md)、[07](tasks/07-health.md)、[08](tasks/08-sessions.md)、[09](tasks/09-codex.md)、[10](tasks/10-claude.md)、[11](tasks/11-pi.md)、[12](tasks/12-agy.md) |
| [S09 终端主区](prototype/index.html#S09) | [H](spec.md#h) · 两行工作区，路径一个来源，工具只占右侧。 | [08](tasks/08-sessions.md) |
| [S10 Pi 会话](prototype/index.html#S10) | [C](spec.md#c) · 授权会话直接打开唯一真标签，变更走工具侧栏。 | [08](tasks/08-sessions.md) |
| [S11 无窗格关闭](prototype/index.html#S11) | [C](spec.md#c) · 关闭有可核实结果，旧选择不会复活。 | [08](tasks/08-sessions.md) |
| [S12 终止并关闭](prototype/index.html#S12) | [C](spec.md#c) · 一次操作终止、核对、移除，受控与外部进程按权属处理。 | [08](tasks/08-sessions.md)、[09](tasks/09-codex.md) |
| [S13 远程连接](prototype/index.html#S13) | [S](spec.md#s) · 合并控制栏，Shell 与 SFTP 不重复占头部。 | [14](tasks/14-ssh.md) |
| [S14 计划与触发记录](prototype/index.html#S14) | [P](spec.md#p) · 避开窗控，按计划权限显示时间与可执行动作。 | [01](tasks/01-surface.md)、[05](tasks/05-reminders.md)、[15](tasks/15-automation.md) |
| [S15 任务与速记](prototype/index.html#S15) | [I](spec.md#i) · 整域删除，直接建任务或普通笔记。 | [02](tasks/02-create.md) |
| [S16 字阶与变更](prototype/index.html#S16) | [V](spec.md#v) · 只保留一个分组头，统一全软件字阶。 | [01](tasks/01-surface.md)、[08](tasks/08-sessions.md)、[16](tasks/16-mail.md)、[17](tasks/17-ledger.md)、[18](tasks/18-permissions.md)、[19](tasks/19-knowledge.md) |
| [S17 删除机器](prototype/index.html#S17) | [M](spec.md#m) · 把已有移除动作放到行上，保留安全确认。 | [13](tasks/13-machines.md) |
| [S18 全局快捷新建](prototype/index.html#S18) | [G](spec.md#g) · 全局同位，保留任务、笔记与记账。 | [02](tasks/02-create.md) |

### 跨应用的 53 处披露

以[审计表](audit.md)的顺序和完整路径为准。下表归属总计 53 处，51 个产品入口和 2 个正文节点。任务完成时对每个位置核对 X/D/P/R/K 的替代或保留结果，不以全仓关键词为零作为目标。

| 票 | 范围 | 数量 | 原文件与行 |
|---|---|---:|---|
| [01](tasks/01-surface.md) | 共享 Dialog | 1 | Dialog.tsx:322 |
| [02](tasks/02-create.md) | Inbox | 1 | InboxModule.tsx:112 |
| [04](tasks/04-task-edit.md) | 任务详情、关系图 | 2 | TaskDetail.tsx:384、TaskGraphView.tsx:392 |
| [05](tasks/05-reminders.md) | 共享计划字段 | 2 | AutomationPlanFields.tsx:434、AutomationPlanFields.tsx:439 |
| [08](tasks/08-sessions.md) | 会话、运行、历史、Space | 4 | HcRuntimeStatus.tsx:90、HistoryDetail.tsx:117、LaunchMenu.tsx:289、WorkbenchSpaces.tsx:429 |
| [13](tasks/13-machines.md) | 机器管理 | 2 | HcMachinesDialog.tsx:299、HcMachinesDialog.tsx:586 |
| [14](tasks/14-ssh.md) | SSH | 4 | ConnectionWorkspace.tsx:120、SshModule.tsx:864、SshModule.tsx:888、TerminalActions.tsx:64 |
| [15](tasks/15-automation.md) | 自动化 | 4 | NewPlanDialog.tsx:56、NewPlanDialog.tsx:317、OccurrenceDetail.tsx:91、PlanDirectory.tsx:682 |
| [16](tasks/16-mail.md) | 邮件 | 12 | mail-html.tsx:86、MailAccountDialog.tsx:504、MailAccountDialog.tsx:522、MailAiSettings.tsx:75、MailCacheSettings.tsx:42、MailComposer.tsx:518、MailDraftPlans.tsx:24、MailOutbox.tsx:127、MailReader.tsx:33、MailSubsetSettings.tsx:159、MailSyncSettings.tsx:29、MailSyncSettings.tsx:42 |
| [17](tasks/17-ledger.md) | 账本 | 10 | Backups.tsx:265、Records.tsx:480、Recurring.tsx:210、ReportCharts.tsx:53、ReportCharts.tsx:105、ReportCharts.tsx:163、ReportCharts.tsx:220、ReportCharts.tsx:256、ReportCharts.tsx:294、Reports.tsx:225 |
| [18](tasks/18-permissions.md) | 网关、设置 | 5 | GatewayModule.tsx:162、SshHostGrants.tsx:225、AboutPage.tsx:85、HostAccessPage.tsx:123、HostAccessPage.tsx:296 |
| [19](tasks/19-knowledge.md) | 知识库、版本与正文 | 6 | Accordion.tsx:26、Callout.tsx:118、KnowledgeJobs.tsx:158、KnowledgeSearch.tsx:498、KnowledgeWiki.tsx:246、ConflictView.tsx:325 |

时间与字阶归同域票。Home CLI 的设置、历史和 Space 归 08，任务普通时间归 04，提醒归 05，执行和跟进归 07，知识库及查看器归 19，网关与保险箱归 18。01 负责共享层、壳、首页、其余模块和最终全仓对表。替换最后一个调用时清理共享旧 summary 和 CSS。保留文档节点、邮件原文、账本来源区及用户内容，与全局 Vault 投影分别验收。

## 完成边界

Lead 在合并版本先复核所有票、已删除能力和共享调用，再按下列场景记录平台、提交、行为、失败与未运行项，不预建 evidences/。

| 组合 | 操作和判据 | 既有入口，按需新增命名用例 |
|---|---|---|
| 01、02、03、04、19 | 从非首页 + 建任务，依赖解锁、编辑保存、速记搜索和切库。旧捕获无入口，原有评论和邮件仍在。 | tests/e2e/workflows/p7-shell.spec.ts、task-journey.spec.ts、p7-knowledge.spec.ts |
| 01、04、05、15 | 同一提醒跨任务和中心改期，跨日、冲突、通知去重，窗控安全，删最后一条后能再建。 | tests/e2e/workflows/automation-tasks-chain.spec.ts、automation-center.spec.ts |
| 06–12 | 按[D1–D4](spec.md#d)逐格完成三系统四家新建。人工发起与扫描各测。追踪同一输入、代际、回合、回答、停止与结果，验证重启和丢回执不多写。 | apps/engine/test/task-dispatch.live.test.ts、codex-dispatch.live.test.ts、task-mcp.live.test.ts 和各系统隔离的真实 CLI。其他 provider 补真实夹具，未支持者列阻塞。 |
| 08、09、13、14 | 关闭最后一个标签、迟到导航、部分终止、远端断线重查；删除测试登记不影响 SSH，传输与缩放保持。 | tests/e2e/workflows/p7-sessions.spec.ts、ssh-workspaces.spec.ts，tests/e2e/agents/homecli-machines.spec.ts，tests/e2e/ssh/workbench-baseline.spec.ts |
| 01 与全部 UI 票 | 复扫审计提及的标题、时间和 53 项。四主题明暗，桌面、独立 Web、窄视口、真实 IME、200% 缩放、触摸、键盘和减少动画。 | tests/e2e/workflows/t3-ui-06-modules.spec.ts、ui09-native-ime.spec.ts、p7-web.spec.ts，配合各模块真实页面 |

完成判断要求用户确认范围内的可见和非可见合同均有实际证据、所有引用可打开、失败可追踪、无残留重进程。平台能力缺口明确列出，任何真实受理、输入所有权或终止证明缺失均不能算对应格通过。当前仅为待确认计划。
