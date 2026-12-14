# Agent 与 homecli

Space、工作树与会话按阶段三合入提交 `6178646a` 核对，验证范围于 2026-12-05 按 `631db5a1` 和 v0.0.3 发布记录更新。其余条目沿用 2026-12-02 的 `ff0d8ec3`。#19 与 v0.0.1 P04 已取代原 `plugins/agent-cli/` 与随包 HC 实现。[持久 Space](../../archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidence.md) · [#19](../../archive/changes/implemented/feature_2026-11-30-issue-19-homecli/evidence.md) · [P04](../../archive/changes/implemented/bug-fix_2026-12-01-v001-ux-repair/evidences/P04-homecli-derived-spaces-live-terminal.md)

## 运行时与边界

- **只用宿主官方 `hc`，彻底移除随包 HC**：插件正式命名为 `plugins/homecli`，不随安装包分发 `herdr-core`，也无内置下载器。工作台默认连接宿主全局 `herdr-core`（让用户本机已有 `hc` 机器与运行中终端双向可见，Huhu 退出时不关闭全局 Core）；E2E 与单测通过显式隔离参数连接独立临时 Core。 [宿主运行时](../../../../../plugins/homecli/src/engine/hc-host-runtime.ts) · [多机管理](../../../../../plugins/homecli/src/engine/hc-machines.ts)
- **与 SSH 插件严格独立**：`homecli` 的远端机器管理（按 `hc` 多机与目标机工作区运行 Agent CLI）与 `plugins/ssh`（独立 `ssh2` 主机运维工作台）互不耦合、不同步配置，停用任一方都不影响另一方独立运行。
- **启动解析与设置**：支持 Claude Code、Codex、Pi 与 AGY 适配；普通新会话从目录和每 Vault 的 `<vault>/.huhu/homecli/agents.json` 取默认值，用户参数覆盖目录默认参数，预览与启动共用 `resolveAgentLaunch` 并遮蔽环境值。GUI PATH 补查常见安装目录（含 `~/.local/bin`）。 [启动目录](../../../../../plugins/homecli/src/shared/catalog.ts) · [设置](../../../../../plugins/homecli/src/engine/settings.ts) · [启动解析](../../../../../plugins/homecli/src/engine/launch.ts) · [探测](../../../../../plugins/homecli/src/engine/detect.ts)

## 派生 Space、实时终端与会话历史

