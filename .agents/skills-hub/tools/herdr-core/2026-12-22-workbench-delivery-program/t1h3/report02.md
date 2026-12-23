# t1h3 · task02 · A01 E2 旧侧实测后的测量修复

**交接结论**　已修改主检出的 E2 校准驱动，Windows 上两轮逐文件语法检查均为 11/11 通过。未运行新实验，old03 的编辑器超时仍是待复测的首个失败。当前没有证据说明长文已能完成实跑，也不能判定 A01、A12 或 M2 达标。

## 范围与原件

已核对 `HC_TERMINAL_ID=t1h3`、`manifest.tsv`、`topic.md`（含 11:50 更新）、根 AGENTS、dev-benchmark、dev-guardrails、A01 原票、breakthrough 第 69–82 行、spec M2、A12、`t1h1/report02.md`、`t1gy/report04.md` 和旧样本。按 Modern Web Guidance 完成检索与取回，区分输入事件、目标内容更新、视口覆盖和帧代理。

- 主检出 `D:/Document/code/huhu`，`main @ a00bde66f9691d69227522265ed4734abd863f3b`。开工与交付核对 `git status --short --branch`，已有协调资料与其他会话文件均保留。`git diff --name-only f5f3dffdc -- . ':!.agents/'`、`git diff --stat 81ed9dc1d HEAD -- . ':!.agents/'` 及产品暂存差异为空。整合树仍在变化，静态核对末次见 `4dbcffb492c742204b0380c501bc4cd96132202f`，不将它指定为验收提交。
- 唯一脚本根为 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/calibrated/e2/`。修改 `run.mjs`、`worker.mjs`、`observations.mjs`、`search.mjs`、`engine.mjs`、`browser.mjs`、`sftp-entry.mjs`、`packages.mjs`。新增 `editor.mjs`、`restricted.mjs`，沿用 `external.mjs`。入口 SHA-256 为 `55a5759c126d926068f3efcebe4a7b291936d12fbb87ffcfa656fd18e035c66c`。双侧须核对全部 11 个文件的 `driver` 摘要。
- 只读比对三个目录的 `report.json` 与 `events.ndjson`。按阶段对齐每项的名称、状态、耗时与原因，无差异。六份原件的 SHA-256 在修改前后相同。下表为原件定位和既有数据，未重跑。三轮均为同一旧侧 SHA，Windows，Node 24.21.0，供电 ac、负载 shared。阶段进程均已结束且退出 0，阶段内仍可有超时。

| E2 脚本目录下的旧原件 | 汇总和事件样本 | 可采信范围 |
| --- | --- | --- |
| `old01-20261223T032758406Z-1b780dcf` | partial。77 成功、0 失败、0 超时、1 跳过 | 75 项准备、预检和桌面主体热读，固定包准备和同步导入各 1。旧接口缺中途取消窗口 |
| `old02-20261223T033107496Z-8d0be394` | complete。301 成功，失败、超时、跳过均 0 | dispatcher 250、index 51。完整保留为搜索初始对照，旧断言未证明每次审计前移 |
| `old03-20261223T033816768Z-08f0876f` | failed。26 成功、0 普通失败、1 超时、21 跳过 | editor 10 成功，打开超时，20 键及保存均未到达。组件 6 成功含打包，外改 10 成功含准备和预检 |

## old03 反例与编辑器校准

`editor.workbench` 成功一次，42,541.6649 ms。`editor.open` 169,584.9582 ms 后超时。此前真实 Engine 已核对 10,000 篇笔记、2,000 个任务、首尾读取及索引就绪。旧 open 合并了 Rail、分类、树行和内容等待，单项 Playwright 等待可各占 90 秒。现有数据不能确定哪一步先卡住，不能将总时长归于磁盘、编辑器或某个 API。

- `plugins/notes/src/ui/NotesModule.tsx` 初始 `section="all"`，`NoteExplorer.tsx` 在全部且无筛选时才走资源树。重复点分类会清筛选和树请求，没有定位目标的保证。`ResourceTree.tsx` 接入 OK Explorer。上游 `FileTree.tsx` 初始折叠、初始可见 18 行，`OkFileTree.tsx` 读取虚拟列表，Pierre `path-store/src/sort.js` 同层先目录后文件。根文件的数字前缀不能保证排在目录前。此库初始根目录有限，静态证据也不足以断言该文件必然处于屏外。旧 `1280×800` 视口下没有侧栏状态或挂载行证据。
- 旧 Engine 和 Playwright 路由处理共用 Node 事件循环。旧读样本 `tasks.read` 30/30 成功，p95 1,759.052 ms，显示同步占用和排队值得排查，不能倒推出 old03 的具体阻塞点。现将无头浏览器控制移到同一阶段的独立子进程，保留原库、插件、真实公开 Host、临时 Web Key 和原 50,000 UTF-8 字节长文。浏览器按 `tests/e2e/workflows/standalone-web.spec.ts` 使用 `1440×900`、zh-CN。`packages/contracts/src/public-host.ts` 的 format / parse 双向验证真实笔记路由，`apps/web/src/web-host.ts` 的会话 204、bootstrap 库身份及密钥片段已清除均须成立。无备用 DOM、强制点击或降规模重试。
- 新 `editor.workbench` 计直达导航至引擎就绪。`editor.open` 计此后至定位、目标读响应、可编辑区及首尾校验。两段与旧 Home → 树点击的区间不同，禁止直接相减。`editor.step.begin/end` 依次记录导航 30 秒、会话 45 秒、路由 20 秒、工作台 90 秒、定位 90 秒、目标读取 90 秒、可编辑 60 秒、首尾 15 秒、焦点 15 秒等上界。后台请求可与各段等待重叠，阶段用时不能解释为服务内部时长。失败记录匿名请求类别、发起时间、响应头等待、可取的浏览器时序、未完成数、路由匹配、分类、树行和可编辑区数量。诊断 DOM 另限 1.8 秒。没有原始 URL、输入值、正文、凭据或异常堆栈。网络时序含调度及传输，无法独立归因 Engine 队列。
- `note-document` 内核对完整标题路径、目标 `notes.read` 的字节和版本、可编辑 ProseMirror、文首及文尾，点击尾段并核实折叠光标在尾字符后。手动保存设置先写回读。20 个可信键逐个等待对应 `insertText` 和预期累计尾串，保留首个 mutation、input、达成目标的 DOM、其后帧回调加计时器及 Playwright 往返。仅装饰节点先重绘不能结束主计时。逐键核对完整尾串，主指标 `domMs`。帧后为代理，不作 INP。
- 仅发一次保存快捷键。核对脏标记、唯一 `notes.save` 的路径、原 expectedVersion、精确全文、成功回执的新版本与已保存态。原有 LF 及末尾换行必须保留，20 个字符插在末尾 LF 前。核对字节 SHA-256 的前 16 位版本、独立桌面 API 全文和磁盘字节。浏览器关闭后再做 `editor.terminal` 终态回读。结果不明只查回读，不换键重写。两个回读和 20 键任一未确认，汇总撤销先前成功键的统计资格。即时事件只供诊断，最终以 `fullReadback`、`series` 及 `typingVerified` 为准。

## 其他校准与权限

| 入口 | 反例、修正与成功条件 |
| --- | --- |
| `dispatcher` | 同一实现可能在受限库和纯库同时错排或改分。保留 10,000 篇独立等长夹具、五档首查、8 类预热及各 5 次热查、互补主体、撤权和关闭工具。每次仍对纯可见库严格深等。另按固定文档序号、词命中、独立 IDF、投影字段、同分排序和 limit 核验。独立公式沿用原夹具 1e-12 误差界，纯库比较没有容差。混合词核对固定命中及 old02 非空前五项原始摘要，序列化字段顺序改变也会报漂移，须单查。逐档在计时外遍历完整 allowPath 成员，避免前五条正确却替换截断外记录。计入策略、查询、成员、实际语料和纯库摘要 |
| 审计 | 相同成功项在第 500 条以后漏记，内存和磁盘末条仍可相等。现从 498 个唯一种子开始，每次核对前一窗口保留后缀、本次前缀、预计淘汰种子、末项主体/能力/状态、完整落盘窗口、调用序号及窗口摘要。写入在计时内，文件回读在计时外。当前 249 次外部搜索不会耗尽种子。0% 首两次未轮换，不能将其等同其他档首查 |
| `index` 与 `reads` | 保留原混合 10,000 行的五档各 10 次微基准。桌面主体 HTTP 热读沿用 30 次笔记、30 次任务、每类列表 3 次，包含响应解码，另核对版本。所有 L3 Engine 阶段均为 9,999 普通笔记加 1 长文及 2,000 有效任务。播种后在 boot 前保留原逻辑摘要并重新读取逐文件字节，按排序相对名、长度、SHA-256 生成 `diskSha256`、总数和字节。两侧须核对该摘要，播种核对会预热文件缓存 |
| 新增 `restricted` | 单独启动同规模 Engine，桌面预检激活真实处理函数，复用该 registry，以独立 Dispatcher、KnowledgeAccessGate、真实 GatewayAudit 和临时 CLI 主体建立测试策略，不改产品权限文件。五档各查全体 10,000 项归属、可见/隐藏边界及 30 次笔记调用。0% 为预期 NOT_FOUND，其他档分别开放 100、1,000、5,000、10,000 篇并验真实正文及版本。另验 100% → 0% 和关闭工具。预期拒绝为控制成功，不进入获准延迟 |
| 任务权限 | `packages/kernel/src/knowledge-access.ts` 的 DOCUMENT_SURFACES 包含 notes，不含 tasks。`plugins/tasks/src/engine/index.ts` 中 tasks.read 可开放、默认关闭，按 ID 读语义任务。每种笔记策略下对相同 6 个任务 ID 各做一次开放调用，共 30 次 `tool.tasks.read`，标出 policyContext 和 scopeApplies=false，并验关闭后的 CAPABILITY_NOT_EXPOSED。没有虚构任务路径授权百分比。受权调用、桌面 HTTP、Web 编辑、文件监听、导入、组件和微基准均分组。此权限夹具不测生产权限配置 UI 或外部网络 |
| `sftp` | 旧组件只验前缀和末行，中段可全部丢失。新夹具按 `FilesPanel.tsx` 普通远端单栏配置，真实 FileTable、selection、current、六列、FloatingMenu、文件名按钮，ready、非 compact、非 fit。600 px 限高，独立上下文 5 次，视口 1280×800、UTC。按数据交付到首行提交及双帧打点，立即取表头、首屏可见连续范围和覆盖高度。全挂载时逐行验 5,000 个有序唯一文件及控件，实际滚至中段、末项再回顶。部分挂载时按重叠视口累积验证全序列。操作和后续核验超时分开。无真实 SSH、网络目录读取、拖放或菜单业务执行。旧 5 次首屏成功，p50 643.1、p95 711.8 ms，工作量已改变，不能直接比较 |
| `watch` | 独立 PID 写入 2,000 个新文件，保留 20 ms tick 原值、实际间隔和超额分布。旧侧一次成功，最后通知 6,141.680 ms，37 拍最大超额 3,761.602 ms。新 `watch.untilAllEvents` 仍在最后唯一通知截止。尾拍后另查 12,000 篇、完整状态、20 组互斥检索共 2,000 个正确路径和标题，核对字节与索引大小。`watch.searchable` 单列从发令及从最后通知到首次完整证明的时差、首探延迟和次数。追平失败撤销通知成功资格。证明时刻包含尾拍、调度、查询与重探，是可搜上界。实际 tick 与超额均不能单独证明某一回调短于 50 ms |
| `package` | 固定 8 × 8 MiB，ZIP SHA-256 锁定 old01 的 `526b0c2406f002e7d64d226a5aa58f6aac7b5f6bd807a9dbef4b2a18fe3c07ab`。准备、导入、取消各用独立进程。回读精确枚举 9 文件及唯一子目录，拒绝额外项、链接、内容或来源摘要变化。异步侧等首个 blob 非空，记录每项实际长度、总进度及触发比例，须在 0 和 100% 之间。区分检查失败、未命中窗口、提前异常、错误拒绝原因和清理失败。只有同一 signal 原因且目标和 staging 均消失才接受。同步旧侧取消仍 skipped，先决阶段不通过则跳过后续 |

## 仅供 Lead 复测

下列 PowerShell 命令未执行。按最新 topic 使用共享 slot → `lead-run.py` → 独立桌面，浏览器仍强制无头。先核对主机资源、唯一名额、供电、负载、各检出依赖和同 SHA Web dist 的构建回执。RAM ≥ 20 GiB，C/D 等实际卷按 AGENTS，驱动启动另留 1 GiB，须 ≥ 41 GiB 且使用率 ≤ 85%，NTFS inode 无指标。运行中 RAM 低于 6 GiB、卷低于门槛或出现 OOM 按根规则停止。以下函数生成 Lead 包装器要求的独占新任务文件，未在本任务中创建任何 Lead 文件。

```powershell
$repo = 'D:/Document/code/huhu'
$new = "$repo/temp/skills-hub/worktree/wt-integration"
$coord = "$repo/temp/skills-hub/dev/2026-12-22-workbench-delivery-program"
$base = "$repo/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul"
$e2 = "$base/baselines/calibrated/e2"
$slot = "$coord/with-verify-slot.mjs"
$env:PATH = "$coord/bin;" + $env:PATH
$env:TEMP = $env:TMP = "$repo/temp/win-tmp"
$powerState = 'unknown'
$loadState = 'unknown'

