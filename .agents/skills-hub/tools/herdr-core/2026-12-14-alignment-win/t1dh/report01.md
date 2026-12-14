# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dh（Windows 本机默认 Core，外部 Lead）
- task — task01.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dh\task01.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dh\report01.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-08-whole-system-performance/evidences/ 下 01-baseline-and-invariants.md、04-task-detail-and-lists.md、08-terminal-ssh-and-automation.md。09-integrated-acceptance.md 尚未建立。均由 Lead 处理。
- 执行结果 — done（按约定交回诊断提交，产品根因与整机验收待定）

## 成果与运行指针

工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，alignment/wiki。基准 4d272f79478d16db0296b1aab830f57bfabcf4d0，提交 5bb0210121738ab26f0127ed4f891e09332d9981。仅列名提交以下文件，提交后 git -c core.symlinks=false status -sb 无改动。无附件，终端交回。

- tests/e2e/helpers/mixed-actions.ts 在对账每页历史返回后、数量断言和读取通知文件之前，将耗时、是否还有下页和发生摘要写到 setup.ndjson 的 receipt-history。空页也保留。缺文件仍抛出原错误。
- tests/e2e/helpers/mixed-vault.ts 在原有六次预探测的 probe-*.json 记录相对起点毫秒数 msSinceStart。
- tests/e2e/helpers/mixed-diagnostics.ts 和 tests/e2e/perf-mixed.spec.ts 仅在校准时旁听指定 Web、桌面 RPC。calls.json 按 clock.origin 记录驱动观察到的请求、响应头、终止时点与状态，包括后台请求。失败校准已写 verdict.json 后，才用原桌面只读能力查唯一计划、最近两条历史和最近一次发生的副作用。setup.ndjson 的 post-verdict-diagnostics 标明分界，后续读取耗时与状态另存 reminder-diagnostic.ndjson，不能补算成功。新诊断不输出请求体、凭据、异常原文、主体、策略或副作用摘要，未知原因码脱敏。
- tests/perf/mixed-diagnostics.test.ts 新增四项定向用例，覆盖缺通知文件、计划仍在排期、查询部分失败及敏感字段过滤、并发请求终态和监听释放。

未改产品、前端、桌面、终端、采样器、权限、负载、时限、断言或计分。未合并、推送或清理。校准诊断会增加观测开销，失败后的只读请求也计入外部全程采样。不得据此计算性能收益。

### 首轮观察与缺口

只读原件 D:\Document\code\huhu\temp\skills-hub\dev\2026-12-08-whole-system-performance\tasks\01-baseline-and-invariants\win-mixed-calibrate。测试 eded7bca8303d950646a99d215ba2c0bf277698c，桌面构建 b846a126ee978a9c8099fb5674f5bfb3b973acf7。以下是一轮旧校准，非本提交实测。

- P01。business/samples.ndjson 与 stages.ndjson 显示 6 次搜索均正确但用时 2029–6495 ms，派发迟滞 12–17 ms，响应头至完成各不足 1 ms。audit-after.json 新增 6 条 vault.search，分派各 1539–1671 ms。审计缺少可配对的客户端 ID，不能按完成顺序逐条推算排队时间。
- P04。Web 保存从预定到桌面和磁盘核实共 46842 ms。实发到 Web 确认约 24349 ms，桌面事件在确认前约 9 ms 已到，随后桌面读回约 22481 ms。附件共 22374 ms。驱动时间含排队，不能都算入任务服务。
- P08。registration.ndjson 显示计划 ready、scheduled，起点前约 2840 ms 登记完成。到期 10:52:04.602Z 落在 10:52:04.417Z 开始、耗时 1545 ms 的一次分派内。提醒使用 skip 和默认 1000 ms 心跳，领取或预检后复核均可能超窗。60 s 等待取消、文件 ENOENT 和事件缺失不能区分 missed、cancelled、未领取或交付异常。原对账读文件失败导致已取历史未保存，这是已确认的取证缺口。
- P09。resources/samples.ndjson、summary.json 中 333 轮的 5 个缺项全是 privateBytes，分别在第 132 轮 PID 35812、第 330 轮 24732 和 26636、第 331 轮 23152 和 17976，均为相应身份最后一次观测。第 241–291 轮标记为 desktop 的 PID 4040 在约 50 s 内累计约 49.53 CPU 秒，支持继续查同步工作，不能据此定位线程或函数。资源仍 incomplete，校准失败，G 不计。

