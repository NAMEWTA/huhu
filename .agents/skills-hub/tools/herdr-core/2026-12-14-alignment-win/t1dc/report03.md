# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dc
- task — task03.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dc\task03.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dc\report03.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-12-workbench-ui-ux/evidences/ 下 09-terminal.md、14-versioning.md、17-integration.md，组合 03 见 2026-12-13-program-system-alignment/evidences/03-sessions.md，均由 Lead 维护
- 执行结果 — done（独立只读审查交回，三项均待 Lead 复测）

## 成果与运行指针

核对 HC_TERMINAL_ID、topic.md、manifest.tsv，t1dc 指向 task03.md，状态 active。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，alignment/wiki 基准 945bd75de706363e1c632b5fc566aa0c82671472。未动工作树、业务报告或其他回执，无提交和附件。

证据根为主树 D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\17-integration。下称 R1 为 win-p7-sessions，R2 为 win-p7-sessions-r2。均查 head、changes、argv、exit、run.log 及 results 下对应三份 error-context.md。两轮 head 同为 eded7bca8303d950646a99d215ba2c0bf277698c，exit 均为 1。R1 跑单文件，R2 只选三项，均单 worker、零重试、打开 P7 采集。R2 的 changes 列有修改过的脚本，不能当同一输入重跑。以下失败行取各轮原件，当前行号取主树 eeb2bf676afdcff690b8ae58e85413e0d54b57b9 的 tests/e2e/workflows/p7-sessions.spec.ts（简称 spec）。指定产品路径 plugins/homecli、packages/herdr-client、packages/ui/src/components/TerminalView.tsx 在上述两提交之间无差异。当前脚本已包含 R2 之后的滚动改动。未读 trace、请求体或个人数据。

依据主树 U09、U14 任务、17 对照表与 2026-12-13-program-system-alignment/tasks/03-sessions.md 第 5–13 行。前端按主树 zh-modern-web-guidance 做了 search 与 retrieve，区分容器尺寸、可渲染状态与实际视口相交。以下产品路径中 ui/、engine/ 相对 plugins/homecli/src/。

### 1. 组合 03 双仓返回，优先定位第一次变窄

- R1 run.log 93–114、R2 24–44，双方 results/*40cf3*/error-context.md 15–26、73–75、131–133。R1 输入 p7-draft，R2 等提示符后输入 echo p7-draft，均未回车，均先见到 marker。随后两个身份断言通过，分别在 448、455 行超时。14 次定位均只余 PS 开头、以 trail 结尾的 57 个 ASCII 字符，连路径后的 > 也不在。现有证据证明用户看不见草稿，不能判定 Shell 编辑缓冲已清空、进程换代，或实测列数恰为 57。
- spec 397–425、458–470 在草稿与最终断言间先开文件、变更、图谱和审阅，最后才切模块。packages/workbench/src/shell/AppShell.tsx 84、400–419 与 packages/ui/src/components/CrossfadeSwitch.tsx 28–30、155–175 保持打开的 HomeCLI 挂载。ui/HomecliModule.tsx 2523–2537 传 active，ui/WorkspaceCanvas.tsx 363–383、616–629 按叶和会话标识渲染。单纯切换模块应隐藏原视图，不能从“返回”推断发生了重连。长提示行随侧栏挤窄后裁切、换行重排或重绘不全，比“最初输入太早”更符合两轮同一断点。
- 最小定位改动放在 spec。沿用 tests/e2e/agents/homecli-terminal-canvas.spec.ts 146–179 保存终端节点及身份，在文件栏展开、变更图谱往返、审阅往返、离开前和返回后分别读同一栏。等可见、非零、fit 后连续帧尺寸稳定，再核对完整未提交文本及光标所在逻辑行。记录首次丢失的阶段、节点是否同一、实际 cols/rows 和连接次数。保留原长路径和 1440×900，短提示或短路径仅作额外对照。若仅跨行匹配失败，按可见相邻软换行拼接，保留字符次序及空格，不能从历史、别栏或整页找 marker。两轮均连 > 都缺，仅改匹配不够。
- 同节点同连接且 xterm 活动缓冲完整、DOM 缺字时，在 TerminalView 的可见 fit 完成后只刷新该实例的可见行。若首次丢失与临时窄网格一致且活动缓冲也缺字，优先在现有测量逻辑合并同次布局的过渡 resize，发送最终有效尺寸。稳定窄栏仍须真实同步并核验 ConPTY 重绘。若实际重挂，先查卸载点和 effect 依赖，再按下节处理附着。不能强制宽度、回填 marker 或在切换前执行草稿。

### 2. 三分栏须分开验首次屏幕和重附着

