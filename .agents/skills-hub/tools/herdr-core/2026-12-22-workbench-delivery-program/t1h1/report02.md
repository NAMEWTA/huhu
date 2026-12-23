# t1h1 · task02 · A01/E2 补采探针回执

2026-12-23 · Windows / PowerShell · [本轮任务](task02.md) · [继承的测量要求](../t1h2/task01.md)

**交付状态为脚本已写、静态核对完成、实验未运行。** 本轮没有验证名额，没有新增性能数据，不能据此判定 M2 达标、提速或 A01 通过。执行身份为 `t1h1`，已核对 `HC_TERMINAL_ID`、Core 地址、[topic](../topic.md) 和 [manifest](../manifest.tsv)。未向 t1h2 写入任何文件。

## 文件与基线

唯一脚本目录在主检出的忽略路径下。两个检出共用同一份驱动。后续换被测提交只改 `--root`，不要复制脚本到第二个检出。

```text
D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/calibrated/e2/
```

| 文件 | 职责 |
| --- | --- |
| `run.mjs` | 唯一启动入口。核对 Git、资源和环境，逐阶段派生本机测量进程，监测超时，保存新目录及汇总 |
| `worker.mjs`、`observations.mjs` | 按目标检出导入产品，记录样本开始、结束、校验、RSS 和失败类别 |
| `search.mjs` | 真实受限 Dispatcher、对照主体、拒绝和单独的 A01 微基准 |
| `engine.mjs`、`external.mjs` | L3 播种、真实 Engine HTTP、索引就绪、文件事件和独立写入进程 |
| `packages.mjs` | 生成固定包，在新进程分开导入、回读和中断 |
| `browser.mjs`、`sftp-entry.mjs` | 无头工作台编辑、真实 FileTable 组件的独立渲染夹具 |

- 主检出 `main @ a00bde66f9691d69227522265ed4734abd863f3b`。`git diff --name-only f5f3dffdc HEAD -- . ':(exclude).agents'` 与包含工作区的同条件 diff 均为空。`git status --short --branch -- . ':(exclude).agents'` 仅有分支行。协调目录有其他会话的并行改动，均未操作。
- 集成树 `temp/skills-hub/worktree/wt-integration` 在静态核对末次读取时为 `e4ea3132aa73352fb69927a09810bbfa67a1b648`。此值仅定位接口检查。新侧应使用 Lead 最终指定、已整合的候选提交，采样前后由驱动重读 SHA。运行中勿切换分支或更新被测源及 Web 产物。
- 已核对 Change 的 `tasks/01-perf-baselines-e1-e3.md`、`tasks/12-restricted-search-bm25-and-read-models.md`、`spec.md` 第三节、`breakthrough.md` 的 E2、集成检出 `evidences/01-perf-baselines-e1-e3.md` 末段更正，以及原 `measure-e2.mjs` 和 `compare-a10-import.mjs`。原始脚本和结果保留原样。本次补采与旧 JSON 分开，双方都要用新驱动重新取样。

## 交 Lead 的执行命令

以下命令未执行。先按根 AGENTS 与 topic 核实独占验证名额、RAM、各实际写入卷和进程，使用本机已安装的 Node 24、各检出现有依赖和已安装 Chromium。`editor` 需要该 SHA 对应的 `apps/web/dist`。目录存在不能证明构建来源，Lead 需先核对构建回执和资产指纹。`sftp` 实跑会使用目标检出的 Vite 做一次仅内存输出的夹具打包，不启动开发服务器。两个浏览器阶段均强制 headless。

```powershell
$repo = 'D:\Document\code\huhu'
Set-Location -LiteralPath $repo
$tools = Join-Path $repo 'temp\skills-hub\dev\2026-12-22-workbench-delivery-program'
$env:PATH = "$(Join-Path $tools 'bin');$env:PATH"
$env:TEMP = $env:TMP = Join-Path $repo 'temp\win-tmp'
$slot = Join-Path $tools 'with-verify-slot.mjs'
$probe = Join-Path $repo 'temp\skills-hub\dev\2026-12-22-product-perfection-overhaul\baselines\calibrated\e2\run.mjs'
$new = Join-Path $repo 'temp\skills-hub\worktree\wt-integration'
$power = 'unknown'
$idle = 'unknown'
node $slot -- node $probe --root $repo --phase all --label old01 --power $power --idle $idle --timeout-sec 1800
```

