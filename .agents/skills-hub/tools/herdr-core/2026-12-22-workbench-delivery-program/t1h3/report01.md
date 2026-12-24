# t1h3 · task01 · A01 E1/E3 校准驱动交接

**结论**　本次完成脚本交接，九个文件的 Node 语法检查均通过。未采样，暂无速度、资源变化或 SLO 结论。A01 仍待 Lead 补采。

## 交付位置与版本

- 共享地址为 `t1h3`，已核对 `HC_TERMINAL_ID`、`topic.md`、`manifest.tsv` 与 `task01.md`。主检出 `main @ a00bde66f9691d69227522265ed4734abd863f3b`。开工及交付复核 `git status --short --branch` 显示已有协调文档和其他会话的交接文件，均未修改。
- 驱动目录为 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/calibrated/e13/`。入口 `run.mjs`，共用 `common.mjs`、`hosts.mjs`、`trace.mjs`，E1 用 `measure-e1.mjs`、`assets.mjs`，E3 用 `interactions.mjs`、`idle.mjs`、`states.mjs`。脚本在主检出忽略区，两个检出均调用这同一份入口。未改跟踪文件、E2、原始驱动或原始结果，无提交、安装、派发或新 worktree。
- 主检出 `apps/desktop/out/build-info.json` 指向 `f5f3dffdc50ebf0f5f20c0ab55171cbfc08716b5`、`0.0.23`。`git diff --name-only f5f3dffdc -- . ':!.agents/'` 和 `git diff --stat 81ed9dc1d HEAD -- . ':!.agents/'` 均为空。此处只能确认产品树相同，未验证二进制可运行性。
- **整合树需先由 Lead 对齐构建。** 复核时 `wt-integration @ cfcd785d1ff0cc11de43303d10cbc048cdc21822` 的本地产物仍标 `2da8afae3151f79c0947f74278aa2ddb4a1daf36`。`git -C $new diff --shortstat 2da8afae3 HEAD -- . ':!.agents/'` 有 11 个文件差异。该树仍在集成，以实际复测时 HEAD 为准。驱动检查所选检出的产品脏改、构建 SHA 与产品差异，采样后重核 SHA、产物树及驱动摘要。Web 另记 dist 摘要，构建归属仍需 Lead 用同次构建日志确认。禁止拿过期产物给新提交记数。
- 依据为 A01、14 原票、spec 第三节、breakthrough E1/E3 及整合树 `evidences/01-perf-baselines-e1-e3.md` 更正。复用原 `measure-e1.mjs`、`measure-e3.mjs`、`scripts/measure-notes-startup.mjs`、`trace-notes-startup.mjs` 的隔离、分段及采样思路。交互和状态按 `tests/e2e/helpers/{launch,public-workbench,motion-perf,tree}.ts`、`knowledge/{notes-ux,session-flush}.spec.ts`、`ssh/{trust,u10-remote}.spec.ts`、`workflows/{standalone-web,u02-shell,notification-island,mcp-aggregation,automation-tasks-chain}.spec.ts` 与两侧实际实现核对。
- 已按 dev-benchmark 核对成功条件和比较口径。Modern Web Guidance 已用本机缓存版执行两项 search 与匹配指南 retrieve，用于区分真实交互事件、首帧反馈、后续内容呈现和不支持的指标。

## 仅供 Lead 串行复测的 Windows 命令

以下命令未执行。先核对全机独占验证名额、可用物理内存 ≥ 20 GiB、C/D 等各写入卷可用 ≥ 40 GiB 且使用率 ≤ 85%，NTFS 无 inode 指标。运行中按根 AGENTS 复测和止损。先在对应根完成可追溯构建，核对集成版本、运行时和两个宿主的产物。使用已有 Node 24.21、项目依赖与 Playwright Chromium。示例路径均无空格，适用于当前共享根和现有 slot 包装器。

```powershell
$old = 'D:/Document/code/huhu'
$new = "$old/temp/skills-hub/worktree/wt-integration"
$lead = "$old/temp/skills-hub/dev/2026-12-22-workbench-delivery-program"
$e13 = "$old/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/calibrated/e13"
$driver = "$e13/run.mjs"
$slot = "$lead/with-verify-slot.mjs"
$isolated = "$lead/run-isolated-desktop.ps1"
$env:PATH = "$lead/bin;" + $env:PATH
$env:TEMP = "$old/temp/win-tmp"
$env:TMP = $env:TEMP
$nodeExe = (Get-Command node.exe).Source
$powerState = 'unknown'
$loadState = 'unknown'
$refresh = 'unknown'