- R1 run.log 130–152、results/*Space-*/error-context.md 15–26、96–99、131–135。三栏初次均已回显，经过放大还原、取消全部关闭、切 Space 再回，首栏已过，第二栏原 session 对应原 pane，554 行要 draft-p7-2，只得到空白。第三栏恢复断言尚未到达。
- R2 run.log 61–88、results/*Space-*/error-context.md 15–26、130–136。调用栈 532 → 525 → 362 对应现 spec 538 → 531 → 368，第三栏向下分割后的首次提示符等待。open 已过，20 秒内 43 次为空白，未输入第三份草稿，未到还原或新增的 15 秒恢复断言。不能宣称第二栏已修复，也不能把第三栏归为草稿丢失。提示符字符类只是一种观察，默认 Shell 由 HC 启动，见 ui/LaunchMenu.tsx 284、engine/sessions.ts 508–514、749。空白本身不能识别第三栏 Shell 版本。
- 页内放大只隐藏非目标叶。切 Space 时 WorkspaceCanvas 的 key 为 space.id，跨 Space 可卸载旧视图，再回到原进程重新附着。TerminalView.tsx 318–364、434–464、486–521 在可见且非零时 fit，按尺寸去重，WebSocket onopen 即标 open。隐藏保留网格和连接，pause 才关旧连接并在恢复首批非空字节前重置，WorkspaceCanvas:365 的 pause 限远端 unknown。不要给所有本机显示切换加清屏。
- engine/sessions.ts 749 启动未传网格。engine/terminal-bridge.ts 160–192、248–303 为可控端先以 0×0 保持原 PTY，再经 sessions.ts 1012–1026 及 packages/herdr-client/src/client.ts 326–333 核对 Core 和进程代次，之后 resize 到请求尺寸并转发 DATA。观察端不得改 PTY。首个旧尺寸快照与随后较窄或较矮视图存在错配机会，特别是二栏再横切时行数改变。client.ts 83、191、319–320、349–373 已缓存早到帧及订阅前数据，简单交换 onData 与 resize 顺序不能证明补回了首屏。open 不保证控制权、首批 DATA、解析完成或提示符已画出。
- 最小修正先按新旧 session 集合差定位新增栏，绑定 session、leaf、terminal，再等该栏实际可见、控制权、首个已解析的非空屏幕与可输入提示，聚焦其 textarea 后逐字输入，不按 Enter。逐次分割后、放大还原后、取消后和切回后都按身份查每个可见栏，确认 marker 唯一且不串栏。换 Space 时先证实已离开原 Space，再切回。若首屏持续空白，保留失败，禁止盲发按键唤醒、模拟提示符或加大等待掩盖。
- 仅在独立 Core 夹具内对照旧网格、首次 DATA、resize、解析和可见屏幕。只存相对顺序、字节计数、尺寸、控制状态、脱敏代次和标记命中布尔值。若 HC 同代屏幕完整但首批附着数据缺失，在校验后按最终尺寸取同代有效快照并有序接续增量，防止重复、漏序或覆盖实时输出。先用隔离探针证实协议支持。若首批已完整到达但首屏被后续 fit 清掉，修前端应用尺寸与绘制顺序。若 HC 屏幕本身在 resize 后为空，先在原 HC 版本复现，再修对应 ConPTY 尺寸或重绘环节。不得越过进程校验提前修改 PTY、嵌套 PTY 或把 terminal.read 的历史文本写回终端。

### 3. 历史首轮疑似在旧目录切换范围，第二轮另卡筛选滚动

- R1 run.log 167–211、results/*d50e2*/error-context.md 15–41、148–157。feature/map 工作目录已精确返回唯一的“地图分支专属”。624–626 行点击 main 后立即点项目，先 4 次零行、后 10 次 15 行。实际内容恰为主检出 12 条路线加归档、旧码头、北入口。spec 690–698 的关联记录时间 23 晚于主检出最新的 22，按更新时间应在项目第一页。预览站为独立 Space，时间 24，只能在获准整机范围出现。
- ui/HomecliModule.tsx 408–435、1641–1663、2111–2112 和 ui/pane-tools.ts 17–28 按所选检出确定工具及目录键。ui/history/HistoryPanel.tsx 51–56、101–131、139–159、252、298 在换键时重建 Browser、取消旧查询并恢复按目录保存的 options。主检出先点过加载更多，limit 从 12 到 24。真正变更范围会清空目录结果并重置到 12。15 条正符合主目录恢复后的旧分页状态，优先排查点击落在旧面板或主目录重建覆盖选择。首轮没有当时 aria-selected 或请求代次，尚不能唯一归因。
- R2 在 main 后等北入口，再点项目、断言 aria-selected 和关联标题（20 秒上限）。已越过项目含关联且排除预览站、整机含两条的断言。因同步条件和超时一起变动，无法单独归功于其中一个。R2 run.log 100–127、results/*d50e2*/error-context.md 17–31 显示 648 行 homecli-history-filter 进入 scene:26，重置筛选可定位且已过 visible，14 次 viewport ratio 0。ui/history/HistoryFilters.tsx 36–55 将重置放在筛选底部，ui/homecli.css 561–566 的局部滚动区最高 35dvh，900 高时约 315px。当前 spec 654 已加 scrollIntoViewIfNeeded，原两轮均未验证此行。保留其后的 visible、inViewport、主题、尺寸和截图检查。若仍失败，量筛选区和祖先裁剪边界、滚动位置及按钮矩形，确认正常滚动或键盘能到达，再定位布局问题。
- 路径核对。ui/history/catalog.ts 57–80、163–199、215–235 从本机同 Space 的已列检出逐根查询，关联根随 checkoutRoot 传入，allSpaces=false，按来源分页、核对归属并去重。单源报错会剔除该源并列出错误。ui/WorkspaceWorktrees.tsx 37–49 把盘符及 UNC 路径统一斜杠和大小写，按完整段最长根选归属，重复绑定、上跳、不可核实根不得被父目录接管。engine/index.ts 655–662、939–958 和 engine/project-worktrees.ts 35–40、66–87、113–128 用真实目录、Git worktree 清单、公共 Git 目录与 Space 修订复核，engine/history/scanner.ts 88–91、528 以 path.relative 限界。map 在主目录以外也能由同一 Git 项目纳入，other 不能因共享临时父目录而加入。现有证据不支持放宽路径匹配。
- 最小修正保留当前 spec 637–655 的等待和滚动。补核主目录已选、无关联行，项目结果到达后再次确认项目仍选中。加载完整页后分别核 15、1、16、17 条且无重复，确保兄弟项目排除覆盖后页。若再现，记录当前目录键与请求代次的脱敏标识、range、各根可用性、是否传 checkoutRoot、每源返回和归属后数量及错误类别。若选项被重置，先修切换期间旧面板仍可操作的问题。若项目已稳定选中而关联源未查，核对 projectTrees 及根构造处字符串严格相等与规范路径是否一致。只在确有差异时统一同一授权来源的规范键，保留重叠拒绝。源查询失败修验证或清单时序，严禁扩大到整机兜底。

