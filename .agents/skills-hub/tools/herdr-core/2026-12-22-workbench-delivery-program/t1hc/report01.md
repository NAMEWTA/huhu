# t1hc · task01 · A01 E1/E3 探针复校回执

**已修改九个探针脚本并通过静态检查。新驱动实跑 0 轮，尚无清理成功、性能变化或 SLO 结论。** 建议 Lead 先按原场景重跑 Desktop L1 `cold all`，确认无库首启能完成退出和回收、下一轮确实进入自动恢复，再扩大范围。

## 交付与证据边界

Windows，已核对 `HC_TERMINAL_ID=t1hc`、本单、topic、manifest、根 AGENTS、t1h3 原单与交接、t1gz/report05 全文。对照 A01、14、spec 第三节、breakthrough 69–82 和整合树 A01 证据更正，按 dev-huhu-mode 和 dev-benchmark 检查。Modern Web Guidance 已通过本机缓存执行搜索和指南读取，用于核对交互呈现、功能检测和覆盖缺口。

主检出 `D:/Document/code/huhu`，`main @ a00bde66f9691d69227522265ed4734abd863f3b`。开工与交回前均核对 Git 状态，既有协调改动与他人交接未动。与 `81ed9dc1d` 及 Desktop build-info 所示 `f5f3dffdc` 在 `.agents` 外无产品差异。整合检出复核时为 `7c5ec87fc`，build-info 仍指向 `2da8afae3`，两者在 `.agents` 外有 20 文件差异。新侧复测前须核准当时 HEAD、两端构建及对应日志。Web dist 摘要只能核对内容，无法单独确认构建来源。