function Invoke-HuhuCalibration {
  param([string]$Root,[string]$Client,[string]$Suite,[string]$Scenario,
        [string]$Mode='diagnostic',[int]$Runs=1,[string]$Tier='L1',[int]$ShortMs=12000)
  $parameters = @('--root',$Root,'--host',$Client,'--suite',$Suite,'--case',$Scenario,
    '--mode',$Mode,'--runs',"$Runs",'--power',$powerState,'--load',$loadState,'--hz',$refresh)
  if ($Suite -in @('cold','assets')) { $parameters += @('--tier',$Tier) }
  if ($Suite -eq 'idle' -and $Mode -eq 'diagnostic') { $parameters += @('--idle-ms',"$ShortMs") }
  if ($Client -eq 'desktop') {
    $line = (@($slot,'--','node',$driver) + $parameters) -join ' '
    powershell.exe -NoProfile -File $isolated -FilePath $nodeExe -Arguments $line -WorkingDirectory $Root -TimeoutMs 0
  } elseif ($Client -eq 'web') {
    & $nodeExe $slot -- node $driver @parameters
  } else { throw 'Unknown host' }
  if ($LASTEXITCODE -ne 0) { throw "E13 failed, inspect the new result.json ($LASTEXITCODE)" }
}
```

按现场情况设置 `$powerState` 为 `ac/battery/unknown`、`$loadState` 为 `quiet/busy/unknown`、`$refresh` 为 `60/120/unknown`。未知值不能作受控条件，刷新率标签不改变显示设备。Web 无头环境以实际帧间隔为准。桌面通过现有 `CreateDesktopW` 包装器启动整棵树，驱动再校验继承的 `HuhuIso_…`，校验失败即停止。`-TimeoutMs 0` 关闭仅杀父进程的外层超时，Lead 需持续监看。每次调用都经同一 slot。Web 使用构建后的 `out/main/engine.js` 子进程和 headless Chromium，Host 只绑 `127.0.0.1:0`，密钥只在本轮临时库生成。

```powershell
# 一次选一项。诊断短跑默认 12 秒，允许 8000 至 59999 ms。
Invoke-HuhuCalibration $old desktop cold restore diagnostic 1 L1
Invoke-HuhuCalibration $old web assets notes diagnostic 1 L1
Invoke-HuhuCalibration $old desktop interactions round
Invoke-HuhuCalibration $old web idle disconnect_reconnect
Invoke-HuhuCalibration $old desktop idle oauth_pending diagnostic 1 L1 15000