第一侧结束后检查退出码与 JSON，确认进程回收并重新测量资源，再运行另一侧。

```powershell
node $slot -- node $probe --root $new --phase all --label new01 --power $power --idle $idle --timeout-sec 1800
```

也可在同一 PowerShell 环境逐段执行。每次只提交下面的一条命令，按需要将目标改为 `$new` 并更换标签。

```powershell
node $slot -- node $probe --root $repo --phase dispatcher --label old-dispatch --power $power --idle $idle
node $slot -- node $probe --root $repo --phase index --label old-index --power $power --idle $idle
node $slot -- node $probe --root $repo --phase reads --label old-reads --power $power --idle $idle
node $slot -- node $probe --root $repo --phase watch --label old-watch --power $power --idle $idle
node $slot -- node $probe --root $repo --phase package --label old-package --power $power --idle $idle
node $slot -- node $probe --root $repo --phase editor --label old-editor --power $power --idle $idle
node $slot -- node $probe --root $repo --phase sftp --label old-sftp --power $power --idle $idle
```

- `--power` 可填 `ac / battery / unknown`，`--idle` 可填 `idle / shared / unknown`，由 Lead 按现场据实填写。示例保留未知，不能作为已核实空闲或电源状态。可用 `--browser` 指定已安装、可无头运行的 Chromium 可执行文件。默认使用 Playwright 对应版本，不自动下载。Windows 包装器经 shell 启动，上述命令使用无空格路径。
- `--phase` 支持单项、以逗号连续拼写的多项或 `all`。多项按参数顺序串行。`--timeout-sec` 是每个阶段工作进程的硬期限，默认 1800 秒，范围 60 至 14400。`--label` 为 1 至 48 个英数字、连字符或下划线。包准备、导入、取消分别启动进程，外改写入者仅作为 watch 阶段的负载来源。
- 正式双侧对照建议至少 5 轮交错取样，保持 Node、浏览器、机器负载、供电、目标提交、构建方式、输入摘要和脚本摘要稳定。各轮分开报告成功、失败、超时、跳过、p50、p95、范围及波动。启动缓存未强制清空，首读与热查询不要混算。

## 采样边界与通过条件

### 1. Dispatcher 与原序列分开

`dispatcher` 直接导入目标树 `packages/kernel/test/search-restricted-fixture.ts`。复用 `fixture(dir,10000,498)`、`policy`、真实 VaultIndex、KnowledgeAccessGate、Dispatcher、GatewayAudit 与原 CLI 主体。对照 `search-restricted-perf.test.ts` 的计时及审计读回，保留越过 500 条的落盘轮换。不加载依赖 Vitest 的 `search-restricted-stages.ts`，不在计时路径打补丁。此项测进程内能力调用，不含 HTTP 和渲染。

- 单列夹具总时长和 `ingestMs`。每档更新策略代次，先检查 discovery、守卫 active 与 deniesBulk，再单列首次受限 rare。0/1/10/50/100% 分别对应 0/100/1000/5000/10000 篇。按 fixture 的预知文档顺序独立取可见集合，在纯库建 SearchIndex。没有从待测 guard 反推期望集。
- 每档分 rare、wide、miss、prefix、multi、boundary、wide1、wide200 共 8 种查询，常规 limit 5，另验 1 和 200。每种预热 1 次，热查 5 次。计划 5 次策略首查、40 次预热和 200 次热查。分别记录每种查询，`firstAfterPolicy` 只表示切换可见度后的首查，不等于清空 OS 缓存后的冷启动。
- 从调用到 Promise 返回计时。返回后检查非 indexing、命中数、路径归属、每条有限分数、字段、顺序和截断，使用严格深等，无误差容忍。校验 audit 末条入口、能力、状态、条数及完整 NDJSON 回读。控制组另测 100%→0% 撤权、互补范围 HTTP/MCP 测试主体的宽查与稀有词、关闭工具后 `CAPABILITY_NOT_EXPOSED`。拒绝是单独的控制项，不加入搜索成功延迟。任一越界、错序或审计异常使该阶段失败。
- `index` 独立生成原 A01 的 10,000 条混合 SearchDoc。五档各保留原顺序 10 次、原限额 20、同一 allow 集合和重复项。逐次与该档纯库比较，记录每次实际及参考摘要，原序列合计 50 次。它只量 `SearchIndex.query`，不进入 Dispatcher 统计。