仅修改主检出忽略区 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/calibrated/e13/` 顶层以下九个文件，额外交本回执。按驱动文件名顺序复算 SHA-256 为 `8eade22daa2949f7571b4c3b7752ed0139cb64b695096a3d617b94c9639e04c2`。交回时各文件 SHA-256 前 12 位如下。

| 文件 | 摘要 | 文件 | 摘要 | 文件 | 摘要 |
|---|---|---|---|---|---|
| assets.mjs | a6132ce0a039 | common.mjs | 7a4492fd3f9f | hosts.mjs | 1a62e642bb04 |
| idle.mjs | 6d89667ba399 | interactions.mjs | 481885faed9f | measure-e1.mjs | 998263e7fce8 |
| run.mjs | c90838972a67 | states.mjs | 361caa61a41f | trace.mjs | 3e6c2452ce3e |

## 首次失败与清理

只读核对指定原件 `e13/results/diagnostic/2026-12-23T03-47-51-872Z-cold-desktop-787a8788-a723-4277-901c-902bfeef911a/result.json`。旧驱动首启阶段成功、整轮在 cleanup 失败，`unexpected`、`cleanupErrors=[]`，恢复未开始。任务单说明实际 Electron 已退出。原件没有堆栈，以下是与现象吻合的源码故障路径，未动态复现。

- 本机 `node_modules/.pnpm/playwright-core@1.65.0/node_modules/playwright-core/lib/coreBundle.js` 46140 附近的退出回调触发 Close，57462 附近的 ElectronApplicationDispatcher 收到后调用 `_dispose()`，20325 从映射删除 GUID。65615–65616 的客户端 `process()` 经 66134–66139 的 `toImpl` 访问映射结果的 `._object`。关闭后查找可能抛错。旧 `hosts.mjs` 在关闭之后、错误收集函数之外又取一次句柄，因而可直接跳过目录删除并留下空错误数组。
- 现于 launch 返回时保存原始 ChildProcess，立即挂退出监听。Desktop、Chromium、Engine 各自记 PID、退出码、信号、提前退出、强制终止及错误步骤。即使 IPC 已断也检查退出状态。关闭失败或超时仍判失败，只允许对本轮存活的原句柄请求终止。Windows 关闭前及采样时记录可见后代 PID、父 PID 和创建时间，关闭后复查所见树及已知回环端口。不会按进程名、孤立 PID 或占用端口终止进程。
- 只在无清理错误且实际路径、目录身份和本轮随机名吻合时，删除本轮创建的隔离目录。清理不明、整轮截止或发现外连会停止后续轮次。整轮异步工作上限 600 秒，清理另限 180 秒。超期中止控制请求、关闭宿主、留证。同步阻塞、第三方 Promise 及瞬生未见的后代无法由 JS 完全控制。Windows 外仅核根句柄，未验整树。旧 scratch 未访问或处理，仍由 Lead 核实。
- 每次独占新结果目录并原子更新本轮快照。九个指定脚本参与身份摘要，检出根只存规范路径摘要。记录前后 HEAD、构建、产物、驱动身份。预排场景、适用阶段和 16 步，分别统计不适用、未开始、前置失败、运行中、失败、超时和成功。成功子项保留原值及失效数，只有身份稳定、健康且清理合格的整轮进入分布。未完成身份回检时不能用子项报达标。

## E1 与资产

- 无库首启与预置 last-vault 的独立冷恢复均从 launch 前起算，分列入口就绪与导览下一步或搜索获焦。空白轮为 0 篇。恢复轮 L1/L2/L3 各含 200/2,001/10,000 篇，根探针计入总数。首个窗口可访问后并行观察 Home、引擎端点、唯一搜索命中与索引状态、首页及摘要数量。搜索和后台探测分别记每次请求前后、末次未就绪、首次满足的上界。随包技能逐文件比对后置，耗时另列。未测引擎内部阶段或全局同步完成时间。
- 编辑保留知识库 → 全部 → 真实树行 → 目标编辑器。复用 `tests/e2e/perf.spec.ts:1046–1053` 的虚拟列表滚动，解决根文件可能排在 50 个目录之后的定位问题。未改到达契约，未证实 L3 必然成功。以工具栏完整路径限定编辑器、保存按钮和状态，核对末尾光标、原可见文本加标记，以及仅在固定 Markdown 末尾 LF 前插入标记的唯一正文。输入、文本可见、脏态、保存回读分开记时。只点一次保存，验请求路径、基准版本、完整正文、新版本、读回与磁盘。回执未知时按原路径复读，不重发，不算成功。
- 编辑在前述观测后启动，其局部耗时从进入知识库或实际输入前算。启动累计值含前置旅程。热重连从同进程 reload 起，验新事件流 hello、Home、新文档端点、同代次以及已保存正文与版本。分别记录渲染器就绪、hello 与最终回读。
- Desktop 无库与恢复 Home 走已暖主进程的禁缓存重导航。Web 登录、已登录 Home 和 Notes 直达分别测。Desktop 登录与直达 Notes、Web 无库按当前入口列不适用。按目标 frame/loader、CDP 请求发起时刻与目标渲染主线程的文档、就绪、确认、尾窗标记分桶，登录另按 session POST 发起拆分。解析或编译区间裁剪取并集，纯解析缺项保持 null。计时后复核库、插件选择与运行态、Notes 路径。
- 结合资源类型、MIME 和扩展名，CDP 与 Resource Timing 双向核对。实取原始字节、逐文件 gzip 9、编码量、传输量、字体请求和可用时刻分列。等长弱证据单列，无法匹配请求或文件、重定向、缓存、失败、未完成和缺失覆盖阻止有效计数。缺少完整构建图时禁用独占与共享按未知处理。尾窗外的加载、缓存外的系统状态和未出现的纯解析事件无法推断。

## E3 与资源

- 切页反馈与目标模块可见分列。检索须等待非忙碌结果中目标路径真实可见。Rail 观察实际宽度变化、动画结束和稳定帧。菜单退场反馈、点击到移动文件对话框出现、文件夹选择可操作分别计时。可信输入到目标状态首个 rAF 是绘制前代理，未证明物理呈现或内部回调零等待。诊断轨迹按 16 步裁剪，缺 Layout 或 Paint 不用其他事件顶替。
- 每轮核对 23 个可信输入及 interactionCount、可见性、观察器和丢失情况。少于 50 次时按非零 interactionId 组内最大，再取最慢组。分列不支持、计数未知、覆盖未知、操作失败、有效数值及有覆盖证据的低于 16 ms 轮次。后者进入最近秩分母，秩落在删失区只给上界。缺轮时分位不可判定，禁止补零、用墙钟替代或只统计有数值的慢轮。
- 两宿主六态均核对同一文档及实际事件流。无工作验首页、任务和无脏态。脏稿窗内不许保存，窗后精确保存回读。活动终端限定回环假 SSH 同一可写空闲通道。OAuth 仅假 issuer 同一次等待、零交换刷新调用、窗后取消。计划到期验已完成任务的预检跳过、到期前负证据、到期后正证据、相同回执及零通知。无 actualAt 只给区间。重连仅关闭本页原事件流，绑定唯一恢复连接序号、lastSeq 存在、101、唯一任务事件和末态同一 socket。未测物理断网、真实授权或实际派发。
- API 与 fetch/XHR 等到 requestfinished 或 requestfailed，排空 5 秒仍不确定即超时。必要性未知保留 null。观察窗起点偏差留界，目标线程唤醒另以窗外计时器确认轨迹覆盖。计数仅及渲染主线程。正式 60 秒，诊断默认 12 秒。Windows 每约 2 秒采进程树 WorkingSetSize，含共享页重复计数，PrivatePageCount 分列。记录首点、采样耗时、离散峰值、末段稳态及分窗覆盖。资产和交互仅诊断附带内存，交互前后有有效点才算差值。无法观察启动最早期和短峰。
- `--hz 100` 只表示现场设备报告值，独立桌面、无头宿主和 15 个实测帧间隔分列。60/120 Hz 均未验。未改显示或系统设置。启动参数限制域名解析，页面挂接后拦截非回环 HTTP 并观察 WS，未证明早期导航和整个进程树具有系统级外连封锁。仅用隔离测试库、假服务和临时密钥，不落原始 URL、参数、密钥、正文或 trace。

## 验证与 Lead 复测建议

本轮在 Windows 仅做只读源码、状态、版本、摘要、指南和静态语法检查。第一次及终轮按文件执行 `node --check` 均为 9/9 通过，失败、跳过、超时各 0。另以 PowerShell Parser.ParseInput 静态解析 common.mjs 中两个内嵌脚本片段，语法错误 0。未执行内嵌脚本。未启动驱动、浏览器、Electron、测试、性能采样、安装、构建或开发服务器。没有本任务仍在运行的验证、进程或额外检出。无派发、分支切换或提交。未改产品、配置、跟踪文件、原样本、原驱动留证或 E2。

以下命令未运行，仅供 Lead 取得独占验证名额并按根 AGENTS 复查资源后逐条执行。先核实物理可用内存至少 20 GiB、各相关写入卷至少 40 GiB 且用量不超过 85%，运行期间持续复查。NTFS 不提供 inode 用量。当前路径均无空格，按实际供电、负载和设备观测填写参数。先复核主检出，再切换已核准构建的检出根。两侧共用本驱动。

```powershell
$old = 'D:/Document/code/huhu'
$new = "$old/temp/skills-hub/worktree/wt-integration"
$lead = "$old/temp/skills-hub/dev/2026-12-22-workbench-delivery-program"
$e13 = "$old/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/calibrated/e13"
$slot = "$lead/with-verify-slot.mjs"
$env:PATH = "$lead/bin;" + $env:PATH
$env:TEMP = "$old/temp/win-tmp"
$env:TMP = $env:TEMP
$nodeExe = (Get-Command node.exe).Source
$powerState = 'ac'
$loadState = 'busy'
$deviceHz = '100'

