# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dc
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dc\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dc\report01.md
- 业务验收报告 — D:\Document\code\huhu\.agents\skills-hub\dev\changes\2026-12-08-whole-system-performance\evidences\06-web-h5-and-event-delivery.md（待 Lead 首次取证时写入，worker 未创建或修改）
- 执行结果 — done（仅交回测试代码，待 Lead 执行和验收）

## 成果与运行指针

本机默认 Core，HC_TERMINAL_ID、hc get、topic.md 和 manifest.tsv 均指向 t1dc 对应任务。工作目录 `D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki`，分支 `alignment/wiki`，父提交 `5f2d96b32ef120fe127e9fe899bc3eb2d693c194`，交付提交 `945bd75de706363e1c632b5fc566aa0c82671472`。提交只含以下两个新增文件。未改产品代码、业务报告、清单或 .claude，未合并、推送或派发。终端回告，无附件。

- `tests/e2e/workflows/web-h5-loopback.spec.ts`，用例 `P06 Web 1280 · loopback login, edit, save and revisit` 和 `P06 H5 390 · loopback login, edit, save and revisit`。复用 openApp、withPluginChoices、startLocalHost、createWebAccess、lanMetrics、独立 Chromium 或 Edge 路径。每例独立临时库、1 项任务、1 篇笔记、已启动的 Host 和浏览器、新上下文。只走 127.0.0.1，1280×800 鼠标与 390×844 触屏模拟分开。
- `packages/kernel/test/workbench-event-delivery.test.ts`，套件 `P06 workbench event delivery`，3 例。用真实 EventBus、attachWorkbenchStreams、回环 HTTP 升级和 ws 客户端，注入合成身份和可变过滤器。真实 Key、Cookie、知识授权由下述既有用例覆盖。

Modern Web Guidance 已用缓存执行 search 和 retrieve。交互时序按浏览器支持项采集，缺失时保留驱动端可见、可编辑、实际操作及读回判据。

### 断言和数据口径

1. 首次文档 200 且服务地址为本机监听端口，未登录 bootstrap 401，密钥框可见可输入，窗口宽度和触屏能力符合预设，无桌面桥。登录 204、bootstrap 200、看板可见。任务列表按 ID 定位，详情 ID、初值、可见、可编辑、聚焦和输入值逐项断言。触屏从抽屉轻触进入任务，核对抽屉关闭。
2. 任务保存 HTTP 200 且业务成功、ID 与新标题一致、版本变化，详情更新。桌面 tasks.read 返回相同版本、标题、ID 和空问题列表，磁盘含新标题且 SHA-256 前 16 位等于版本。笔记深链可编辑并聚焦，输入后 notes.save 成功，磁盘去尾空白后全文等于预期，桌面 notes.read 文本等于磁盘，版本同时等于保存响应和磁盘摘要前 16 位。两种写请求各 1 次。任务和笔记再访均核对深链、已保存值和可编辑性，sessionId、generation、vaultInstance 联合摘要及 Host/Web 版本保持一致，全程 1 次 session 请求，零 pageerror。
3. 每个 Playwright 用例输出目录下的 `p06-loopback.json` 记录 completed、分阶段耗时和 heap 加 backing 采样峰值、HTTP 完成字节、WS 接收载荷、RPC 名称、逐资源类型、缓存标志、响应头与完成时序、按完成阶段和类型分组的字节，以及各文档交互条目和累计 CPU 计数。匿名首访须有实际收到字节的脚本。字节取 CDP loadingFinished.encodedDataLength，未完成项不补零。跨阶段看 phase 和 completedIn，阶段间请求单列 between。端到端用同一 milestonesMs 的结束减开始，含驱动与阶段间操作。CDP 和文档时钟各自独立。关闭 trace、截图、视频，未写原始 HAR、请求体、凭据、Cookie 或带参数的 URL。失败时保留已收集字段，以测试退出状态和 completed 一起判读。
4. Kernel 首组两条事件连接加一条独立终端，投影 1 次、发送 2 次。第二组加入后共 3 条事件连接和 1 条终端，连续 19 条被两组拒绝时零发送，单组可见发送 2 次，双组可见发送 3 次。精确比较帧内容、不同组字段、顺序、独立序号和 epoch，终端零帧。全部断开后连接数归零，三个凭据的 abort 监听数为 1、1、0。离线仍投影、零发送，撤销后只余有效组。游标 3 重连只补 4、5，重验拒绝第 5 条时只发 resync 5，随后正常收到 6。撤销后投影、发送、监听数归零。
5. 桌面跨凭据共享回放，撤销最近凭据后存活者继续接收。策略变化、Notes 停用和启用逐次换 epoch 并 resync 0，旧 epoch 不能补发，新序号从 1 开始。关闭后零连接、零监听、发布零投影。两条各半预算加封装的事件合计超 1 MiB 时两次重验、只发 resync 2，随后收到 3。终端日志 P06 记录投影、发送、连接、同步发布耗时、进程 heap/RSS 和重连观察。estimatedVisits 是按本版普通事件循环计算的可见组数乘事件连接数，未直接插桩。重连观察含轮询开销。

