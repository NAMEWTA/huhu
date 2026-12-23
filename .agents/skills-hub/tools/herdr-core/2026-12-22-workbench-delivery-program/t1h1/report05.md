# t1h1 · task05 · A01 E2 长文第三轮观测

**驱动已交回，仅完成静态核对。第三轮尚未采样。** 旧标题窗和独立热操作分别结算。即使 89 秒以后完成全部按键和两次回读，旧窗仍超时，整轮仍失败。当前没有新的耗时、输入 p95 或 M2 达标结论。A01 仍待 Lead 验收。

- 已核对 `HC_TERMINAL_ID=t1h1`、本机 Core、[topic](../topic.md)、[manifest](../manifest.tsv) 的 `t1h1 / task05.md / active`、[派单](task05.md) 和[顾问报告](../t1hf/report01.md)。依据根 AGENTS、A 的 `tasks/01-perf-baselines-e1-e3.md`、dev-build、dev-debug、dev-benchmark，客户端已按 zh-modern-web-guidance 执行 search 和 retrieve。Modern Web Guidance 用于核对交互计时、页面可见性和观测能力降级。
- Windows 主检出 `D:/Document/code/huhu`。首次 `git status --short --branch` 时为 `main`，HEAD 为 `a00bde66f9691d69227522265ed4734abd863f3b`，已有协调区改动。工作期间 HEAD 由其他会话推进到 `5f5fa7f6cecb15609a3e9a7599255bdebe990d69`。`git diff --name-only a00bde66f9691d69227522265ed4734abd863f3b HEAD -- . ':(exclude).agents/**'` 为 0 行，排除 `.agents` 后的工作区无改动。未切换提交。Lead 须记录实跑 SHA，另核构建来源。
- 旧证据位于下述目录的 `old03-20261223T033816768Z-08f0876f` 和 `old04-editor-20261223T040900676Z-3d48b332`。两轮 40 键均跳过。old04 的工作台成功，`locate` 约 89,006 ms 超时，旧日志只能看出一笔 `notes.read` 在约 +84.34 s 出现，无法证明其目标或结果。新脚本不重判历史样本。

## 修改与静态证据

脚本根为 `D:/Document/code/huhu/temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/calibrated/e2`。与 `../e2-old06-driver` 分别做源码对照和 `Get-FileHash -Algorithm SHA256`，三份落盘内容已逐份回读。

| 文件及范围 | 必要改动 | 交回 SHA-256 |
| --- | --- | --- |
| `editor.mjs:17–154,158–359,363–665` | 双进程心跳、同请求时序、页面状态、旧窗和分段截止、首错及精确回读 | `4A76AB40548B99F2AC247FFD44B89BEA11D804806374933EC987EE437E0BD4A9` |
| `engine.mjs:282` | 仅 editor 分支多传 `boot` 返回的同一 `engine.dispatcher`，供定位调用何时进入和返回 | `91D58579294F1C096CAEC71520B943D14CAE6A1FDDCC08E8BDC067FE81D87A6B` |
| `run.mjs:139–167` | 仅 editor 汇总先保存独立热操作，再计入旧窗。等 worker 结束再补旧窗样本，防止并发样本清掉在途操作 | `51FDFFB00DB68E578933CF97C47D87AC73344C396A5A36AB43FB6DB3D70228D2` |

原 `editor.mjs` 与归档同为 `951E5BAA23EDCBE5060EC6C4DD14AB90EBA4B0763546793419368A4FCDC2383B`。其余 8 份 `browser / external / observations / packages / restricted / search / sftp-entry / worker.mjs` 与归档逐一同哈希。工作台、数据、网络隔离、预检、插件、浏览器和其它阶段的执行路径沿用原件。静态搜索有一处 `page.goto`、一处 `ControlOrMeta+s`，无直接调用 `api('notes.save')`、重试按钮、重载、代答、预热、固定等待挑时机或 `networkidle`。

交叉核对了 `NotesModule.tsx:249–265,361,400,633–648` 两表与选择恢复、`useDocumentSession.ts` 的 Web 草稿、`DocumentSession.ts:437–510,649–746` 的读、写及未知结果、`NoteDocument.tsx:324–359,405–475,486–538` 的骨架、标题、编辑区和保存状态。Web 调用链见 `packages/workbench/src/engine-client/client.ts:112–138,187–194`、`packages/kernel/src/server/capability-http.ts:47–88`、`dispatcher.ts:139–164` 和 `apps/engine/src/boot.ts:733–761,936–946`。

