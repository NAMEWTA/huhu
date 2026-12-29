# HomeCLI 统一 Herdr 底座与跨插件 AI 执行接口规格（C1）

[总编排](../2026-12-27-huhu-next-architecture-program/program.md) · [分支核对](../2026-12-27-huhu-next-architecture-program/baseline.md) · [交互原型](prototype/index.html) · [走查记录](prototype-review.md)

## 本批交接与行为边界

现有规划有三项对外契约。T02 交付只读历史投影，T04 交付单轮 AI 执行，T05 交付交互式会话。C3 取历史和单轮服务，C4 和 C5 取授权会话。执行取消通过调用者 AbortSignal 传递，超时结果未知先 inspect。自动化如需单轮走 T04。现有定时提示词启动工作区交互会话，走 T05，保留原操作标识和会话回读。人工草稿先提示并保留，自动清理只限本次受控输入。工作目录只决定文件位置，权限和工具限制须独立落实。

2026-12-29 新增[工作台走查](walkthrough.md)与[协作文件契约](collaboration.md)。在 `homecli.herdr` 下增加只读主题进度投影，供 C2 查询、C4 关联和 C5 授权摘要使用。C3 仍只取受权来源与结案事件。协作模式是启动内容，文件记录派发和交回，HUHU 不计算谁应当被模型派遣。

