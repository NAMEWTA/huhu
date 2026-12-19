# Agent 与 homecli

宿主运行时与持久布局的历史依据见[持久 Space](../../archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidence.md) · [#19](../../archive/changes/implemented/feature_2026-11-30-issue-19-homecli/evidence.md) · [P04](../../archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P04-homecli-derived-spaces-live-terminal.md)

## 运行时与边界

- **只用宿主官方 `hc`，彻底移除随包 HC**：插件正式命名为 `plugins/homecli`，不随安装包分发 `herdr-core`，也无内置下载器。工作台默认连接宿主全局 `herdr-core`（让用户本机已有 `hc` 机器与运行中终端双向可见，Huhu 退出时不关闭全局 Core）；E2E 与单测通过显式隔离参数连接独立临时 Core。 [宿主运行时](../../../../../plugins/homecli/src/engine/hc-host-runtime.ts) · [多机管理](../../../../../plugins/homecli/src/engine/hc-machines.ts)
- **与 SSH 插件严格独立**：`homecli` 的远端机器管理（按 `hc` 多机与目标机工作区运行 Agent CLI）与 `plugins/ssh`（独立 `ssh2` 主机运维工作台）互不耦合、不同步配置，停用任一方都不影响另一方独立运行。
- **启动解析与设置**：支持 Claude Code、Codex、Pi 与 AGY 适配；普通新会话从目录和每 Vault 的 `<vault>/.huhu/homecli/agents.json` 取默认值，用户参数覆盖目录默认参数，预览与启动共用 `resolveAgentLaunch` 并遮蔽环境值。GUI PATH 补查常见安装目录（含 `~/.local/bin`）。 [启动目录](../../../../../plugins/homecli/src/shared/catalog.ts) · [设置](../../../../../plugins/homecli/src/engine/settings.ts) · [启动解析](../../../../../plugins/homecli/src/engine/launch.ts) · [探测](../../../../../plugins/homecli/src/engine/detect.ts)

## 派生 Space、实时终端与会话历史

- [新建会话](../../../../../plugins/homecli/src/ui/LaunchMenu.tsx)按目标机探测可用程序。[启动配置](../../../../../plugins/homecli/src/ui/LaunchConfiguration.tsx)从已启用且探测成功的程序中搜索模型。搜索框中方向键进入列表，回车只选择，Esc 关闭并归还焦点。提示词、参数和模型按程序暂存。切换程序会清空环境选择，提交时核对环境修订。窄窗口将程序列表移到表单上方。
- 侧栏按机器分组，Space 与活动会话分开定位。断开的机器保留状态与已有 Space，隐藏冗余的空列表占位。[HomecliModule](../../../../../plugins/homecli/src/ui/HomecliModule.tsx) 主区采用 Orca 双行头部。36px Space 栏显示当前目录和工作区操作，34px [标签栏](../../../../../plugins/homecli/src/ui/WorkspaceTabs.tsx)承载标签及单窗格操作。[实时终端](../../../../../plugins/homecli/src/ui/LiveWorkspaceTerminal.tsx)与[分栏画布](../../../../../plugins/homecli/src/ui/WorkspaceCanvas.tsx)共用单写者租约和进程代际校验。
- 右侧文件、变更和历史工具共用抽屉宽度，默认 310px。拖动或键盘调节时限制在 220 至 560px，并为终端保留至少 320px。主区不足 600px 时改为覆盖显示。[工具栏样式](../../../../../plugins/homecli/src/ui/workbench-tools.css) · [标签样式](../../../../../plugins/homecli/src/ui/homecli.css)
- 定位原会话时优先聚焦已有窗格。尚未放置时按会话身份加入标签，空布局也能创建首个标签。没有独立的未放置预览条或收纳提示。受控任务的后台放置不改变前台焦点。[布局服务](../../../../../plugins/homecli/src/engine/workspace-layout.ts) · [放置与查重](../../../../../plugins/homecli/src/shared/workspace-layout.ts)
- **菜单联动与焦点**：通过 `WorkbenchMenu` 的下拉项打开兄弟浮层（如 `LaunchMenu`）时，必须在 `onCloseAutoFocus` 中阻止焦点回退并通过微任务延迟触发后续浮层，否则 Radix Popover 会把刚打开的启动菜单立刻关闭。 [工作台菜单](../../../../../plugins/homecli/src/ui/WorkbenchMenu.tsx) · [启动菜单](../../../../../plugins/homecli/src/ui/LaunchMenu.tsx)
- **Space 作用域原生历史**：右侧 Orca 风格「会话历史」栏随当前 Space 自动切换，只读解析 `pi`、`codex`、`claude`、`agy` 四个 provider 并支持点击恢复启动；AGY 优先读取 `transcript_full.jsonl` 并在回退紧凑日志时标注降级。Core 会话与原生历史各自保持独立身份，恢复/分支前重新核验原生文件、资料目录与 cwd。 [原生历史扫描](../../../../../plugins/homecli/src/engine/history/scanner.ts) · [目标历史栏](../../../../../plugins/homecli/src/ui/TargetHistory.tsx) · [布局包](../../../../../plugins/homecli/src/engine/workspace-package.ts)
- **共享终端的启动环境。** 桌面在启动选项中按环境 ID 和修订选择普通变量，交给 HC 启动原程序。程序决定是否回显，Engine 重启后可重连仍存活的原会话并读回输出。已有凭据留在原凭据库。桌面选用普通变量，自动化固定命令按桌面批准的目标和修订启动。[启动环境](../../../../../plugins/homecli/src/engine/launch-environment.ts) · [共享终端](../../../../../plugins/homecli/src/engine/homecli-terminal.ts) · [#28 决定](../../archive/changes/implemented/refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/decisions.md)

## 持久 Space、工作树与会话（2026-12-04 起）

- **Space 绑定机器并长期保存**：记录为 `format: 3`，按机器、绝对目录保存，带稳定识别色位 `colorSlot`（重名、隐藏、断线、重开都不变）。删除只删配置，不动目录。 [Space 存储](../../../../../plugins/homecli/src/engine/spaces.ts) · [目录匹配](../../../../../plugins/homecli/src/engine/workbench-spaces.ts)
- **一个 Git 项目收纳全部工作树**：在目标机上用 `git rev-parse --git-common-dir` 识别项目，按规范检出根区分工作树。文件标题栏的分支图标进入既有的 worktree 工具。 [项目与检出](../../../../../plugins/homecli/src/engine/project-worktrees.ts) · [worktree 工具](../../../../../plugins/homecli/src/engine/workspace-worktrees.ts)
- **外部 HC 会话的归属**：命令行直接 `hc run` 的进程按同机最深目录匹配到 Space 和检出，匹配不到的进入该机的「未归类」。用户可以保存整个目录，也可以只归入单个进程；归入不改变终止权限。 [外部归属](../../../../../plugins/homecli/src/engine/external-session-ownership.ts) · [会话集合](../../../../../plugins/homecli/src/engine/workbench-agents.ts)
- **外部终端默认只读**。归入后还需显式选择「接管会话并授权输入和终止」。[homecli.sessions.takeover](../../../../../plugins/homecli/src/engine/workbench-agents.ts) 只接受当前已保存 Space 内可核实的在线外部根进程。接管前后复核机器、Core、目录、进程代际及控制权，不能借接管取得任务终端的输入权。
- **标签关闭**。点击「×」先核对布局版本、进程代际、控制权和子进程影响。普通受管终端向 Core 请求终止，按核实结果逐窗格移除。外部只读视图可以返回。任务会话通过 `tasks.dispatch.stop` 停止原运行，重查使用 `tasks.dispatch.stop.read`。与任务详情同时停止时按同一次运行和进程代际复用已保存的 `stopId`，不改变待办完成状态。无法证实结束时保留标签，布局冲突时重读并核对。[关闭协调](../../../../../plugins/homecli/src/ui/workspace-close.ts) · [本机会话](../../../../../plugins/homecli/src/engine/sessions.ts) · [目标机布局](../../../../../plugins/homecli/src/engine/target-workspaces.ts) · [终端桥](../../../../../plugins/homecli/src/engine/terminal-bridge.ts)
- **移除机器**。[HcMachinesDialog](../../../../../plugins/homecli/src/ui/HcMachinesDialog.tsx) 在远端机器行提供「删除机器」，本机行受保护。确认框默认聚焦取消。删除只移除本机连接和侧栏入口，保留远端进程、文件与 SSH 主机配置。核实移除后刷新机器和候选，正在查看该机器时回到本机工作区。
- **断线与「检测与更新」**：离线时保留最后一屏并撤销旧输入；重连按机器、Core 和进程代次核对。Space 菜单和机器行共用一次针对所选机器的检测，结果分最新、超前和更新三种。 [机器管理](../../../../../plugins/homecli/src/engine/hc-machines.ts) · [检测与更新](../../../../../plugins/homecli/src/engine/hc-machine-updates.ts)
- **共享文件树与提交图谱**：笔记、Home CLI、SSH 和变更树共用 `@huhu/ui` 的文件树与图标。树是虚拟滚动的，E2E 定位视口外的行需要先滚动。Home CLI 变更和 Vault 同步预览共用 `CommitGraph`；Vault 同步仍留在「版本管理 → 同步」。 [文件树](../../../../../packages/ui/src/components/FileTree.tsx) · [提交图谱](../../../../../packages/ui/src/components/CommitGraph.tsx)

## 任务临时目录

桌面通过 [tasks.dispatch.directory](../../../../../plugins/tasks/src/engine/index.ts) 核对目录。真实路径匹配本机已注册 Space 时复用原项。其他目录先在内存预览，保存任务时绑定本库、本机、本任务及真实目录身份。任务只保存临时 Space ID，格式是 `space-task` 紧接 32 位小写十六进制字符，匹配 `^space-task[a-f0-9]{32}$`。[SpaceStore](../../../../../plugins/homecli/src/engine/spaces.ts) 的 `withTaskDirectory` 只在原任务授权范围内提供目录，限只读执行。

已绑定的本机会话在「任务临时目录」单独显示，可从任务详情定位并返回原任务。临时目录不进入常用 Space，浏览器不能据此发起新会话。复制任务不复制授权，解除引用后撤权，存活会话结束后再回收登记，保留用户文件。

## 受控派遣

[ControlledProviderDriver](../../../../../plugins/homecli/src/engine/controlled-provider.ts) 定义受控驱动。[装配入口](../../../../../plugins/homecli/src/engine/index.ts) 的 `registerControlledProviders` 按提供者和适配器 ID 查重，默认内置注册 Codex、Claude、Pi 与 AGY 四项驱动（允许 `HomecliOptions.controlledProviders` 按提供者覆写），桌面与 Linux 服务端打包同步分发四份受控助手脚本。Claude、Pi、AGY 驱动声明 `new` 和 `existing`，仅可续用通过代际及空闲检查的受控会话。下表列出本机驱动的接入条件。实际可派遣项取决于运行中的登记、程序、受控配置和协议探测，按 `tasks.dispatch.targets` 返回的模式与原因显示。仅支持交互式终端（TUI）或缺少受理证据时禁用自动派遣，仍可按手动启动条件另开会话。

| 驱动 | 协议助手 | 普通受控新建的核验条件 |
| --- | --- | --- |
| [CodexDispatch](../../../../../plugins/homecli/src/engine/codex-dispatch.ts) | [codex-app-server-v1](../../../../../plugins/homecli/src/engine/codex-dispatch-helper.cjs) | 解析 `codex-cli` 三段版本，最低 0.170.0。探测 `app-server` 的 stdio 能力，核实握手、原生线程和本轮受理凭据。 |
| [ClaudeDispatch](../../../../../plugins/homecli/src/engine/claude-dispatch.ts) | [claude-stream-json-v1](../../../../../plugins/homecli/src/engine/claude-dispatch-helper.cjs) | 核对 Claude Code 版本输出、双向 `stream-json`、会话绑定与消息回放。同一会话的有效助手事件须能通过输入回放或父消息标识关联至本轮。 |
| [PiDispatch](../../../../../plugins/homecli/src/engine/pi-dispatch.ts) | [pi-rpc-v1](../../../../../plugins/homecli/src/engine/pi-dispatch-helper.cjs) | Pi 1.10.0，要求 RPC、隔离的会话及配置目录和工具控制能力。按 `agent_start`、`turn_start` 和用户消息核对输入摘要。结束还要核对 `agent_settled` 和原会话空闲状态。 |
| [AgyDispatch](../../../../../plugins/homecli/src/engine/agy-dispatch.ts) | [agy-controlled-v2](../../../../../plugins/homecli/src/engine/agy-dispatch-helper.cjs) | macOS 普通安装经 `agy acp --sandbox` 建立只读会话。每轮独占一个请求，按会话收集文本，以原请求 ID 的终态确认受理和结果。无回问、中断、工作区写入或独立推理强度选项。支持双向 stream-json 的专用安装仍须核验 `verifiedBridge` 和握手。 |

### CLI 识别和派发约定（2026-12-17）

- 复用记录：对照 Orca [命令发现](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/preflight/agent-command-detection.ts) 和 [Shell 搜索路径](https://github.com/stablyai/orca/blob/b26ef56709c76065ede3aa27da2d14c14906baaa/src/main/ipc/command-path/agent-detection-shell-path.ts)。沿用 Huhu 显式配置、PATH、安装目录的查找顺序。交互终端保留命令名。隔离派发在切换 HOME 前通过 [controlledEntry](../../../../../plugins/homecli/src/engine/controlled-entry.ts) 核验 Volta 包归属，绑定 Codex 原生程序及 Pi 的 Node 入口，避免直接运行共享的 volta-shim。
- AGY 桌面端使用独立目录 `<userData>/homecli/agy-dispatch/<localVaultInstanceId>/agy-home`，可用 `HUHU_AGY_DISPATCH_HOME` 指定私有目录。首次派发前将 `HOME` 和 `ANTIGRAVITY_CLI_HOME` 同时设为该目录并用绝对路径运行 `agy login`。不读取个人会话凭证。macOS 沙箱只允许写入私有目录和 /dev/null，拒绝启动其他程序，拒绝 ACP 授权请求。未登录时返回 `agy_login_required`，不发送任务。其他平台无已核验控制桥时只能手动启动。


Codex 优先使用显式配置和 `HUHU_CODEX_DISPATCH_BIN`、`HUHU_CODEX_DISPATCH_HELPER`、`HUHU_CODEX_DISPATCH_HOME`。未指定时，程序按最新设置从 [detector.locate](../../../../../plugins/homecli/src/engine/detect.ts) 解析，助手由[桌面监督进程](../../../../../apps/desktop/src/main/engine-supervisor.ts)传入或从模块目录加载。私有资料目录为受控根下的 `codex-home`，与个人 `~/.codex` 及全局 `CODEX_HOME` 隔离。普通只读新建核验程序摘要。`nativeChoiceBridge` 还要匹配 Windows 或 Linux x64 指定构建的 SHA-256。工作区写入仅向通过核验的 Linux x64 构建开放，须复核当前工作区批准记录及实际沙箱。[原生恢复条件](tasks-and-automations.md#派遣目标与原生历史)

[AgentDispatch](../../../../../plugins/homecli/src/engine/dispatch.ts) 先冻结配置和输入身份。新建沿用 `requestId`，在创建回执绑定原进程后通过 `projectControlled` 幂等放置一个标签。四套驱动对外置程序、Node 与助手统一按 `realpathSync`、`isFile()`、`dev/ino/size/mtimeNs/ctimeNs` 元数据指纹（及适用时的 SHA-256）校验身份，不对外部二进制一刀切拒绝 `umask 0002` 或 CI 工具缓存的写位；Huhu 自行创建的私有控制/配置/会话目录、`auth.json` 与 POSIX Unix socket（超 103 UTF-8 字节时回退 `/tmp` 私有短目录，退出时清理）强制校验属主与 `0o077`/`0o600`。非空自定义启动参数（`controlled_arguments_unsupported`）和不兼容环境变量（`dispatch_environment_unavailable`）作为永久不支持原因单独返回，与承接临时 I/O 异常的通用 `controlled_configuration_unavailable` 区分（核对：2026-12-17，`92e21af32`）。驱动先建立通道，首次写入前复核代际、授权与输入租约并保存写入意图。只有执行身份、输入摘要、原生会话和轮次都匹配才确认受理。忙时等待，明确未写才可重新准入，写后未知只查原回执。[派遣存储](../../../../../plugins/homecli/src/engine/dispatch-store.ts) · [回执轮询](../../../../../plugins/homecli/src/engine/execution-receipts.ts) · [远端单独核验](../../../../../plugins/homecli/src/engine/remote-task-dispatch.ts)

## 历史验证边界

阶段三用同一 Linux 主机上的两个独立 Core 验证多机归属、持久布局、单写者与重连。A1–A16 通过。A17 验到所选机器的检测路由，HC 官方发行查询与真实升级仍缺实测。A18 验到分组、断线状态与明暗截图，系统强制颜色与读屏仍缺实测。真实独立服务器、真实 OpenSSH 登录与多窗格跨版性能对照也留待实机核验。[阶段三逐项结果](../../archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/08-integrated-acceptance.md)

v0.0.3 的 Linux、Windows 与 macOS 安装包 CI 和包内验收均已通过。早期 Linux 候选另验过实时 PTY、原生历史恢复，以及 10 MiB 终端输出期间的输入延迟（C6 复跑 p95 为 31.9 ms）。Tasks 的受控原生派发有独立的资格条件。[发布记录](../../deploy/github/releases/2026-12-05-0.0.3.md) · [#19 候选记录](../../archive/changes/implemented/feature_2026-11-30-issue-19-homecli/evidences/11-candidate.md) · [任务与自动化](tasks-and-automations.md)
