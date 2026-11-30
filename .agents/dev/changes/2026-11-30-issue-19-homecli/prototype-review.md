# #19 homecli 工作台原型走查与用户确认

## 入口与依据

- 原型入口：`prototype/index.html`，双击（file://）即可运行，无 CDN、无构建。右下角状态栏中间的“演示”胶囊展开后是演示区（重置、场景、平台、主题、安装结果、窄窗、走查步骤），与业务界面分开。
- 需求与依据：[规格 §1、§3–4](spec.md) · [决策记录：远程机器与 SSH 插件分开](decisions.md) · [07 票](tasks/07-workbench-prototype.md) · 用户截图 [12（要去掉）](../2026-11-30-workbench-ux-repair/source/screenshots/12-homecli-workspace.png)、[13（目标）](../2026-11-30-workbench-ux-repair/source/screenshots/13-herdr-app-reference.png) 与[批注原文](../2026-11-30-workbench-ux-repair/source/feedback-2026-11-30.md)。
- 上游复刻来源（固定提交）：herdr-app `7cefd73be2560d98ebe758cd2e9019ca22e611b1` 的 `defaults/mods/{spaces,agents,tabs,new-menu,machine-add,menu,pane,peek,confirm,files,changes,worktree,workspace-status,workspace-chrome}/main.js`、`defaults/frame/palette`、`docs/commands.md`；herdr-core `c0a21b938794657b4a1a02325d220c349630ef8d` 的 `docs/machines.md`。
- 继承的项目事实：`kit/{themes.generated,tokens,base}.css`（取自 `packages/ui`，未改）、共享原语 `kit/primitives.{css,js}`（界面修复原型交付，已按 kit 修复版重新复制，未改，对话框/确认/菜单/提示/表单字段/开关全部使用它）、`.agents/dev/notes/context/design-system.md`、已归档桌面外壳原型的 token 用法。
- 完整资源版本：本记录写成时工作区 HEAD 为 `aa5c2c19`，原型目录尚未提交（未跟踪）；确认前需要提交或快照才能恢复此版本。
- 内容指纹（`prototype/` 目录，14 个文件）：`4a87fc9cea86dab9e33034a9a3183e76d6326e8234579dec009cb145f50fc1cd`，由 `.agents/skills/dev-prototype/scripts/fingerprint.mjs` 计算。2026-11-30 Lead 复制了界面修复 kit 的弹层定位修复（kit 指纹 `a24e1b32…`），此前为 `0d279104…`；之后再改动需要重算。（2026-11-30 Lead 复制界面修复最终 kit，kit 指纹 `4f8bf797…`：含标签栏 `Kit.tabStrip` 与弹层定位修复）
- 模拟内容与无法由原型证明的约束：全部是内存模拟，不连接任何真实 hc、ssh、Git 或终端。真实性能、HC 协议代次与握手、进程所有权/Task 回执、`--via` 在 Windows 与 Unix 的参数拆分、真实 IME 与 xterm 渲染都不能由本原型证明，见末尾“未覆盖项”。

## 需求与场景覆盖

选择器格式：`文件 选择器/函数`。`view.js` 渲染，`actions.js` 动作，`term.js` 终端/拖动/快捷键，`flows.js` 添加机器与首次准备，`data.js` 数据。