# 以下为正式单侧命令模板。构建核准后可把 $side 换成 $new 或其他绝对检出根。
$side = $old
Invoke-HuhuCalibration $side desktop cold blank formal 1
Invoke-HuhuCalibration $side desktop cold restore formal 1 L1
Invoke-HuhuCalibration $side desktop cold restore formal 1 L2
Invoke-HuhuCalibration $side desktop cold restore formal 1 L3
Invoke-HuhuCalibration $side desktop assets all formal 1 L1
Invoke-HuhuCalibration $side web assets all formal 1 L1
Invoke-HuhuCalibration $side desktop interactions round formal 20
Invoke-HuhuCalibration $side web interactions round formal 20
Invoke-HuhuCalibration $side desktop idle all formal 1
Invoke-HuhuCalibration $side web idle all formal 1
```

`all` 在同一进程内逐场景串行，每样本独立建库和启动。可替换为下表单个场景。正式空闲固定 60,000 ms，短跑不能进入正式目录。`--runs` 为每场景 1 至 100 次。上面的 1 次用于逐次交错，20 次示范单批分位。正式比较应在相同环境、相同驱动摘要和输入下交错旧新侧，保留每轮原值和失败数。每份结果仅汇总该次调用，跨批按同一侧、版本、宿主、场景、规模和条件合并原始值后重算，不能平均各批 p95。每侧不超过 5 轮仅探查，尾部应增加样本。改动驱动后两侧重取。

## E1 判定与限制

- L1/L2/L3 严格 200 / 2,001 / 10,000 篇，含一篇根目录探针，其余分布在最多 50 个目录。固定手动保存，显式启用 Notes、Tasks、Automations、MCP，其他六个插件关闭。仅活动终端场景另外启用 SSH。读取 `plugins.list` 核对选择与运行状态。未改产品默认值。每轮新配置、新库，未清 OS 缓存。
- `cold blank` 从独立 Electron 启动调用前，到无最近记录的无库页控件可用，另验打开导览后出现下一步。`cold restore` 预置相符的 `vault.json` 和 `last-vault.json`，不传 `HUHU_VAULT`。从独立进程启动至 Home、引擎和 Notes 入口就绪记 `readyMs`，真实打开搜索且输入框获焦记 `firstEffectiveActionMs`，并核对资料库身份、可写性与索引代次。
- 关闭搜索后在同一启动内分别观察可搜和后台完成。`vault.search` 要求索引非构建中且唯一命中目标。后台要求首页卡片、`home.summary` 数量和库身份正确、所有随包技能逐文件字节相同、`vault.info.indexing` 为假。只证明这些可观测条件。读数含驱动开销，且受首次有效操作前置约束，不能解释为引擎内部每一步耗时或所有后台任务全局静止。
- 编辑从进入知识库起，真实点击文件并向 ProseMirror 输入。检查脏标记、可用保存按钮、`notes.save` 的 `text/expectedVersion` 和成功响应、新版本、`notes.read` 与落盘文本逐字一致。无回执不换键重写。热重连从同进程 `reload` 起，至 Home 可用、收到新的 WS hello、同一索引代次和刚保存版本回读一致。记录阶段相对启动时间及单独探测耗时。任何必要阶段失败均不计整轮成功。
- `assets` 以 CDP 禁缓存导航为起点，按入口可用、首个有效操作、额外 3 秒及字体和 load 完成分段。统计真实 JS/CSS/字体请求、CDP 编码长度、Resource Timing、字体时序、单文件 gzip 9 和原始字节。响应体与构建文件比对，协议无法取体时仅接受已完成响应且解码长度相符，并标记较弱依据。未匹配、加载失败、缺 JS/CSS、解析轨迹不完整均不作成功。gzip 为复算值，协议传输量分列。HTML、V8 解析或编译按主线程 trace 区间并集计算，独立解析或 CSS 事件不可用时为 null。缺少可归属构建图的字节列 `unattributed`，不能推断禁用插件独占字节为零。桌面资产为预装 CDP 后的独立禁缓存重导航，主进程已暖，不能用其耗时替代冷进程数据。

| assets 场景 | Desktop | Web |
| --- | --- | --- |
| blank | 无库页打开导览 | 无库没有 Host，跳过 |
| login | 无网页密钥登录页，跳过 | 填写一次性测试库 Web Key，登录 204 后核对 Home 和身份 |
| home | 自动恢复 Home，打开搜索并获焦 | 已建会话访问根路由，打开搜索并获焦 |
| notes | 当前桌面首启固定 Home，无对应直达路由，跳过 | 已建会话直接访问笔记路由，验证目标内容和编辑器焦点 |

这三项跳过按本次核对的两侧入口显式编码。后续产品若新增入口须重新核对。受支持路径找不到控件、回读不符或超时计失败或超时。

## E3 判定与限制

`interactions round` 每个新文档一轮，16 个步骤覆盖 Rail 展收、模块切换、命令面板实际检索并命中、通知岛开合、打开笔记、菜单打开与点选“移动到文件夹”、核对移动对话框、取消并返回首页。不提交移动。可信输入到目标状态首个 rAF 为首次反馈代理，另记稳定、墙钟、点击到对话框 DOM 出现以及菜单移除顺序。无法直接看到内部回调或显示器真实呈现时刻。诊断轮另抓 Layout/Paint 等事件，正式轮不混入该轨迹。整轮 Event Timing 按非零 interactionId 取组内最大值，少于 50 个交互时取最慢一组，跨成功轮算 p95。报告阈值为 16 ms，缺失或全被截断时不拿墙钟补 INP。记录实际帧间隔和浏览器支持的内容绘制条目。

两个宿主共享以下 `idle` 选择，每轮一篇笔记。先校验状态，采样结束再验，条件不成立保留失败和已有窗口。

| 场景 | 必要证据 |
| --- | --- |
| idle_clean | Home 笔记数量正确，无工作任务、脏标记、终端、弹窗，首尾复核 |
| dirty_draft | 手动保存模式下真实输入，前后编辑器保留标记、旧版本和磁盘未变，窗口内无 notes.save，结束后保存回读 |
| active_terminal | 仓库 `startFakeSsh` 回环内存服务，核对指纹再连接。SSH 状态 connected、可见 terminal-view 为 open、同一假 shell 通道一直可写且无关闭。未接真实终端 |
| oauth_pending | 仅 `loopbackOAuth` 假服务。真实 MCP 登录对话框开始登录，前后同一 attempt 为 waiting 且未过期，零兑换、刷新和工具调用，结束后取消确认。绝不点击授权链接、提交回调或发送邮件 |
| plan_due | 临时 human 任务创建一次性提醒并提前完成。窗口前无记录，到期点在窗内，85% 时由控制端单读历史，必须有同一计划、同一预定时刻、scheduled、skipped/task-completed，且无通知。预检跳过可无 actualAt。只测到期判定，不代表成功派发 |
| disconnect_reconnect | 对本测试页已打开的事件 WS 发起关闭，核对实际 close、携带 lastSeq 的新连接及 101、同一文档同一库，在新连接收到控制端新建的唯一测试任务事件。无页面重载。不等价于物理断网 |

- 记录半开窗口中渲染器 HTTP 请求及结果、重复间隔、WS 帧分类与重连，按会话/撤权、心跳、租约、邮件、OAuth、恢复等分组，未分类项保留。重复请求是否必要需逐项判断。计划历史单读和重连验证写入在控制端独立标时。唤醒只计 CDP 渲染主线程计时器、动画帧与空闲回调，不覆盖内核唤醒、Engine 内部定时器或所有后台连接。网络、trace 和内存观察有开销。
- Windows 每约 2 秒异步采进程树 WorkingSetSize 总和及 PrivatePageCount。前者对共享页可能重复计数，后者单列。Desktop 根为 Electron，Web 为独立 Engine 和 Chromium 两根。稳态取末 `min(10 秒, 窗口一半)` 的中位，峰值为有效离散采样最大值。冷启动只能从 Playwright 取得进程和窗口后开始采内存，可能漏早期或短峰。正式空闲少于 20 个有效点、稳态无样本、采样错误均失败。

## 原件与验证清单

`e13/results/{diagnostic,formal}/<时间-套件-宿主-UUID>/result.json` 独占新目录，同目录临时快照原子替换本轮快照。控制台只回报相对结果标识、阶段和状态。保留原始值、身份信息、运行前后可用内存、success/failed/timeout/skipped/running 及有限成功值的 min、p50、p95、max，升序取 `ceil(p*n)-1`。子项独立统计，使用整轮数据前核对 `status`、`stable`、跳过、失败、覆盖率和环境。脚本不保存原始 trace、请求正文、URL、令牌、真实路径或异常堆栈。异常时保留已完成快照，强杀可能只剩上一次快照。若有清理失败会停下并保留本轮 `e13/scratch/case-*`，由 Lead 核对所属进程后处理。

本机 Windows 实际只执行静态检查。首轮及修改后终轮均为 9/9 通过，0 失败、0 跳过、0 超时。可复查命令如下。

```powershell
Get-ChildItem -LiteralPath $e13 -File -Filter '*.mjs' | Sort-Object Name | ForEach-Object {
  node --check $_.FullName
  if ($LASTEXITCODE -ne 0) { throw $_.Name }
}
```

未运行任何驱动、基准、测试、浏览器、Electron、构建、开发服务器、安装或其他重负载。动态导入、宿主权限、控件可达性、计时、CDP 事件覆盖、回读、Windows 隔离及清理均尚无实跑证据。没有本任务正在运行的验证、应用进程或额外检出。E2 由另一会话负责。
