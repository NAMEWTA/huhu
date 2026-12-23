# t1h1 · task06 · A01 E2 导入进程树 RSS 旁路

**已交付可选采样器，尚未启用。** 设定起点间隔 12 ms，实际周期、扫描开销和漏峰情况待 Lead 实测。旧侧固定包导入只有一拍完整观察，暂不能作峰值比较。

新增 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-workbench-delivery-program/e2-rss-fast.py` 和本回执。未动 `e2-rss.py`、`lead-run.py`、产品、探针、归档、协调清单或 Git。按[任务单](task06.md)只读源码与指定记录并静态核对。未运行 Python、语法检查、离线复算、测试、性能、构建或其它验证，未联网、派发、启动进程采样或占验证名额。

## 旧窗和成本来源

首次 `git status --short --branch` 为 `main...origin/main [ahead 1]`，HEAD `5f5fa7f6cecb15609a3e9a7599255bdebe990d69`，已有协调区改动。已核对 `HC_TERMINAL_ID=t1h1`、[topic](../topic.md)、[manifest](../manifest.tsv) 的 `t1h1 / task06.md / active`、根 AGENTS、dev-benchmark 和测量检查清单。

- 对照[独立审查](../t1hd/report03.md)、[原筛窗约定](../t1h3/report02.md)、`rss-old04-window.txt`、`old04-ops/process-tree.ndjson:2123–2127` 与 `calibrated/e2/old04-ops-20261223T041900975Z-6fdb8f7e/events.ndjson`。旧侧同步导入 1 成功、0 失败、0 超时，取消跳过 1 次。操作 169.4778 ms，返回后的 9/9 回读校验 143.395 ms 另计。调用窗 `1797999708104.1262…1797999708273.604` 向内取整为 `[1797999708105,1797999708272]`。
- 仅第 2125 行 `1797999708165…1797999708269` 完整落窗，前后两拍跨界。worker 38808 创建于 `1797999707333`，连同 36944、29312 共 3 个进程，排除上级 43292。旧摘要所列工作集 298,905,600 B、私有字节 312,041,472 B 与此行相符，单拍宽 104 ms，含两端最大间隔 107 ms。只有离散观察值，无法排除漏峰。
- 原 `e2-rss.py:5–24` 每拍调用 `children(recursive=True)`，再为每个新建的 Process 对象取 PPID。本机 Lead 环境 psutil 7.2.2 的 `__init__.py:children/ppid`、`_pswindows.py:638,783–791` 显示，Windows 未命中对象缓存时每次取 PPID 都会调用 `ppid_map()`。`oneshot()` 不会在这些新对象间共享父关系。第 2125 行有四个后代，按此实现推断旧路径需一次枚举加四次取表。各自耗时没有独立实测。仓库测量入口和本地参考未发现覆盖该窗口、树身份及日志格式的现成替代。

## 交付接口与证据

- `e2-rss-fast.py:21–70` 每拍重新从 Lead 传入的私有启动器枚举后代，缓存只沿用上次完整扫描的父关系，以 PID 和未取整的创建时间为键，同时绑定父进程的 PID 与创建时间。成员稳定时仅需一次后代枚举，首次和新成员仍取 PPID。检查父子先后、连通、重复、环、计数器和读前存活，读后重取全树和启动器创建时间。发现消失、换代或断链，整拍舍弃。没有长期缓存进程对象、原生句柄、额外线程或新依赖。
- `record(proc, logs)` 保持两参数。只对后代读取 `memory_info().rss/private`，启动器自身仅作身份锚点。无进程名、命令、标题、内容、文件或全机内存明细采集，无提权和控制进程操作。沿用 psutil 的后代枚举接口，其 Windows 内部使用 PID 关系表。
- `e2-rss-fast.py:73–104` 在 Lead 将来指定的全新日志目录独占创建两份文件。主文件 `process-tree.ndjson` 每行仍为 `[tsMs,teMs,[[pid,ppid,createdMs,rssBytes,privateBytes],…]]`，失败不写半棵树。同行号 `process-tree-timing.ndjson` 为 `[tsMs,teMs,实际起点间隔ns,扫描耗时ns,状态]`，首拍间隔为 null。墙钟用于筛窗，单调钟用于间隔与扫描宽度。扫描含枚举、计数器和身份复核，序列化与调度开销反映在下一拍间隔。超期不追拍。文件随上下文关闭。
- 空行集须结合状态看，`empty / exited / orphan / parent-reused` 等均不补零。拒绝访问及意外异常在可写时记录状态并向上传播，文件错误也向上传播。现有 Lead 入口在子进程结束后才取 `monitor.result()`，不能保证采样器异常当场触发停机。监控丢失、异常退出或清理未确认，停止后续任务并保留原件。

## 离线复算与失败判据

`e2-rss-fast.py:107–203` 保持原四参数复算方式，新增检查同目录计时文件。原历史记录继续用旧入口。新入口只纳入起止均在内窗的完整扫描，核 worker PID、创建时刻不晚于窗口起点、上级关系和成员代次。只累加 worker 及其后代，每 PID 每拍一次。两种峰值分别按各自拍内合计取最大，数组依次给出起止、进程数、工作集和私有字节。工作集可能重复计共享页，私有字节单列。不要相加各进程跨时刻峰值，也不要以 Node 的单进程高水位替代。

以下为本次建议的**采样质量门槛**，可用于决定是否补采。未将其作为产品性能指标。

| 条件 | 不满足时 |
| --- | --- |
| 两份日志逐行配对，时窗有前后覆盖，无致命错误，单调时间与墙钟差异在 2 ms 内 | 缺文件、错行、异常或时钟矛盾直接失败，未覆盖记 `unbracketed` |
| 完整落窗帧全有效，worker、上级和贡献成员身份稳定 | 缺失、重复、换代、树变化均不合格。跨界帧单列 `crossing`，不纳入峰值 |
| 有效拍数至少 `max(5,ceil((end−begin)/20))`，按原内窗需 9 拍 | `sparse` |
| 有效起点间隔中位数 ≤ 15 ms，包含窗首尾的最大起点间隔 ≤ 30 ms，最长有效扫描 ≤ 20 ms | `resolution` |

仅退出 0 且 `eligible=true` 才满足旁路门槛。退出 2 时看 `problems`，有值仅作诊断，无合格拍时峰值为 null。其它非零或没有完整输出视作复算失败。两拍间出生又退出的进程、枚举期间消失的成员及更短的内存尖峰仍可能漏掉。成员合法变化也会被保守拒收。稳定期每拍仍有一次系统关系枚举，尚无实测证明可稳定达到 12 ms。

## Lead 单次固定包命令

**启用选择在 Lead。** 当前 `lead-run.py:32` 固定加载 `e2-rss.py`，`rss=true` 只开启旧入口。Lead 如决定启用新文件，需先让该加载点选择 `runpy.run_path(str(coord/'e2-rss-fast.py'))['record']`。本单未切换，以下命令在旧绑定下主动退出，防止误收旧样本。保留原共享 slot、独立桌面、资源监控、`pool.submit(sample,proc,logs)` 和异常回收。

确认实际为 ac / shared，主检出产品和固定包驱动与旧侧一致，独占名额，前项已清理。启动前可用物理内存 ≥ 20 GiB，C、D 及实际卷含预留 ≥ 41 GiB、使用率 ≤ 85%，NTFS 无 inode 指标。运行中可用内存 < 6 GiB、卷余量 < 40 GiB、占用超限、OOM 或监控丢失即停。不重复使用标签。

```powershell
Set-Location -LiteralPath 'D:/Document/code/huhu'
. './temp/skills-hub/dev/2026-12-22-workbench-delivery-program/lead-context.ps1'
$label = 'old08-package'
$runner = Get-Content -LiteralPath "$t/lead-run.py" -Raw -Encoding UTF8
if (-not $runner.Contains("coord/'e2-rss-fast.py'") -or $runner.Contains("coord/'e2-rss.py'")) {
  throw 'Fast sampler has not been selected by Lead'
}
Invoke-HuhuOldHot $label 'package'
```

该函数用主检出、`--phase package --power ac --idle shared --timeout-sec 1800`，仅串行 prepare、import、cancel 各一次。旧同步接口会因 `synchronous-api-no-cancel` 单项跳过出现 partial 和退出 1。先检查独立桌面日志、采样器结果、资源和清理，只有这一个预期跳过才允许继续。不得把采样器异常当成正常跳过或自动重跑。

确认后在同一 PowerShell 会话单独复算，核对固定 ZIP 摘要 `526b0c2406f002e7d64d226a5aa58f6aac7b5f6bd807a9dbef4b2a18fe3c07ab`、载荷 67,108,864 B、归档 67,124,150 B、9/9 回读且无残留，单列准备、导入和取消。

```powershell
$runs = @(Get-ChildItem -LiteralPath $e2 -Directory -Filter "$label-*")
if ($runs.Count -ne 1) { throw 'Expected exactly one run' }
$r = Get-Content -LiteralPath (Join-Path $runs[0].FullName 'report.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$imports = @($r.stages | Where-Object { $_.name -eq 'import' })
if ($imports.Count -ne 1 -or $r.state -notin @('complete','partial')) { throw 'Review run' }
$stage = $imports[0]
$win = $stage.interval
if (-not $win.returned -or $stage.workerPid -ne $win.pid -or $stage.series.'package.import'.success -ne 1) {
  throw 'Unconfirmed import'
}
$begin = [long][Math]::Ceiling($win.callStartEpochMs)
$end = [long][Math]::Floor($win.callEndEpochMs) - 1
& $py "$t/e2-rss-fast.py" "$q/$label/process-tree.ndjson" $win.pid $begin $end
if ($LASTEXITCODE -ne 0) { throw 'RSS coverage rejected' }
```

以上命令均未执行。单轮只确认覆盖情况和观察值。正式比较需要双方同包、同驱动、同采样器和同一门槛交错取样，保留失败、超时和跳过。