### 2. 真实 L3、热读与外部变更

- `reads / watch / editor` 各自新建临时库，恰好 9,999 篇普通笔记和一篇 UTF-8 50,000 字节的 `000-E2-long.md`。长文在根，普通笔记分 50 组置于 Notes 下，避免目标被虚拟树的屏外行挡住。任务放 `.huhu/tasks/items/<title>--<id>.md`，使用 schema 3、human/open、completedAt、origin、时间及产品 `buildTaskBody`。原脚本的 `Tasks/` 和缺字段文件不能代表有效语义任务。真实单读入口为 `tasks.read({id})`。
- 单列播种、`boot`、等待后台索引和从 boot 起算的完成时间。等待已建、未在建、无不完整路径、笔记数 10,000。通过回环 HTTP 预检两张列表的总数和去重集合，逐项查任务 ID、文件路径、标题、正文、版本、类型、状态及解析问题，检查首尾笔记和任务的真实单读。预检失败跳过相关热操作。每次热读均重新验证，笔记和任务各 30 次，两个完整列表各 3 次。从发起本机请求至读取及解码响应计时，额外断言不计时。热读主体是 Engine 的测试桌面凭据，五档可见度只作用于受限搜索。
- `watch` 预起不同 PID 的写入者，准备好后由 Engine 所在进程启用 20 ms 定时器，再派发创建 2,000 个文件。按 `vault.fileChanged` 路径去重，至最后一个期望事件计时，另存首个事件、写入者耗时、重复数及相邻 tick 间隔超出 20 ms 的原始序列。最多等 180 秒，额外取尾拍。之后核验总数 12,000、每个文件的实际内容、索引条目大小和 20 组各 100 条互斥正文检索的全路径与标题。未人工触发索引刷新。事件到齐但读回不全仍失败。这里的计时终点是最后一个通知，索引核对位于计时后。事件循环停顿是观察到的超额间隔，不能逐个归因到某个回调。

### 3. 固定包

`prepare` 用目标树已有 fflate、固定顺序和时间生成兼容清单、一个 vault.json 与 8 × 8 MiB 确定性二进制文件，单列包 SHA-256、长度和 9 个文件的摘要。只在两侧包摘要相同的条件下比较。该样本与原随机包大小相同，字节另行固定。准备不是导出性能测试。

`import` 在新的 Node 进程传 signal 并等待实际返回，记录同步或异步模式。完成后立即取 RSS 与进程峰值，再检查 vaultId、文件数、9 个文件的大小和 SHA-256、原包不变和无暂存目录。`cancel` 仅在异步导入成功核实后另起进程，观察到首个 blob 非空才 abort，记录触发前进度和从触发到拒绝及清理返回的时间。必须收到该 signal 的取消原因，目标和 staging 均无残留。旧同步实现没有在途中断窗口，按 skipped 记录，绝不把顺利完成误判为取消成功。

### 4. 浏览器入口