本轮只评审 Change。命令、文件和用户界面描述均为目标。[代码基线](../2026-12-27-huhu-next-architecture-program/baseline.md)与[本机核对](design.md#本机协议核对)区分已具备能力和差距。

## 问题

Huhu 当前的 `plugins/homecli` 与 `packages/herdr-client` 主要面向“交互式终端面板 + Tasks 受控派发”，在两个层面存在核心缺口：
1. **缺少跨插件统一 AI 执行抽象**：业务插件（如旧知识库）被迫各自维护 HTTP 模型客户端，而 `homecli.promptSessions` 又硬编码只服务 `automations`，没有一套清晰、统一的内部 AI 调用面让长期记忆、知识、任务、自动化统一复用本机/远端 AI CLI。
2. **Herdr 运行时封装深度不足**：面对长会话大日志（数十 MB JSONL）、高并发窗格、TUI 粘贴吞回车、关闭面板后列宽回弹 200 列、休眠壳内存/PTY 耗尽、旋转标题刷屏与多机无头机器监控等真实生产痛点，缺少 Alma 已验证的六层虚拟化与治理机制。

## 目标体验

- **对业务插件开发者**：长期记忆、笔记、任务、自动化等任何插件需要 AI 能力时，只依赖 `homecli.ai`（提示词/结构化 JSON 执行）或 `homecli.herdr`（多机交互与受控会话），完全不碰 `herdr-core`、PTY、CLI 二进制路径或 LLM HTTP 细节。
- **对终端与工作台用户**：在本地或多台远端机器上并发运行 Claude Code / Codex / Pi / AGY 时，消息发送绝不静默丢失、面板开关不破坏手机/桌面排版、闲置窗格自动无感休眠并在系统内存或 PTY 吃紧时安全可逆释放、大日志会话秒开且低 CPU 常驻。

先从项目和检出直接打开普通 CLI，主区显示已有标签和现场。左侧聚合“需要你处理”。不要求先建协作主题、选择模式或进入关系图。既有协作提案中的派发、关系图和同号报告留到单独评审。

## 直接操作终端

当前以 [P5 行为清单与固定来源](core-workbench.md)约束场景 2、5、6 和 8 的普通会话入口。场景 6 中的关系图及场景 7 的模式流程暂缓评审，均不阻塞直开 CLI。

1. 工作区树、优先级、待处理、搜索和历史共用选择。点击会话行或按 Enter 直接在所属检出打开 CLI。已挂载就聚焦原标签与窗格，仍在运行但未挂载的终端只建一个标签，按原地址只读连接。再次选择不新增标签、不启动进程。无预览弹窗、眼睛按钮或保留确认。休眠先唤醒，离线展示最后画面，已退出仅打开历史快照，外部终端保持只读。
2. 起点可以是检出行、标签带或空分栏。菜单只列目标机能力与安装状态。取消不产生进程。选择本检出已有的终端只迁移窗格位置，选择启动一次只返回一个新终端。分栏、缩放、改名和换序不改变会话与目录，窄屏仅收起视图。
3. 每个窗格直接显示原生终端。普通终端的输出、工具记录、差异、提问和审批均按 CLI 自己的字符输出展示。去除会话视图切换、独立消息输入框、网页审批和摘要。选择终端不申请写权。显式接管后键盘输入交给原终端，失联或失去控制立即停写，回执未知不重发。文件、变更和历史仍是独立的工作区工具。
4. 标签 ×、标签中键、窗格 ×、菜单“关闭”与标签获焦时的 Delete 一次完成。关闭标签移除整组窗格，关闭单窗格只合并对应分栏。混合外部、运行中、离线、待核对或已退出对象也不弹确认、不要求接管、不触发中断、结束或清记录。归还本视图的控制和订阅。已发指令、未核对回执和进程状态仍可从原对象查回。再次打开同一代际默认旁观。
5. 关闭后台标签保留当前现场。关闭活动标签先回本检出最近访问的存活标签，再选原位右邻、左邻，最后显示空工作区。关闭单窗格优先聚焦相邻存活窗格。键盘关闭后焦点留在标签带，点按关闭后聚焦可见终端。没有终端时焦点交给启动入口。焦点在 CLI 内时 Delete 交给原程序。
6. “结束进程…”只在窗格操作中发起。显示目标机、地址和影响，确认前重新校验权限、后代与代际。外部、无法判断影响、断线、回执待核对时禁止结束，关闭照常可用。中断本轮只影响本轮。
7. 直接复制仿造 herdr-app 与 Orca 的 UX 行为逻辑，按 [HUHU 尺寸和复刻台账](core-workbench.md#宿主尺寸与对照)验收。动作、状态、焦点、取消和恢复都要复现。所有实际调用遵守[同一条 herdr-core 与 hc 路径](design.md#统一调用路径)，工作台与插件不得各起客户端。

## 来源与约束

- 用户 2026-12-29 提议由 Skill 引导协作、工作区展示派生图、共享目录支撑 CLI 自查进度。[行为取舍与待确认范围](../2026-12-27-huhu-next-architecture-program/spec.md#待评审取舍)保留提案性质。
- 用户 2026-12-27 要求：全面学习 Alma 对 `herdr-core` 的统一抽象与接口，重新设计 HomeCLI 架构，统一承载全仓所有插件的 AI 提示词调用，严守插件边界，零历史兼容。
- 普通会话参考 [herdr-app 窗格](https://github.com/herdrdev/herdr-app/blob/51704c84ae953579165ea68210111b4cdb20f0fd/defaults/mods/sheet-pane/main.js)、[Orca 终端面板](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/terminal-pane/controller/TerminalPaneSurface.tsx)与 [Orca 空分栏](https://github.com/stablyai/orca/blob/f4cacbba06cf64c1c922c9570756f008156562b0/src/renderer/src/components/tab-group/landing/SplitPaneLanding.tsx)。侧栏点击行为按用户最新批注直接定位。
- 参考源码（固定提交）：
  - Alma `df7b74cbd`：`electron/herdr/{core-client,core-snapshot,core-status,submit,sleep,restart,hold-park,snapshotDelta,core-machine,worktree}.ts`、`server-go/internal/herdrtranscript/linesback.go`、`server-go/internal/herdr/{corerest,ptyroom,corelost}.go`。
- 项目硬约束：
  - 根 `AGENTS.md`：零兼容直接替换；开发期只跑定向单测。
  - `dev-huhu-mode`：只连宿主官方 `hc`（不随包分发）；与 `plugins/ssh` 严格独立；**不为外部 Agent CLI 写入全局配置或安装 Hook**。
  - `oxlint` `huhu-scheduling/no-private-periodic-timer`：定期治理动作统一复用受控调度入口或明确豁免的连接/租约心拍。

## 影响关系

- **直接消费者**：
  - C3 `plugins/memory`：消费 `homecli.ai`（记忆提取、两阶段去重、睡眠综合、Wiki 蒸馏、Query Rewrite）与 `homecli` 历史读取。
  - C4 `plugins/tasks`：消费 `homecli.herdr`（四维多机目标列表、受控派发、统一 `respond`、停止与对账）。
  - `plugins/automations`：从旧 `homecli.promptSessions` 迁移至 `homecli.ai` / `homecli.herdr`。
  - C2 `packages/agent-surface`：通过 `homecli.herdr` 提供精简 `sessions_list` / `sessions_interact` 右轨工具。
  - C5 Android 只读会话摘要与获权动作。现有 Web 与桌面各自受 WebSocket 入口及桌面专属能力限制。
- **现有操作保留**。按[影响与复用](design.md#影响与复用)核对机器、Space、工作树、分栏、历史、模板、控制租约、未读完成、任务关联、停止及异常回读。
- **受影响文档与验证**：`.agents/skills-hub/dev/notes/context/agent-launch.md`、`plugins/homecli/test/*`、`packages/herdr-client/test/*`。

## 场景与行为契约

### 场景 1：插件通过 `homecli.ai` 执行结构化提示词
- 条件：Vault 已启用 `homecli` 且配置了至少一个可用 AI CLI 目标（各插件设置页可按与 HomeCLI 统一的选项指定默认 AI CLI，未指定时继承 HomeCLI 默认配置）；调用方（如 `plugins/memory`）传入 `workingDirectory`（本插件的 Vault 持久化目录，如 `<vault>/.huhu/memory/`）、可选 `targetOverride`、`system`、`prompt`、Zod `schema`、`operationRef`、`timeoutMs` 与 `signal`。
- 行为：调用 `homecli.ai.completeStructured(req)`。
- 结果：
  1. HomeCLI 按「调用方 `targetOverride` → HomeCLI `profile` 路由 → HomeCLI 默认 AI CLI」解析目标，以 `workingDirectory`（严格限制在 `<vault>/.huhu/<plugin-id>/` 边界内）作为工作目录，经 AI CLI + `herdr-core` 在隔离无头受控上下文中执行，返回经宽容 JSON 解析 + Zod 校验的强类型对象，并记录 `provider`、`model`、`durationMs`、`usedFallback`；
  2. 以相同 `operationRef` 重复调用且原结果有效时直接复用原回执，不重复执行。
- 重要边界：
  - `signal` 中止或超过 `timeoutMs` 时停止等待并请求取消本次受控执行。确认终止与结果未知分开返回。未证实未提交前 `retryable=false`，按原 `operationRef` 查回执，不能另选目标重发。
  - 输出无法满足 Schema 或包含敏感凭据回显时返回 `{ ok: false, reason: "schema", retryable: false }`；
  - 未配置可用目标或 `homecli` 离线时返回 `{ ok: false, reason: "unavailable" }`，绝不静默伪造空结果。

### 场景 2：可靠投递与屏幕弹窗应答（`submit` + `ensureSubmitted`）
- 条件：用户或插件通过 `homecli.herdr` 向在线交互式 Agent 窗格发送普通文本、多行内容或 `/slash` 斜杠命令。
- 行为：执行投递协议。
- 结果：
  1. 先核实会话代际、写入主体、输入租约和当前问题。有人工草稿、恢复选择器、未解决的阻塞或正在写入的其他主体时保留文本并解释原因。只允许清理本次受控操作能证明归属的残留。
  2. 官方 `terminal.send` 承接可安全追加的普通输入，遵守草稿等待与阻塞拒绝。需要特殊输入的适配器才使用经过验证的单行 `/slash` 逐字输入与 Windows 多行转换。不得在多条路径重复投递。
  3. `ensureSubmitted` 在 1500ms 窗内核对本次输入。仅提供方明确证实同代同轮尚未提交、内容属于本次操作且仍独占输入时，允许最多 3 次补 Enter，每次间隔复核 1200ms。屏幕文本、粘贴占位符或超时本身不足以补敲。审批、原始按键与未知结果绝不自动补发。
  4. 只有可核实受理才返回成功，已知未交返回 `not_submitted`。不确定返回 `unknown` 并保留草稿，先查原操作回执。若无可靠回执，带用户返回现场核实。
- 重要边界：若窗格处于 `sleeping` 或 `resting` 态，投递前自动同步执行唤醒流程并在 `60s carry()` 保护窗内保持标题与历史不闪空。

### 场景 3：60 MB 大日志倒序扫描与三层状态仲裁
- 条件：某 Agent 窗格的原生 JSONL 会话文件体积达到数十 MB 且包含大段 Base64 工具输出；窗格当前在屏幕弹出交互审批菜单。
- 行为：状态同步器评估该窗格状态。
- 结果：
  1. `LinesBack` 以 2 MB 分块从文件尾部倒扫，自动跳过单行超 32 MB 的巨型行，命中最新有效步态行即停；增量读取记录字节偏移与前 256 字节指纹防重写，结果缓存上限 8192 条；
  2. 分别保存根 OSC 原值、受控驱动问题和辅助观察。可靠的实时问题优先提示处理，屏幕菜单与历史尾行仅提供来源明确的“疑似需关注”或输入避让，不覆盖 Core 原值、不从文本生成可执行审批。剔除引用的他机文本与过期回合。无 OSC 时显示“未上报”，禁止要求安装 Hook。
  3. 旋转光标标题变更经 `spinnerless` 剥离比对，纯动画刷新节流至 `1000ms` 并经列表增量 Diff（`upsert/remove/order + seq`）推送工作台。
- 重要边界：单次 Core 超时闪断在 `15s` 宽限期内沿用 `lastRead` 快照，绝不清空用户正在查看的窗格与聊天记录。

### 场景 4：三级资源治理（Active → Sleep → 2MB Rest → PTY Room Archive）
- 条件：用户长期累积了大量闲置 Agent 窗格。仅将由 HUHU 管理、可恢复且核实无在途操作的会话纳入自动治理。外部旁观、活跃派发、待验收、待人处理、活跃后代、未决回执或缺少可信身份的会话均跳过。
- 行为：资源治理器按闲置时间与系统 PTY 水位执行迁移。
- 结果：
  1. 闲置超阈值（默认 30m）且经进程树核验无后台任务（排除 `git fsmonitor--daemon` 等白名单守护进程）时，记录经 `keptFlags` 白名单清洗的重启参数，退出 Agent 进程进入 `sleeping`（保留 Tab 与历史视图）；
  2. macOS/Linux 上休眠满 30 分钟后，原地 `exec /bin/sh` 轻量 2MB 驻留脚本并通过 OSC 7577 写入恢复命令，不改变 PID/Pane ID；
  3. 当系统剩余 PTY 低于 `max(max/5, 96)`（或 Windows 休眠数超过 40）时，按最久未用顺序将休眠窗格归档为独立原因 `reason: "room"` 并**同一原子步骤移出 `sleeping` 集合**；
  4. 用户发消息或点击重开时，按清洗后的 `keptFlags` + 对应 `resume` 参数无损恢复原会话（绝不出现 `resume resume` 或重复 `--worktree`）。
- 重要边界：任意扫描失败项均进入退避队列让出扫描名额；macOS 检测到 `herdr-core` 运行于非 `Aqua` 会话时自动提示/重建迁入 `Aqua`，防止钥匙串拒绝登录。

### 场景 5：终端列宽泊车（`ParkedHolds`）与多机/多仓 Worktree
- 条件：桌面关闭某个 90 列 Agent 面板后，移动端或远程桌面再次查看该窗格；或用户在包含多个子 Git 仓的父目录创建 Worktree。
- 行为：关闭视图并触发 Worktree 创建。
- 结果：
  1. 关闭桌面视图时将终端尺寸 hold 泊车进 `ParkedHolds`（LRU 上限 32），阻止 `herdr-core` 回弹至 `200×120`；移动端仅在软键盘弹起打字时临时借用尺寸，收起后精确归还；
  2. 多仓父目录创建 Worktree 时为所有子仓拉出同名分支并复制协作引导文件，1 分钟内复用 `FETCH_HEAD` 跳过重复 `git fetch`，每步推送 `STEP` 进度；新 Worktree 自动折叠回父项目工作区。

### 场景 6 工作区与关系看板

1. 用户打开多个本地项目，或定位已配置机器上的 Space。按当前库、机器、已保存 Space 和检出归属展示现场。树行显示 CLI 图标、角色或简短任务、文字状态和同排操作。保留未归类、手工归属、工作树、离线及历史入口。动态发现子节点时不更改前台选择。
2. 用户在工作区内打开 Agent 看板。默认按核实的 `parent` 画派生森林。切换任务依赖时按同一主题的派发身份和显式前置画 DAG，不能把多个回合压为一个终端节点。消息、等待与返工可成环，只在有来源的活动记录里标明发起者、对象与时间。无来源则不显示。两种图都可缩放、聚焦、多级展开，并提供同等信息的可操作列表。
3. 启动或重连从 `events.subscribe` 的初始快照接增量，轮次、状态和进程分别显示。断线立刻撤销写权，15 秒仅保留只读现场。新快照缺父、错代、乱序、跨机同号、同名或循环时不串联、不重复、不隐藏有权节点。只读进度不触发唤醒。
4. 对照 [W1、W3、W7](walkthrough.md) 验证相同对象、筛选、排序、窄屏和键盘返回。停用 HomeCLI 取消订阅与写权，不结束用户共享 Core。

### 场景 7 模式启动与共享派发

1. 在既有启动菜单按目标机探测 CLI，保留模型、参数、环境、工作树与会话设置。单人为默认。新协作从 Team、Swarm、Plan–Executor、Supervisor 或自定义模式选一项，预览来源、版本、授权范围、预算和共享位置。确认只启动根会话，后续由 Agent 依照 [模式约定](walkthrough.md#四种协作模式共用的约定)组织。未支持的目标明确解释限制，不能无声降级成单人或替换 CLI。
2. 内置模式随产品只读提供。用户可在明确选定的本机目录以 `<mode-id>/SKILL.md` 新建、编辑并重新加载模式，或另存内置模式副本。由宿主读取并校验范围、ID、修订和正文，拒绝重名覆盖、越界链接、无效内容与并发覆盖。仅把正文当作提示内容，模板不得指定执行程序、权限或环境。停用或改写不改变进行中的版本。删除自定义项须核对影响和确认，保留历史和用户项目文件。
3. `hc --skill` 是获取当前操作指南的独立命令。主 Agent 收到目标、模式版本、读取指南与共享文件的指引。派发单传递本轮角色、所需规则和可达路径。不得假设子终端自动继承上下文。正式派单先有完整地址和 task，清单发布后才送路径，模板首信与正式派单不能各送一次。
4. 每个成员都能按[同一份进度](collaboration.md#cli-与看板读取同一进度)读取自身和有权同组成员的当前派发、交回、角色、阻碍与最后核对时间。缺文件、指针冲突、写入中断、同号回告、挂载差异、换人、重启与撤权遵守[发布与恢复约定](collaboration.md#从派发到恢复)。不为运行中间状态另建业务任务或另写可编辑 TSV。

### 场景 8 从提醒到接管

1. “需要你处理”只聚合有权且仍有效的人工阻塞。按会话代际与阻塞发生标识去重，`permission / question / auth / 未细分` 分别提示。相同回合可以发生多次阻塞。未读完成、进程失败、派发受阻和辅助观察各有去处，不能互相结清。
2. 从树或提醒直接进入原终端。普通会话执行[直接操作终端](#直接操作终端)，读取授权范围内的原始现场。后续关系图也复用同一选择。派发关系、目录、主题文件、URL 和标签不提升权限。旧页面不能向新一代进程发按键。
3. 普通提问、审批与登录留在 CLI。接管后按当前终端实际支持的方式作答。现场、问题或控制权已变化时不补发旧按键。原有受控任务仍按问题 ID 走 `respond`，不可经普通终端绕过。
4. “中断本轮”和“结束会话”是不同操作。结束前列出影响与不确定项，核对随父退出关系和每个对象权限，确认后回查。未知影响不允许直接结束整支，已结束进程仍可查证据。任务运行按原停止回执查，关闭检视只释放视图。具体权限和失败对照见[输入与停止](design.md#输入与停止)。

对照 [W2、W4–W6 和监督模式实例](walkthrough.md) 走完整闭环。

## 验收

- [ ] `packages/herdr-client` 通过二进制帧流控（> 256 KiB 长历史零截断）、`\x1b[?9001` 重绘哨兵、DECCKM 光标模式按键与 macOS `Aqua` 检测单测。
- [ ] `LinesBack` 对 60 MB 夹具（含 >32 MB 巨行与截断重写场景）倒序解析耗时 `< 50ms`，增量追加耗时 `< 5ms`，8192 缓存无震荡驱逐。
- [ ] `submit` + `ensureSubmitted` 夹具测试覆盖保留人工草稿、仅清理本次残留、未知不补发、`/slash` 逐字敲入、弹窗避让、长粘贴补敲 Enter 1–3 次成功以及持续滞留返回 `not_submitted`。
- [ ] 三级资源治理单测覆盖 `Active → Sleep → Rest → room 归档 → Wake` 完整状态机，证明无 PM-511 复活死循环、无 PM-510 名额饿死、`keptFlags` 不产生重复 `resume`/`--worktree`、`60s carry()` 唤醒不闪空。
- [ ] `HomecliAiService` 契约测试证明：① 结构化输出经 Zod 校验返回强类型；② 同一 `operationRef` 重试复用原回执；③ 仅在确认未提交且可重试时启用兜底，403 不换目标。④ 取消和超时区分已终止与结果未知。
- [ ] 既有定时提示词经 `homecli.herdr` 在目标 Space 启动交互会话并按原键回读。`HomecliExecutionService` 契约测试覆盖四维目标查询、派发、统一 `respond`（屏蔽 `native_deferred` / `normal` / `steer` 差异）、`inspect` 对账与多机远端 `lookScript` 4MB 分片镜像。
- [ ] 全仓确认零外部 Agent Hook 注入，与 `plugins/ssh` 零配置耦合，且 `plugins/homecli` 的内部 UI RPC 与对外服务边界清晰。
- [ ] 场景 6–8 覆盖工作区、树、启动、自定义模式、看板、状态、详情、控制八项。逐一验证[走查稿](walkthrough.md)及[共享目录样例](collaboration.md)，并在[组合场景](../2026-12-27-huhu-next-architecture-program/spec.md)核对 CLI、任务、记忆和 Android。

## 实现决定

- 契约文件放置于 `packages/contracts/src/homecli-ai.ts` 与 `homecli-execution.ts`，供 C2/C3/C4/Automations 仅依赖 `@huhu/contracts` 消费，避免插件间产生直接包依赖循环。
- **已确认执行红线（2026-12-27）**：`homecli.ai` 所有档位（`fast` / `utility` / `primary`）**严格仅经由 AI CLI + `herdr-core` 执行**，严禁引入直连 LLM HTTP API 旁路；低延迟场景采用温热隔离只读会话复用与快速模型档位。
- 彻底删除旧 `homecli.promptSessions` 私有接口，统一由 `homecli.ai` 与 `homecli.herdr` 承接。
- 列表状态推送统一引入 `snapshot_delta`（`upsert/remove/order + seq`），失步时客户端自动全量重载快照。
- `homecli` 左轨 UI 能力与服务层解耦，右轨只由 C2 `packages/agent-surface` 暴露 `sessions_list` 与 `sessions_interact`（配合安全审批防线）。

## 验证决定

- 真实入口：`packages/herdr-client` 协议测试、`plugins/homecli` 引擎单测、隔离临时 `herdr-core` 集成测试及 `plugins/automations` 迁移回归测试。
- 按[计划](plan.md)选择改动直接影响的单文件测试，必要时由 Lead 在当前环境补对应 E2E。
- 重要回归风险：Windows Named Pipe 与 ConPTY 行为差异、macOS `Aqua` 探测在非 macOS 平台的条件编译、隔离受控目录与用户全局 `~/.codex`/`~/.claude` 冲突校验。
- 环境限制：macOS `Aqua` 实机与远端裸机 SSH Mesh 完整实测受本机 Windows 环境限制，本机用严格契约夹具验证协议与状态机，实机核验留待对应平台 CI/验收主机。

## 范围之外

- 不在 C1 内删除 `plugins/notes` 里的 `KnowledgeModel` 或 `packages/kernel/src/model-transport.ts`（归属 C3 一次性清除）。
- 不实现任何直连外部 LLM HTTP API 的旁路客户端。
- Swarm 是 C1 的协作 Skill。C1 提供工作区内的关系看板，不新增独立产品模块或常驻编排服务。人机业务任务、五列看板与人工结案归 C4。
- 不引入任何外部 Agent 全局 `PreToolUse` Hook。

## 现状证据

- 2026-12-29 重核见[影响与复用](design.md#影响与复用)。下列为 12 月 27 日原始定位。
- `packages/herdr-client/src/client.ts`：`HerdrClient`、`attachTerminal`、`subscribeEvents`；观察于 `8a90cb28b`（2026-12-27）。
- `plugins/homecli/src/engine/index.ts`：`apply`、`homecli.promptSessions`（L379–L423）、`registerControlledProviders`；观察于 `8a90cb28b`（2026-12-27）。
- `plugins/homecli/src/engine/controlled-provider.ts`：`ControlledProviderDriver`、`overlapsGlobalAgentConfig`；观察于 `8a90cb28b`（2026-12-27）。
- `plugins/homecli/huhu-plugin.json`：当前 113 项注册能力与 `defaultEnabled: false`；观察于 `8a90cb28b`（2026-12-27）。