## 如何判读新原件

1. **入口与打开。** 仍以 10,000 篇笔记、2,000 项任务、50,000 B 目标文档启动，沿用原预检、手动保存、真实 Web 主体、首个直达、zh-CN、1440×900、DPR 1、无头 Chromium、环回限制和真实 WS。先挂监听再导航。工作台上限仍为 186 s。以 `editor.first / workbench` 为零点，用控制进程单调钟和主动截止，打开总限 256 s。依次最多 90 s 等首笔同路径读请求，90 s 等该笔 HTTP 完成、成功信封、路径、原文及版本全匹配，60 s 等同目标可见标题、唯一可编辑区和手动保存入口，15 s 核首标题、末段、整棵首尾、可见性和路由。提前命中保留原时刻，后续补刷不得代替首笔。DOM 旁听随页面关闭，未增加业务等待。
2. **原窗。** `editor.window89` 早到即锁定命中时刻，否则按 +89,000 ms 截断，即便定时器迟到也排除迟到事件。记录 `titleVisible / firstMissing / missing / outstanding`，在途含请求序号、目标标志、所等阶段与年龄。提前因明确错误结束记 failed，未到工作台记 skipped。`editor.legacy89` 单列进入汇总。`editor.open` 是分段打开结果。原窗超时可以继续这一次打开的剩余诊断，其它首错或预算耗尽即结束该路径。
3. **定位。** `editor.clock` 给控制器时基，`editor.request / headers / finished / failed / decoded` 和 `editor.network` 按 `seq` 回看。首份有效 `notes.list(all)`、`vault.indexSnapshot` 仅保存数量和含目标布尔值，补刷另编号。另记 WS hello、白名单能力、HTTP 状态、浏览器发送前及等头时间。仅在可取得时记浏览器资源计时，缺值不能作 0。用 `editor.dispatch` 同序号核对进入、返回和固定业务分类。保留原参数、调用身份、返回的 Promise 和异常，结束恢复原方法。关联用的请求 ID 只在私有 IPC 和内存映射中，未转发给监督日志。未采集其它能力的响应正文，尤其不解码 `vault.location`。日志不写路径、正文、原始 URL、凭据、帧内容、错误原文或堆栈。
4. **同窗证据。** `editor.pulse` 的 engine 与 client 各以 20 ms 取真实相邻间隔，每行依次为相对时刻、间隔、超出 20 ms 的部分，`tail` 包含结束后的真实一拍。各层以 `originEpochMs + 相对时间` 对齐，持续时间用各自单调钟，区分事件 `sourceUtc` 和监督端 `utc`。`editor.dom` 保留页面长任务、可见性、骨架、模式和错误标志，能力不可用或收尾取样失败须保留缺口。若两表未齐且大调用横跨 Engine 心跳缺口，优先核查同步核权与补刷。若 Engine 有拍而浏览器发送前长等、调用迟入，核查路由和连接排队。表齐含目标却无读，查选择恢复。读成功无标题，查草稿和会话接纳。标题有而无可编区，查懒加载、模式和布局。重叠关系只作定位线索。
5. **按键和保存。** 焦点限 15 s，用 Range 核实末段选区。逐键 a 至 t，逐笔核可信 keydown、可信 insertText 和字符、前后完整末段、可见性、帧后确认、无提前保存。主值 `domMs` 从 keydown 监听到已见可信输入和预期尾串，另列首变动、input、帧后代理及控制器往返，不作 INP。首错看 `editor.firstBadKey`、`editor.dom.badKey` 及 sample 的 step、reason，区分等帧 5 s、操作 6.5 s、独立校验 5 s。保存总限 136 s，dirty 10 s，一次快捷键，等回执 59 s 与 UI saved 15 s 共用 60 s，活页回读 IPC 65 s。核唯一同路径写、expectedVersion、LF 前插入 20 字符的精确全文、同请求新版本、UI saved，并在关闭浏览器前后各以 API 和磁盘逐字节核实。预期 50,020 B，版本从 `6756cdef56ba3e1c` 变为 `d2a886f7b162b7a8`。看 `editor.write / editor.liveReadback / terminalReadback`。冲突、重复或写入未知即停，`editor.unconfirmedTerminal` 仅按原目标只读核对，不重发、不覆写、不将迟到结果改判成功。
6. **分母。** `stages[].editorDiagnostic.rawKeys` 保留原始成功、失败、超时、跳过。20 键成功且 persist、terminal 都完整回读，旧窗以外无失败、超时或中止才有 `hotVerified=true` 和 `hotTiming`。旧窗也成功才认阶段 `fullReadback` 与 `typingVerified`。若仅旧窗失败，合并口径的键样本标为 `legacy-window-not-met`，仍可在独立结果和 events 原值中查热操作。按成功原值升序取 `ceil(n×p)−1`，20 键 p95 取第 19 个，空集或无资格不报数值。启动、打开、焦点、按键、保存和终态分别看 `series` 与 `editor.step.end`，不能将重分级后的失败数当作实际错键数。

