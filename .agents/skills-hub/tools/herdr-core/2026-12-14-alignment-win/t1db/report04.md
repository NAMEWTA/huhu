# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1db（Windows 本机默认 Core，HC_TERMINAL_ID、topic.md、manifest.tsv 的 active 行均与派发单一致）
- task — task04.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1db\task04.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1db\report04.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-08-whole-system-performance\evidences\01-baseline-and-invariants.md。P09 对应同一变更 tasks\09-integrated-acceptance.md，未见同名 evidence，留给 Lead 维护
- 执行结果 — done（Windows 专用入口与测试已提交，尚未执行。P01、P09 资源实测及验收待 Lead）

## 成果与运行指针

工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，分支 alignment/wiki。派发基准及父提交 3e947b7935506d13d42d9b51570b613307e6ff34，本地提交 5f2d96b32ef120fe127e9fe899bc3eb2d693c194。交回时工作区无待提交项。仅新增以下四个文件，未改 Linux 入口、报告语义、产品、业务用例或业务报告。未再派发、合并、推送或清理。观察由终端和本回执交回，无附件。

| 文件 | 用途 |
| --- | --- |
| tests/perf/process-tree-windows.ts | Node 24 命令包装器，预热独立 Windows PowerShell 读数进程，直接启动一个命令，记录主机内存、时间、迟采、跳过的时点、退出与收尾 |
| tests/perf/process-tree-windows.ps1 | 在采样进程内筛选根和后代。首次绑定须符合运行中根 PID 和包装器父 PID。后续核对 PID 与创建时间，拒绝比父进程早生的后代，保留已确认身份，防止同号重绑 |
| tests/perf/process-tree-windows-sample.ts | 分全树、驱动、产品及未知组，记录各身份原始值、缺值、倒退、消失、同轮峰值和累计量 |
| tests/perf/process-tree-windows.test.ts | 合成计量测试、实际 PowerShell 选择函数的构造快照测试、Windows 原生命令与子进程测试，涵盖退出 7、找不到命令、拒绝覆盖、参数透传及输出脱敏 |

按主树性能 validation.md、P01/P09、process-tree*.ts 和 perf-mixed.spec.ts 的时间及样本约定实现。参考仓内 plugins/ssh/src/engine/monitor-sample.ts、windows-zip.ts 的 PowerShell/CIM 调用及 tests/e2e/perf-note-journey.ts 的工作集口径。仅 Node 和 Windows 系统工具，无前端改动和新增依赖。

### 读数与边界

每轮使用全新 --out 目录。run.json 记录采样参数和主机起点。samples.ndjson 逐轮包含相对单调时间、epochMs、计划和结束时间、进程身份、实际读数、缺项与分组量。summary.json 记录 status、rootPid、root、survivors、incomplete、采样开销、主机最低可用和最高不可用内存、各身份与分组结果。可用 epochMs 对齐业务目录 clock.json、setup.ndjson 的墙钟锚点，两个进程的相对时钟不可直接相减。