function Invoke-HuhuE2Stage {
  param([string]$Checkout,[string]$Phase,[string]$Label)
  if ($Label -notmatch '^[a-zA-Z0-9_-]{1,48}$') { throw 'Invalid run name' }
  $job = [ordered]@{
    cwd = $Checkout
    timeout = 19000
    rss = ($Phase -eq 'all' -or ($Phase.Split(',') -contains 'package'))
    args = @("$e2/run.mjs",'--root',$Checkout,'--phase',$Phase,'--label',$Label,
      '--power',$powerState,'--idle',$loadState,'--timeout-sec','1800')
  }
  $json = $job | ConvertTo-Json -Depth 5 -Compress
  $stream = [IO.File]::Open("$coord/$Label.json",[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
  try {
    $bytes = [Text.Encoding]::UTF8.GetBytes($json)
    $stream.Write($bytes,0,$bytes.Length)
  } finally { $stream.Dispose() }
  node $slot -- python "$coord/lead-run.py" $Label
  if ($LASTEXITCODE -ne 0) { throw "Inspect $Label before continuing" }
}
```

先据实填 `$powerState`（ac/battery/unknown）、`$loadState`（idle/shared/unknown）。一次只选一条，先复现最早失败。各次退出后复核 JSON、进程、磁盘和锁。更换检出时用同一驱动，每次更换标签，示例中的 new 只在候选冻结后运行。

```powershell
Invoke-HuhuE2Stage $repo editor old04-editor
Invoke-HuhuE2Stage $repo restricted old04-access
Invoke-HuhuE2Stage $repo 'dispatcher,index' old04-search
Invoke-HuhuE2Stage $repo reads old04-reads
Invoke-HuhuE2Stage $repo sftp old04-sftp
Invoke-HuhuE2Stage $repo watch old04-watch
Invoke-HuhuE2Stage $repo package old04-package
Invoke-HuhuE2Stage $new editor new04-editor
Invoke-HuhuE2Stage $new restricted new04-access
Invoke-HuhuE2Stage $new 'dispatcher,index' new04-search
Invoke-HuhuE2Stage $new reads new04-reads
Invoke-HuhuE2Stage $new sftp new04-sftp
Invoke-HuhuE2Stage $new watch new04-watch
Invoke-HuhuE2Stage $new package new04-package
```

原 `--root --phase --label --power --idle --timeout-sec --browser` 均保留。单项、逗号串和 `all` 可用，all 新增 restricted。逗号串在 PowerShell 调用函数时应作为一个字符串传入。上方按检出列出命令，正式比较时按阶段交错复测，保持构建方式、机器条件、权限、输入字节、浏览器和驱动摘要相同，未清 OS 缓存。5 轮仅探查，正式增加尾部轮次。按同组成功原值升序 `ceil(n*p)-1`，分列范围、p50/p95、失败、超时、跳过。禁止平均分位或合并不同入口。

### 进程树和结果定位

schema 2 的控制台输出 `E2 run <id>`。每次新建 `$e2/<id>/report.json`、`events.ndjson`。`begin/end` 含源进程 UTC 和 PID，`utc` 为监督进程收到事件的时刻。`stages[].workerPid` 和 `interval` 定位导入。`end` 在返回或抛错、取内存后、校验前发出。`callStartEpochMs / callEndEpochMs` 为同进程单调时钟映射的绝对 Unix 毫秒。`step` 区分 operation、verification、worker 和 cleanup。硬杀无 end 时禁止估算区间。按当前 `e2-rss.py` 接口，在确认包导入成功后由 Lead 单独汇总。例如旧侧同步取消会令整次 partial、退出 1，先核实唯一跳过确为 synchronous-api-no-cancel。

```powershell
$label = 'old04-package'
$runs = @(Get-ChildItem -LiteralPath $e2 -Directory -Filter "$label-*")
if ($runs.Count -ne 1) { throw 'Expected exactly one new package run' }
$r = Get-Content -LiteralPath (Join-Path $runs[0].FullName 'report.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$stage = $r.stages | Where-Object { $_.name -eq 'import' }
$win = $stage.interval
if (!$win.returned -or $stage.workerPid -ne $win.pid -or $stage.series.'package.import'.success -ne 1) { throw 'Unconfirmed import' }
$begin = [long][Math]::Ceiling($win.callStartEpochMs)
$end = [long][Math]::Floor($win.callEndEpochMs) - 1
python "$coord/e2-rss.py" "$base/$label/process-tree.ndjson" $win.pid $begin $end
```

旁路记录由 Lead 包装器的 `rss=true` 启动，默认约 15 ms 一次。向内取整只采用完全落在调用内的扫描。核对进程创建时刻、样本数、最大间隔和扫描宽度。Working Set 可能重复计共享页，Private 单列，离散峰值可漏短峰。无完整采样就记缺失。原 Node RSS 与自启动累计峰值仍保留，不能取代进程树。

## 实际检查与剩余边界

```powershell
Get-ChildItem -LiteralPath $e2 -File -Filter '*.mjs' | Sort-Object Name | ForEach-Object {
  node --check $_.FullName
  if ($LASTEXITCODE -ne 0) { throw $_.Name }
}
```

Windows 静态检查首轮及最终轮均 11 通过、0 失败、0 超时、0 跳过。未执行测试、基准、安装、构建、浏览器、服务、动态导入、Lead 包装器或旁路采样。没有本任务运行中的进程或额外检出。未修改跟踪文件、旧证据、E1/E3、依赖及 Git 状态，未派发或提交。

动态模块解析、浏览器布局、Web 实际排队、按键与保存时序、五档真实授权结果、Windows 监听、取消和清理都待 Lead 验证。改名、墓碑、在途撤权/导出、K09/K12、存储故障矩阵仍应引用同候选独立行为证据。驱动仅处理本轮临时目录。异常退出、清理失败或资源停机时停止后续阶段并保留不确定现场。先核对所属进程和句柄再处理，勿转存含临时凭据的 scratch。