- `editor` 走真实 Engine 公开 Host，仅绑定 127.0.0.1、临时 Web Key、临时用户目录和测试凭据保护。无头 Chromium 使用真实 Web dist，从功能栏进入知识库、全部、精确 `data-item-path`，等可编辑 ProseMirror 首尾正文标记。没有使用猜测的 hash 路由。逐键输入 20 个字母，检查可信键盘和输入事件及每次完整后缀，最后请求保存，从独立桌面 API 回读同路径、版本和全文，统一换行及文末空白后比较。整篇未确认时，最终 JSON 中已观测按键也改记失败。
- 按键主序列是浏览器捕获 keydown 至编辑器 DOM 变化的时间，另存到 input 和到下一帧回调后计时器的间隔。Playwright 往返时间单列。帧后值是呈现代理，不能解读为真实显示器呈现时间或 INP。
- `sftp` 使用目标树的 Vite 配置和实际 `plugins/ssh/src/ui/FileTable.tsx`、FileEntry、EngineProvider、设备偏好和真实样式。内存虚拟入口只装配组件和 5,000 条倒序远端文件元数据。Playwright 本地拦截设置与 WS，固定 UTC，不接 SSH 账号或外部主机。5 个新上下文分别测首次挂载。从交付已准备的数据开始，到首行 DOM 出现后双帧回调为止，另存 DOM 提交间隔。核对真实首行可见、首屏顺序及滚到目录末项。区分输入 5,000 和当前 DOM 行数。该项衡量隔离组件的首屏代理，排除目录网络传输、打包和浏览器启动。
- 已按 Modern Web Guidance 的交互时序与性能建议，区分 DOM 更新、帧代理和操作回读。无头视口为 1280 × 800，浏览器版本写入结果。

## 产物、失败与限制

运行后首行打印本轮 `report.json` 绝对路径。产物位于驱动目录下全新 `<label>-<UTC>-<随机后缀>/`。`events.ndjson` 逐条追加开始、原始样本和阶段记录，`report.json` 通过临时文件重命名按阶段更新。崩溃时先看日志最后的 begin 和最后一份 JSON。原始日志保留当时的观测，长文提交的最终资格以汇总中的 `fullReadback`、修正后样本及 totals 为准。失败、超时、未到达和不支持均不进成功分位。按升序 `ceil(p × n) − 1`，空集为 null。`complete` 退出 0，`partial` 或 `failed` 退出 1。旧侧 all 若唯一跳过为同步 API 不支持取消，应单列该限制，不拼成双侧成功。

记录平台、CPU、Node、SQLite、Git、锁文件和驱动摘要，子进程起止资源、最低空闲内存和磁盘，2 秒轮询。启动检查 20 GiB 物理内存与 40 GiB 磁盘，脚本另留 1 GiB 写入余量，运行中触及 6 GiB 内存或磁盘红线会停止本次进程树。Windows NTFS inode 记 null。脚本的检查不替代 Lead 全机资源、验证锁、OOM 与退出后残留进程核查。使用独立 scratch、清理前核对物理路径，保留证据目录。运行期间请勿把测试库或密钥转存到日志。驱动忽略产品标准输出及错误正文，只保存受限错误标签，不记录 token。

**RSS 口径有限。** 每个 Node 工作进程单独记录 `process.memoryUsage.rss()` 和 `process.resourceUsage().maxRSS × 1024` 字节，峰值从该进程启动累计。导入在单独进程测量，校验回读的分配不计入导入结束快照。此处未采 Chromium 子进程合计、共享页去重或系统级进程树峰值，不能凭这些数宣称进程树内存达标。其他未覆盖范围包括完整撤权/改名/遗忘墓碑/在途导出矩阵、真实 SFTP 网络、桌面 Electron、跨平台对照和物理屏幕呈现。

## 本次实际核对

- 仅静态阅读、Git 和路径检查、编写探针以及 `node --check`。两处检出各查 15 个依赖与源码入口，均存在，包括 TSX、Playwright、Vite、fflate、Web 入口、引擎、检索夹具和 FileTable。此检查不能保证构建对应 SHA、运行时模块解析或 Windows 文件监听无丢失。
- 最终版逐文件执行以下语法检查，9 个通过，0 个失败，0 个跳过。无实验、测试、浏览器、安装、构建、开发服务器、其他验证进程或性能结论。没有修改产品、已有探针、样本、测试、依赖或跟踪文件，没有创建 worktree、派发、提交或推送。

```powershell
Get-ChildItem -LiteralPath (Split-Path -Parent $probe) -Filter '*.mjs' -File |
  Sort-Object Name | ForEach-Object { node --check $_.FullName }
```

**尚待独占实跑确认。** 真实应用 boot、所有 7 个阶段、授权和审计结果、可见性等价、任务数量、外改追平、导入与中断、Vite 内存打包、浏览器编辑保存与首屏表现均未运行。若发现驱动偏差，先保留首轮失败目录，修正后两侧使用同一版本重采。
