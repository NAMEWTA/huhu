# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dn（Windows 本机默认 Core，外部 Lead 收取，已核 HC_TERMINAL_ID、topic、清单 active）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dn\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dn\report01.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-08-whole-system-performance/evidences/01–08 及 2026-12-13-seven-integrated-verification/evidences/01-web.md。P09 仅原票。均未改。
- 执行结果 — done（独立只读复核完成，P09 不具备签收条件）

## 成果与运行指针

工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，alignment/wiki @ f03707e9ce88bb11a8ef441281565c8faba48f90。主树 D:\Document\code\huhu，审查截止 f321d8e06b5a2f08dcd5be790a812bbf28b7797e。所查引用链与该合入版一致。原件以下按主树 temp/skills-hub/dev/ 下同名性能 Change 的 tasks/票号目录定位，V01 指七项补验 tasks/01-web。使用 git -c core.symlinks=false 读版本和差异，PowerShell 读主树票据，Python -B 内存重算存量 JSON，无项目验证。仅交回本文件，无附件。

### 规格轴 · 实证及裁决

1. 高，P01/P09 阻断。spec.md:27,31，validation.md:47–50。5b41be61a 的 win-mixed-calibrate-r3/business/samples.ndjson:1–9 按 end−at 和 end>deadline 重算，9 发起、9 正确、0 按时、0 重试，8 秒尚有 6 在途。按编号 0–5 查询为 1877.04、2406.67、2993.43、6015.30、8063.13、5115.11 ms（原件先完成 5 再 4），附件 44991.97、编辑 47190.98、提醒 55310.17 ms。最大派发滞后 12.47 ms，不能解释秒级差异。登记完成距起点 24579 ms，nextAt 为起点后 6000 ms。首轮通知缺失、r2 登记越界仍保留。tests/e2e/perf-mixed.spec.ts:212–215 校准允许计时不合格，summary 的 G=null、timingEligible=false 与重算一致。未获可持续容量，不能折算倍数或归因到后合入的引用改动。
2. 高，资源未闭合。r3/resources/samples.ndjson 共 362 轮，0 失败，359 轮 PID 37332、31268 两个产品进程各缺 privateBytes，未插值。逐轮合计工作集峰值 1,615,224,832 B 含驱动和重复共享页。summary 无跳轮或残留，incomplete=true 符合 tests/perf/process-tree-windows.ps1:63–91、.ts:166–173。缺同预算对照、同步 PSS、物理 IO、磁盘驻留与临时量、唤醒、全链路传输及回落证据，无法用逻辑 IO 或工作集替代。缺长期稳态、重启恢复、排空、按负载档独立 A/A、A/A′ 各至少 5 对及均衡 AB/BA 至少 10 对。
3. 高，P04/P06 与 V01 真实回归信号。win-refs-r2-f321d8e06 的 head、metrics/*/metrics.json 的 harnessCommit 与 build.commit 实为 c0b47056c1f73fb8ec8fb87be4dbc9951a949531，较 f321d8e06 仅文档与派发记录变动。Web 1280 60 Hz 失败，24 条软断言含边界重复。tests/e2e/workflows/ux-motion-budget.spec.ts:85–96、helpers/ux-motion-evidence.ts:135–138。浅色三组关闭慢帧 20/17.5/22.5%，深色 35/30/22.5%，要求 <5%。账本对话框和收件变宽期间也超限，深色账本打开及收件有非 GC 长任务。对比 win-refs-5b41be61a 浅色关闭全 0%，预热首次终态 3334.4→1366 ms，但正式打开最大 416.5→499.2 ms。按正式 light-task-detail.trace.json 的 POST requestId 联结 ResourceFinish，112（失败108、未收尾1）→34（失败6、未收尾0），新版深色 35（失败2、未收尾1）。旧版止于账本，新版两主题有数据。不能把所有 POST 当索引或把 didFail 当业务错误。跨版本单轮不能证明 f037 单独导致慢帧，也不能用预热缩短抵扣失败。

### 原始对照与跨路径

- P02，02-scoped-search/plain-{viCTUV,cHNFg6,bVtFmY,TLwOh5} 按 ABBA 逐 ID 对照 result/reference/verified，每轮 252 项一致，剔预热后每格 5 次。42 格中 37 格两对同向缩短。全可见三种词、desktop-owner-absent、aliases-common 一对变慢一对变快。全可见宽词 706.5/877.7/667.0/1183.1 ms，50% 为 594.1/302.9/401.5/1388.2，0% 为 736.1/30.3/49.7/802.6。无守卫也从 13.0 变到 6.4，A2 漂移大。只有两对，且后续 P07 替换与文档分类已改变热路径，须重取 A。保留 7d00ddfc0 的减工作量结论，不能推及全可见、CLI/MCP、Web 或 G。
- P03，03-vault-watch-receipts/win-1214/{aa,ab} 排除 probe，80 进程的预热与正式共 160 条均单事件、首次读回摘要相同、分类与读回各 8 MiB。每状态 10 对 AA 和 10 对交替 AB/BA，按臂归位，种子 1213 连续配对重采样 10000 次。下列为 AA 绝对差中位、A−B 中位 [95%区间]，ms。有效分类 0.552、1.229 [0.215,2.186]，有效读回 0.734、0.870 [−0.166,3.257]，错版分类 1.289、−0.747 [−2.897,2.500]，错版读回 1.857、−1.986 [−5.367,5.236]。有效分类下界低于噪声，其余跨零。无正式收益或确定回退。packages/vault/src/watch/watcher.ts:238–241 仍读后核版本，混排与原生通知未证。
- P04 千条长列表 win-tasks-b846a12 单次通过仅覆盖列表。P05 win-1214/run.json 按种子 20261214 同法重算每形状页内 40 对，链 0.10 [0,0.10]、星 4.70 [4.35,5.10] ms。plugins/tasks/src/ui/graph-scene.ts:13–29 追加消除星形 4000×3999/2 次显式旧引用复制，不能代表布局或点击入帧。
- P06 win-input-726b03082 与 win-preload-4d272f794 的 p06-loopback.json 实际 candidate 为 f4900831f 与 4d272f794。首次可编辑 Web 386→650、390 仿真 154→452 ms，再访 358→702、434→580 ms。各阶段 receivedHttpBytes 加总分别 10133974→10182918、8533481→10074231，阶段归属有漂移。支持撤回预载，未证明新订阅方案端到端达标。
- P07 packages/kernel/src/gateway-audit.ts:30,67–74，620535ef8 修尾行和满 500 条同目录替换。win-tail-red/r1 及 stages-G33MWl 支持局部恢复，r3 verdict 仅 6/6 可见窗口，wholeRunVerified=null，未证断电、全程审计或资源非增。P08 win-pipe/frames.json 八包七段合计 16233 B，512 行、64.96 ms 含轮询。支持保留解码器，不涵盖 SSH、洪流、调度高峰、空闲或三栏绘制。

- V01 最新 win-h5-f321d8e06 的 harness/build 同为 c0b47056c，exit 0，metrics.failure=null、assertionFailures 为空。H5 390 本轮通过，Web 1280 仍失败。

### 项目规范轴 · 引用生命周期与授权

- f03707e9c 的 plugins/tasks/src/ui/TasksModule.tsx:97–112、compact.tsx:12–39、TaskReferences.tsx:6–59,66–87 复用现有宿主、QueryClient 和富文本端口。只读挂载即订阅，输入等待非空端口。活动工作台的禁用观察者不主动预取，但在最后一个编辑器离开后仍能保留同键在途请求。非活动、会话中止或关闭会卸观察者，仍有其他消费者时不能承诺全局取消。同库换连接先隔离再精确重置，策略变化重置，移除缓存按 epoch 重挂。作用域外默认 0 可订阅但无保活。未见新增跨库 Promise、兼容路径、宿主旁路或新浏览器 API。按主树指南离线 search 和 retrieve performance。
- 授权仍由 packages/kernel/src/capabilities/vault.ts:161–168 逐项过滤。knowledge-access.ts:165–216 复用规则描述符，逻辑拒绝可短路，允许仍核物理别名和动态判断。plugins/notes/src/engine/knowledge/document-policy.ts:23–55 摘要复用静态分类，转链、墓碑及外发仍逐次判断。未见将授权结果存为独立长期缓存。未动态验证撤权。
- 高优先级待复现，真实已展开的 @ 菜单可能继续显示旧候选，或首次输入后仍空。TaskReferences.tsx:66–87 只更新 pages 和稳定 search 的引用。packages/editor/src/rich/RichMarkdownEditor.tsx:353–374 注册依赖不含候选版本，at-reference.ts:29–43,61–68,111–122,139–152 在菜单内另存 items，鼠标和键盘直接使用上次结果。plugins/tasks/test/task-references.test.tsx:24,216–238 替换了真实编辑器，仅重调 search，未覆盖静止菜单。此为静态覆盖缺口，未证实越权读取或本次新增回归。建议在真实正文和评论里保持菜单展开，不再输入，分别让首次索引返回、撤权、重同步及同库切会话，检查可见项和选择结果。必要时在候选变化时刷新或关闭菜单并复核选择，保留草稿和端口。
- 中优先级建议，TaskReferences.tsx:20–42 将关闭锁在 connectionGeneration，packages/workbench/src/engine-client/react.tsx:36–50,76–85 在同 endpoint 重连只失效缓存。需确认 engine.closing 后业务是否总换 client。若原实例恢复，需验证引用能恢复。另量测关闭详情后无读者在途请求对账本、收件及重入的影响。无证据把慢帧归因于此。

## 阻碍与接续

本次只读交付无阻碍。未运行任何单测、E2E、类型检查、lint、构建、安装、打包、截图、负载或正式验收。未改代码、业务资料、清单和其他人的文件，未派发、提交、合并、推送或清理。旧证据未逐项重跑，独立复算范围如上。

Lead 在资源条件满足后按需串行执行，复用已有同候选结果。建议先补真实菜单用例，再按以下入口复验。每轮使用独立原件目录，保留失败与重试。

~~~powershell
pnpm exec vitest run plugins/tasks/test/task-references.test.tsx
pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx
pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Web 1280' --trace=off --workers=1 --retries=0
pnpm e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 H5 390' --trace=off --workers=1 --retries=0
$env:HUHU_P06='1'
$env:HUHU_CANDIDATE_GIT_SHA=(git -c core.symlinks=false rev-parse HEAD)
pnpm e2e tests/e2e/workflows/web-h5-loopback.spec.ts --workers=1 --retries=0 --trace=off
~~~

P01 在独立 PowerShell 会话按 win-mixed-calibrate-r3/argv 复用 Lead 的 $exe（pnpm.exe）及新 $dir，保持原期限与 30 秒登记提前量。先查资源缺样和各阶段延迟，校准满足前勿据此签 G。

~~~powershell
$env:HUHU_MIXED='calibrate'
$env:HUHU_MIXED_OUT="$dir/business"
$env:HUHU_MIXED_LEAD_SECONDS='30'
node tests/perf/process-tree-windows.ts --out "$dir/resources" --interval-ms 1000 --root driver -- $exe e2e tests/e2e/perf-mixed.spec.ts -g 'mixed calibration' --workers=1 --retries=0 --reporter=list,json --output="$dir/results"
~~~

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/09-integrated-acceptance.md)。