| 需求/故事 | 前提与页面入口 | 操作、状态与可见结果 | 取消/异常/恢复 | 实际 UI/CSS/JS 定位 | 生产验证入口或未覆盖项 |
| --- | --- | --- | --- | --- | --- |
| 照搬 herdr-app 侧栏（spec §4 侧栏行） | 任意场景；与上游同态用演示区“与上游同态（2 台机器）” | 顶部应用名/搜索/收起；`Spaces` 标题旁只有一个 `+`；Space 按机器分组，机器行含 `+`、状态点、折叠箭头；空组显示“在这里新建 Space”；中部 `Agents`，标题旁时钟图标；底部 `设置`、`添加机器` | 收起侧栏变窄栏（数字 + 状态点）；折叠机器组 | `view.js V.side/V.spaces/V.agents`；`homecli.css .hc-brand .hc-sec-head .hc-mhead .hc-space .hc-agents .hc-foot` | 同尺寸并排对照图 `cmp-13-side-by-side.png`；真实桌面/Web 同态渲染待实现后补 |
| 主区与空态（spec §4 主区行） | 没有 Space 的场景 | 顶栏只有 Tab 与 `+`，右侧 `Files`/`Changes` 切换；居中一行“没有打开的 Space。新建一个（Ctrl+Shift+N）。” | 无 | `V.tabbar`、`V.work`（`.hc-empty`） | 同上 |
| 去掉截图 12 的自创件 | 默认场景 | 没有移动箭头组、没有常驻会话历史栏、`Spaces` 旁没有编辑/删除图标、没有虚线“新建 Space”；分栏移动改用拖动与快捷键 | 无 | 对照 `V.side`（只有 `b-newspace`）、`V.panel`（历史默认不显示） | 实现时核对无残留 |
| 状态栏（spec §4 状态栏行） | 任意 | 一行：当前机器 · 分支 · agent 数（需要处理数）· 右侧 `Ctrl+Shift+P 命令` | 点击右侧打开命令面板 | `V.status`；`term.js HC.palette` | — |
| 旅程 1：首次进入，hc 未安装 | 演示区 `首次进入` | 准备页：检查宿主→下载→安装→握手四步与进度条，“安装完成后会继续：新建 Space …（只执行一次）”；成功后工作台出现并打开预填的“新建 Space”对话框 | 取消（保留已下载文件，可重试）；失败四种：断网、权限不足、被另一进程占用、管理器所有（过旧，不覆盖，改为“重新检测”）；失败有详细日志；失败一次后结果复位，重试成功；已装但离线：演示区“已装·离线”，工作台直接可用，远程机器显示离线并提示 | `V.gate`；`flows.js A["gate-install"]/A["gate-cancel"]`；演示区 `next` 选择 | 官方安装器真实行为、并发写锁、包管理器所有权、generation 兼容见 03 票 |
| 旅程 2：添加机器 | 侧栏 `添加机器` / 设置→机器 | 对话框列出 `~/.ssh/config` Host（已添加的不再列出）；也可键入 `host`、`user@host`、`user@host:port`、`ssh://…`；高级：名称、`--session`、`--via`、`--temp`、`--install`；`vps` 直接成功，侧栏出现新机器组 | `staging`（首次指纹）、`gpu-farm`（口令）、`legacy`（缺 hc）→ 对话框给出“在终端中完成”和可复制命令；点击后在当前 Tab 下方分出一个模拟 `hc machine add` 的终端，回答 yes/口令后机器变 connected；`wrong` 口令重试 3 次后失败；`nas-down` 连接被拒；`--via` 引号不配对、Windows 下含管道、与目标同时填写均有字段错误；`--install` 跳过复制询问；Windows：对话框顶部说明只支持密钥/agent，口令类场景不提供终端而是提示先配置密钥 | `flows.js HC.addMachineDialog/resolveHost/addMachine`；`term.js HC.openScriptTerminal/HC.scriptStep`；演示区“平台” | 真实 OpenSSH、`--via` 拆分与不提问约束需在打包入口实测（01/02 票）；本原型不出现任何 SSH 插件的主机或口令 |
| 机器状态与恢复 | 默认场景含 lab-nas（需要登录）、build-01（需要更新）、edge-pi（离线）、box（不能保活） | 机器行显示状态文字；needs_login：说明 + 复制命令 + “在终端中登录”（终端里完成，机器变 connected）；needs_update：说明与“更新 hc…”对话框（列出复制 hc、重启对端 core、终端继续运行）；离线：原因 + “立即重试”（edge-pi 第一次仍失败，第二次成功）；保活三态：可保活/不能保活（⚠ + `loginctl enable-linger` 命令）/未知；设置→机器表有名称、目标、状态、系统、hc 版本、保活与操作菜单 | 更新失败（演示区“下次更新失败”，磁盘不足，保留原版本）；重命名校验（重名、像终端 ID）；断开（确认，进程继续）；移除（确认，只忘记连接，列出会移走的 Space） | `V.spaces`（`.hc-guide`）；`actions.js machineMenu/disconnect/removeMachine/keepInfo/A["update-machine"]/A["retry-machine"]`；`V.settingsView` | 机器状态以 HC 报告为准，真实状态机见 02/04 票 |
| 旅程 3：新建 Space、Shell/Agent、分栏 | 机器行 `+`、Spaces `+`、Tab `+` 菜单、Ctrl+Shift+N | 新建 Space 对话框：机器、目录（在所选机器上，最近目录可点选）、第一个终端（Shell 或该机器已装的 Agent CLI，未装的禁用）；`+` 菜单与上游同构：终端、启动 Agent（编号快捷键、未安装项禁用）、高级启动（模板、argv、首条任务、放置位置）、新建 Space、新建/打开 worktree；新建后 Tab、侧栏、状态栏一起变化 | 目录不存在/无权限/未连接给出指向目标机的错误且保留输入（“不会在本机补跑”）；目标机无该 CLI 时拒绝 | `actions.js HC.newSpaceDialog/A["new-menu"]/agentDialog/HC.worktreeDialog` | 目录选择在目标机上用 `file --on` 校验见 04 票 |
| 四向分栏、拖动落点预览、Esc 取消、最大化、焦点 | 带多个 pane 的 Tab | pane 标题栏按钮：向右/向下分栏、最大化、更多（含向左/向上分栏、与相邻交换、park、重命名、关闭）；拖动标题栏到另一个 pane 边缘，出现半区高亮与文字（放到左/右/上/下，中心为交换）；松手一次提交；分隔条可拖动与方向键；`Alt+方向键` 聚焦相邻 pane，`Alt+Shift+方向键` 交换，`Alt+Z` 最大化 | Esc、窗口失焦、pointercancel 都取消并保持原布局（提示“已取消”） | `term.js` 的 pointerdown/pointermove/pointerup、`HC.movePane`（`core.js`）、`.hc-drop` `.hc-ghost`、`.hc-divider` | 真实终端的尺寸重排、fit 与 revision 冲突见 08 票；Tab 与 Space 的拖动排序使用 HTML5 拖放，键盘替代为菜单“左移/右移” |
| 旅程 4：Agents 区 | 默认场景 | 优先级分区（需要处理/已完成/运行中/空闲）与按 Space 分组两种排序，时钟图标菜单切换；父子树带连线、折叠计数；钉住（悬停显露）；机器标记（`ubuntu26`、`box`）；点击有 pane 的 Agent 跳到其 Space/Tab/pane，未入分栏的子 Agent 打开 Peek | Peek 叠在当前 Tab 上，`↗ keep 到分栏` 选新 Tab/右侧/下方并放入同机 Space；`Esc`/✕ 关闭；park 把 pane 放回父项之下（toast 可撤销，程序继续运行）；settle 收起 Tab（顶栏“已收起 n”可恢复），Agent 请求处理时自动回来（演示区“让 codex 请求处理”）；回答 blocked 的 Agent（在终端里输入）后状态变运行中 | `V.agents`、`V.peek`；`actions.js A["peek-keep"]/park/A["settled-menu"]` | 状态来源与受控 Task 的真实回执见 06 票；“历史图标”在上游是排序入口，见偏差 3 |
| 会话历史 | 时钟图标菜单→会话历史… | 右侧栏按需打开：搜索、provider 过滤、列表带机器/原生会话 ID/目录/时间与完整/部分/缺源；选中显示尾部预览，“在原目录恢复”“分支为新会话”在该会话所在机器上开终端 | 缺源/机器未连接时按钮禁用并说明；两台机器的同一个会话 ID（`019a-7c31`）正文不同 | `V.history`；`actions.js A["hist-*"]` | 分页游标、revision 与 #18 的授权见 05 票 |
| 旅程 5：Files / Changes / worktree | 顶栏 `Files`、`Changes`；Space 右键 | Files 显示目标机目录树（同名目录在 ubuntu26 与 box 的内容不同）、文本预览、二进制/过大的限制说明；Changes 显示状态字母与 +/−、diff、提交说明；提交前对话框列出实际文件范围（可取消勾选）并写明机器、目录、分支；成功后文件消失、侧栏 `↑` 增加；删除 worktree 前列出未提交文件、未推送提交、要终止的终端，需勾选确认 | 提交失败（演示区“下次提交失败”）保留输入与勾选可重试；删除 worktree 未勾选确认时留在对话框并提示，取消后焦点回到触发的 Space 行；机器未连接时两个栏显示不可读原因 | `V.files/V.changes`；`actions.js A["commit"]/HC.worktreeDialog("remove")` | 提交、diff 在目标机用 `exec --on` 执行见 09 票 |
| 旅程 6：关闭 pane / Tab / Space | pane ✕、Tab ✕、Space 右键 | 一次确认展示全部受影响终端（地址、机器、状态、受控 Task）；已结束的 shell 直接关；最后一个 pane/Tab 会说明连带关闭；取消后焦点回到触发处，初始焦点在“取消” | 观察者（box/t7）只收起视图，toast 写明进程仍在 box 上运行；`隐藏 Space` 保留进程，机器组下“已隐藏 n”可恢复；断开机器不终止远程进程，Space 保留布局并标“待核对”，重新连接后提示按原身份核对、未重放输入；关闭 Space 不删除项目目录 | `actions.js confirmClose/closePane/closeTab/closeSpace/disconnect`；`V.pane`（`.hc-stale`、`.hc-pobs`、`.hc-pctl`） | 实时 ownership 与进程后果见 08/10 票 |
| 旅程 7：同名目录与 `t3` | 默认场景：ubuntu26「api」与 box「app」都在 `/srv/app`，各有 `t3`（本机也有 `t3`） | pane 标题显示 `ubuntu26/t3`、`box/t3`、`t3`；切换 Space 不串机；Files/Changes/历史按所选机器给出不同内容 | — | `data.js`（地址）、`V.pane`（`.hc-pcwd`） | 以 machine/Core/代次为键的身份见 04 票 |
| 设置与运行时 | 侧栏 `设置` | 设置→机器表；运行时 hc：可执行文件路径、可执行文件版本与服务版本分列、协议代次、安装来源、Core 为受管 | 检查更新对话框说明按宿主互斥、只重启受管 Core | `V.settingsView`；`A["runtime-update"]` | 版本/代次判定见 03 票 |
| 命令面板与“转到” | `Ctrl+Shift+P`、`Ctrl+K`、状态栏右侧、侧栏搜索图标 | 键入过滤、方向键与 Enter 执行 | Esc 关闭，焦点回到触发处 | `term.js HC.palette` | 命令集合以实现时的描述符为准 |
| 主题与明暗 | 演示区 | claude/apple/notion/vercel × 浅/深 | — | 只使用 token，无色值字面量（头像 6 色除外，见偏差 5） | — |
| 窄窗 | 演示区“窄窗 800×600” | 辅助栏改为覆盖式抽屉；侧栏收窄；所有主操作可见 | — | `homecli.css @container stage` | 真实插件容器宽度见 09 票 |

