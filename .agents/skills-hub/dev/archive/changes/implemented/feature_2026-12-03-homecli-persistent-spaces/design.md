# HC 执行与 Home CLI 交互设计

## 用户从哪一侧开始都能继续

在本机的「Huhu 开发」点「新建会话 → Codex」时，Home CLI 已知道目标机器、Space ID、根目录与标签落点。Engine 复核目录和可用程序，把这次启动交给 HC 并保存回执。成功后，树和窗格都指向这次启动的同一个进程。

在工作台之外运行 `hc run --bg --on ubuntu26 --cwd /srv/ops -- sh` 时，HC 也会列出新终端。Home CLI 读取机器、父关系、启动/报告目录和标签。若该机已有对应 Space，就在其中显示外部会话。其余可从该机的「未归类」直接打开，随后按需保存目录。此处打开只做 attach。上述调用中的 `sh` 是 Linux 示例。[HC 官方 run 参数](https://github.com/herdrdev/herdr-core/blob/779b86394f304f4b433b4db6ac9218005754857a/docs/commands.md#hc-run)

## 为什么采用这个结构

| 方案 | 打开空项目 | 从其他入口启动 HC | 长期成本 |
| --- | --- | --- | --- |
| **由 Home CLI 保存 Space，用 HC 运行事实补全会话树（建议）** | 始终可见，已有 SpaceStore、私有布局和端点可用 | 通过已有实时列表发现，显式归属优先，目录匹配兜底 | 需要把现有归属逻辑和多入口焦点对齐。进程生命周期只有 HC 一个事实来源。 |
| 只从活跃 HC 进程与目录生成整棵树 | 最后一个终端退出后，再次打开时缺少这个项目 | 自动反映运行态 | 为了保留空项目仍需另存记录。若把每个发现目录永久保存，短命构建目录也会进入常用列表。 |
| 导入 herdr-app 的整套工作区模型，或镜像第二套会话库 | 可以显示对方维护的布局 | 需解决两个 UI 的布局写入与进程归属冲突 | 上一轮已确认两款客户端独立，Huhu 已有 Vault、私有布局、任务与授权体系。 |

建议把**日常交互入口集中在 Home CLI**。用户仍可在原生 hc 使用同一个 Core，界面读取同一批真实进程。GUI 承担机器、Space、会话的定位和状态反馈，HC 继续创建、运行与连接终端。发现范围是当前宿主 Core 及已连接 machine 所暴露的 HC 会话。独立 Core、另一 HC session 或未交由 HC 管理的系统进程需要相应的连接或启动入口。这项选择保留已在工作的命令行用法。[既有决定](../bug-fix_2026-12-01-v001-ux-repair/decisions.md)

## 谁保存哪些事实

| 对象 | 已有所有者 | 这次具体改动 |
| --- | --- | --- |
| 机器、登录、连接、真实进程及退出结果 | 宿主官方 HC 与现有 `HcMachines` 客户端 | 沿用 Core 身份、machine ID 和终端进程绑定。列举、重连及外部启动统一刷新既有实时投影，机器改名更新显示地址，相同短名不会跨机接管。 |
| Space 的 ID、目录、绑定与 revision | Vault 的 `SpaceStore`，外部绝对路径、远端 Core/machine/根目录绑定保存在当前设备 runtime | 重用现有存储与本机/远程能力，并让新建、重命名、缺绑定、同目录冲突有一致的可见结果。UI 私有选择以 Vault+本设备保存，无凭据或进程特权进入可移植记录。 |
| 由工作区发起的进程归属 | 本机 `SessionsService` 启动回执 + `launchLabels`，远端现有 `HcMachines` 记录，`TargetWorkspaces.launch` 知道目标 Space | 本机直接使用经校验的 session.spaceId。让远端工作区启动把已知 Space ID 放入同一份意图/回执与工作区启动标签，恢复时复核。机器维护终端继续按自身来源区分。单个标签不构成归属或授权证明。 |
| 外部终端的显式选择 | 现有外部附着使用 Vault、Core、machine、地址末段、创建时间与 PID 派生稳定键，附着连接本身为临时 | 只有用户点击「归入」才在现有设备 runtime 留一条「进程键 → Space ID」关系，随原进程终结或身份失效回收，断线保留待核对。按目录自动显示和创建持久 Space 不要求给外部进程写标签。不会跨 Vault/engine 设备传播这条操作偏好。 |
| 标签、分栏与已接受的布局 | `WorkspaceLayoutService` / `TargetWorkspaces` 使用 Home CLI 的私有 HC 文档与版本，远程有本设备缓存，导出包能清空进程绑定 | 复用原布局版本、落位、并发冲突与 park/keep 能力。外部临时附着沿用 `LiveWorkspaceTerminal`，若只归类，直接定位临时视图即可，无需把外部进程强写入只接受受管会话的远端 layout。 |
| 当前选择、展开/隐藏、最近焦点 | 工作台现有选择、隐藏集合及焦点记录 | 持久保存本设备最近 Space/标签/分栏与导航偏好。切换/重开时核对引用，挂载失败就在原处解释。终端输出与 CLI 历史继续由原服务持有。 |

### 一个项目有多份 worktree 时如何定位

在本机的例子里，`/work/huhu` 和 `/work/trees/huhu-review` 共享同一个 Git 公共目录。`/work/trees/atlas-review` 属于 Atlas 的公共目录。两份 review 检出都可以显示 `feat/review`。侧栏先分机器，再分项目，并在各自项目下显示工作树。点一条会话直接定位原 tab / pane。普通目录 Space 直接显示会话。

1. 为已保存的 Git 项目读取现有 Git 摘要和 `git worktree list --porcelain -z`。将 `git rev-parse --path-format=absolute --git-common-dir` 的目标机规范路径与已有 machine/Core 身份组合，用于识别仓库。用清单中核实的检出根区分工作树。用户可见的 Space ID 继续稳定。项目 URL、同名分支、路径末段不作为归属键。[项目实际读取](../../../../../../../plugins/homecli/src/engine/workbench-git.ts) · [Git worktree 清单](https://git-scm.com/docs/git-worktree) · [rev-parse](https://git-scm.com/docs/git-rev-parse)
2. 对可见项目的检出建立本次刷新可用的根目录索引。先匹配最长目录边界，再使用目标机 Git 事实核对嵌套仓库、submodule 或独立 clone。未知仓库内的外部进程进该机「未归类」。项目注册、worktree 创建或移除、重新连接时重取清单，普通会话刷新复用结果。缺 Git、无权读取或暂时离线时保留已确认项和不确定状态。普通非 Git Space 仍用目录边界匹配。
3. 标签属于项目布局，每个会话引用所选 worktree 的启动根。调用启动、Git、文件、diff、提交、worktree、历史等能力时，从当前具体窗格或明确选择的工作树取上下文。Engine 核对检出属于所选项目及机器，再使用由目标机解析的根。临时终端的真实 cwd 在窗格独立显示。分类不修改当前程序。分支切换更新显示名，已移除或身份有变的检出不可静默改用主树。设备缓存可保存已核实的路径和分支。跨 Vault 包恢复重新核实机器与目录。
4. 本机 `workspace-worktrees.ts` 和远端 `TargetWorkspaces.openWorktree/createWorktree` 当前会把子检出另绑 Space。目标行为是返回原项目下的检出定位。现有外部调用方对核实、写权限、操作回执的要求继续满足，涉及形状的调用方、能力清单和测试同批切换。保留同一个 Space 的布局与每个终端身份。新建标签或分栏只创建会话。实际创建、移除磁盘 worktree 必须走用户点选的专门入口。[本机能力](../../../../../../../plugins/homecli/src/engine/workspace-worktrees.ts) · [目标机能力](../../../../../../../plugins/homecli/src/engine/target-workspaces.ts)

### 最小改动落点

1. 在 `workbench-agents.ts` 现有 `liveFacts/project` 中集中给出每个可见进程的机器、稳定 ID、归属来源、Space、检出、父关系与当前活动。复用 `workbench-spaces.ts` 的目标 OS 路径比较。先建立经证实的身份与显式归属，再核对目标机检出和目录，最后整理同机父子与临时组。跨 Space 或 worktree 的父子项分别显示，可保留跳转关联。全局树与 Space 树消费同一次结果。
2. 复用现有本机 `homecli.sessions.launchInWorkspace`、远端 `homecli.workspaces.launch` 和 `homecli.sessions.attach`。例如远端的输入由 Space+revision、layout version、请求 ID、provider 和落点决定。已启动但布局竞争时按原请求重查回执和位置。落点失效时返回现存终端与可执行的下一步。发现者对外报告稳定键，UI 不自行拼接远程地址发命令。
3. `WorkbenchSpaces` 负责机器与 Space 导航。`WorkbenchAgentTree` 保留父子、优先级和定位，供 Space 内与「全部会话」复用。`HomecliModule` 将树、搜索、标签和原生历史的选择收敛到同一定位路径。沿用 `WorkspaceCanvas / TargetWorkspaceCanvas / LiveWorkspaceTerminal / TerminalView` 的本机、远端与临时附着职责。
4. 继续用 Engine 处理写入、权限、输入租约和副作用，Electron 通过已有 preload/宿主能力。邀请 Web 使用已有鉴权能力。桌面专属操作有可理解的不可用原因。插件 `ssh` 继续独立负责 SSH 运维、凭据、SFTP 和转发。整个方案使用现有 HC 客户端与订阅/聚合列表，不新增常驻 daemon、每 Space 一份 HC session、双写会话库或 Hook。[实现基线与链接](research.md)

## HC 动作到 Home CLI 入口

| 用户想做什么 | Home CLI 入口及反馈 | 下层能力／职责 |
| --- | --- | --- |
| 查本机状态、添加服务器、登录、重新连接、更新、改名、移除 | 机器行状态 → 机器管理，OpenSSH 目标或 `--via`，需要口令/指纹时进入既有 HC 交互终端。显示连接原因和维护结果。移除登记前说明目标和远端进程后果。 | `homecli.runtime.*`、`homecli.machines.*` → 官方 HC machine、宿主运行时。 |
| 新建、编辑、隐藏、显示、删除 Space | 机器行「＋」，Space「…」，机器下「已隐藏」。显示目标机、可校验目录与配置后果。 | `homecli.workspaces.local.* / workspaces.*` 与设备绑定，Space 是 Huhu 产品对象。 |
| 启动 Shell / 各类 Agent CLI / 模板 | 当前 Space「新建会话」，窗格分栏继承当前目标，高级选项保留 provider 模型、环境和参数。 | 原目标目录和 CLI 探测，原启动意图、回执及 HC `terminal.run` / `hc run`。 |
| 看所有 HC 终端与待处理项 | 机器 → Space → 会话，或「全部会话」→ 筛选/搜索，显示外部、受控和未知状态。 | `homecli.sessions.live / agents`、既有 list/get/events，不识别的程序也可作为普通终端出现。 |
| 在别处启动后接入原终端、发送文本/特殊键、观察或接管 | 会话行、搜索或已有窗格 → 同一 PTY，真实输入、尺寸、滚动和终端查找沿用 TerminalView。 | `sessions.attach`、终端桥与输入租约，HC attach/read/send/keys 的交互语义。 |
| 给进程分类、给会话改显示名 | 直接创建时记录所属 Space，外部会话用「归入」，本机/目标机有控制权的重命名沿用现有能力。 | HC 标签/启动回执帮助验证身份，显式归类属于当前 Vault。Core 的任意标签编辑仍可从 Shell 操作。 |
| 拆分、移动、交换、收起、重新放置 | 分栏操作与标签右键菜单、键盘等价入口，「收起」只改展示。原有 keep/park 命令保留各自名字及既有 HC keep 副作用。 | `layout.* / layout.local.*`、`doc.get/set`、`terminal.keep`。普通 detach 和 HC 的 keep-after-loss 含义不同。 |
| 中断、完全终止或处理受控任务 | 会话「…」提供适用动作，批量关闭有影响预览，受控任务由 Tasks/Automations 的原操作处置。 | HC interrupt/kill、closePreview/close、runs.* 及可信退出回执。 |
| 读取历史、恢复、文件、变更、worktree、评审、设置 | Space 工具栏、右侧辅助面板、命令面板与 Home CLI 设置。所有读取和写入显示目标范围。 | 沿用当前 history/workspaces/review/runtime 能力，原生历史与活跃终端分别查询。 |
| 低频协议与自动化 | 在选定 Space 的 Shell 直接使用官方 hc，现有 MCP、CLI、Tasks 调用继续使用原描述符。 | `hc schema / events / wait / exec / file / get / put`、server 管理等继续是官方接口。可视化聚焦于上述任务，协议级命令无须各做一个表单。 |

本项目尚未发布。若实施需要切换记录格式或接口，就同批替换读写方、测试和过时实现。保全用户的项目目录、原生 CLI 历史、外部 HC 全局数据及现有功能消费者。[根项目约定](../../../../../../../AGENTS.md) · [真实能力清单](../../../../../../../plugins/homecli/huhu-plugin.json)

## 共用的文件树、变更和 Space 标识

| 画面 | 共用部分 | 数据和专有操作的归属 |
| --- | --- | --- |
| 笔记资源管理器、Home CLI 文件、SSH 目录导航 | 复用已用于笔记的 `@pierre/trees` 路径模型和 Huhu 文件字形。把可共享的树行、缩进与开合能力从编辑器宿主依赖中提取，归入既有 `@huhu/ui` 公共入口。插件直接引用。 | 笔记保留编辑、拖动、隐藏规则、菜单、保存与重新定位。Home CLI 传机器和检出根，保留分页及原生打开。SFTP 按目录懒加载，保留目录导航与详细文件表的联动。 |
| 未提交、提交详情、同步预览里的文件 | 在已有 `ChangeFileTree` 上采用同一行与图标，路径树和列表共用选中项。文本双版本沿用 `ReviewDiff` 的统一／并排模式，行数、状态、旧新路径由来源提供。 | 各入口负责选定比较的两个端点。只有补丁时沿用可展示的补丁，二进制、截断、无权读取或无基线时给出相应的内容状态。保留 Agent Guide、笔记版本、原有审查的行定位与操作。 |
| 两处 Git 图谱 | 用 Orca 的父边投影、SVG 泳道与节点、引用标记、列和右侧详情形成一份共用视图，详情继续使用上面的变更树。宽窗图谱占工作区，窄窗列表和详情上下排列。 | Home CLI 读当前目标机检出。版本管理读当前 Vault 项目 Git 和配置的远端引用。文件历史的 shadow 仓库只服务其原有历史功能。图谱输入限于该入口获准读取的对象。 |
| 项目 Space 文件夹 | 沿用现有文件夹字形，叠加项目专属前景色和淡底。展开状态由字形和箭头表达，选中状态保留整行指示。 | 颜色随当前 Vault 的持久 Space 记录保存，与机器连接徽标、会话运行态、文件类型和图谱色各自独立。其他设备解析同一色位使用同组主题值。 |

图谱输入需要提交顺序、完整对象 ID、父 ID、引用和基础信息。获取变更路径以及两个版本的内容可以推迟到选择某次提交或路径时，分页复用同一仓库范围和泳道边界。复用 Home CLI 目标机 Git 读入口与版本管理已有 Git 客户端，按缺口补只读查询。现有 Vault 同步预览返回 push、pull、skipped、ahead、behind，完整提交拓扑需从该目标的 Git 对象另读。凭这五项无法得出父子关系。状态或比较源改变后旧响应仅可更新原作用域。筛选和回看父提交都在当前仓库进行。

初始配色给本机 Huhu 靛蓝、Atlas 紫藤、发布清单赭石、ubuntu26 的 Huhu 青绿、build-02 的夜间构建莓红，选择这些搭配是为了让最容易混淆的两项在侧栏就有明显区别。每个色位有明暗两种值。新增项目优先使用后续空闲色位，基础八色用完后扩展色相，已保存的项目不随排序重排。分配在既有 Space 配置写入处完成，沿用重复目录／请求处理。原型用浏览器内示例记录表现该过程。[颜色样例](prototype/review-data.js) · [图谱行及父边](prototype/commit-graph.js) · [共用文件行与差异](prototype/shared-views.js)

作为比对基线，v2 对照的是 Orca 原生 Git Graph 和现有 Huhu 编辑器文件树。SSH 的已授权文件操作、Home CLI 提交与 Vault 同步写入保留在各自产品入口。后续替换原有平铺渲染时，同批删除相应的重复 UI，沿用未发布项目的一次切换约定。[全项目一致性规则](spec.md#51-全项目的文件树和文件图标) · [固定源码及复用落点](research.md#三张批注对应的复用依据)

## 文件面板、机器行与会话工具栏

| 界面 | 布局与读取顺序 | 操作反馈 |
| --- | --- | --- |
| 文件面板 | 「文件」靠左，右端依次是分支图标、关闭。图标约 15 至 16 px，点击区 32 × 32 px。上下滚动的是文件树。 | 悬停或键盘聚焦读到「新建 Git 工作树」。进入表单就能核对机器、项目、当前检出与新目录。图标属于 Home CLI 面板，笔记、SFTP 可沿用公共文件树。 |
| 机器管理 | 每行固定名称、连接目标、状态和行尾动作四个位置。等宽字体显示目标，状态点配短文字。右端连接或重试与名称、地址分开。添加机器在标题栏用「＋」。 | 名称旁箭头可展开整行详情，触屏也能读取被截短的目标、失败原因和状态。重试时留在原行，显示连接中，收到回执再更新。已有 HC 登录、更新与维护操作保留在机器上下文中。 |
| 全部会话 | 宽窗一行依次为搜索、筛选、「优先级 / Space」。原型内容区宽度至 540 px 时换为两行。筛选展开后在工具栏正下方显示「状态」「机器」，结果接在其后。 | 按钮概括当前条件。改条件即时更新结果，切分组可继续查看同一批会话。条件区可清除条件，零结果另提供「清空搜索与筛选」。按 Esc 合起条件，焦点回到筛选按钮。 |

示例机器使用文档示例网段和显式端口，复刻实际数据时直接显示 HC 提供的目标或 SSH 别名。状态点表达连接状态，项目文件夹颜色表达 Space 身份，两处各有文字可读。工作树的新建入口、机器连接和会话分组分别引用既有工作树、HC 状态和会话集合。[v3 交互原型与逐项操作](prototype-review.md#文件标题栏机器行与全部会话) · [可验收规则](spec.md#54-文件标题栏机器管理与全部会话)

### 全部会话的四种标记

| 状态 | 标题和会话行使用的标记 | Huhu 主题色 |
| --- | --- | --- |
| 需要处理 | 琥珀色小菱形 | `--warning-text` |
| 运行中 | 绿色实心圆 | `--success-text` |
| 待命 | 蓝色圆角方块 | `--tag-5-text` |
| 待核对 | 灰色空心环 | `--faint` |

把 6–7 px 的标记放在优先级标题文字前，计数保持原位。空间有限时仍能凭形状与已有文字辨认。可见父子组采用最高优先级，行保留自身 HC 状态。例如一项待命的子任务可以带蓝色方块，列在琥珀色的「需要处理」组。项目名、机器连接点继续各自表达身份与连接状态。切到 Space 分组时，这四种标记只用于会话。原型的 `sessionState` 处理离线和未知值，`activityRows` 归组，`sessionMark` 绘制标题、会话行及窗格上的标记。[会话视图](prototype/workbench.js) · [状态模型](prototype/model.js) · [形状和强制颜色](prototype/workbench.css) · [原型](prototype/index.html?view=sessions)

## Space 菜单与机器升级

机器名和右向小箭头打开该机详情。旁边的环形刷新图标名为「检测与更新」。点击即处理这一台机器，本机和远端使用同样的动作。两个同名 Space 也分别使用自身绑定的机器 ID。操作中可以留在原菜单看结果，也可回到终端继续工作。[本机菜单](prototype/index.html?view=space-menu) · [远程同名菜单](prototype/index.html?view=remote-menu)

| 位置 | 可见内容与行为 | 原型落点 |
| --- | --- | --- |
| 贴近「…」或右击位置的小菜单 | 项目识别色、名称、次行目录，动作行高 31 px、图标 14 px。编辑等项目动作在上，机器入口在下，删除配置前有分隔线。宽度随窄窗口收拢，屏边翻向。键盘进菜单、Esc 或点击外部返回，触屏可直接点「…」。 | `openSpaceMenu`、`renderSpaceMenu` 和 `placeSpaceMenu` 管理目标和锚点，`#space-menu`、`.space-command` 和 `.scope-machine` 定密度。[菜单交互](prototype/space-menu.js) · [工作台样式](prototype/workbench.css) |
| 所属机器和机器管理行 | 15 px 刷新图标、32 px 点击区。悬停或聚焦显示「检测与更新」。运行时保留图标和焦点，就地显示「检测中…」或「更新中…」。完成后只占一行，如「已是最新 · HC 0.1.11」。再次检测及失败后重试均点原图标。 | `hcCheckButton`、`checkAndUpdateHc`、`hcCheckNote` 和 `renderSpaceMenu` 按机器共享同一次操作与结果。[机器行](prototype/actions.js) · [Space 菜单](prototype/space-menu.js) · [本机直达](prototype/index.html?view=hc-check) |
| 核对哪个版本 | 官方发行是这次检测的参照，结果里的版本来自所选机器。若先查 ubuntu26，示例中它由 0.1.9 升到 0.1.11，本机仍为 0.1.10。再次查 ubuntu26 会显示最新与版本号。离线保留上次核实的值，失败原因留在该行。 | 示例只操作浏览器中的机器模型。实机沿用 HC 官方更新、授权远端传输，以及安装来源、登录和指纹处理。两机同版仍需核对官方发行。[产品规格](spec.md#55-space-菜单与-hc-升级) · [复用依据](research.md#检测发行版本与会话状态) |