function Invoke-HuhuE13Calibration {
  param([string]$Root,[string]$Client,[string]$Suite,[string]$Scenario,
        [string]$Mode='diagnostic',[int]$Runs=1,[string]$Tier='L1')
  $opts = @('--root',$Root,'--host',$Client,'--suite',$Suite,'--case',$Scenario,
    '--mode',$Mode,'--runs',"$Runs",'--power',$powerState,'--load',$loadState,'--hz',$deviceHz)
  if ($Suite -in @('cold','assets')) { $opts += @('--tier',$Tier) }
  if ($Client -eq 'desktop') {
    $line = (@($slot,'--','node',"$e13/run.mjs") + $opts) -join ' '
    powershell.exe -NoProfile -File "$lead/run-isolated-desktop.ps1" -FilePath $nodeExe -Arguments $line -WorkingDirectory $Root -TimeoutMs 0
  } elseif ($Client -eq 'web') {
    & $nodeExe $slot -- node "$e13/run.mjs" @opts
  } else { throw 'Unknown host' }
  if ($LASTEXITCODE -ne 0) { throw "E13 failed ($LASTEXITCODE)" }
}
```

先单独执行 `Invoke-HuhuE13Calibration $old desktop cold all diagnostic 1 L1`。在新结果中核对两轮状态、进程退出、所见后代与监听、目录回收、身份复查及 `eligible`。确认首个失败不再发生后，逐项诊断。

```powershell
Invoke-HuhuE13Calibration $old desktop cold restore diagnostic 1 L3
Invoke-HuhuE13Calibration $old web assets login
Invoke-HuhuE13Calibration $old desktop assets all
Invoke-HuhuE13Calibration $old web assets all
Invoke-HuhuE13Calibration $old desktop interactions round
Invoke-HuhuE13Calibration $old web interactions round
Invoke-HuhuE13Calibration $old web idle disconnect_reconnect
Invoke-HuhuE13Calibration $old desktop idle plan_due
Invoke-HuhuE13Calibration $old desktop idle all
Invoke-HuhuE13Calibration $old web idle all
```

正式复测用同一函数，场景后加 `formal 1`，冷恢复再指定 L1、L2、L3，空白单列一次。六态可各自选择 `idle_clean`、`dirty_draft`、`active_terminal`、`oauth_pending`、`plan_due`、`disconnect_reconnect`。正式空闲固定 60,000 ms。使用独立桌面的整树启动器，外层仅杀父进程的超时关闭，Lead 持续监看。出现清理异常先核归属再处理。

新结果写入 `e13/results/{diagnostic,formal}/<唯一运行标识>/result.json`。重取两侧，固定负载、缓存、运行态、构建与驱动，按场景交替采样。单次调用只统计本批，跨批按原值和删失类别重算 `ceil(p × n)` 的一基秩，列总轮、成功、失效、失败、超时和有效配对数。每侧五轮以内只用于探查，不平均各批分位。仍须实机验证所有动态路径，尤其是 Electron 正常退出与后代复检、L3 树与末尾保存、CDP 资源和时钟覆盖、交互计数、六态及两侧可比性。