## 实际走查

- 检查对象：本目录原型，日期 2026-11-30，Playwright Chromium（`~/.cache/ms-playwright`）经 file:// 打开；脚本 `temp/dev/2026-11-30-prototypes/issue-19-homecli/{j1..j7,kb,vp,cmp}.mjs`，截图同目录（`j*-*.png`、`vp-*.png`、`cmp-*.png`）。
- 视口与主题：1280×800（claude 浅色为主；vercel 深色一张）、1920×1080、800×600、与用户截图同尺寸 1133×791 的上游同态对照（`cmp-13-side-by-side.png`）。
- 实际操作与观察：
  - j1 首次进入：准备页→安装中→取消→断网失败→重试成功→自动打开预填的新建 Space（目录 `/home/wta/projects/huhu`，仅一次）。
  - j2 添加机器：vps 一次成功；staging 出现终端提示，在终端里输入 yes 后侧栏出现 staging；`--via` 引号错误显示字段错误。
  - j3 新建 Space 错误保留输入、修正后成功；拖动落点预览显示 left/down 半区；Esc 后三个 pane 的位置与拖动前逐一相同；真实落下后布局更新；向左分栏、最大化、Alt+方向键、终端输入 `hc ls`。
  - j4 Peek、keep（右侧分栏）、park、Esc 关闭、两种排序、历史（box 与本机的同一 ID 显示不同正文）、settle 与自动回来。
  - j5 Files/Changes（box 上的二进制与过大文件说明）、提交失败后重试成功并更新 `↑`、删除 worktree 的内容列表与未确认拦截、Esc 取消后焦点回到触发行。
  - j6 关闭 pane/Space 的受影响集合（7 个终端、1 个受控）、取消后焦点返回、观察者收起视图、隐藏 Space、断开→待核对→重新连接。
  - j7 在终端中登录 lab-nas（先错后对）、更新 build-01、edge-pi 先失败后成功、设置页两个分区、命令面板、收起侧栏、转到、深色主题、已装·离线、没有 Space、Windows 口令提示。
  - kb 键盘：Ctrl+Shift+N 打开对话框，Esc 后焦点回到终端；Shift+F10 打开 Space 菜单，Esc 回到该行；Alt+方向键换 pane 焦点；分隔条方向键；`+` 菜单方向键与 Esc。
