# 01 冻结目标身份、功能对照和测量基线验收

**未验证。** 本轮交付为文档。后续按票中列出的动作记录候选版本、输入、实测结果和未覆盖环境。[实施票](../tasks/01-baseline.md)

## 实施记录

**实施完成，待 Lead 验收。** Huhu 对照基线为 `9cfd322c374bad1cd01dea1a8f464e2f78145c22`。已确认原型共 14 个文件，重新计算的 SHA-256 为 `4a87fc9cea86dab9e33034a9a3183e76d6326e8234579dec009cb145f50fc1cd`。表中的“已有”指读到的基线代码，“拟”交由对应票实现。原型中的旅程提供可见交互参考。 [原型确认](../prototype-review.md) · [复用台账](../../../../../../../../docs/upstream/ledger.md#工作台第二波待移植来源)

### 同一场景的身份

两个目标都显示 Space `app`、目录 `/srv/app`、Tab `tab-app`、pane `pane-main` 与裸终端 `t3`。样例故意重复 PID、创建时间和 Codex 原生会话 ID。Ubuntu26 的 pane 是 Task 控制席，box 的 pane 是外部观察席。夹具还提供本机受管 Core、关闭和重连预期，供 02/04/05/06/08 的单测直接导入。 [夹具](../../../../../../../../plugins/agent-cli/test/fixtures/homecli-baseline.ts) · [基线单测](../../../../../../../../plugins/agent-cli/test/homecli-baseline.test.ts)

| 对象 | 当前 Huhu 读写点 | 目标合同与夹具值 |
| --- | --- | --- |
| Vault / Engine / host | 本机 Space 表记录 `machineId`，Engine 同时管身份、鉴权和执行。 | `vault-demo`、`engine-device-demo` 固定。持久化 host 引用分别是 `host-ubuntu26`、`host-box`，机器可重命名。重命名后通过已核对的 host/Core 重解析地址，旧别名不得串到占用该名的新主机。 |
| HC Core | `launch-binding.ts` 用 `hello.core.id` 和协议 generation 标识 Core。 | 同名 session `huhu-demo` 上是 `core-ubuntu26` 和 `core-box`，协议 generation 都是 1。记录 lease 的 endpoint/session、Core ID 和 ownership。协议代次、连接代次和进程代次各有用途。 |
| Workspace / Tab / pane | `SpaceSchema` 存 ID、目录和 revision，布局 `WorkspaceView` 存空间与 layout version，Tab 与 leaf 的绑定指向 Huhu session ID。 | `space-ubuntu26` / `space-box`，绑定 revision 4，布局 revision 7。定位用 Space ID + Tab ID + pane ID。移动、聚焦、隐藏视图仍引用原 session。 |
| Terminal / Session | `SessionRecord.id` 是 Huhu ID；`terminalId` 存 HC 地址，进程凭据为 `address / created_ms / pid`，配合 Core 与 launch attempt 对账。 | `session-ubuntu26` 绑定 `ubuntu26/t3`，`session-box` 绑定 `box/t3`。完整运行身份带 Vault、Engine、稳定 host、Core/session、完整地址、进程代次。裸 `t3` 链接只按来源终端的 machine 解释。 |
| Task / Run / attempt | 执行端通过 `agent.targets.list` 和 `agent.runs.*`，输入所有权在分派记录，provider 回执由受理者核对。 | `task-demo/run-demo/task-attempt-1` 绑定 `session-ubuntu26` 与 `launch-ubuntu26-1`。Task attempt 与 HC 启动 attempt 分开核验；重复请求查询原 run，恢复视图不交付 Task 输入。 |
| 原生历史 | `history/scanner.ts` 在宿主 provider/profile 目录识别原生文件、session 与修订。 | 两机同 Codex/profile/native ID，分别为 `rev-ubuntu26-1`、`rev-box-1` 及不同正文。窗口和游标携带 host/Core、provider/profile、原生 session、来源修订及授权。 |

| 动作 | owned Core 上的作用 | borrowed Core 上的作用 |
| --- | --- | --- |
| 切 Host/Space/Tab、settle、隐藏区域 | 变更视图与订阅。Tab 被主动显示或 Agent 需处理时可恢复。 | 同左。 |
| 退出窗口、切 Vault、释放租约 | 清理本地 attach、订阅和临时连接；受管长期运行继续，已受理 attempt 保留。 | 同时保留外部 Core、其他消费者与远程终端。 |
| 禁用 homecli | 拒绝新调用和委派、清理视图与连接。已受理 attempt 按原身份收尾或待核对。 | 同左。保留所有外部运行，撤销既有派遣授权。 |
| 显式关 pane、Tab、Space | 对当前授权且已核对的活终端解析终止集合，包含受父进程生命周期约束的后代，聚合一次确认。结束的对象直接收起；observer 只收起。 | 同样逐终端检查终止权限。借用 Core 仍存活，外部观察视图只收起，其他消费者不受影响。 |
| park / keep | park 拆掉正式 pane 并关闭 HC keep，活进程继续，子 Agent 回父树；keep 把现有终端放回同机正式 pane 并开启 HC keep。受控 attempt 保留绑定。 | 有终端权限时同左。observer 只收起视图；不能更改 keep。 |
| 断开或移除 HC machine | 针对该 machine 清理连接；移除忘记本地记录，工作区留待绑定。 | 同左。已连接的远端终端和项目文件保留。 |
| 停止或更新 Core | 仅明确授权的维护操作才可停止选定的受管实例。官方更新列共享影响，后续重新核对。 | 退出或故障恢复时只释放连接。官方更新列共享影响，后续重新核对。 |

失联时保留布局、最后输出与“待核对”状态，停用输入并使旧连接回调失效。先做握手、重取订阅快照，再比较原 host/Core/地址/进程证据，匹配才附着并按协商接受首次 paint、当前尺寸与事件。收到 `missed` 或全量事件订阅的意外序号缺口时重取快照，丢弃不高于该快照的事件；服务重启后从新快照开始，服务端过滤订阅的序号跳变可由过滤造成。同址但进程被替换或 Core ID 不符时进入重新绑定，原 attempt 单独对账。明确查到原进程结束时显示结束。所有重连路径都禁止自动重发输入或启动。 [HC 帧与事件](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/README.md) · [Huhu 启动凭据](../../../../../../../../plugins/agent-cli/src/engine/launch-binding.ts)

### §7 动作与协议

下面的 `App` 路径固定在 [herdr-app 7cefd73be2560d98ebe758cd2e9019ca22e611b1](https://github.com/herdrdev/herdr-app/tree/7cefd73be2560d98ebe758cd2e9019ca22e611b1)。`mods/<名称>` 指该版本的 `defaults/mods/<名称>/main.js`，`frame/<名称>` 指 `defaults/frame/<名称>/main.js`。所有 Core 方法和 CLI 映射统一固定在 [HC c0a21b93 OpenRPC](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/hc.openrpc.json) 与 [CLI 映射](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/cli.rs)。应用命令名称见 [App 命令源码](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/commands.rs)。表中“本地 UI”表示该手势由界面处理，其持久化和传输列在同一行。

| §7 行 | HC CLI → JSON-RPC 或帧 | App 固定文件与可见动作 | Huhu 入口、现状与对应票 |
| --- | --- | --- | --- |
| Spaces / 工作区树 | `hc machine ls` → `machine.list`；目标目录和 Git 查询用 `hc exec --on <machine> -- …` → `machine.exec`；布局用 API `doc.get/set`。显式关闭才用 `hc kill` → `terminal.kill`。 | `mods/spaces`、`src/mirror_sync.rs`。按 machine 分组，显示 cwd/分支/repo/worktree，创建、改名、排序、选择、空态、错误、默认本机，关闭时列作用范围。 | 已有 `AgentCliModule.tsx`、`spaces.ts`、`workspace-layout.ts`。拟按 host 分区、布局 CAS、分组、新建及关闭。04/07/08。 |
| Tabs / Pane | `hc run` → `terminal.run`；`hc attach` → `terminal.attach`，附着的 RESIZE/FOCUS 帧；`hc kill` → `terminal.kill`；布局持久化用 API `doc.get/set`。选择、settle/揭开、zoom、交换和预览由本地 UI 处理。 | `mods/tabs`、`mods/pane`、`src/window.rs`。Tab 改名/重排/settle/恢复，四向与中心落点、跨 Tab、嵌套、聚焦、方向跳转/交换、比例与 zoom。 | 已有 `WorkspaceCanvas.tsx` 递归布局、四向落点、局部分隔条预览、zoom。拟接 U01 标签栏，补中心/跨 Tab、方向操作和关闭合同。07/08。 |
| Agents / Peek | `hc ls/get/events` → `terminal.list/get`、`events.subscribe`；`hc attach --observe` → `terminal.attach`；`hc keep [--off]` → `terminal.keep`；`hc label` → `terminal.label`，只写 homecli 负责的标签。 | `mods/agents`、`mods/peek`、`src/window.rs`。父子树、pin/已读、运行/等待/需处理/结束/未知；临时查看、keep 到同机 pane、park 回树。 | 已有 `sessions.ts`、`waiting.ts` 和历史栏。拟建 Agent 树、未知态、授权的 Peek/keep/park；历史进入 05，界面 07/09，pane 生命周期 08。 |
| New menu / CLI 启动 | `hc templates` → `templates.list`；`hc run --on <machine> --cwd <path>` → `terminal.run`；存在性与版本用 `hc exec --on` → `machine.exec`。 | `mods/new-menu`、`src/window.rs`。点击处的 Host/Space/pane 生效，区分 Shell/Agent，按目标机 CLI 和官方模板启动，高级参数按需展示。 | 已有 `LaunchMenu.tsx`、`detect.ts`、`launch.ts` 与保护启动。拟补目标发现、模板和落点绑定；02/03/04/08/09。 |
| Files | 目录枚举 `hc exec --on` → `machine.exec`；有界读取 `hc file read --on <machine>` → `file.read`。 | `mods/files`。只读目录树与文本/代码预览，明确二进制、过大及机器离线。 | 已有 `WorkspaceFilesDialog.tsx`、`workspace-files.ts` 本机打开/枚举。拟补目标机预览和按需辅助栏。04/09。 |
| Changes | `hc exec --on <machine> -- git …` → `machine.exec`，覆盖状态、diff 与经确认的提交。 | `mods/changes`。显示增删与 diff，提交确认包含目标、分支和实际文件范围，失败保留输入。 | 已有 `ReviewPanel.tsx`、`review.ts` 的 diff 及评论。拟补工作区 Git 状态、目标机提交及选中文件。04/09。 |
| Worktree | `hc exec --on <machine> -- git worktree …` → `machine.exec`；打开关联 Space 时用 `doc.get/set`。 | `mods/worktree`、`mods/spaces`。列出、创建、打开和移除，删除前展示脏修改、未推送内容和受影响终端。 | 已有 `WorkspaceWorktrees.tsx`、`workspace-worktrees.ts` 本机 list/create/open。拟补目标执行与移除确认。04/09。 |
| Machine 管理 | `hc machine add/ls/login/rename/rm` → `machine.add/list/connect/rename/rm`。官方 `hc machine update` 是 CLI 专用复合动作。断开视图释放订阅，无对应的 `machine.disconnect` RPC。 | `mods/machine-add`、`mods/spaces`、`src/window.rs`。添加/状态/登录恢复/升级/改名/移除；需要人工应答的 add/login 用可见终端。界面展示 OS、架构、连接原因、logout 保活三态。 | 现有 Core 状态以宿主为对象。拟新增 HC machine 列表和官方命令，支持 OpenSSH Host、user/port、ssh://、`--via`、`--session`、`--temp`。02/03/04/07/09。 [现行边界决定](../decisions.md) |
| 终端栏 / 侧面列表 / 状态 | `hc ls/get/events` → `terminal.list/get`、`events.subscribe`；`hc attach` → `terminal.attach`。切换视图不发 run。 | `mods/terminals-bar`、`mods/terminals-pane`、`mods/workspace-status`、`mods/workspace-chrome`。定位当前终端，预览/正式 pane、cwd/状态与后台需处理提示。 | 已有 Space 侧栏、pane 标题和终端 bridge。拟按已确认原型合成工具栏、状态栏、按需辅助栏及后台提示。07/08/09。 |
| 终端搜索 / 选择 / 剪贴板 / 链接 | 本地搜索、选择、复制和 HTTP/OSC8 无 RPC；输入用 `terminal.attach` DATA 帧，`hc keys` → `terminal.keys`；`hc send` → `terminal.send` 带提交，不能用来插入路径；`hc put` → `terminal.put`，大文件用 `terminal.put_begin`、`terminal.put_chunk`、`terminal.put_finish`、`terminal.put_abort`；文本预览用 `file.read`。 | `docs/commands.md`、`src/links.rs`、`src/terminal/drag_paths.rs`、`src/window.rs`。按终端记搜索，选择键/右键、HTTP/OSC8、文件行号、相对终端地址；拖放/图片上传成功后安全引用路径再插入，无 Enter，拒绝控制字符。 | 已有 `TerminalView.tsx` 与 `terminal-content.ts`，可搜索、选择、复制、处理部分链接。拟补 query 归属、文件/终端链接、文件和图片粘贴能力及不可用态；远端只用官方 HC 目标通道。08/09。 |
| 命令面板 / 快捷键 | 面板、检索、最近项与焦点在本地 UI，命令执行复用本表 RPC；输入走 attach DATA。 | `frame/palette`、`docs/commands.md`、`src/commands.rs`。搜索和最近项，快捷键按活动 pane，保留 IME/终端应用按键。 | 拟接 Huhu 命令入口、作用域和快捷键。07/08/09。 |
| 设置 / 主题 / 字体 / 通知 | 界面偏好无专用 HC 命令；`hc server status` → `server.status`，`hc --version`、`hc update`、`hc machine update` 是官方 CLI；通知使用 `events.subscribe`。 | `frame/settings`、`src/core_bin.rs`、`docs/commands.md`。字体、大小、字重、行高/字符宽、滚动、终端色、通知和主机/Core 更新信息。 | 已有 `AgentSettingsPage.tsx`、Huhu 主题和 `TerminalView`。拟复用设置、通知和设计系统，接宿主维护状态；03/07/09。 |

| §7 适配条款 | 落点与验收归属 |
| --- | --- |
| layout 与区域 | `layout.switch/clone/reset`、区域 `set/show/hide/toggle/resize/select` 映射 Huhu 布局预设和显示偏好，持久化复用 `doc.get/set`。预览可取消，成功按 revision 提交一次。04/07/08/09。 [App 命令参考](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/docs/commands.md) |
| 宿主适配 | 使用 Huhu 工作台、宿主边界及共享组件。GPUI、QuickJS、Rust mod runtime、任意 mod 克隆/打开、独立窗口和 Win98 皮肤不在移植范围；应用反馈、帮助、主题、缩放、更新和通知走 Huhu 对应入口，Core 更新走官方 HC。07/09。 |
| 拖放能力范围 | 同机远端路径可引用，可上传的本机文件/图片用 HC 上传并等成功回执；异机远端拖放、本机目录上传及平台缺失时展示限制。禁用旧 §7 中的 SSH 插件文件传输建议，遵从 11-30 独立边界。08/09。 [App 路径处理](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/terminal/drag_paths.rs) · [现行规范](../spec.md#3-远程工作与来源归属) |
| 模板 | 官方 `hc templates` + `hc run` 提供列举和运行；可视化模板编辑器超出本票。09。 |
| 连接与就绪基线 | `hc connect` 是 stdio 传输入口且可能启动服务，只读发现走 endpoint/宿主文件探测；RPC `hello` 协商 generation/methods/features 后按响应切帧。Linux 本机探针实际有 `automatic_input`、`resize_notifications`、`put_chunks`；跨中继和私有原生输入能力另测。02/03。 [App 发现](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/core_bin.rs) · [Core 协议](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/README.md) |

### 消费者、分发与退出顺序

| 所有者 | 基线调用链 | 本 Change 交接 |
| --- | --- | --- |
| 能力目录、普通 CLI、MCP、桌面、邀请 Web | `agent-cli/huhu-plugin.json`、`engine/capabilities.ts`、`dispatch-capabilities.ts` 供 Engine Registry；`huhu capabilities list`、`huhu call <capability>` 与 Kernel MCP `tools/list`、`tools/call` 使用同一能力源。桌面/Web 走现有宿主桥。 | 能力族冻结为 `homecli.runtime.*`、`homecli.machines.*`、`homecli.workspaces.*`、`homecli.sessions.*`、`homecli.layout.*`、`homecli.history.*`、`homecli.runs.*`。例如 `homecli.machines.list`、`homecli.sessions.launch`、`homecli.history.read`、`homecli.runs.inspect`。02–09 定义各领域请求，10 同批切换装配、描述符、权限、现有调用与帮助，验证发现和调用均按当前授权。旧注册与旧插件数据同批退出。 [CLI](../../../../../../../../apps/cli/src/main.ts) · [MCP](../../../../../../../../packages/kernel/src/mcp.ts) |
| Task | `plugins/tasks/src/engine/index.ts`、`agent-dispatch-executor.ts` 使用 `agent.targets.list` 与 `agent.runs.*`；`dispatch-store.ts` 和 `execution-receipts.ts` 持有输入身份与 provider 回执。 | 06 由 homecli 提供按 machine/Core 核对的目标与运行回执，Task 保留原 Task/Run/attempt、意图、重试入口及生命周期。10 排空在途 attempt，再一次切名。 |
| Automations | `service.ts` 的 terminal 动作调用 `agent.sessions.launch/list/kill/output/release`，`observations.ts` 持有定时观察及 `agent.sessionState`，受保护调用经 `index.ts` 装配。 | Automations 继续所有现有计划的查、改、停、删和审计，homecli 提供目标、运行状态及回执。06 绑定稳定运行身份，10 同批切换调用。 |
| #18 历史 | Agent 插件以 `history/scanner.ts`、`history/transcript.ts` 与 `agent.history.*` 读宿主原生记录。 | #19 05 是 provider/profile、目标机、原生会话与修订、授权分页窗的提供方。#18 M5 是授权、摄取、审核、断点证据的消费者。两边可共用夹具，10 在同一提交更新当时已有的 M5/M10 调用；后到票用新名。 [05 提供方](../tasks/05-native-history.md) · [M5 消费方](../../feature_2026-11-29-issue-18-knowledge-memory/tasks/M05-evidence-ingestion.md) |
| HC 分发与 SSH 私有本机 Shell | `scripts/herdr.lock.json` 锁 0.1.19；`scripts/fetch-herdr.mjs`、根 `fetch:herdr`、CI 和 release 工作流负责拉取；Electron Builder 复制 `resources/herdr`，Desktop `engine-supervisor.ts` 和 `resources/bin/huhu{,.cmd}` 注入 `HUHU_HERDR_BIN`。Agent/Engine 及测试从 `packages/herdr-client` 与此二进制启动，Engine 为 SSH 单独装配 `huhu-ssh-local`、`ssh-local-herdr`。 | 第一，#20 02 删除自己的本机 Shell/PTY 适配与 Engine 消费，证明缺 HC、禁用 homecli 时 SSH 仍能远程工作。第二，#19 03 等第一步进入整合检出再删除下载器、锁、注入、包内 Core 与 CI/验证中只面向随包的用法，改用官方宿主 HC。保留 herdr-client、官方协议术语、上游/历史归档、用户全局 Core 与原生记录、Agent 仍用的 protected launch/native PTY。 [退出前置](../../feature_2026-11-30-issue-20-ssh-workbench/tasks/02-independent-runtime.md) · [宿主替换](../tasks/03-host-runtime.md) |

对 `plugins/agent-cli` 与 `packages/herdr-client` 执行 `rg -n 'ssh\.|plugin-ssh|plugins/ssh|huhu-ssh-local' plugins/agent-cli packages/herdr-client -g '!*.svg' -g '!node_modules'`，无匹配。核对 Engine 装配，`huhu-ssh-local` 由 SSH 取得，Agent 的 Core、目录、终端 bridge 与历史单独装配。目标 homecli 的远程路径只有官方 HC machine/exec/file/attach；凭据与信任由 HC 和用户 OpenSSH 管理。当前静态核对覆盖基线和本次夹具，停用 SSH 后的实际全链路由 02、11 补验。 [Engine 装配](../../../../../../../../apps/engine/src/boot.ts) · [独立边界](../decisions.md)

### 测量口径与用户报告的适配场景

比较基线与候选时固定机器、同一 Vault 副本、终端脚本、Electron/Web 版本、输入样本、主题/字体、窗口、插件容器实测宽度、DPR、HC 版本和网络。记录 Huhu SHA、可执行文件和 daemon 版本、协议代次、OS/内核/架构、CPU/RAM。基线的原随包 0.1.19 另取原生发行路径的基准；候选与基线只有共同支持同一 HC 时才报告同版对比，版本不一致时分别记实况。Linux 先测本机与有界转发两档：本机 Unix socket，及夹具双向每方向 40 ms 延迟、固定种子每 100 个消息丢一次、在持续输出后第 20 秒主动断流 5 秒。丢失/断流按测试桥的消息和断线层记录，禁止把它等同 SSH 真机网络。

| 场景 | 固定窗口 | 采集 |
| --- | --- | --- |
| 1 / 4 / 8 个活动 pane | 使用同样的分栏树和焦点顺序，分别填入每 pane 10,000 行合成 scrollback。预热 10 秒后记录 30 秒静态与 60 秒持续输出两段。持续输出为每 pane 每秒 100 行、每行 128 字节、行号递增。每段重复 5 次，基线和候选交替。 | 依固定轮转在当前 pane 采至少 100 个带标记样本，单调时钟记录输入事件至 xterm 呈现程序响应标记的 p50/p95。记录实际样本数、缺标、重复、错机、错序、积压与重绘恢复。压力段覆盖稳定输出和同档断流，确认其他 pane 的响应。 |
| 分隔条与渲染负载 | 上述每档另做 10 次 1 秒拖动/调整，首尾位置固定；1 pane 用辅助区分隔条，4/8 pane 测内部分隔条。每次同速移动 240 CSS px，留 1 秒间隔。 | 帧间隔 p50/p95，超过 50 ms 的 JS 长任务数与时长，尺寸收敛时间、一次落盘次数与取消后布局。相同显示刷新率下量测。 |
| 冷/热进入、安装及切换 | 冷态已装 HC：每轮重新启动 Huhu、隔离 Core 未启动、保留配置，5 次。热态：先打开过再离开，保留同一 Engine/Core，5 次。分别记录工作区切换、首 paint 与按身份重挂。缺 HC 的官方安装单独跑 3 次，从空隔离安装目录到可读和可输入，各次固定下载条件并记录。 | 点击至 ready、首 paint、首个有效输入，各报告中位和范围；安装拆分发现、下载、安装、握手。重连从网络恢复至权威 paint 和输入恢复，验证无重放。 |
| 资源与回收 | 在同样 1/4/8 pane 各做 20 轮切换或隐藏/恢复、附着/脱离和显式关闭，最后静置 30 秒、每秒采样。 | 分别记录 renderer/Engine/Core 的 CPU 与 RSS 中位/峰值，attach/WS/relay/listener/可见及保活 xterm/临时进程的基线、峰值及回收值；检查保留的 terminal PID 和实际终止集合。 |
| 形成预算 | 02/03 先复测固定 HC 传输/就绪取样，08/11 在同平台、同版本、同条件取得基线和候选的每组 5 次数据。 | 以每档基线重复试验的 p50/p95 中位与波动范围建立阈值。波动用重复试验的中位绝对偏差核对，p95 目标为基线中位加两倍中位绝对偏差；同时记录浏览器帧预算与 50 ms 长任务。缺共同基线的档记录首候选与实际平台预算。重复输入/错机/过期回调改写和残留受管临时进程容许量为零。性能数值由实测填入 11。 |

适配复现按历史用户截图的 Windows 工作区、绑定现有 Space、展示多个 pane、右侧历史默认打开；保持预设窗口后收窄插件容器，依次检查 800×600、1280×800、1920×1080，并记录实测容器宽度。按 100/125/150% 系统缩放、200% 文字放大、跨 DPR 屏幕和浅深主题检查活动 pane 底部、分隔条、键盘焦点、历史抽屉和 IME。源码观察为 `showHistory` 初值 `true`，样式按 viewport 媒体查询在 760px 及以下把历史做成覆盖层；当前分隔条已有局部预览。基线截图显示 Space 按钮组、空 pane 移动控件、常驻历史与两段状态说明。窗口和插件宽度不一致时的实际输入遮挡与性能仍待 Lead 的同状态 Linux 实机对照或用户 Windows 自测。 [用户基线截图](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/source-screenshots/12-homecli-workspace.png) · [上游目标截图](../../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/source-screenshots/13-herdr-app-reference.png) · [源组件](../../../../../../../../plugins/agent-cli/src/ui/AgentCliModule.tsx) · [源样式](../../../../../../../../plugins/agent-cli/src/ui/agent-cli.css)

### 已运行验证

- 夹具及单测提交 `f0aefeff44c1e9f695d71e53e870e90f154cb1e4`。持共享锁执行 `volta run --node 24.22.1 pnpm exec vitest run plugins/agent-cli/test/homecli-baseline.test.ts`，4 项通过，覆盖同名视图定位、同裸地址/PID 的 Core 与进程区分、原进程与同址替换、同名原生历史输入。关闭和重连的预期数据供后续实现票绑定真实行为。
- 持锁执行 `volta run --node 24.22.1 pnpm exec vitest run plugins/agent-cli/test/workspace-canvas.test.tsx`，2 项通过。现有画布在聚焦下方终端时显示底部，重排与缩小后保持聚焦终端可见且不重新挂载。该场景用模拟几何与 xterm 替身。
- 持锁执行 `volta run --node 24.22.1 pnpm --filter @huhu/plugin-agent-cli run typecheck`，退出 0。锁命令前缀均为 `flock /home/wta/projects/huhu/temp/dev/verify.lock`。
- Ubuntu 26.04.1 LTS x64、内核 7.0.0-44-generic。持锁运行 `python3 /home/wta/projects/huhu/temp/dev/2026-11-30-issue-19-homecli/01-baseline/probe.py`，退出 0。宿主可执行文件与两个隔离 daemon 都是 0.1.22、generation 1，实际 `rpc.discover` 与冻结 schema 都列 36 个方法。仓库现有随包 Linux 文件另读为 0.1.19。探针的两个本机 Core 使用同一 cwd 和同名程序，各得到 `t1`，Core ID 和 PID 不同。控制端输入一次，关闭连接后观察端重新附着取到首 paint 和原进程；甲出现一次标记，乙零次。观察端协商 `resize_notifications`，订阅快照返回 seq 3，`terminal.keep(false)` 保留 live 进程，`doc.set` 从版本 0 写到 1 后旧 revision 被拒，甲的 kill/rm 未影响乙。两个隔离服务退出 0，socket、测试 Shell 与探针进程已回收。 [原始探针与日志](../../../../../../../../temp/skills-hub/dev/2026-11-30-issue-19-homecli/01-baseline/)
- 核对原型指纹与复用账、源码矩阵、SSH 依赖边界、Git 白空检查。10 的名称切换与协议功能由对应票实施。

### 未运行或未覆盖

- 真实第二台远程机器、真实 SSH 登录与密钥、Windows/macOS、发布打包 — **未验证（用户自测）**。
- 本票无新增 Playwright spec 或必须单独运行的 E2E。上游实机渲染和 Huhu 桌面/邀请 Web 同态对照、Linux 真实 IME/缩放、1/4/8 pane 性能数据，以及真实 Task、Automations、CLI/MCP 切换，由 02/06/07–11 的对应验收补齐。原型、单测和本机探针的结果不覆盖这些场景。

## Lead 验收

**通过**（2026-11-30，Lead t23z）核对了身份表、owned/borrowed 处置、§7 方法矩阵与测量口径，夹具与单测已提交（f0aefeff、49ce437f、0d74f9b0）。真实远程 HC machine 与性能数值由后续票和用户自测补齐。