- **按机器分组的派生 Space 与实时主区（P04）**：侧栏按 `hc` 机器分组展示 Space（含浮动 `⋯` 菜单），Agents 仅显示可操作的活动/可控会话（不再展示已结束死项），旧 `AgentPeek` 只读预览卡与 `pinned`/`read`/`unread` 实时标记已删除。主区直接承载实时可交互 `TerminalView` 与工作区工具（终端画布、文件、变更、worktree），遵守单输入租约与代次校验；从侧栏或 `⋯` 菜单派生 Space 时保留已保存的多窗格 Space 布局，不让未落格/收纳会话覆盖主布局。 [派生 Space](../../../../../plugins/homecli/src/engine/workbench-spaces.ts) · [实时终端](../../../../../plugins/homecli/src/ui/LiveWorkspaceTerminal.tsx) · [画布](../../../../../plugins/homecli/src/ui/WorkspaceCanvas.tsx) · [终端桥](../../../../../plugins/homecli/src/engine/terminal-bridge.ts)
- **菜单联动与焦点**：通过 `WorkbenchMenu` 的下拉项打开兄弟浮层（如 `LaunchMenu`）时，必须在 `onCloseAutoFocus` 中阻止焦点回退并通过微任务延迟触发后续浮层，否则 Radix Popover 会把刚打开的启动菜单立刻关闭。 [工作台菜单](../../../../../plugins/homecli/src/ui/WorkbenchMenu.tsx) · [启动菜单](../../../../../plugins/homecli/src/ui/LaunchMenu.tsx)
- **Space 作用域原生历史**：右侧 Orca 风格「会话历史」栏随当前 Space 自动切换，只读解析 `pi`、`codex`、`claude`、`agy` 四个 provider 并支持点击恢复启动；AGY 优先读取 `transcript_full.jsonl` 并在回退紧凑日志时标注降级。Core 会话与原生历史各自保持独立身份，恢复/分支前重新核验原生文件、资料目录与 cwd。 [原生历史扫描](../../../../../plugins/homecli/src/engine/history/scanner.ts) · [目标历史栏](../../../../../plugins/homecli/src/ui/TargetHistory.tsx) · [布局包](../../../../../plugins/homecli/src/engine/workspace-package.ts)
- **共享终端的启动环境。** 桌面在启动选项中按环境 ID 和修订选择普通变量，交给 HC 启动原程序。程序决定是否回显，Engine 重启后可重连仍存活的原会话并读回输出。已有凭据留在原凭据库。桌面选用普通变量，自动化固定命令按桌面批准的目标和修订启动。[启动环境](../../../../../plugins/homecli/src/engine/launch-environment.ts) · [共享终端](../../../../../plugins/homecli/src/engine/homecli-terminal.ts) · [#28 决定](../../archive/changes/implemented/refactor_2026-12-06-issue-28-homecli-unified-hc-terminal/decisions.md)

## 持久 Space、工作树与会话（2026-12-04 起）

- **Space 绑定机器并长期保存**：记录为 `format: 3`，按机器、绝对目录保存，带稳定识别色位 `colorSlot`（重名、隐藏、断线、重开都不变）。删除只删配置，不动目录。 [Space 存储](../../../../../plugins/homecli/src/engine/spaces.ts) · [目录匹配](../../../../../plugins/homecli/src/engine/workbench-spaces.ts)
- **一个 Git 项目收纳全部工作树**：在目标机上用 `git rev-parse --git-common-dir` 识别项目，按规范检出根区分工作树。文件标题栏的分支图标进入既有的 worktree 工具。 [项目与检出](../../../../../plugins/homecli/src/engine/project-worktrees.ts) · [worktree 工具](../../../../../plugins/homecli/src/engine/workspace-worktrees.ts)
- **外部 HC 会话的归属**：命令行直接 `hc run` 的进程按同机最深目录匹配到 Space 和检出，匹配不到的进入该机的「未归类」。用户可以保存整个目录，也可以只归入单个进程；归入不改变终止权限。 [外部归属](../../../../../plugins/homecli/src/engine/external-session-ownership.ts) · [会话集合](../../../../../plugins/homecli/src/engine/workbench-agents.ts)
- **收起、中断与终止分开**：窗格「×」只收起视图（受控 Task 也不弹确认），终止走「终止进程」确认框。输入沿用单写者租约：等待中的观察者在控制者离开后先接管；只有任务实际持有输入权时，才拒绝结束会话。 [终端桥](../../../../../plugins/homecli/src/engine/terminal-bridge.ts) · [会话操作](../../../../../plugins/homecli/src/engine/sessions.ts) · [关闭确认](../../../../../plugins/homecli/src/ui/WorkspaceCloseDialog.tsx)
- **断线与「检测与更新」**：离线时保留最后一屏并撤销旧输入；重连按机器、Core 和进程代次核对。Space 菜单和机器行共用一次针对所选机器的检测，结果分最新、超前和更新三种。 [机器管理](../../../../../plugins/homecli/src/engine/hc-machines.ts) · [检测与更新](../../../../../plugins/homecli/src/engine/hc-machine-updates.ts)
- **共享文件树与提交图谱**：笔记、Home CLI、SSH 和变更树共用 `@huhu/ui` 的文件树与图标。树是虚拟滚动的，E2E 定位视口外的行需要先滚动。Home CLI 变更和 Vault 同步预览共用 `CommitGraph`；Vault 同步仍留在「版本管理 → 同步」。 [文件树](../../../../../packages/ui/src/components/FileTree.tsx) · [提交图谱](../../../../../packages/ui/src/components/CommitGraph.tsx)

## 验证边界

阶段三用同一 Linux 主机上的两个独立 Core 验证多机归属、持久布局、单写者与重连。A1–A16 通过。A17 验到所选机器的检测路由，HC 官方发行查询与真实升级仍缺实测。A18 验到分组、断线状态与明暗截图，系统强制颜色与读屏仍缺实测。真实独立服务器、真实 OpenSSH 登录与多窗格跨版性能对照也留待实机核验。[阶段三逐项结果](../../archive/changes/implemented/feature_2026-12-03-homecli-persistent-spaces/evidences/08-integrated-acceptance.md)

v0.0.3 的 Linux、Windows 与 macOS 安装包 CI 和包内验收均已通过。早期 Linux 候选另验过实时 PTY、原生历史恢复，以及 10 MiB 终端输出期间的输入延迟（C6 复跑 p95 为 31.9 ms）。Tasks 的受控原生派发有独立的资格条件。[发布记录](../../deploy/github/releases/2026-12-05-0.0.3.md) · [#19 候选记录](../../archive/changes/implemented/feature_2026-11-30-issue-19-homecli/evidences/11-candidate.md) · [任务与自动化](tasks-and-automations.md)