- 控制台：以上全部脚本运行期间无报错（`errors: []`）。
- 发现并修正：① 对话框关闭时把焦点抢回触发按钮，导致终端里键入的回答变成按钮点击（改为取消/Esc 才回到触发处，提交成功保留动作自己设定的焦点，转交终端时不还焦点）；② 提交说明输入框没有写回状态，提交按钮一直禁用；③ 演示胶囊盖住辅助栏底部的“提交”按钮（移到状态栏空白处）；④ Changes 文件路径用 `direction: rtl` 造成文字右对齐（改为目录淡色 + 文件名）；⑤ 脚本终端重复回显口令提示；⑥ 窄栏 Agents 数字间距过大。
- 与上游的同态对比结果：空态版式、顶栏、侧栏顺序与密度基本一致；仍可见差异为语言与字体、品牌色块（猫头图标代替 Herdr 图标）、侧栏宽度 232 对上游 268、上游把 Spaces/Agents 分界放在约 50% 处（本原型改为等分后一致）。
- 未执行的检查：没有真实 IME、没有 125%/150%/200% 缩放与跨显示器 DPR、没有屏幕阅读器；macOS 与 Windows 浏览器没有跑，平台差异只模拟了口令限制；没有录屏；没有并排对照上游在“有 Space/多 Agent”状态下的实机渲染（本机没有 herdr-app 二进制，只对照了用户截图 13 的空态）。

