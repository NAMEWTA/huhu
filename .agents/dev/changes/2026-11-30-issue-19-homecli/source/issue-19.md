## 0. 需求结论与本单定位

将现有 Agent CLI 插件整体重构并改名为 **homecli**：以 herdr-app 的工作台行为为主要复刻基线，在 Huhu 内统一管理本地及远程机器上的 Agent CLI、普通 Shell、工作区、终端、原生历史与相关维护操作。所有 Huhu 新增/迁移实现使用现有 TypeScript / React / Node / Electron 技术栈。

本次不是只改显示名称，也不是在旧界面上追加一个服务器选择框，而是同时调整宿主 HC 准备、目标主机身份、连接与进程所有权、交互布局、公共能力及跨插件调用者。

**用户已明确的决定：**

- 名称统一为 homecli。
- 不再由 Huhu 单独下载、锁定版本、随安装包携带和维护一份 Herdr Core。
- 优先检测执行宿主已有 HC；首次真正打开 homecli 时，缺失则自动安装官方 HC，随后继续原操作。
- 主要产品语义与 herdr-app 保持一致，包含远程机器能力；以源码和具体交互为依据复刻。
- Huhu 侧采用 TypeScript，禁止引入 herdr-app 的 Rust / GPUI / QuickJS 原生应用实现。
- 允许破坏性重构，无需旧 API、旧目录、旧插件 ID 或旧数据格式兼容层。
- 本轮只发布完整实施 Issue；本单中的开发、测试和发布项尚未执行。

**术语澄清：**HC 本身仍是官方发布的可执行程序。“不再单独下载二进制”在这里指取消 Huhu 自己的二进制分发体系，改用宿主级官方安装/更新体系；不代表 HC 不需要安装，也不代表将 herdr-core 重写成 TypeScript。所谓“插件”指本仓库 Huhu 桌面/共享 Web 工作台插件，按当前宿主架构实现。

---

## 1. 核对基线、证据边界与既有 Issue

### 1.1 本次读取的版本

核对日期：2026-11-29（Asia/Taipei）。

| 对象 | 核对版本 | 用途 |
| --- | --- | --- |
| Huhu | main，06684d786d9ea84bffbb6814eb4a1f385dc46d5a；根版本 0.0.3-rc.1 | 当前代码、规范、调用者和测试基线 |
| herdr-app | master，7cefd73be2560d98ebe758cd2e9019ca22e611b1 | 桌面工作台功能、交互和 HC 生命周期参考 |
| herdr-core | master，c0a21b938794657b4a1a02325d220c349630ef8d | machine、connect、协议、安装及状态模型 |
| HC 官方稳定发布 | 0.1.22，protocol generation 1 | 本单初始验证目标；来源为官方 core/latest.json |
| herdr-app 官方稳定发布 | 0.1.18，manifest 的 core_min 为 0.1.11 | 只说明上游自身要求，不能照抄为 homecli 的最低支持版本 |
| Orca | cc18af50fe8c2a30fac2b9a1a4687df370dfd97a | TypeScript 分栏、拖拽、终端视图与恢复参考 |
| T3 Code | 213cd2e025cedc4a94b197105a016fb6dbe095f7 | 会话作用域、重连、终端数据流与输入顺序参考 |

发布前 main 从初查的 dea3143313a83911a3339ad4e0201e86f6b96af4 前进到上述 06684d7；已核对该次差异仅增加/更新项目规范、复盘和 #18 Change 文档，相关产品代码未变化。已补读最新 AGENTS.md 与 dev-huhu-mode，本文 Huhu 链接统一固定最终复核版本。[版本差异](https://github.com/NAMEWTA/huhu/compare/dea3143313a83911a3339ad4e0201e86f6b96af4...06684d786d9ea84bffbb6814eb4a1f385dc46d5a)

完整来源见第 14 节。实施开始时重新核对上游最新提交和 release manifest，将最终采用版本写入来源台账，不能在实施中无记录地追随 master。

**证据边界：**本次已静态检查相关源码、项目规范、上游实现和既有 Issue 正文/评论；没有在用户设备复现，也没有运行 Huhu 桌面、真实 HC/SSH 或性能测试。用户报告的“交互与适配问题”作为待复现输入；下文明确区分代码可证明的结构问题与需实机验证的表现，不把推测写成已确认性能根因。

### 1.2 与既有工作关系