## 阻碍与接续

无实施阻塞。两个文件都仅在 `HUHU_P06=1` 时启用。以下命令供 Lead 在相同候选版本和对应桌面、Web 成品齐备后逐项串行执行。每项启动前由 Lead 核对全机独占额度及资源门槛。使用新的输出目录，避免 Playwright 覆盖其他批次。

```powershell
Set-Location -LiteralPath 'D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki'
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
$env:HUHU_P06 = '1'
$env:HUHU_CANDIDATE_GIT_SHA = git -c core.symlinks=false rev-parse HEAD
$run = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-08-whole-system-performance\tasks\06-web-h5-and-event-delivery' ([guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run
pnpm.cmd exec vitest run packages/kernel/test/workbench-event-delivery.test.ts --maxWorkers=1 2>&1 | Tee-Object -FilePath "$run\kernel.log"
if ($LASTEXITCODE -ne 0) { throw 'P06 Kernel 失败，保留日志' }
pnpm.cmd e2e tests/e2e/workflows/web-h5-loopback.spec.ts -g 'P06 (Web 1280|H5 390)' --workers=1 --retries=0 --trace=off --output "$run\web" 2>&1 | Tee-Object -FilePath "$run\web.log"
if ($LASTEXITCODE -ne 0) { throw 'P06 Web 失败，保留样本' }
Get-ChildItem -LiteralPath "$run\web" -Recurse -Filter p06-loopback.json
```

需看到新增单测 3 例、E2E 2 例实际执行，跳过不计通过。集成检出执行时切换到整合目录并重取 SHA。候选 SHA 来自命令传入，成品对应关系和散列由 Lead 独立核对。

### 既有定向对照

以下入口复用同一环境，每项单独执行。公开工作台核对真实授权、会话间隔离、撤权重验、终端归属、自动化停用。server 覆盖慢消费者、快连接收齐、按字节和条数淘汰、坏游标及关闭。web-sessions 核对到期、退出、撤销和代次。Web 入口覆盖撤权、深链读写、草稿、抽屉断点和焦点。

```powershell
pnpm.cmd exec vitest run packages/kernel/test/public-workbench.test.ts --maxWorkers=1
pnpm.cmd exec vitest run packages/kernel/test/server.test.ts -t '慢连接积压受限|巨大事件变为 resync|断线重连按 lastSeq|补发缓冲只保留|关闭 Engine 时回收' --maxWorkers=1
pnpm.cmd exec vitest run packages/kernel/test/web-sessions.test.ts -t '主动到期|监听代次|Key 真源' --maxWorkers=1
pnpm.cmd e2e tests/e2e/workflows/web-host.spec.ts -g '两把 Key 与三个会话|F06 浏览器刷新前询问' --workers=1 --retries=0 --trace=off --output "$run\host"
pnpm.cmd e2e tests/e2e/workflows/ux-shell-workbench.spec.ts -g 'UX04 公开 Web' --workers=1 --retries=0 --trace=off --output "$run\drawer"
pnpm.cmd e2e tests/e2e/workflows/ui09-touch-targets.spec.ts -g 'UI09 H5 390px' --workers=1 --retries=0 --trace=off --output "$run\touch"
```

### 未运行项与缺口

按 task01 的 Lead 独占约定，worker 未执行任何单测、E2E、类型检查、lint、安装、构建或其他验证。没有 Windows 通过结果、性能数字或优化结论。未跑既有对照。真实 LAN 断线补发继续用 `tests/e2e/helpers/run-lan-client-baseline.sh` 和 `tests/e2e/workflows/lan-client-baseline.spec.ts` 的隔离 Linux 网络环境。回环样本不能代替该结果。缺 Android/iOS 真机、软键盘与输入法、限速、冷 Host、刻意失败重试、全树峰值、分组慢消费者联合压力、完整 HAR/重型 trace、重复 A/B 分布及逐资源执行归因。桌面目录诊断仍以 P01 结论为前提，工作台 820px 反向打断和焦点按同版票复核。本次没有改变分发实现或业务验收状态。

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/06-web-h5-and-event-delivery.md)。