## 偏离上游的地方与理由（逐条）

1. **新建 Space 用对话框选目录**：上游的 `space.new` 在界面里由原生选择器完成，这里需要“在所选机器上校验目录”和“选第一个终端”，所以用共享对话框（规格 §4 要求目标机目录与可用 CLI）。
2. **添加机器遇到口令/指纹时在 homecli 终端分栏里运行 `hc machine add`**：上游只给出“请在终端运行”的说明和复制按钮；决策记录要求在 homecli 终端里完成，所以多一个“在终端中完成”按钮，复制命令仍保留。
3. **Agents 标题旁的时钟图标**：上游里它是排序菜单（优先级/按 Space 分组）。规格要求“历史从 Agents 区的历史图标进入”，所以同一菜单多一项“会话历史…”，历史在右侧栏按需打开，不常驻。
4. **Files/Changes 与历史共用右侧栏，窄窗为覆盖式抽屉**：上游窄窗行为没有取证，按规格 §4“真实容器宽度决定辅助栏/抽屉”处理。
5. **Space 头像 6 色**：上游固定 6 个色值（见 `spaces/main.js` 的 `MARK`），这里照搬，是唯一不来自 Huhu token 的颜色；实现时需要决定是否映射到 `--tag-*`。
6. **pane 拖动落点与四向分栏**：上游 pane 只有“向右/向下分栏”“交换”“拖分隔条”，没有拖动标题栏落点；规格 §4 要求四向与落点预览、Esc 取消，所以加上，并以 Orca 的取消语义为参考。
7. **机器行状态文字、登录复制与“立即重试”按钮**：上游有同类说明文字与 Copy 按钮；“在终端中登录”“立即重试”“更新 hc…”是规格 §3 的操作入口。
8. **文案全部中文化**；`New space there` 译为“在这里新建 Space”。