## 阻碍与接续

无交回阻碍。现有证据不足以修订产品逻辑。建议按以下顺序一次验证一个因素。

1. 先复跑同条件校准，比对 receipt-history 与事后计划。若 claimed 且 outside-schedule-window，查 plugins/automations/src/engine/plan-scheduler.ts 的 tick、claimScheduled、deliver 两次 eligible 与 plugins/tasks/src/engine/automation-plans.ts 的 eligibleTask 耗时，区分领取已晚和预检跨窗。若仍 scheduled 且无历史，查心跳、调度门和执行所有者。若已 dispatched，沿 operationRef 查 effect 和通知写入。保留 skip、授权复核和唯一回执语义。
2. 搜索先沿 packages/vault/src/index/search.ts 的 SearchIndex.query 拆逐行 allow 与临时 FTS 写入。packages/kernel/src/knowledge-access.ts 已在单个 guard 内复用同目录规则且逻辑拒绝提前，勿重复记收益。真实 notes 还经 knowledge/access.ts 的 allowUnregistered、document-policy.ts 的 allowOrdinaryFile、publication.ts 的 live 逐文件验链接、读字节和散列。先分计真实回调与路径检查，再试仅消除同次读取中未消费的派生计算，保持每次新鲜读、撤权、硬链接和正文策略检查。P02 既有合成数据不能代替这轮实测。
3. 保存先用 calls.json 核对 tasks.list、tasks.attention、vault.indexSnapshot 等背景重读是否与目标请求重叠。plugins/tasks/src/engine/service.ts 的 update 在无重试时通过 repo.read、写前 project、repo.patch 内 read、写后 project 四次进入任务全类扫描。read 和提醒预检也走 task-dependencies.ts 的 snapshot。先分计 semantic/repository.ts 的 scanKind、解析和图投影。若确认占主导，先试写前只取一次新鲜依赖快照并按 ID 取实体，保持未找到、冲突、恢复、写时版本与授权复核、写后重读不变。单独测千项保存、外部变更和重复 ID，再复跑混合。

### 未运行项

Lead 独占验证额度。未运行单测、Playwright、进程树采样、基准、类型检查、lint、格式检查、安装、构建或打包。无本提交通过结论，未做独立审查。

### 待 Lead 验证命令

在已整合此提交、有对应冻结制品的主树，满足本机资源门槛后串行执行。沿用首轮的 pnpm.exe 绝对路径变量 $exe。若当前会话未保留该变量，下面用本机 npm 的 pnpm.mjs 与 node.exe 直接启动，并记录启动器差异。采样器拒绝 .cmd。校准用例为 mixed calibration · 仅校准真实入口与四类动作。

```powershell
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm exec vitest run tests/perf/mixed-diagnostics.test.ts
pnpm exec vitest run tests/perf/mixed-protocol.test.ts
$dir = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-08-whole-system-performance\tasks\01-baseline-and-invariants' ('win-mixed-diag-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $dir
$env:HUHU_MIXED = 'calibrate'
$env:HUHU_MIXED_OUT = "$dir/business"
$env:PLAYWRIGHT_JSON_OUTPUT_NAME = "$dir/report.json"
$launcher = @((Get-Command node.exe).Source, "$env:APPDATA\npm\node_modules\pnpm\bin\pnpm.mjs")
if ((Get-Variable -Name exe -ValueOnly -ErrorAction SilentlyContinue) -match '[/\\]pnpm\.exe$') { $launcher = @($exe) }
& node tests/perf/process-tree-windows.ts --out "$dir/resources" --interval-ms 1000 --root driver -- @launcher e2e tests/e2e/perf-mixed.spec.ts -g 'mixed calibration' --workers=1 --retries=0 --reporter=list,json --output="$dir/results"
```

核对 inputs.json、seed.json、制品摘要、原 9 项发起与截止、两主体权限、审计、事件、磁盘回执和资源完整性。失败时先读 setup.ndjson、calls.json 与 reminder-diagnostic.ndjson。保留失败，勿改时限或补发。

## Lead 验收

Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-08-whole-system-performance/evidences/01-baseline-and-invariants.md)。