| 既有 Issue | 当前状态与本单关系 |
| --- | --- |
| [#4 Agent CLI 重构](https://github.com/NAMEWTA/huhu/issues/4) | 已关闭。本单是其后的新阶段，继承已实现的 Workspace、分栏、原生历史和生命周期能力，替换旧 HC 分发与本机优先模型。不能重新声称 #4 的能力全部未做。 |
| [#7 SSH 复刻](https://github.com/NAMEWTA/huhu/issues/7) | 已关闭。复用已落地的主机、凭据、跳板、ssh2 执行层、SFTP、转发、监控，不再复制第二套。 |
| [#13 全仓审计/统一调度](https://github.com/NAMEWTA/huhu/issues/13)、[#14 工作台体验](https://github.com/NAMEWTA/huhu/issues/14)、[#16 自动化体验](https://github.com/NAMEWTA/huhu/issues/16)、[#17 Task/Agent 持续工作](https://github.com/NAMEWTA/huhu/issues/17) | 已关闭。保留既有任务、自动化、受控执行回执与网关授权契约，统一更新 homecli 调用名称与执行目标身份。 |
| [#15 总体计划](https://github.com/NAMEWTA/huhu/issues/15) | 已关闭，不能依据旧正文中的“待实施”段落把它当作本单未完成父依赖。本次独立跟踪，不重开历史工单。 |
| [#18 长期记忆](https://github.com/NAMEWTA/huhu/issues/18) | 当前开放。其 §10 / [M5 历史证据接入](https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/.agents/dev/changes/2026-11-29-issue-18-knowledge-memory/tasks/M05-evidence-ingestion.md) 消费 Agent CLI 公共原生历史证据服务；本单提供新的 homecli 历史服务与 host 身份，记忆准入、召回和 Wiki 仍由 #18 负责，不各写一套扫描器。 |

本 Issue 是本轮产品契约与实施总纲。实施时在 .agents/dev/changes/<本次-change>/ 下留存 source/、spec、plan、来源映射、原型和正式验收结论；执行日志、临时截图等按项目规范放 temp/dev/。本轮研究快照不等于已向 main 提交 Change 文档。

---

## 2. 当前实现：已经具备什么，为什么仍需重构

| 现状与源码证据 | 对本次目标的影响 |
| --- | --- |
| scripts/herdr.lock.json 固定 HC 0.1.19；scripts/fetch-herdr.mjs 下载、校验并解压到 desktop resources；electron-builder 和 release workflow 把它装入包。[H2][H3][H4][H5] | 必须删除整条 Huhu 自管 HC 分发链，而不是只删除下载按钮。 |
| desktop engine-supervisor 优先注入随包 HUHU_HERDR_BIN；HerdrCore 只解析给定 executable、启动私有 server，然后连 socket。[H6][H7] | 需要独立的宿主发现、版本/协议检查、安装/更新和连接状态；可运行文件存在不等于可用或协议兼容。 |
| 插件 activation 当前为 vault-open。[H8] | 注册插件与实际准备 HC 要分开：打开 Vault 或只读诊断不能偷偷联网安装；首次进入 homecli / 已授权的启动操作才触发准备。 |
| Space 目前以本机 root、machineId 建模；目录校验、CLI 检测、history、files、worktrees 使用本机 fs / Git / home。[H9][H10][H11][H12] | 远程能力必须进入领域模型及 I/O 层。远端路径不能拿给本机 realpath、existsSync 或文件选择器验证。 |
| 已有递归分栏树、上下左右分栏、跨 tab 移动、唯一绑定、数量/深度限制及测试。[H13][H14] | 保留并改造，禁止退化成固定两栏/四格或另造第二套布局模型。 |
| 当前 Canvas 常态只挂载当前 tab 的 cells，跨 tab 移动中的 retained leaf 有临时保留，切 Space 有 key 重建；TerminalView 卸载时 detach 并 dispose xterm。[H14][H15][H16] | 这是已核实的视图生命周期。是否导致用户看到的卡顿/状态丢失需复现；应借鉴上游保活/恢复策略，并设资源上限。 |
| 当前 pane 常驻多组按钮；历史面板默认展开，窄视图有覆盖式布局；pane 最小尺寸及画布滚动按现 CSS 实现。[H14][H15][H17] | 必须用真实插件容器宽度、缩放和多显示器场景验证，不仅看全屏截图。 |
| 现 pane × 弹“取消 / 收起分栏 / 终止并关闭”；旧 #4 的 herdr-app 关闭语义与此并不完全等价。[H15] | 新单明确关闭、收起、断开、终止和退出应用的行为，消除每次都让用户理解底层差异的三选一。 |
| core.restart 当前通过 stop 再 start 实现；这套行为面向旧私有实例。[H10] | 改接宿主/外部 Core 后不能沿用全局停止方式。此处是迁移风险，不是已经证明当前会误杀外部终端。 |
| SSH 本地 shell 也在 boot.ts 使用 HerdrCore，独立 session 为 huhu-ssh-local，并有自己的停止流程。[H18][H19] | 共享宿主 HC resolver，但保留独立生命周期；禁用 homecli 不能导致 SSH 终端不可用或被终止。 |
| 已有 xterm FitAddon、ResizeObserver、DPR/字体监听、控制/观察者区分、流控和卸载释放。[H16][H20] | 优先改造共享 TerminalView 与 herdr-client，不在 homecli 复制另一套终端组件。 |
| Task 已有幂等派遣、attempt、原生受理/完成证据及输入所有权；自动化已有 Agent 观察计划。[H21][H22] | 改名与远端目标扩展必须迁移这些合同；不能用“往 PTY 发了一段文字”冒充任务受理或完成。 |

---

## 3. 产品范围与统一概念

### 3.1 homecli 的定位

homecli 是 Huhu 内的 CLI 工作台：用户选择“在哪台机器、哪个工作区、用哪个 CLI、放到哪个分栏”，之后直接工作。系统完成能够自行判断的 executable、目标环境、连接、目录和恢复检查。

包含：

1. 本地与远程机器的 HC 就绪、连接、版本和故障诊断。
2. Agent CLI / 普通 Shell 的发现、启动、控制、观察、历史恢复与工作区归属。
3. herdr-app 的 Spaces、Tabs、Panes、Agents、Peek、Files、Changes、Worktrees、命令入口和状态交互的对应体验。
4. 已有 Huhu Tasks、Automations、统一 CLI/MCP、首页入口及原生历史消费方的完整接入。
5. 本地/远程目录、Git/worktree 和历史的目标机一致性。

不在本单另造：Agent 推理引擎、SSH 密码库、SFTP/转发/监控引擎、业务调度器、记忆系统、MCP server、独立 CLI 后端、原生 Rust 应用壳。上述已有能力按职责复用；统一入口可以跳转或调用既有能力，不等于复制模块。

### 3.2 领域身份（拟调整）

| 概念 | 语义 |
| --- | --- |
| Engine device | 当前运行 Huhu Engine 的设备身份，保留既有 machineId 的职责。 |
| Host | 命令实际执行的本机或远端机器；引用现有 SSH host 或已登记 HC machine，不拿显示名称当唯一 ID。 |
| Core connection | 所连 Core、session、endpoint、协议代次和 ownership；一台 Host 可存在多个 Core session。 |
| Workspace / Space | 某个 Host/Core 上的目录、repo/worktree 与布局上下文。产品显示统一“工作区”，代码可保留清晰的一种术语。 |
| Native agent session | Codex/Claude/Pi 等自己的历史身份，与 HC terminal、Task、Pane 分开。 |
| Terminal / run | HC 中的真实运行对象；保留完整 address，例如 box/t3，以及 Core ID、进程代次。 |
| Tab / Pane | 视图与布局对象，引用会话；拖拽、切页和重排本身不能重新 spawn。 |
| Task | 任务意图与执行记录。多个任务可以复用同一个 worker/session，不因 UI 分栏或任务数强制新建 agent。 |

所有跨层请求携带稳定的执行目标引用。至少能区分 vaultId、Engine device、hostRef、Core/session、terminal address、进程代次以及必要的 workspace/route revision。显示名称、目录字符串、裸 t3、当前选中的主机都不能替代这些身份。

禁止主机连接失败时静默回退本机执行；用户选中的远端、目录和 CLI 必须在启动预览、运行页、错误与审计中一致。

---

## 4. 宿主 HC：发现、自动安装、版本与更新

### 4.1 唯一安装来源

在共享 @huhu/herdr-client 或其明确的 Node 侧子模块内实现宿主 HC 管理，供 homecli 与 SSH 本地终端消费；Engine 装配并注入，renderer 不直接执行安装命令。

移除：

- scripts/fetch-herdr.mjs、scripts/herdr.lock.json 和根 fetch:herdr 脚本。
- desktop resources/herdr 的构建依赖与 electron-builder extraResources。
- release / CI / 安装包检查中“必须有内置 HC”的假设。
- engine-supervisor 的随包路径注入、旧诊断文案和 README 手工 fetch:herdr 步骤。

保留明确的开发/测试路径覆盖能力，但不再退回“找不到就使用 Huhu 隐藏的副本”。没有 HC 的构建机应能正常构建 Huhu；真实 HC 集成测试按需通过官方方式准备隔离的测试运行时。

### 4.2 发现算法

参照 herdr-app core_bin.rs，用 TypeScript 实现并单测：

1. 显式配置的 HC 路径（如果用户设置过）。
2. Engine 进程 PATH。
3. 平台常见官方/管理器安装位置：Linux/macOS 用户 bin、Homebrew/mise 等；Windows 用户 Programs/herdr-core 等，按本次上游源码与平台 API核对。
4. 前面未找到时，再读取登录 shell 的 PATH；必须有限时、可取消，不执行任意项目脚本。
5. 对候选运行 --version，验证确为输出 hc 版本的 Herdr Core，而不是碰巧叫 hc 的其他程序；记录实际绝对路径与解析来源。
6. 将 executable 版本与已运行 daemon 的 hello.version 分别展示/判断，不能因文件已更新便断言所有 session 的 daemon 已升级。

GUI 启动环境、含空格/中文路径、symlink、多个安装候选、Windows PATHEXT 与 PowerShell/命令参数规则都要覆盖。未知/不合法覆盖路径给出可操作错误，不能无提示选另一份程序。

### 4.3 首次激活流程

拟定状态：未检测 → 检测中 → 已就绪；缺失时进入 安装中 → 验证中 → 连接中 → 已就绪；失败、取消、协议不兼容分别有可恢复状态。

- 第一次真正进入 homecli 时自动检测。缺失就使用官方用户级安装器，显示“正在准备 CLI 环境”的进度、当前步骤、取消和失败后的重试；正常路径不要求用户手动选 OS、解压包、填写路径或再点一次“同意安装”。
- 安装成功后立即重新定位、校验版本与握手，再继续用户原先的启动意图；失败不得创建伪成功 session 或无限循环重试。
- 同一宿主用户下安装任务 single-flight；同一 Engine 内重复激活、homecli 与 SSH 并发需要 HC、重试点击共享同一结果。跨进程安装需互斥并识别 stale lock，不能同时覆盖宿主文件。
- 取消仅终止本次仍在执行的安装工作；已完成的宿主安装不自动卸载。后续重试重新探测实际状态。
- 本机已有受支持 HC 时立即可用；更新检查网络失败不阻断工作。缺失且离线时保留明确的重试/诊断入口。
- 不擅自使用管理员提权，不覆盖包管理器所属文件。真实权限不足或缺少系统前置组件时，给出对应恢复操作，只有这些无法自动完成的情形才需要用户介入。
- 官方 shell/PowerShell 安装器仍会下载 HC release；使用官方分发校验和其平台处理，不再在 Huhu 内复制一套 tar/zip 选择及二进制缓存系统。

官方入口：

- https://releases.herdr.dev/core/install.sh
- https://releases.herdr.dev/core/install.ps1
- https://releases.herdr.dev/core/latest.json

**Web 边界：**安装发生在 Huhu Engine 所在宿主，不是访问 Web 工作台的浏览器电脑。浏览器只能通过既有受权的 Engine 能力操作；无宿主写权限时显示对应状态。只读状态查询、工具目录查询、Vault 启动和被禁用插件不触发安装。

### 4.4 最新版本与兼容策略

- 首次安装采用官方最新且受支持的稳定发布，下载/执行安装器前先核对 latest manifest 的 generation；若最新稳定版已超出本应用支持代次，明确提示先更新 Huhu，不能盲装后才发现不可用。本单初始验证下限设为 HC 0.1.22 / generation 1，并以实际依赖的 methods/features 做握手检查；实施时若最新版本变化，先更新测试矩阵与支持声明。
- 已安装且兼容：复用当前程序，异步比较官方 latest manifest；明确显示已安装/可更新版本。不要为了进入终端强制升级可用环境。
- 版本过旧：在就绪流程中提供更新/修复；由官方安装器管理且无共享运行冲突时可自动完成，管理器安装按所属管理器提供准确操作。
- generation 过新：停止不兼容操作，提示更新 Huhu 或显式选择受支持 HC；不静默降级、不用 --force 跨代替换。generation 过旧、版本不足或缺少 required methods 时，首先提示更新/修复 HC；可选 feature 缺失按已定义支持矩阵降级，不能把所有问题都提示成更新 Huhu。
- 更新调用官方 hc update --json，遵守 installed_by / 官方错误和 hint；不能用 stop + 替换文件 + start 冒充无损更新。
- 更新的是同一宿主共享的 HC executable，owned session 不意味着独占该安装的更新权。更新在宿主安装级互斥，检查已知消费者并展示影响；只对本次明确选中的受管 session 做需要的重连/重启，不批量停止其他 daemon。外部借用 Core 的更新是显式维护动作；其他 session 的 executable/daemon 版本差异继续分别展示。
- 不创建 homecli 独立的每日升级/巡检定时器。用户主动检查与激活时一次检查即可；若以后提供计划检查，统一登记在 Automations。

---

## 5. HC 连接、隔离与进程所有权

### 5.1 安装复用与会话隔离是两件事

默认继续保留 Huhu 的 Vault/设备隔离：**同一宿主安装的 HC executable，运行不同受管 Core session / endpoint / 状态上下文。**不为每个 Vault 再安装一份 HC。

另提供显式“连接已有 HC 会话”，例如用户已有的默认 Core 或远端 session。该连接标记为 borrowed/external，不能通过 homecli 禁用、切换 Vault 或退出界面顺带 shutdown。

SSH 本地 shell 的 Core 使用相同 resolver，但保留自己的 lease/ownership；homecli 和 SSH 的 disable/cleanup 不互相终止业务进程。

### 5.2 TypeScript transport 适配

以现有 HerdrClient、FrameDecoder 和 attach/flow-control 为基础，抽出可复用 transport，支持：

- 受管/借用的现有 Unix socket 或 Windows named pipe。
- 官方 hc connect 的 stdin/stdout 桥接，参照 herdr-app/src/hc.rs，而非自行猜 socket 规则。
- HC machine federation 下的远端终端和 document 请求。

连接启动示意（拟实现；所有路径/参数来自已验证上下文）：

~~~ts
spawn(hcPath, ["connect", "--session", selectedSession], {
  env: connectionEnvironment,
  shell: false,
  windowsHide: true,
  stdio: ["pipe", "pipe", "pipe"],
});
~~~

重要上游语义必须落实：

- hc connect 会按需启动 Core，不是纯只读探测；状态探测使用 --version 和已知 endpoint 的只读连接等无启动路径。
- connect --session 只选择 session；已有 HC_SOCKET 优先级更高，不会被它清空。
- HC_SOCKET 只改 endpoint，不自动改变 state；XDG_STATE_HOME / XDG_CONFIG_HOME 的职责不同，配置也不天然按 session 隔离。
- 连接外部/default profile 时必须构造干净的该 profile 环境，避免继承 Huhu 私有 socket/XDG 覆盖；对每个 child 单独传 env，不修改宿主 process.env。
- 其他 CLI 子命令不能假定存在通用 --session；按官方帮助用 child env.HC_SESSION 定位。machine add --session 选择的是远端 session。
- 桥接 child 关闭时只清理本连接，不等价于 server.stop。保持真正终端与其 holder 存活。

### 5.3 协议与恢复

复用上游 OpenRPC/schema：

- hello 校验 generation、version、methods 和 features；协议响应使用运行时 schema 验证，不能只用 TypeScript 类型断言。
- plain JSON-RPC 在 hello 回执之后才切 framed；保留半包、粘包、UTF-8、请求关联、取消、超时及有界缓冲测试。
- terminal.attach、DATA / CREDIT / CLOSE / RESIZE / FOCUS / FACTS 按官方规范；automatic_input 与 resize_notifications 必须同时依据 hello 和 attach 路径确认，不能向旧中继盲发新帧。
- snapshot + seq + events 衔接；missed / 断线后重读权威快照，去重、丢弃旧连接代次回调。
- 区分 stream lost、进程退出、用户终止、Core 更新和无法确认；断线不是任务已完成。
- 重连只重新订阅/attach，重新核对 Core、terminal 和 generation；不得自动重发上一条用户输入或重复 spawn。
- HC 的终端历史/运行状态继续由 HC 持有；Huhu 保存必要业务绑定和视图，不引入第二份终端运行真相。

---

## 6. 远程机器、SSH 复用与远端维护

### 6.1 功能闭环

从 homecli 可完成：查看本地与远端机器 → 添加/连接 → 检查 HC → 必要时安装/更新 → 选择远端目录 → 检测该机 CLI → 创建工作区 → 启动/查看/干预 → 断线后恢复 → 断开/移除连接。

需要覆盖 HC 当前真实能力：

- machine 列表、添加、重命名、移除、登录恢复与更新。
- 使用完整远端 terminal address 操作，例如 box/t3；同名机器重命名不破坏稳定引用。
- 远端 HC 缺失/过旧时，官方 machine add --install / machine update 的安装能力；明确该操作会在目标机安装或更新 HC。
- 若 OS/CPU 不同，遵循 HC 官方目标构建分发逻辑，不能只把本机程序无条件复制过去。
- SSH 密钥、ssh-agent、首次 host-key 信任、多跳/ProxyJump、认证失效、离线与重连；Windows 交互认证限制需要真实平台验证。
- 临时机器只作为显示/生命周期标记，不把 --temp 当作自动删除承诺。
- 展示 HC 报告的 logout 保活状态：false 与 unknown 分开；不能宣称断线存活等于重启后所有进程恢复。需要管理员处理的 linger 情况给出官方建议，不自动 sudo。

注意：上游 herdr-app 的 machine-add 在密码、host-key 或缺 HC 等场景仍可能引导用户去终端完成；本单基于 Huhu SSH 做更完整的内嵌流程属于本项目适配，不能写成上游已经有完全相同的 GUI 实现。

### 6.2 两类来源，一套可见目标

| 来源 | 实现原则 |
| --- | --- |
| Huhu 已管理 SSH host | 复用 hostId、routeRevision、凭据、known-host 和 ssh2 连接管理。homecli 显示统一入口，修改主机/认证仍调用 SSH 的正式能力。 |
| 已存在 HC machine / 用户 OpenSSH 配置 | 通过 HC 正式 machine 能力接入/展示，保留原来源；不复制成另一套 homecli 密码库，不假定已与某个 Huhu host 相同。 |

同一真实主机存在多来源或多个 Core session 时，提供明确关联与去重，而不是仅凭 hostname 自动合并。

Huhu 管理的 SSH 记录需要一个正式的内部 transport contract。现有 externalSshOwner 面向 cli/mcp/http，不允许 homecli 伪造外部 caller 获取权限。契约须保留实际 actor、vault、目标 host/route revision、授权、撤销、取消和流生命周期。

### 6.3 --via 桥接必须做到真实可运行

HC 的 --via 接收的是一个**本机可执行命令**，不是 TypeScript callback、hostId 或普通终端窗口。HC 把远端待执行 shell line 作为最后一个参数，连接必须原样传递 stdin/stdout，不能申请 PTY、混入 banner/log 或在协议中途交互。

拟实现：使用 Huhu 已有可执行 CLI/宿主入口承载构建后的 TypeScript stdio relay，通过既有受认证本机 IPC 请求 SSH 服务打开 raw exec channel；只传引用及必要上下文，凭据不出 SSH 所属存储。

必须覆盖：

- 打包后的 Node/Electron/CLI 入口真实可执行，不依赖开发机 node 路径或额外下载 sidecar。
- Unix shell line 与 Windows CommandLineToArgvW 的不同规则；含空格、中文路径、远端引号、换行的测试。
- 二进制透明传输、背压、EOF/退出码、取消、stderr 诊断及 Engine/SSH 服务掉线。
- relay 调用的认证和路由版本校验，不能将任意 renderer 文字当受信任远端命令。
- 已有主机密钥不匹配必须按 SSH 原有信任流程处理；不能为使连接成功关闭校验。
- Huhu SSH 服务不可用时显示依赖状态，不能偷偷新建第二套 ssh2 或重建密码库。

这个 relay 的最小端到端证明是实施前段的硬门槛。在它完成之前，不能把“界面可以选 SSH host”记成远程功能完成。

### 6.4 远端 I/O 与 Agent 能力

- 目录选择/校验、CLI 检测、shell/env、Git/worktree、文件预览和 native history 均在目标机执行；本机 Windows 不得按 Windows 路径规则解释远端 Linux 路径。
- 通过 target-aware adapter 复用现有解析逻辑，远端 I/O 使用 HC file/exec 或既有 SSH 受控能力；普通文件传输/SFTP 页面仍归 SSH。
- 展示目标机 CLI 的实际可用、版本、模型/参数支持和认证状态；不能使用本机 catalog 缓存冒充远端安装结果。
- 原生恢复/分支只在对应 provider 和目标机真正支持时开放；“能打开 TUI”与“能给 Task 提供可信原生受理/完成回执”分别报告。
- 断线中的启动/输入结果标为 unknown/reconcile，恢复后核对既有 request/terminal/attempt，不通过重发来猜成功。
- 远端 history 接口带 host、Core/native identity 和分页游标，为 #18 输出带来源的证据；不得无界扫描整台机器的 home。

---

## 7. herdr-app 功能与交互复刻矩阵

“完整迁移”按可观察行为验收，不以采用相同 Rust 类名、模块数量或皮肤作为完成标准。下表全部纳入本单；宿主已经提供的能力可等价复用，并给出入口与证据。

| 上游功能/页面 | homecli 目标与当前可复用项 | 上游精确入口 |
| --- | --- | --- |
| Spaces / 工作区树 | Host 分组、当前目录与分支、repo/worktree 关系、创建/重命名/重排、空态与错误；默认本机，首次自动提供合理工作区。 | [A5] |
| Tabs / Pane | 标签重排/重命名、settle/unsettle、嵌套分栏、目标 pane 聚焦、zoom、方向跳转/交换/调整比例；现有四向分栏保持。 | [A6][A7] |
| Agents / Peek | Agent 父子关系、运行/等待/需处理/结束状态、pin/已读、没有正式 pane 的会话临时预览并可 keep 到同机工作区，也可 park 回 Agent 树。未上报状态显示未知，不猜完成。 | [A8][A9] |
| New menu / CLI 启动 | 新增绑定点击的工作区与活动 pane，区分 Shell 与 Agent，使用目标机检测结果；常用默认直接启动，高级参数按需展开。 | [A10] |
| Files | 目录树与只读代码/文本预览，文件大小/二进制处理；复用现有 WorkspaceFiles。上游不是完整 IDE，不凭空扩大成独立编辑器项目。 | [A11] |
| Changes | 真实 Git diff、文件增删状态及提交入口；复用 Huhu Review/diff/版本能力。提交明确展示文件范围，不将上游 add -A 无提示地套到所有项目文件。 | [A12] |
| Worktree | 列出、创建、打开与删除 worktree；删除核对脏修改/未推送内容并明确影响；执行发生在选定 Host。 | [A13] |
| Machine 管理 | 添加/连接/状态/登录恢复/升级/移除与失败诊断；Huhu SSH 复用边界按第 6 节。 | [A14] |
| 终端栏/侧面终端列表/状态 | workspace 内终端定位、临时 peek 与正式 pane 的关系、cwd/状态提示、后台需处理标记；切换不重复运行。 | [A15][A16][A17] |
| 终端搜索/选择/剪贴板/链接 | 复用现有 TerminalView 的搜索、选择复制和链接能力；query 随 terminal 保留，补齐右键、键盘选择、文件拖入/图片粘贴及目标机文件处理。链接包括 HTTP/OSC8、文件与行号、terminal address，裸 t3 按来源终端所在机器解释。 | [A20][A21][A22][H16] |
| 命令面板/快捷键 | 通过 Huhu 命令入口提供相同行为、搜索与最近操作；快捷键只作用于实际激活 pane，输入法组合/终端应用快捷键不被全局抢占。 | [A18] |
| 设置/主题/字体/通知 | 复用 Huhu 设置和设计系统；覆盖字体、字号、字重、行高/字符宽、滚动、终端色、告警和主机更新信息。不同平台特性按实际能力展示。 | [A19] |

适配原则：

- 不移植 GPUI / QuickJS / Rust mod runtime，不另建应用壳、Huhu 已排除的多窗口系统或第二套主题/通知服务。
- 上游 JS mods 的行为、数据流、命令注册可以迁移成 Huhu TS 插件贡献；不是把上游代码原样嵌进 renderer。
- 上游 Win98 皮肤、Herdr 品牌反馈/遥测、自身 app updater 等使用 Huhu 对应入口或不适用说明，不为“全量”复制无关品牌功能。
- 上游 layout.switch/clone/reset 及区域 show/hide/resize/select 等用户行为纳入 parity 台账，映射到 Huhu 布局预设/视图偏好；不移植任意 mod runtime，也不无声遗漏具体行为。
- 文件/图片粘贴按平台和目标机声明支持矩阵：上传成功才按目标 shell 正确引用并插入目标路径，不附加 Enter；拒绝含控制字符的路径，远端路径必须与当前目标一致。上游当前不支持任意跨远端复制和本地目录上传，不能声称已全平台支持；需要扩展时复用 SSH 文件传输，并给出不可用状态与替代入口。
- HC templates 的列举和运行按官方能力接入。若增加可视化模板编辑器，必须标为 homecli 扩展；本次没有证据证明上游已有同等编辑页。
- 形成逐项 parity 表：上游入口/操作 → Huhu 入口 → 等价行为/必要差异 → 代码 → 实测证据。不得把空页面、隐藏按钮或“以后再做”算完成。

---

## 8. 布局、终端体验与状态恢复

### 8.1 固定主布局语义

- 左侧：Host 与工作区树；中间：活动工作区 Tabs/Panes；Agent 列表、历史、Files/Changes 作为有明确开关的辅助区域。
- 历史/详情按用户当前任务打开，记住显式偏好；窄容器使用可关闭抽屉或收纳，不能长期遮住终端输入区域。
- “+”使用它所属的 Host / Workspace / Pane 上下文；方向菜单所见即所得；新增结果必须与目标和预览一致，目标不可用时报告失败，不静默改落左侧或本机。
- 各区域尺寸按真实模块容器测量，不只依赖 viewport media query；在 Huhu 侧栏、抽屉或 Web 嵌入情况下仍可用。
- 复用 Huhu token、共享组件、CSS layer 与 homecli 前缀。保持浅/深色、现有主题、可见焦点、键盘分隔条及 reduced-motion。

### 8.2 拖拽与分栏

以现有布局树为基础，借鉴 Orca 的统一拖拽上下文：

- 四边显示拆分预览；中心落点的“归组/移动”行为明确；跨 tab 排序与 pane 移动使用稳定 ID，不以数组位置认会话。
- 一次手势只有一个 owning context；隐藏工作区不注册可抢事件的拖拽/快捷键。
- 分隔条拖动期间用局部视觉预览，提交时一次保存；保留当前已有的比例暂存机制，不杜撰“当前每一帧都写盘”的根因。
- pointerup / pointercancel / lostcapture / Escape / blur / 卸载均正确清理；取消回到原布局。
- 每次有效布局写入带基础版本，冲突重读并保留用户意图；不能用迟到请求覆盖已接受的新布局。

### 8.3 终端渲染和资源

- 复用 packages/ui/TerminalView 和既有 terminal bridge；不为 homecli 再造一套 xterm。
- 输出字节流不逐字进入全局 React state；保留 WS/HC 流控和有界缓存。
- 视图身份与运行 session 分开。切 tab/workspace 的保活策略有上限和淘汰规则；被淘汰的是 renderer/attach，不是底层进程。
- 只在可见且有真实非零尺寸后 fit；DPR、字体加载、缩放、侧栏 resize、远端 reattach 后都同步当前 grid；过期尺寸不得覆盖最新尺寸。
- 失联时保留布局、最后可见输出与明确连接状态；恢复按 HC 权威 attach paint/events 重新衔接，不混入其他协议的私有回放格式。
- 用户输入队列按 terminal generation 排序。大粘贴、中文 IME、bracketed paste、中断和切视图不能重复/乱序；中途连接失效要收尾并停止旧 generation 的输入。
- 区分实际控制者与 observer；不能多个 pane 同时抢终端尺寸和输入所有权。
- 浏览器宿主通过既有鉴权 bridge，不能让 renderer 直连任意 Core socket/SSH。

Orca 是主要 TypeScript 交互参考；T3 Code 用于作用域、重连和输入模式。T3 当前使用 Ghostty WASM，**不因此要求 Huhu 更换终端技术栈**。二者也不能被误称为 herdr-core 客户端。

### 8.4 明确动作与后果

| 动作 | 目标行为 |
| --- | --- |
| 切 Host / 工作区 / Tab、收起辅助面板 | 只改变视图；不终止、复制或迁移进程。 |
| 收起标签页（tab.settle / unsettle） | 只在当前视图暂藏整个 tab，终端继续运行；主动显示或其中 Agent 需要处理时再出现，不等于终止。 |
| 移出/固定正式分栏（terminal.park / keep） | park 撤掉所选 terminal 的 pane，并按上游关闭 HC keep；当前程序继续运行，子 Agent 回父项。keep 将运行中的 terminal 放回正式 pane。保留与父进程相关的既有生命周期，受控 Task 不得因此失去必要绑定；observer 无权改变 keep 时只有“收起观察视图”。 |
| pane ×：关闭此终端 | 对齐 herdr-app 的关闭语义：明确终止所选终端并移除 pane；正在执行/受控 Task 按已有流程作必要的一次确认，已结束对象直接收起。不能每次用三选一让用户决定底层操作。 |
| Tab ×：关闭此标签页 | 终止该 tab 中实际属于本次操作的终端并关闭布局；先显示聚合作用范围，避免逐 pane 连续弹窗。只观察外部对象时仅可收起观察视图。 |
| 观察外部会话 | 默认观察；获得明确控制权限后才开放输入/终止。无控制权时提供“收起视图”，不把它标成“终止”。 |
| 断开机器连接 / machine rm | 断开或忘记本地连接，保留远端终端；不偷发 kill。 |
| 关闭工作区（space.close） | 对齐上游：关闭工作区并结束其终端；一次确认列明目标及影响。另设“收纳/隐藏工作区”保留运行。关闭工作区不删除项目目录。 |
| 退出窗口 / 切 Vault | 清理离开视图的订阅与 attach，不停止 borrowed Core、不影响 SSH；受管长期任务按现有生命周期契约继续，终止须明确。 |
| 禁用 homecli | 停止新能力调用、落实已有 Task/MCP 委派撤销；已受理运行按原 Task/Run/attempt 身份收尾或保留待核对。清理模块连接不等于终止其他 HC/SSH 进程，保留进程也不等于继续保留已撤销的权限。 |
| 更新 / 重新连接 HC | 按官方保留终端更新和重连语义执行；失败保持可诊断状态，不用全局 server.stop 作为万能修复。 |

---

关闭 pane/tab/space 前根据 HC 当前状态与 ownership 解析实际终止集合，包含子 Agent 的影响；有独立 pane/归属的子分支按 Core 规则处理，不能按主机名全杀或调用 server.stop 代替。Huhu 自有标签使用自己的命名空间，记录与上游 keep/parent-lifetime 的映射，不覆盖外部 herdr.space 归属。

## 9. TypeScript 架构、数据所有权与插件边界

### 9.1 责任分工

| 所有者 | 继续负责 | homecli 如何使用 |
| --- | --- | --- |
| @huhu/herdr-client / Engine 宿主 | HC executable 发现/准备、连接 transport、schema/frames、运行时 lease | 注入共享服务，避免 homecli/SSH 各写 installer/client。 |
| homecli | 目标选择、CLI catalog、workspace/tab/pane、会话、native history、启动/恢复与公共能力 | 同一领域 handler 供 UI、CLI、MCP、Task 使用。 |
| SSH | 主机、认证、known-host、跳板路由、ssh2、SFTP、转发、监控 | 引用 host/route、内部受控 raw transport；不复制配置/密码。 |
| Tasks | 任务、评论、派遣意图、attempt、回执及结果 | 消费 homecli，扩展远端执行身份但保留 Engine device/原生证据。 |
| Automations | 全部业务定时、周期观察、唤醒、提醒与计划管理 | homecli 暴露事件/动作，计划必须能在自动化中心查看/改/停/删。 |
| Kernel 统一网关 + apps/cli | catalog、曝光、资源授权、幂等/撤销/审计与入口 | 注册 homecli.* descriptors，不启动第二个 MCP 服务/权限表。 |
| #18 记忆服务 | 证据准入、长期记忆、召回和 Wiki | 消费同一 host-aware history adapter，避免重复扫描。 |

协议超时、连接 backoff、单次安装超时、UI rAF/resize debounce 是技术生命周期，不是业务调度；不应全部搬进自动化中心。现有 UI 五秒查询刷新可改为事件失效与快照补齐，但不能仅凭 setInterval 就断言当前存在第二套业务调度器。

### 9.2 拟调整目录（按职责复用，不强制照搬文件数量）

~~~text
plugins/homecli/
  huhu-plugin.json
  src/shared/    # host/core/workspace/session/layout 契约
  src/engine/    # 服务装配、目标适配、能力、历史与任务接入
  src/ui/        # HomeCliModule、Host/Workspace/Panes/History/Settings
  test/
packages/herdr-client/src/
  ...            # 保留并扩展既有 client/frames
  runtime/       # 拟新增：发现、安装、版本、连接 profile/lease
  transport/     # 拟新增：socket/pipe、hc connect stdio
~~~

具体拆分以项目现有包边界为准；避免把现有巨型 index.ts 单纯换名后继续堆所有职责。renderer 不引入 node:fs / child_process / SSH / 原始凭据；桌面宿主能力通过 window.huhuHost，业务继续走 Engine。遵守最新 dev-huhu-mode：不安装或要求 Claude/Codex/HC Hook；对外继续只通过既有 MCP/CLI，项目工具设置只改项目级配置。

### 9.3 持久化

- Huhu 业务配置、工作区绑定、视图偏好通过 vault.stateDir 保存到 homecli 名下，遵循原子写、单写者、revision/操作日志规则。
- HC 运行、远端 machine/terminal 和原生 Agent history 保持各自原始所有者；本机缓存必须可失效/重建。
- 实时布局沿用现有 HC document + CAS 的成熟能力，使用独立 homecli 文档名，例如 huhu-homecli-workspace；多 Core/session 下按目标分区并包含 Vault 作用域。不得读写 herdr-app 的 herdr-app 文档来冒充共享布局。
- UI focus、zoom、面板宽度等视图偏好与 Core 运行状态分离；不把同一字段同时在 Vault JSON 和 HC doc 双向任意覆盖。
- 导出保留可移植工作区/布局配置，清除活跃 terminal 绑定和机器私有字段；凭据留在既有本机受保护存储。冷态导出不得触发宿主 HC 安装或启动外部共享 Core；如保留已接受的布局快照供导出，必须标记对应 document revision、校验一致性，不能成为第二份可任意写入的真相。
- 直接切换新格式、不提供旧格式迁入路径，但不能自动删除全局 ~/.config/herdr-core、HC 历史、SSH 记录、项目文件或用户现有运行会话。对旧 Huhu 插件数据按明确导出/重置策略处理，不增加旧格式读写器、迁移器、双版本接口或旧版副本。

现有 native/agent-pty / protected launch 是其他已落地能力的依赖，必须在消费者清点后处理；不得因“换成 HC”直接删除导致受保护环境/Task 回执退化。Huhu 本次新增业务和 relay 均用 TypeScript，不新增 Rust/Go 原生实现项目。

---

## 10. CLI、MCP 与跨插件完整开放

以现有 capability descriptors、schema、Dispatcher 为唯一契约。以下是拟定能力分组，具体逐项对齐现有命名规范与实际 HC methods：

| 分组 | 必须覆盖 |
| --- | --- |
| homecli.runtime.* | status/detect/ensure/update/diagnostics；status 只读无安装副作用，ensure/update 是明确写操作。 |
| homecli.hosts.* | list/get/connect/disconnect/reconnect、绑定/移除来源；底层 SSH 配置仍由 SSH 能力拥有。 |
| homecli.workspaces.* | 列出/创建/修改/关闭、目标目录、files、Git/worktree。 |
| homecli.sessions.* | 列出/启动/读取输出/输入或应答/中断/终止/重命名/观察/恢复；输入与输出沿用现有受控 bridge/回执合同。 |
| homecli.layout.* | 读取/保存、tab/pane 操作及版本冲突反馈。 |
| homecli.history.* | 列出/读取/定位/pin/恢复/分支、目标机与原生身份。 |
| homecli.runs.* | Task 派遣、inspect、answer、stop 及未知结果对账。 |
| 共享视图贡献 | 设置页、命令面板、首页 widget、实体更新和跳转。 |

要求：

- 能力定义、入参/出参、错误、权限、目标选择在 Desktop、Web、CLI、MCP 中一致；不得 UI 能做而外部工具无等价操作。
- 真正依赖交互的认证/信任操作返回可继续的操作状态，不能在后台无限挂起，也不能伪造已完成。
- 插件禁用时相关公开能力不可调用；工具开放仍通过统一网关，开启模块不等于所有外部调用者获得全部服务器控制权。
- 写操作复用幂等键、revision、主体与资源绑定；remote host、route 或 Core generation 变化后旧意图失效。
- Task 的接受/完成回执仍使用可信 provider/native 协议；断网或能力不支持明确失败/unknown，不降级为匹配终端文本。
- 普通 hc 是底层运行工具；Huhu 对外 CLI 继续复用现有 apps/cli，不另造常驻 homecli CLI 后端。
- #18 的历史证据消费者同步改用新公共服务、来源身份和能力声明，不能继续硬编码旧目录。

---

## 11. 破坏性改名与删除清单

| 对象 | 目标 |
| --- | --- |
| plugins/agent-cli、包 @huhu/plugin-agent-cli | plugins/homecli、@huhu/plugin-homecli。 |
| manifest ID/module/settingsPage、service、导航/路由/deep link、首页 widget owner | homecli，同批修改注册和消费者。 |
| 现公共 agent.* 能力 | 整理为 homecli.*，删除旧别名；统一 CLI/MCP catalog、权限声明和消费方同批切换。 |
| active 文案、组件/样式前缀、测试 ID、i18n keys | homecli；产品中文字清楚说明“CLI 工作台”。 |
| agent-cli 状态路径、workspace document、缓存/查询 key、entity.changed 映射 | 新命名与新 host-aware 模型；更新导出/恢复和失效规则。 |
| Tasks executor、Automations observation source/query/target、Agent Guide、首页及诊断入口 | 一次性迁移，不保留新旧并行 handler。 |
| README、docs、规范上下文、release/CI、安装包检查、notice/上游台账 | 与实际新架构一致。 |
| 历史 archive、来源快照、第三方协议中的 Agent/agent 字段 | 保留真实历史或协议语义，不机械全仓替换所有 agent 字符串。 |

现有自动化计划及任务引用如旧 agent-cli / agent.sessionState 不能默默丢失：在无兼容更新策略下保留原始记录并明确标记需重绑/重建，展示影响；不引入旧格式迁移路径，禁止静默清空其他模块数据。重绑只影响后续执行，不重发旧请求。在切换新模型前，正在运行的 Task/Automation attempt 应排空或按既有停止流程结束；不能确认的保留原始绑定/回执证据并标待核对，不因删除 agent-cli 状态造成永久 running 或伪 completed。

实施前全仓清点生产代码、包锁、导入、manifest、schema、能力、测试、文档与 CI 引用；实施后仅允许历史来源/上游术语仍出现旧名，并保存允许项说明。

---

## 12. 实施清单与集成顺序

所有步骤服务于本 Issue 的一个交付，不自动创建额外子 Issue。只有明确产物和验证通过才能勾选。

| 阶段 | 工作与交付物 | 前置与完成条件 |
| --- | --- | --- |
| P0 事实与合同冻结 | 更新上游基线；清点全部 caller；建立 herdr-app parity/现状差距表；明确 Host/Core/Workspace/session、ownership、关闭语义、能力命名和数据来源。 | 当前规范/源码/Issue 已读；把第 2 节未复现 UX 作为测量任务，而非假根因。 |
| P1 协议与远端最小证明 | TypeScript 连接已安装 HC；完成 hello/attach/events；经 Huhu SSH raw relay 接通一台测试机并启动/恢复终端；证明 Windows 打包入口/参数路径。 | 未证明不得开始把“已有 SSH profile”包装成可用主机功能。产出路径、失败状态、日志摘要和真实命令结果。 |
| P2 安装与共享运行时 | resolver、自动安装状态、版本策略、single-flight、更新与 owned/borrowed lease；同步 SSH 本地 HC consumer；移除随包链路。 | 已装/缺失/离线/失败/取消/重试通过；不误停其他 session。 |
| P3 领域与数据重构 | host-aware workspace/session/history/files/Git adapter、布局 document 分区、持久化与导出；Task/Automation/记忆历史合同同步。 | 两台同路径/同 terminal ID 主机不串；旧意图和断线状态可对账。 |
| P4 UI/UX 全量迁移 | 按第 7 节逐项落地；交互原型覆盖首次准备、远端失败、分栏、历史与关闭；复用共享终端，完成容器适配与命令入口。 | 真实上游操作对照，逐项有 Huhu 等价实现；按项目既有原型/确认流程记录，不能把本 Issue 发布当原型已确认。 |
| P5 所有入口与改名整合 | Desktop/Web/CLI/MCP/Task/Automations 同能力；全量 homecli 名称、查询失效、文档与 CI/打包修正。 | 无生产旧入口/双 handler；禁用、撤权、并发幂等及 caller 绑定通过。 |
| P6 实机验收与收尾 | 定向回归、真实本地/远端、跨平台安装包、交互/性能证据、来源与 notices、旧代码清理。 | 第 13 节逐项通过或准确列出阻塞；不将 mocks、CI 编译或未执行真机项记成通过。 |

前端实施先执行仓库 zh-modern-web-guidance 的 search/retrieve；复刻验收必须使用相同场景的上游实际渲染截图与 Huhu 截图/操作证据对照，不能只审源码或 mock。开始前读取最新 [dev-huhu-mode](https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/.agents/skills/dev-huhu-mode/SKILL.md)。

并行只能在共享 schema、接口和 ownership 冻结后开展；源码不同文件不代表无集成冲突。遵守根 AGENTS.md 的本机 CLI/检出数量、资源门槛和重任务串行约束，不为本单额外建立重复编排基础设施。

---

## 13. 验收、验证入口与性能方法

### 13.1 安装与宿主

- [ ] 已有 HC：GUI 从桌面启动且 PATH 不完整，仍定位正确 executable；不下载/复制另一份。
- [ ] 没有 HC：首次进入自动准备并继续使用；无需手动下载/解压/填路径；进度、取消、失败重试有效。
- [ ] 安装器不可达、权限不足、安装中断、文件损坏、同名非 HC、多个候选、管理器安装，均有准确恢复路径。
- [ ] 本机 HC 可用但离线：正常进入；状态查询、打开 Vault、插件禁用、工具 catalog 不触发安装。
- [ ] 重复激活与 SSH/homecli 同时需要 HC，只产生一次有效安装；没有遗留安装进程。
- [ ] 可兼容旧 daemon / 新 executable 状态分别识别；过新 generation 不强制降级；更新不杀已有终端。
- [ ] Huhu 安装包及构建流程不再包含 resources/herdr 副本和自管下载要求。

### 13.2 远程与隔离

- [ ] 本机与两台远端均能创建工作区、检测 CLI、启动 Shell/Agent、观察/输入/中断/关闭。
- [ ] 两个目标具有相同 cwd、t3、native sessionId 时，列表、输入、输出、历史、布局、Task 结果均不串。
- [ ] 远端 cwd/files/Git/history 在远端实际执行；失败不落到本机。
- [ ] 复用已有 SSH 主机、私钥/ssh-agent、多跳及 known-host；认证失效/主机指纹变化按原模块处理，无重复凭据配置。
- [ ] relay 在打包后的 Linux、Windows 入口可运行；字节不污染，退出/背压/取消有效。macOS 按项目支持矩阵验收。
- [ ] remote install/update 的目标与平台正确；断开、machine rm 不终止远端进程。
- [ ] 断网、Engine 重连、HC 更新、remote reboot 后分别呈现正确状态；不把断线/未知误判 completed，不重复派遣或输入。
- [ ] borrowed/default Core 不被 homecli 退出/禁用停止；SSH 本地终端不因 homecli 禁用受影响；Vault 之间配置/终端身份隔离。
- [ ] 不支持的远端 provider/认证/受保护环境明确报告 capability，不显示虚假的可用/已完成。

### 13.3 交互与终端

- [ ] 第 7 节全部功能有 parity 对照：工作区、标签、pane、Agent/Peek、Files、Changes、Worktree、机器、命令和设置。
- [ ] 从任意活动 pane 新增/四向分栏/跨 tab 移动，实际落点与预览一致；中心行为、排序、zoom、键盘分隔条、Escape 均一致。
- [ ] 仅布局重排/切换不 spawn 新进程、不重发输入；终端隐藏后不抢焦点/快捷键，恢复时当前尺寸正确。
- [ ] 在真实窄模块容器、800×600、常用桌面尺寸、125%/150%/200% 缩放和跨显示器 DPR 变化下，控件可达且输入不被覆盖。
- [ ] 中文 IME、宽字符、复制/选择、多行大粘贴、Ctrl+C、alternate screen、长 scrollback、主题/字体变化在本地和远端均验证。
- [ ] 终端搜索 query 随所属 terminal 保留；选择/右键/链接按当前程序鼠标模式工作。本地和远端文本、文件拖放、图片粘贴分别验证，失败不插入错误路径、不自动回车；跨机/目录/平台限制如实呈现。
- [ ] 拖动时改变窗口/侧栏尺寸、移出窗口、失焦或取消，没有跳动、悬挂 capture 或无法恢复的布局。
- [ ] settle/park/keep、关闭 pane/tab/space、断开机器、退出应用的结果与第 8.4 节一致，保留 Task 输入所有权与观察者语义。
- [ ] 工作区状态版本冲突、延迟回执、快速切换和过期回调不会覆盖新视图或跳回旧主机。

### 13.4 公共能力与跨模块

- [ ] 同一操作从 Desktop/Web/CLI/MCP 得到相同目标、结果、授权与错误；新能力全量纳入 catalog 和工具开放。
- [ ] 禁用 homecli、撤销来源/路由/工具权限后，旧调用不可继续；不能靠旧 agent.* 入口绕过。
- [ ] Task 新建/复用/恢复、应答/停止/unknown 对账和真实 native receipt 不回归；一个 worker 可处理多个 task。
- [ ] Agent/Host 周期观察归 Automations，中心可查看/修改/暂停/删除；没有新增 homecli 私有业务 scheduler。
- [ ] #18 可按 host-aware 公共历史服务取得来源，不另扫本地 home，不误读其他机器的同名历史。
- [ ] 生产旧命名、依赖、路由、CSS/查询 key、文档及打包路径清理完成；历史来源仍可追溯。

### 13.5 已存在验证入口与拟新增验证

优先迁移/扩展现有测试，不从零建平行套件：

- packages/herdr-client/test：frames、herdr-core、attach.live。
- plugins/agent-cli/test → plugins/homecli/test：split-layout、workspace-canvas、terminal-bridge、launch-reconcile、sessions、history、tool-exposure、waiting、dispatch 与原生回执。
- apps/engine/test/agent-workspace.test.ts、agent-history.test.ts；plugins/tasks/test/agent-dispatch-executor.test.ts。
- packages/ui/test 的 terminal-paste / terminal-content；plugins/ssh/test 的本地终端、生命周期、主机/路由/认证。
- tests/e2e/agents/linux-environment.spec.ts、tests/e2e/workflows/external-agent-desktop.spec.ts、web-terminal-widgets.spec.ts、ssh-workspaces.spec.ts、SSH 对应用例。
- 拟新增 homecli 宿主安装/版本/取消、remote relay、目标身份、重连、宽窄布局与打包后安装探针。

仓库已核实命令：

~~~sh
pnpm exec vitest run <一个受影响测试文件>
pnpm e2e <对应 spec> -g '<具体场景>'
pnpm visual:baseline <本次基线>
pnpm visual:compare <本次基线>
~~~

开发阶段按 AGENTS.md 只跑受影响的定向验证；实施者只跑获准单测，E2E/构建/打包由 Lead 在资源满足后串行执行。最终验收才按项目门槛进行所需整合检查，不并行叠加重任务。验收范围放宽不等于交付平台缩减；后续获得发布授权时仍按现行矩阵产出 Windows x64、macOS Apple Silicon、Linux x64 安装包。当前 Issue 发布不等于授权立刻发产品版本。

现 workspace-canvas 单测使用 mock TerminalView，只能证明布局 DOM/焦点，不证明真实 xterm、HC 或系统输入法。必须另有真实 Electron、获邀 Web、HC、SSH 和安装包路径证据。

### 13.6 性能验收方法

本次没有实测基线，不预先宣称“提升多少”或“恒定 60fps”。

实施时在相同机器、版本、窗口/DPR、内容和网络条件下，对照当前基线与候选：

- 首次缺失安装耗时单独记录；已有 HC 的首次进入、再次进入、工作区切换、attach/重连分别测量。
- 固定 1 / 4 / 8 个活动 pane、长 scrollback 和持续输出负载，记录输入延迟 p50/p95、长任务、拖动帧时间、renderer/Engine CPU 与内存、连接/进程数量。
- 反复切换/关闭后检查 attach、事件监听、xterm、WebSocket、relay 和临时进程是否回收；缓存上限可验证。
- 网络延迟/丢包与重连用固定夹具；验证输出顺序、输入不重发、其他 pane 不被阻塞。
- 在 P0/P1 记录具体性能预算与合理测量窗口，P6 用同条件证据判定；不可用上游某个 debounce 数值代替性能结论。

---

## 14. 精确复刻来源与文件导航

下面链接固定在本次实际读取的 commit。复刻时记录所取文件/行为、改动理由、上游版本及原版权声明，更新现有 docs/upstream/ledger.md、THIRD_PARTY_NOTICES.md 等来源台账。不要因为改写为 TypeScript 就丢掉来源。

### Huhu 当前实现

| 编号 | 文件与用途 |
| --- | --- |
| H1 | [AGENTS.md：复用、宿主、验证与资源规范][H1] |
| H2–H5 | [HC 锁定][H2]、[下载器][H3]、[打包配置][H4]、[发布流程][H5] |
| H6–H8 | [desktop 宿主注入][H6]、[HerdrCore 生命周期][H7]、[插件 manifest][H8] |
| H9–H12 | [Space 模型][H9]、[Agent 能力装配][H10]、[原生历史扫描][H11]、[本机 worktree][H12] |
| H13–H17 | [布局模型][H13]、[Canvas][H14]、[主界面][H15]、[共享终端][H16]、[插件样式][H17] |
| H18–H22 | [Engine/SSH 装配][H18]、[SSH 本地 PTY][H19]、[terminal bridge][H20]、[Task executor][H21]、[自动化观察][H22] |
| H23–H26 | [设计系统][H23]、[SSH 边界][H24]、[网关边界][H25]、[布局导出与旧 runtime 假设][H26] |

### herdr-app / herdr-core：主要行为基线

| 编号 | 源码/文档 | 复用与适配 |
| --- | --- | --- |
| A1 | [core_bin.rs][A1] | HC 发现、版本验证、官方安装/更新，迁移为 TS；上游不是无条件自动安装，本单按用户要求增强。 |
| A2 | [setup.rs][A2] | 缺失、过旧、过新 generation、连接失败的就绪状态与恢复。 |
| A3 | [hc.rs][A3] | hc connect、framed、generation/methods、events、连接释放；复用当前 TS client。 |
| A4 | [mirror_sync.rs][A4] | 按机器保存布局、document CAS 与冲突重读；使用 homecli 自己的命名空间。 |
| A5–A10 | [spaces][A5]、[tabs][A6]、[pane][A7]、[agents][A8]、[peek][A9]、[new-menu][A10] | 工作台布局、Agent 组织、目标明确的启动与临时预览。 |
| A11–A17 | [files][A11]、[changes][A12]、[worktree][A13]、[machine-add][A14]、[terminals-bar][A15]、[terminals-pane][A16]、[workspace-status][A17] | 文件/Git/工作树/远端/状态交互，不照搬 Rust 应用壳。 |
| A18–A22 | [palette][A18]、[settings][A19]、[完整命令参考][A20]、[终端链接][A21]、[文件拖入路径][A22] | 命令/设置复用宿主；终端搜索、选择、链接、文件/图片粘贴按目标机和平台适配。 |
| C1–C3 | [machines.md][C1]、[schema/README.md][C2]、[hc.openrpc.json][C3] | remote --via/--install/地址、协议/流控与可验证接口。 |
| C4–C6 | [paths.rs][C4]、[cli.rs][C5]、[security.md][C6] | session/socket/XDG、connect 语义与状态边界。 |
| C7–C8 | [官方 Unix 安装器源码][C7]、[官方 Windows 安装器源码][C8] | 用户级安装、平台差异与校验，不自行维护 Huhu release 副本。 |

官方稳定版本元数据：
https://releases.herdr.dev/core/latest.json
https://releases.herdr.dev/app/latest.json

### 同类 TypeScript 工程参考

| 来源 | 精确文件 | 采用范围 |
| --- | --- | --- |
| Orca | [tab-group-layout-tree.ts][O1]、[WorkspaceTabDragLayer.tsx][O2] | 递归布局树、统一拖拽上下文、落点预览；复用现有 Huhu 树而不是并建。 |
| Orca | [PaneSplitResizeHandle.tsx][O3] | 局部拖动反馈、松手提交、失焦/取消清理。 |
| Orca | [RetainedPaneHost.tsx][O4]、[use-terminal-container-fit-sync.ts][O5] | 视图保活/可见性、真实尺寸、合并 fit；根据 Huhu 宿主验证。 |
| Orca | [replay-data-drain.ts][O6] | generation、回放与实时流排序思想，wire 行为仍以 HC 为准。 |
| T3 Code | [PersistentThreadTerminals.tsx][T1]、[terminalUiStateStore.ts][T2] | environment/thread 作用域、快照协调，断线不等于空列表。 |
| T3 Code | [ThreadTerminalDrawer.tsx][T3]、[terminalInputWriter.ts][T4] | 输出绕开 React 全树、重连尺寸重发、大粘贴顺序/收尾；不引入 Ghostty/Effect 全套栈。 |
| T3 Code | [remote-access.md][T5] | 主机/连接 UX；其自管 ~/.t3/runtime 下载方式不采用。 |
| Heeler（补充） | [README][E1] | 仅借鉴 Host/Workspace 与需处理状态聚合。它是 SwiftUI iPhone/iPad 客户端，不能当成 TS 桌面代码基底；此行是文档交互参考。 |

已读取许可证：Orca / T3 Code 为 MIT，Heeler 为 Apache-2.0；herdr-app/core 根许可证为 Apache-2.0，具体复制内容仍按对应 LICENSE/NOTICE 和项目来源台账处理。实现者复用前核对最终固定提交的许可文件及第三方子组件声明，不凭仓库名称推断许可。

---

## 15. 认领状态与交付完成定义

**状态：可认领实施。**核心产品方向、技术栈、命名、安装模型、远程职责、交互范围和验收已明确；P1 的真实 relay/跨平台验证是实施顺序中的必要技术证明，不需要再让用户选择一套新架构。

以下是尚待实际执行的验证，而非已知通过项：

1. 用户报告交互/适配问题在具体设备上的复现与基线。
2. 官方安装/更新在目标平台和打包宿主中的行为。
3. 既有 SSH credential/route 经 TS relay 接入 HC 的完整链路。
4. 远端 provider 原生历史、受理/完成回执及受保护环境支持矩阵。
5. 各平台真机、真实 IME、多显示器及实际网络下的体验。

最终关闭本 Issue 的前提：功能矩阵与全入口闭环完成、真实证据可复查、命名/旧分发链清理完整、跨插件无退化、文档/来源同步。存在不支持的平台或无法完成的核心矩阵项时准确报告，不能只因 typecheck/单测通过而关闭。

[H1]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/AGENTS.md
[H2]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/scripts/herdr.lock.json
[H3]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/scripts/fetch-herdr.mjs
[H4]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/apps/desktop/electron-builder.yml
[H5]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/.github/workflows/release.yml
[H6]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/apps/desktop/src/main/engine-supervisor.ts
[H7]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/packages/herdr-client/src/herdr-core.ts
[H8]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/plugins/agent-cli/huhu-plugin.json
[H9]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/plugins/agent-cli/src/shared/space.ts
[H10]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/plugins/agent-cli/src/engine/index.ts
[H11]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/plugins/agent-cli/src/engine/history/scanner.ts
[H12]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/plugins/agent-cli/src/engine/workspace-worktrees.ts
[H13]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/plugins/agent-cli/src/shared/workspace-layout.ts
[H14]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/plugins/agent-cli/src/ui/WorkspaceCanvas.tsx
[H15]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/plugins/agent-cli/src/ui/AgentCliModule.tsx
[H16]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/packages/ui/src/components/TerminalView.tsx
[H17]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/plugins/agent-cli/src/ui/agent-cli.css
[H18]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/apps/engine/src/boot.ts#L580-L599
[H19]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/plugins/ssh/src/engine/local-pty-herdr.ts
[H20]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/plugins/agent-cli/src/engine/terminal-bridge.ts
[H21]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/plugins/tasks/src/engine/agent-dispatch-executor.ts
[H22]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/plugins/automations/src/engine/observations.ts
[H23]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/.agents/dev/notes/context/design-system.md
[H24]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/.agents/dev/notes/context/ssh.md
[H25]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/.agents/dev/notes/context/mcp-gateway.md
[H26]: https://github.com/NAMEWTA/huhu/blob/06684d786d9ea84bffbb6814eb4a1f385dc46d5a/plugins/agent-cli/src/engine/workspace-package.ts
[A1]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/core_bin.rs
[A2]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/setup.rs
[A3]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/hc.rs
[A4]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/mirror_sync.rs
[A5]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/spaces/main.js
[A6]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/tabs/main.js
[A7]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/pane/main.js
[A8]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/agents/main.js
[A9]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/peek/main.js
[A10]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/new-menu/main.js
[A11]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/files/main.js
[A12]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/changes/main.js
[A13]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/worktree/main.js
[A14]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/machine-add/main.js
[A15]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/terminals-bar/main.js
[A16]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/terminals-pane/main.js
[A17]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/mods/workspace-status/main.js
[A18]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/frame/palette/main.js
[A19]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/defaults/frame/settings/main.js
[A20]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/docs/commands.md
[C1]: https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/docs/machines.md
[C2]: https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/README.md
[C3]: https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/hc.openrpc.json
[C4]: https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/paths.rs
[C5]: https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/cli.rs
[C6]: https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/docs/security.md
[C7]: https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/distribution/install.sh
[C8]: https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/distribution/install.ps1
[O1]: https://github.com/stablyai/orca/blob/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a/src/shared/workspace-layout/tab-groups/tab-group-layout-tree.ts
[O2]: https://github.com/stablyai/orca/blob/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a/src/renderer/src/components/tab-group/WorkspaceTabDragLayer.tsx
[O3]: https://github.com/stablyai/orca/blob/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a/src/renderer/src/components/pane-resize/PaneSplitResizeHandle.tsx
[O4]: https://github.com/stablyai/orca/blob/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a/src/renderer/src/components/tab-group/retained-pane/RetainedPaneHost.tsx
[O5]: https://github.com/stablyai/orca/blob/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a/src/renderer/src/components/terminal-pane/viewport/use-terminal-container-fit-sync.ts
[O6]: https://github.com/stablyai/orca/blob/cc18af50fe8c2a30fac2b9a1a4687df370dfd97a/src/renderer/src/components/terminal-pane/pty-connection/output/replay-data-drain.ts
[T1]: https://github.com/pingdotgg/t3code/blob/213cd2e025cedc4a94b197105a016fb6dbe095f7/apps/web/src/components/PersistentThreadTerminals.tsx
[T2]: https://github.com/pingdotgg/t3code/blob/213cd2e025cedc4a94b197105a016fb6dbe095f7/apps/web/src/terminalUiStateStore.ts
[T3]: https://github.com/pingdotgg/t3code/blob/213cd2e025cedc4a94b197105a016fb6dbe095f7/apps/web/src/components/ThreadTerminalDrawer.tsx
[T4]: https://github.com/pingdotgg/t3code/blob/213cd2e025cedc4a94b197105a016fb6dbe095f7/apps/web/src/components/terminal/terminalInputWriter.ts
[T5]: https://github.com/pingdotgg/t3code/blob/213cd2e025cedc4a94b197105a016fb6dbe095f7/docs/user/remote-access.md
[E1]: https://github.com/ZingerLittleBee/Heeler/blob/487087882e7464a3c408a625cc8c4cc16d46eafd/README.md
[A21]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/links.rs
[A22]: https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/terminal/drag_paths.rs