## 用户反馈与确认

尚未获得本版本的用户确认。仅在收到真实反馈后替换这句话，并记录其实际范围。

- 用户反馈来源、时间和原话或忠实摘要：（无）
- 用户实际看到的入口、完整资源版本及场景：（待用户打开 `prototype/index.html`）
- 明确认可的范围：（无）
- 要求修改或仍未认可的范围：（无）
- 已有确认可复用的依据（如适用）：（无）

自检结果、Agent 点击、沉默、文字方案认可和一般开发授权不能填写为原型确认。

## 修订与交接

- 本次变更影响哪些原确认、保留的旧版本在哪里：这是第一版，没有旧确认。
- 哪些新范围仍需体验和确认：全部旅程；特别是偏离项 2、3、6 是否接受。
- spec/design/plan/tasks 的对应引用：[规格 §3–4](spec.md)、[07 票](tasks/07-workbench-prototype.md)、[08 票](tasks/08-terminal-canvas.md)、[09 票](tasks/09-workbench-tools.md)。
- 实施与验收应打开的页面、状态及源码：`prototype/index.html` 的各演示场景；`view.js`、`actions.js`、`term.js`、`flows.js`、`homecli.css`。
- 真实后端/存储/外部副作用仍需验证什么：HC 安装/发现、machine add/login/update 的真实行为、终端 attach 与尺寸、进程所有权与 Task 回执、历史服务、Git/文件的远端 I/O、`--via` 平台拆分、真实 IME 与缩放。
- 下一步与当前仍有效的授权：等待用户确认或修改意见；原型阶段未启动任何产品实现。

## 未覆盖项

- 没有实现：布局预设切换/克隆/复位与区域显示隐藏（规格 §4“Tab / Pane / 布局预设”后半）、跨 Tab 移动 pane、worktree 的排序命名、终端内搜索/选择/右键菜单/OSC8 链接、文件或图片拖入终端、字体与色彩等设置页、窄栏侧栏里的 Agents 树。
- 没有覆盖的状态：`rebuilt · Connect`（对端被重建，上游特有）、多个机器同时安装 hc 的并发、HC document CAS 冲突、保活视图数量上限与 renderer 淘汰。
- 以上留给 08/09 票的原型补充或实现阶段的验证，不能记为通过。

## Lead 补记（2026-11-30）

用户在界面修复原型里追加了共享标签栏（[界面修复规格 §2.6](../2026-11-30-workbench-ux-repair/spec.md)）：右键菜单为关闭、关闭其他、关闭左侧、关闭右侧、全部关闭，标签栏右端切换“单行收起 / 多行换行”。本原型已复制含 `Kit.tabStrip` 的最终 kit，但自身的标签栏尚未改用它；实现时本 Change 的标签栏按 §2.6 使用同一原语，确认本原型时这一部分以界面修复原型为准。