## 阻碍与接续

### Lead 验收判据

1. 组合例保留真实 PowerShell 长提示和未发送草稿。返回仍为同一会话、窗格、终端与进程代次，草稿可见且能继续编辑。保留图谱隔离、提交和文件选择、焦点、方向、并排状态、工作区与资料库快照、裸库 refs。spec 281–287、423–470 以预览前后各自基线比较，预览 1 次，推拉、提交、暂存、撤暂存、发送审阅及额外启动均 0。两轮停在草稿断言，后半段未验。
2. 三栏分别验证首屏、放大还原、关闭取消、离开再返回。三组身份、进程、焦点、比例、输入所有权、草稿及输出顺序可核对，启动恰 3 次，观察期保存 Space 为 0。可在原文通过后附加唯一后缀并断言原文连续且邻栏不变，不按回车。对照原宽、实际窄宽、窄后恢复及同尺寸重附着。既有 attach.windows.live.test.ts 8–60 依赖指定二进制，直接 100×30 并带 history 后改 120×40，不能单独覆盖桥的 0×0 附着、无显式 history 和未提交输入。
3. 历史保留四种范围、分页、Pi 筛选、分组和对话搜索、命中摘要、详情归焦、部分可读。仅移走夹具来源后必须报不可用、恢复和分支均禁用、消息 0、会话 0、workspaceLaunch 0（spec 657–689）。项目与整机阶段通过不能替代后续验收。

### 待 Lead 执行的命令

冻结同一候选并记录 SHA、工作区差异及隔离 HC 版本。依 AGENTS.md 核对独占额度、内存和磁盘后逐条串行，定向单测按改动选择。P7 每轮使用新目录，沿用 spec 52–67 的隔离启动，保留脱敏日志、退出码和分场景结果。

~~~powershell
Set-Location -LiteralPath 'D:\Document\code\huhu'
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm.cmd exec vitest run packages/herdr-client/test/frames.test.ts -t 'attach 回复与首屏' --maxWorkers=1
pnpm.cmd exec vitest run plugins/homecli/test/terminal-bridge.test.ts --maxWorkers=1
pnpm.cmd exec vitest run packages/ui/test/terminal-view.test.tsx --maxWorkers=1
pnpm.cmd exec vitest run plugins/homecli/test/workspace-canvas.test.tsx --maxWorkers=1
pnpm.cmd exec vitest run plugins/homecli/test/project-worktrees.test.ts --maxWorkers=1
pnpm.cmd exec vitest run plugins/homecli/test/history-catalog.test.ts --maxWorkers=1
$run = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-12-workbench-ui-ux\tasks\17-integration' ('win-p7-sessions-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run
$env:HUHU_P7_CAPTURE = '1'
$env:HUHU_P7_DIR = Join-Path $run 'product'
pnpm.cmd e2e tests/e2e/workflows/p7-sessions.spec.ts -g '两个独立仓库|Space 操作|工作目录、工作树' --workers=1 --retries=0 --trace=off --reporter=list --output "$run\results"
~~~

### 未运行项和剩余缺口

依 task03，未启动应用、Core 或探针，未执行单测、E2E、截图取证、安装、构建、类型检查及其他验证。未修改脚本或产品。原件不能确定首次丢字的布局阶段、实际网格、是否重附着、各层首屏内容及 Shell 编辑缓冲，亦无首轮目录选择的事件时序。当前滚动改动与三项全程业务断言均待 Lead 验证。旧报告中的单测结果不折算为本轮通过。

## Lead 验收

待 Lead 核对回执、冻结候选和分项复测结果后填写。

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-12-workbench-ui-ux/evidences/09-terminal.md)。