## Lead 单轮命令与限制

以下 PowerShell **未执行**。已静态核对 `lead-context.ps1` 的 `Invoke-HuhuOldHot`、`Invoke-HuhuScenario`、`old04-editor.json`、`with-verify-slot.mjs`、`lead-run.py`。确认前项独立桌面测试已退出并完成清理，现场供电和负载确为 ac / shared，依赖、缓存策略、浏览器及 Web 构建同 old04，再执行一轮。新标签 `old07-editor`，不覆盖旧任务或日志。

```powershell
Set-Location -LiteralPath 'D:/Document/code/huhu'
. './temp/skills-hub/dev/2026-12-22-workbench-delivery-program/lead-context.ps1'
git status --short --branch
git rev-parse HEAD
git diff --quiet a00bde66f9691d69227522265ed4734abd863f3b HEAD -- . ':(exclude).agents/**'
if ($LASTEXITCODE -ne 0) { throw 'Baseline product mismatch' }
if ((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1MB -lt 20) { throw 'RAM below 20 GiB' }
$volumes = @(Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:' OR DeviceID='D:'")
if ($volumes.Count -ne 2) { throw 'Volume monitoring incomplete' }
foreach ($volume in $volumes) {
  if ($volume.FreeSpace -lt 41GB -or $volume.FreeSpace / $volume.Size -lt 0.15) { throw 'Volume floor' }
}
Invoke-HuhuOldHot 'old07-editor' 'editor'
```

`FreePhysicalMemory` 以 KiB 返回，除以 1024² 后按 GiB 与 20 比较。若有其它实际卷也须核对。NTFS 无 inode 指标。函数以主检出为 cwd，生成新任务，经共享 slot → lead-run.py → Windows 独立桌面调用 `run.mjs --root D:/Document/code/huhu --phase editor --label old07-editor --power ac --idle shared --timeout-sec 1800`，保持旧包装器 5,000 s 和 worker 1,800 s 上限。运行中可用 RAM < 6 GiB、任一卷余量 < 40 GiB、使用率 > 85%、OOM、监控丢失即停。清理未确认不得续跑。

- 核对 `e2/old07-editor-*/events.ndjson`、`report.json` 及 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/old07-editor/` 的 out、err、monitor 日志。若旧窗失败，包装器可能以非零退出，即使 worker 正常退出也要读取报告。保留首个缺失和同窗证据，不自动重跑。
- old04 对照为 Chromium `158.0.8127.18`、Web 入口 `77ac5510203aa4823e294e4a1bb9d443eeba50b63251fc92f13825b7371e516c`、235 个资源 `7735a339d0cb39560655c5fdcc7c391fa22156572d88c42d35e56a4eb51b7d7b`。当前仅静态核对入口文件同哈希。需用同一构建回执和 `webBuild` 确认整套资源，核对 `setup.seed` 的逻辑输入 `bceef959…`、磁盘清单 `72e68a58…`、12,000 文件共 1,011,733 B。协调文档提交使 HEAD 不同，不能把本轮写成在旧提交上执行。
- **需要独立正式模式。** 当前 editor 固定带诊断。请求解码、Dispatcher 观测、双层心跳、DOM 旁听与 IPC 均有成本。正式比较前另行剥离诊断并冻结同版驱动，保留同样的业务校验和旧窗判据，两侧同条件交错采样，Web 编辑与五档受限工具分组。单轮诊断不能签收性能。
- 本单没有运行语法检查、单测、E2E、性能、构建、服务或截图，未占验证名额。运行结果、实际浏览器事件时序、清理和资源监控均待 Lead 实跑。未修改产品、测试、归档、旧原件、其它检出、Git 或协调清单，未提交或派发。除三份脚本外唯一写入为此回执。
