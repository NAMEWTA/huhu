# #19 homecli 本地与远程工作台规格

用户选定主机和项目后，能直接在那个目录打开 Shell 或 Agent，切换工作区后找回同一进程，也能从 CLI、MCP 和 Task 定位同一次运行。产品名、插件 ID 和公共能力族统一为 `homecli`。下列条款以 2026-11-29 的 Issue 为依据。旧实现、固定源码及本轮静态核对见[需求简报](brief.md) · [完整来源 §0–15](source/issue-19.md)。

由[批次调度](../feature_2026-11-30-program-workbench-wave/program.md)统一派发、分配共享文件并组织同一候选的验收。界面采用用户确认的[原型 4a87fc9c](prototype-review.md)。[复刻源码与绝对路径](../feature_2026-11-30-program-workbench-wave/sources.md#homecli)列出可直接读取的本机文件及对应上游固定提交。

## 1. 首次使用与宿主维护

| 条件与动作 | 用户和调用者应观察到的结果 |
| --- | --- |
| 打开 Vault、查询工具目录/只读状态，或执行冷态导出 | 只读取可用信息，不启动 Core 或触发联网安装。插件停用时，其公开能力从有效目录退出，实际调用被拒绝。Web 显示准备动作所在的 Engine 主机。 |
| 首次真正进入工作台，或获准的启动请求需要 HC | 依次检查显式配置、Engine PATH、平台常见安装位置和限时的登录环境 PATH。核验候选的真实版本及来源。显式错误路径给出修复入口。记录 executable 与 daemon 各自的版本。 |
| 兼容 HC 已安装，网络离线 | 直接工作。缺失时仅在官方稳定发布的 generation 受支持后运行官方用户级安装器，展示进度/取消。成功后重新发现、握手并继续原意图一次。 |
| 并发首次进入、断网、取消、安装中断或权限不足 | 同一宿主用户的安装有一个进行中的写入者，跨进程识别遗留锁。重试从实况探测开始，保留已装文件，返回可执行的恢复办法。管理器所有的安装交给对应维护入口。 |
| 二进制和运行中服务版本不同，或用户请求更新 | 分别展示两个版本、协议代次、必需方法和可选特性。过旧引导修复 HC，过新引导更新 Huhu。官方更新按宿主安装互斥，列出共享影响。只重连本次选定的会话。 |

Issue 冻结的首个验证目标为 HC 0.1.22 / generation 1。实施时核验官方发布与所需方法，记录实际范围。Huhu 取消自己的锁文件、下载器、资源注入与包内副本。CLI 的安装和更新权限由 Engine 校验，Renderer 通过宿主及既有鉴权能力交互。[现有打包步骤](../../../../../../../.github/workflows/release.yml) · [官方发现与安装参考](https://github.com/herdrdev/herdr-app/blob/7cefd73be2560d98ebe758cd2e9019ca22e611b1/src/core_bin.rs)

## 2. 连接、身份与进程所有权

- 每个操作绑定 Vault、Engine 设备、稳定 host 引用、Core/session、完整 terminal address 与进程代次。工作区另带目标目录及配置版本，受控派遣另带 Task/run/attempt。两台机器即使都有 `t3`、相同目录和原生会话 ID，也能分别选中、查回和授权。
- 同一宿主可用同一 HC 安装运行多个隔离的受管 Core。显式接入已有 Core 时标记为借用。每个子进程单独构造 endpoint、session 与配置/状态环境。探测不得调用会按需启动服务的 `connect`。处理 socket/pipe、stdio 与远端中继时校验协议响应。
- 在 hello 应答后按协商切换到 framed 协议。attach 依据握手与实际中继支持的能力启用输入和 resize。快照与事件序号衔接，漏事件先重读，过期代次回调失效。失联保留布局并标“待核对”，恢复附着原终端。输入和启动意图均不得因重连自动重放。
- controller 持有输入和尺寸控制。observer 有界读取。切页仅改变视图。释放借用连接只清理本地 attach/订阅，保留外部 Core 及其他消费者。应用退出、切 Vault、停用模块分别处理视图、授权和已受理任务。[现有 client](../../../../../../../packages/herdr-client/src/client.ts) · [上游协议](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/README.md)

## 3. 远程工作与来源归属

1. 远程机器就是 HC machine，按 herdr-app 的方式管理，与 SSH 插件无关（2026-11-30 用户决定，见[决策记录](decisions.md#2026-11-30-用户决定homecli-远程机器与-ssh-插件分开)）。添加对话框接受 HC 支持的全部写法：`~/.ssh/config` 里的 Host（对话框列出这些 Host 供选择）、`user@host`、`user@host:port`、`ssh://` 形式，以及高级选项 `--via` 命令、`--session`、`--temp`。机器列表来自 `machine.list`。每台机器显示名称、连接状态（connected / needs_login / needs_update / 离线及 HC 给出的原因）、OS/架构和 logout 保活状态，保活状态分可保活、不能保活、未知三种。需要人工应答的登录用可见的 `hc machine login`，连接的协议方法为 `machine.connect`。更新用官方 `hc machine update`；重命名与移除分别对应 `machine.rename`、`machine.rm`。执行前说明目标机上的后果。[固定协议方法](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/schema/hc.openrpc.json) · [CLI 命令映射](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/crates/herdr-core/src/cli.rs)
2. 需要口令、验证码或首次主机密钥确认时，homecli 在一个可见的终端分栏里运行 `hc machine add` 或 `hc machine login`，用户在终端里完成交互，结束后机器列表自动刷新。Windows 只支持密钥或 ssh-agent，界面直接说明这一限制。用户自填的 `--via` 命令必须原样传递 stdin/stdout、不交互。Windows 上 `--via` 按 CommandLineToArgvW 拆分且不经 shell，Unix 上是一行 sh。界面校验后原样交给 HC，打包后的入口须分平台实测。宿主没有 OpenSSH 客户端时，显示依赖状态和安装指引。
3. CLI 探测、启动目录、文件预览、Git diff/提交、worktree 与原生历史在目标机完成，远端 I/O 只走 HC 的 `exec --on`、`file --on` 与终端，不调用 SSH 插件的 SFTP 或 exec。移除机器只忘记连接。远端的同名目录和 CLI 不可用时，反馈指向该机。不在本机补跑。远端重启后核对进程/代次。
4. Codex、Claude、Pi 的历史分别带 provider/profile、host、原生会话、代次、谱系与有界游标。支持的恢复与分支操作按目标能力开启。由公开服务向 #18 提供被授权来源的证据窗口，显示 exact/partial/缺源等状态。Task 的原生受理/完成证据独立于 TUI 能否打开。[HC machine 契约](https://github.com/herdrdev/herdr-core/blob/c0a21b938794657b4a1a02325d220c349630ef8d/docs/machines.md) · [#18 历史消费者](../feature_2026-11-29-issue-18-knowledge-memory/tasks/M05-evidence-ingestion.md)

**与 SSH 插件的边界。** homecli 不读取 SSH 插件的主机、口令、known-hosts 或跳板路由，不依赖它的任何能力。用户想在 homecli 里用某台 SSH 插件中的主机时，自己在 `~/.ssh/config` 写 Host 或用 `--via` 添加。停用 SSH 插件、SSH 插件里没有主机，都不影响 homecli 的远程功能。反过来，停用 homecli 也不影响 SSH 插件。

## 4. herdr-app 交互对照与验收

2026-11-30 用户在 Windows 上对比了当前工作区和 herdr-app，要求“全面的重构调整优化，特别是这些组件，交互，布局等，按herdr-app等相关的复刻复制照抄就行，不要有太多想法”。[当前工作区截图](../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/source-screenshots/12-homecli-workspace.png) · [herdr-app 截图](../../../../../../../temp/skills-hub/dev/2026-11-30-workbench-ux-repair/source-screenshots/13-herdr-app-reference.png)

| 区域 | herdr-app（目标） | 当前 Huhu（要去掉的差异） |
| --- | --- | --- |
| 侧栏 | 顶部：应用名、搜索、收起侧栏。`Spaces` 按机器分组，每组一行显示机器名（This computer / ubuntu26）、`+`、连接状态点和折叠箭头，组内列出 Space，末行是“New space there”。中部是 `Agents` 区，标题旁有历史图标，没有状态时给一句说明。底部固定 `Settings` 与 `Add machine`。 | `Spaces` 标题旁挤着编辑、删除、新增三个图标。没有机器分组。底部是虚线框“新建 Space”。Core 状态以小字放在侧栏角落。 |
| 主区 | 顶栏只有 Tab 与 `+`，右侧是 `Files`、`Changes` 两个切换。没有打开 Space 时，在主区正中显示一行提示和快捷键（“No space open. Make one (ctrl-shift-n).”）。 | 顶部显示 Vault 路径和两个图标按钮。空分栏是一张带边框的卡片，里面有移动箭头组（✥ ← → ↑ ↓）和“在此处新建”按钮。 |
| 辅助栏 | Files / Changes 按需打开，历史从 Agents 区的历史图标进入。 | 右侧常驻“会话历史”栏，带范围、提供方两个下拉和三个筛选页签，空态“正在扫描会话历史…”占满整栏。 |
| 状态栏 | 一行：当前机器、agent 数、`Ctrl+Shift+P commands`。 | 两行说明文字分散在底部两侧。 |

生产实现从复刻索引所列 `defaults/mods/`、`defaults/frame/` 直接复制或转译工作区树、命令、关闭处理与布局，接入 Huhu 的工作台状态、TerminalView 与宿主接口。07 逐区对照上表范围。原型与实现都按 herdr-app 固定提交的实际渲染照搬结构、顺序、密度和空态写法，只把文字换成中文并接入 Huhu 主题变量。偏离上游的地方须在原型确认记录中逐条写明理由。

| 工作台入口 | 可演示的行为 |
| --- | --- |
| Host / Spaces / New | 按主机组织工作区、目录、分支和 worktree，支持创建、命名、排序和空态。“+”使用点击处的主机/工作区/分栏。新菜单区分 Shell 与 Agent，展示目标机可用 CLI、官方模板与高级参数。 |
| Tab / Pane / 布局预设 | 嵌套四向分栏、中心放置、交换、跨 Tab 移动、比例、方向键、聚焦和最大化。支持布局切换、克隆、复位以及区域显示/隐藏/调整。拖动有落点预览，取消、失焦、卸载恢复原布局。成功一次按 revision 提交。 |
| Agents / Peek / 状态 | 呈现父子树、pin、已读、需处理与未知状态。未入正式分栏的终端可临时预览、keep 到同机工作区或 park 回树。settle/unsettle 收起/恢复 Tab。需要处理时再出现。 |
| Files / Changes / Worktrees | 按目标目录列树并有界预览文本，说明二进制/过大限制。提交前展示实际文件范围，删除 worktree 前展示未提交及未推送内容。关闭工作区保留项目目录。 |
| 终端、工具栏、命令和设置 | 搜索词属于当前 terminal。支持选择/复制、右键、HTTP/OSC8、文件行号和相对终端地址。文件或图片抵达目标机后才插入已引用的路径，拒绝控制字符且不附加回车。命令面板提供检索/最近项，字体、色彩、滚动、通知复用 Huhu 设置。 |
| 可达性和资源 | 真实插件容器宽度决定辅助栏/抽屉，输入区域可见。支持四向操作的键盘路径、可见焦点、中文 IME、多行粘贴、备用屏幕、缩放和 DPR 变化。只在可见非零尺寸时 fit。保活视图数量有上限，淘汰 renderer 后底层进程仍可附着。 |

### 用户动作的后果

| 动作 | 效果 |
| --- | --- |
| 切 Host、切 Tab、收起面板、settle | 切换或隐藏视图，后台进程继续。unsettle 或该 Tab 的 Agent 需处理时可再显示。 |
| park / keep | park 移出正式 pane 并关闭该 terminal 的 HC keep，当前程序继续运行，子 Agent 回到父项。keep 将运行对象放回同机正式 pane。受控 Task 保留必要绑定，观察者只可收起自己的视图。 |
| 关闭 pane、Tab 或工作区 | 有控制权时按实时 ownership 解析相应终端及受影响的子项。仍在执行或受控时一次展示范围并确认。已结束项直接收起。观察者只可收起视图。“隐藏工作区”保留进程。 |
| 断开/移除机器、退出界面、停用插件 | 断开不终止远程进程。停用撤销能力与委派，已受理运行按原 attempt 收尾或待核对。取消关闭对话框返回触发控件，初始焦点落在安全动作。 |

验收以具体版本原型的走查、上游同场景实机渲染、Huhu 桌面与邀请 Web 的操作及进程状态共同判定。宽度覆盖 800×600、实际窄容器及常用桌面尺寸，核对 125% / 150% / 200% 缩放、跨显示器 DPR 和无权控制情形。旧 #4 原型只说明历史界面。[上游功能与交互矩阵 §7–8](source/issue-19.md) · [共享终端](../../../../../../../packages/ui/src/components/TerminalView.tsx)

## 5. 持久化、公共能力和一次切换

| 所有者 | 写入、读取与失败语义 |
| --- | --- |
| Vault 和 HC document | Vault 保存工作区绑定与设备偏好。HC document 按 Vault、host、Core 分区，以 CAS 保存布局。版本冲突重读且保留本次意图。冷态导出仅带可移植配置和已接受布局修订，剥离活绑定与设备私有项。 |
| Kernel / CLI / MCP | 同一描述符、schema 与 handler 服务 Desktop、Web、普通 CLI 与 MCP。`homecli.*` 覆盖 runtime、machines（Issue 原称 hosts，对应 HC machine）、workspaces、sessions、layout、history、runs。正式名称在 P0 冻结。列目录、实际调用、旧会话重试都要检验当前授权。 |
| Tasks / Automations | 保留派遣意图、attempt、输入所有权及可信 provider 回执。重复请求查询原运行。一个 worker 可承接多项任务。周期观察仍在 Automations 可查、改、停、删。 |
| 切换负责人 | 同批切换包名、插件与服务 ID、能力、路由、首页、设置、查询失效、样式、测试、帮助、CI 与打包。不读取旧 agent-cli 的插件数据、计划或布局，也不提供别名，需要时由用户重新配置（2026-11-30 不做兼容）。切换前排空在途 attempt。保留用户项目、宿主全局 HC 以及其他消费者需要的 protected launch/native PTY。 |

## 6. 完成判据

两台远端和本机使用重名目录/终端时，从创建工作区、启动、输入、断线重挂到查历史及引用结果，全程对象一致。借用 Core 和其他主体资源保持其真实生命周期。SSH 插件停用或没有任何主机时，上述流程照常完成；homecli 停用时，SSH 插件的远程流程照常完成。性能按同机/网络/DPR 比较 1、4、8 个 pane 的输入延迟 p50/p95、拖动帧时间、CPU/RSS 及回收。分别记录冷安装和已有 HC 的进入耗时。Linux x64、Windows x64、macOS arm64 分列包内安装、machine 添加（含 `--via`）、原生回执、真实 IME 和限制。没有实测的格子保留“未验证”。[验收矩阵与方法 §13](source/issue-19.md) · [任务及证据入口](plan.md) · [决策记录](decisions.md)