- 按 [Win32_Process 字段定义](https://learn.microsoft.com/en-us/windows/win32/cimwin32prov/win32-process) 读取创建时间、用户态与内核态计数、Working Set、线程、句柄及读写和其他 I/O 传输量。身份为 PID/创建 FILETIME 字符串。CPU 以 100 ns 单位累计并折算秒。逻辑 I/O 包含非磁盘传输，不能推断物理读写。
- 按 PID 和创建时间匹配 [.NET PrivateMemorySize64](https://learn.microsoft.com/en-us/dotnet/api/system.diagnostics.process.privatememorysize64) 的字节值。工作集相加可能重复计算共享页。私有字节与工作集分别报告，两者都不能替代 PSS。两个来源在一轮内先后读取，非原子快照。
- 同一轮内成员齐备且该指标可读才入峰，峰值带 sweep 序号。累计计数按身份保留观测到的最大值，退出后仍计入，倒退和缺读单列。若某成员始终缺少一个计数，该组对应总数为 null。主机内存来自 Node 的系统读数，含其他负载，不能归因给产品。
- 系统快照只在读数进程内临时筛选。输出限定在已选身份、数字计量、固定分类和采样元数据。未采集命令行、路径、用户或环境变量值。业务命令沿用终端标准流，采样器不复制业务输出。进程角色按可执行文件族及父链推断，驱动包含启动器，需结合业务 setup 中的 PID 核对。
- 默认每 1000 ms 取样，可设 100 至 60000 ms。根退出后通常连续两次空扫结束，仍有已见后代时观察约 5 秒，单次系统查询可能越过观察窗。失去身份时保留未知。无进程终止操作。正常启动后透传业务退出码，参数或预备失败 125，启动失败 126，命令不存在 127。业务退出 0 仍需独立检查采样证据。

## 阻碍与接续

代码交回无阻碍。短命进程、扫描间退出前的增量、首次扫描前已退出的根或中间父进程、树外委托服务、收尾窗后存活进程都可能漏计。不能由空扫证明不存在未发现的进程。此入口不测 PSS、物理磁盘读写、进程网络归属、唤醒、Linux FD、SQLite 页、外部调用或模型 token。采样器自身 Node 开销单列，未计 PowerShell 与 WMI 服务开销。未完成 A/A、A/B、业务正确性或资源达标判定。

### 未运行项

Lead 独占验证额度。本轮未执行采样器、PowerShell 探针、单测、E2E、类型检查、lint、安装、构建或打包。无运行原件和性能结论。Windows 本机 CIM 可读性、私有字节身份匹配、真实 pnpm.exe 子树、采样开销与退出码均待实测。

### 待 Lead 验证命令

在整合检出根目录，用 Node 24 和 Windows PowerShell。由 Lead 按主树资源门槛复查准入，每次只运行一项。先单独运行定向测试。派发检出的 perf 配置尚未纳入单测，主树已纳入。下列 Vitest 命令针对整合树，若只在派发检出核对该文件，可改用 node --test --test-concurrency=1 tests/perf/process-tree-windows.test.ts，两者择一。

~~~powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
$pnpm = (Get-Command pnpm.exe -CommandType Application -ErrorAction Stop).Source
& $pnpm exec vitest run tests/perf/process-tree-windows.test.ts
~~~

单测结束后另行复查准入。以下是同一 PowerShell 会话下的单项混合校准示例，需已有同候选开发构建和主树混合驱动，ELECTRON_RENDERER_URL 须未设置。资源目录与业务目录为同轮并列的新路径，避免两个入口争用目录。建议在独立验证会话使用。

~~~powershell
$base = 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-08-whole-system-performance\tasks\01-baseline-and-invariants'
$run = Join-Path $base ('win-' + [guid]::NewGuid().ToString('N'))
$tree = Join-Path $run 'resources'
$env:HUHU_MIXED = 'calibrate'
$env:HUHU_MIXED_OUT = Join-Path $run 'business'
Write-Output $run
node tests/perf/process-tree-windows.ts --out $tree --interval-ms 1000 --root driver -- $pnpm e2e tests/e2e/perf-mixed.spec.ts -g 'mixed calibration' --workers=1 --retries=0
$businessExit = $LASTEXITCODE
Write-Output $businessExit
Get-Content -LiteralPath (Join-Path $tree 'summary.json') -Raw -Encoding utf8
~~~

其他单项验证可替换双横线后的原生程序及参数，另取新目录，按对应任务设置业务开关。直接启动产品时可选 --root product。先核对业务退出和原始结果，再查 summary.json 的 incomplete、failedSweeps、unresolved、sampler、survivors 及逐轮缺项。缺报告、缺身份或残留未知时保留现场待查。校准不能代替正式档或资源验收。

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md)。
