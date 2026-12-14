# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dg
- task — task04.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dg\task04.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dg\report04.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-13-seven-integrated-verification/evidences/01-web.md，由 Lead 维护
- 执行结果 — done（只读诊断已交回，修复与验证均待 Lead）

## 成果与运行指针

已核对 HC_TERMINAL_ID、topic.md 与清单 t1dg / task04.md / active。工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-ui，alignment/ui 基准 33e9d49b20478eb97270b2d746be4e4c8c9b7b78，工作树干净。诊断读取主树 D:\Document\code\huhu 的指定版本 1f616dae286ce67b488b6ea0260e4f1be5d3b315。期间主树前进到 2cdef183fce37450889fa45c98c9b0b2bc579aed，两提交间仅变动 alignment-workbench.spec.ts。本任务无代码变更、无提交，仅发布本回执。观察从终端交回，无附件。已按主树 zh-modern-web-guidance 离线检索 cancel fetch requests 并读取 js、performance、security、deprioritize-background-fetches。

### 判断与优先级

先在 Tasks 局部试验保留进行中的 vault.indexSnapshot，让连续开关详情共享同一请求。第二个高频候选是按任务 ID 分开的提醒计划首屏。账本已进入正确页面，现有证据最支持任务阶段产生的无效工作拖迟后续请求。尚不能确认新轮每次失败的能力名、是否都到达 Engine，以及账本各段实耗。先保留账本读取和全部断言，分开测量。

### 证据

原件根为 D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-seven-integrated-verification\tasks\01-web。下列数字来自已有原件，未重跑。

- **win-refs-5b41be61a**，版本 5b41be61a543cf8cc210797f8a232e148f6173b3。metrics/web-1280-1797248406277-33164/metrics.json 记录三类各 1,000 条，浅色首次打开反馈 31.2 ms、终态 3334.4 ms，正式 60 开、60 关，打开终态最多 416.5 ms。只到浅色任务旅程。filmstrip 预热 trace 中 5 个 POST 均完成，有一个 203,889 字节响应，约 1,112 ms。不能把预热与正式样本混计。
- 对同目录 light-task-detail.trace.json 按 requestId 关联 ResourceSendRequest、ResourceReceiveResponse、ResourceFinish，按 mo11 的 :input 标记匹配开关。约 31.55 s 的 POST 发送区间有 112 个 /api/v1/call。108 个 didFail=true，均无响应头、零解码字节，历时 424–489 ms。它们在打开输入后 9.4–63.4 ms 发出，关闭输入后 16.6–34.3 ms 结束，中位 17.7 ms。60 次关闭里 51 次成对、6 次单个、3 次没有，成对结束相差最多 0.139 ms。高度符合详情退场卸载时统一取消。trace 无请求体或明确 abort 原因，不能把 108 次全算成索引调用、服务端失败或完成了 108 次扫描。
- 其余 POST 中 40808.222、.223、.235 为 HTTP 200，分别为 458 B / 40 ms、49 B / 35 ms、458 B / 5731 ms。40808.276 截止 trace 结束未见完成。另有 3 次 capabilities?view=names 的 GET，最后一次也未见完成。小响应已有长尾，原因仍需区分网络排队和 Engine 阻塞。
- run.log 与 results 下 error-context.md 第 79–87 行显示「流水」区域已选「UX12 流水夹具」，状态为「正在读取资金账户…」。tests/e2e/helpers/ux-motion-journeys.ts:45–54 的实际超时条件是 30 s 内没有出现精确的「1000 笔」。plugins/ledger/src/ui/index.tsx:47、Records.tsx:90、155、271 表明账本列表已有选项，accounts.data 尚缺且未显示错误。records.list 的 hook 已在缺账户的提前返回之前调用，两读可以并行。不能从文案推断流水未发、账户调用独占 30 s 或账本锁死。正式任务 trace 在切账本前结束。
- **win-engine-5fb5fc24d**，版本 5fb5fc24d1c64e742ef1178bb36fd3a6f1390199，插桩旧轮。任务 trace 为 115 POST、113 失败、1 成功、1 未结束。按 cpu-05.json 的 samples、timeDeltas 和祖先栈归集，29,132 ms 中约 9,274 ms 在快照 handler 下的 allowPath，9,422 ms 在 execute 投影，9,651 ms 在 dispatch 投影，合计约 28,347 ms。cpu-06、07、08 的三处合计分别约 31,257、32,872、25,985 ms。probe.js 预定 7 s 停采，实际多轮明显延迟。旧轮任务 POST 时间约 11:20:14.7–11:20:45.5 UTC，cpu-08 结束约 11:22:16 UTC，说明昂贵调用延续至任务采样之后。旧轮先遇到流水与收起导航双匹配，后有退出超时。其后 85ffb2cb9 修正导航，31a00490e 按实时内容摘要复用普通 YAML 分类，5b41be61a 延后订阅。旧 CPU 结果能定位机制，不能替代新轮测时。

### 调用与取消链

1. tests/e2e/workflows/ux-motion-budget.spec.ts:68–98、177–185 反复打开前三个不同 ID，要求正文、评论同时可写。tests/perf/scale-vault.ts:31–42 为 human 任务。plugins/tasks/src/ui/compact.tsx:8–26 的懒加载完成后，两个输入各挂 useReferenceIndex。packages/workbench/src/resources/useReferenceIndex.ts:22–42 以 entries 数组复用候选计算，网络仍由同一个 [vaultId, "vault.indexSnapshot", {}] 查询负责。双编辑器同时在场即可共享。反复清空观察者才会重新发起未完成读。
2. TaskDetail.tsx:177–183、319 与 TaskReminderPlans.tsx:35 共用 automations.plans.list 首屏 {limit:20, reminderTaskId}，不同 ID 各自有键。空计划响应结构与 49 B 相符。settings.get 还有 TasksModule 的时区订阅，较可能跨关闭保留。能力发现走独立 GET。Agent 专属派遣、空间、运行列表、按需读取原文不能默认计入这批 human 打开。两次同刻失败更像一个全库索引加一个提醒计划，而非两个相同索引，仍需按能力名确认。
3. packages/workbench/src/engine-client/react.tsx:50、102–109 设置 staleTime 5 s、retry false，queryFn 解构 signal，client.ts:78–87、114–129 与浏览器会话生命周期合并。主树 @tanstack/query-core 5.107.1 的 src/query.ts:636–655、720–727、756–765、850–861 中，最后观察者离开且 signal 已消费会 cancel({revert:true}) 并 abort。若刷新的是过期数据，回滚的还是旧时间戳，下一次挂载仍需重读。若从未成功则仍无数据。仅增大 gcTime、修改请求优先级或再加重试均无法解决这条链。
4. packages/kernel/src/server/capability-http.ts:77–88 合并请求与主体 signal，按 caller 达 32 并发返回 429，未见这里为每个请求建立串行队列。dispatcher.ts:157–163、549、619–641、674–704 读路径直接执行，Promise.race 的参数求值已经调用 handler。capabilities/vault.ts:161–168 同步遍历过滤，execute 和 dispatch 各经 projectKnowledge 返回前复核，knowledge-access.ts:202–230、286–317 再查路径。plugins/notes/src/engine/knowledge/document-policy.ts:19–54 仅缓存分类，仍读实时内容。同步段占住事件循环时，连接关闭通知、取消、定时器和下一请求都可能推迟。浏览器取消不能收回正在执行的同步工作。
5. plugins/ledger/src/engine/index.ts:206–209、239–242、360 两读各等 store.idle() 并取 snapshot。store.ts:64–69、102–103、134–146 的尾链针对该 Vault 的账本写操作，读快照会读文件、解析 JSON 并校验。未见任务索引进入该写链。若消除重复读后仍慢，分开量 idle、读盘和解析、accountsView、recordsPage、响应到 UI 的时间。

### 建议的最小试验与边界

- **首选小改动**。在 plugins/tasks/src/ui/TasksModule.tsx:111 的稳定 TasksWorkbench 内，用现有 useCapability 为相同 vault.indexSnapshot 和空输入保留一个 enabled:false 的观察者，独立小组件即可，不消费结果，不在 TaskDetail 内，也不主动预取。真实富文本照旧懒挂载并发起首读。TanStack 5.107.1 的 removeObserver 看总观察者数，isActive 看启用的观察者，禁用观察者仍订阅。两编辑器离开后在途读可完成，下一行可以复用同一 promise，只有禁用观察者时不主动补刷。保留原 queryFn 及 signal，显式 cancel/remove 和会话 abort 仍可中断。先证实实际已发命令数下降，再决定是否扩围。
- **代价与第二步**。禁用观察者会延长索引数据存活，不能长期固定在全局 Provider。限定到当前 Tasks 工作台及连接，离开模块或身份变化释放，必要时将观察者缩到在途窗口。核对后台保活标签和大库内存。不要为每条任务常驻提醒观察者。若能力记录显示提醒也反复取消且影响后续，用只覆盖首屏提醒的有界短时保留，按完整输入和授权代际隔离，完成、撤权、失效就释放。不可按能力名合并不同任务或游标。
- **备选及限制**。对极少量安全可复用的读使用不读取 QueryFunctionContext.signal 的 queryFn，也能借 TanStack 原生在途复用。解构后不转发仍会触发回滚。完全不读取则显式 cancelQueries/removeQueries 也可能只取消缓存接收，底层 fetch 继续执行，不能作为全局修改。若选该路必须另保留连接、策略和显式失效的传输取消。避免全局 Promise 表、跨用户按 vaultId 复用、无限 staleTime、吞掉 abort、缓存授权决定、删除任一层投影或改变写入语义。
- **硬失效**。QueryClient 当前按 vaultId 建立，普通查询键不含连接代际。apps/web/src/main.tsx:192 按 sessionId 重挂，但同库换端点不能单靠 stale 标记。保留 EngineClient 的会话信号和 401 冻结、react.tsx:53–89 的 engine.closing 取消与浏览器 resync 清除。ws-workbench.ts:77–91 在策略或 Notes 状态改变时重置回放并发 resync。对同库新连接、权限收回、旧会话及移除后同键重建，验证旧请求被取消、晚到值不进新缓存、已挂载补全不残留旧路径且能重新订阅。不要假定 removeQueries 自动清空已挂载编辑器持有的 latest 引用。新增复用一律局限同 QueryClient、同 Engine 连接代际、同权限期及完整查询键。
- **普通变更**。保留 engine-client/query.ts:69–125 的同一 Query 身份检查、进行中最多一次后继刷新、无人启用只标陈旧以及原位增量更新。权限变化不能排在普通后继刷新之后。若后端仍阻塞，再独立评估分批让出事件循环和取消检查，需重核授权、索引修订与一致性，避免跨批混入旧权限。不要先改并发上限或延长超时。

## 阻碍与接续

### 剩余缺口

缺新轮能力名与服务端阶段时间。建议 Lead 另开诊断轮，仅记录合成请求序号、能力名、匿名查询键编号、相对时间和状态。关联页面发出、Query 最后观察者移除、abort、HTTP 接收和断开、handler、两次投影、返回及账本渲染。分别计发出数、抵达数、执行数和完成数，避免记录令牌、完整请求体、文件路径或正文。比较原版与仅保留索引观察者版本。若索引重发消失但账户仍慢，优先查账本自身阶段与同源连接排队。若新轮主耗时属于别的能力，按新证据调整，不把诊断轮当验收。

建议补真实 QueryClient 加可控延迟的挂载测试。覆盖未进富文本零快照、两编辑器同读、关闭后换行再开只发一次、过期刷新未完重挂、不同任务提醒隔离、在途文件变化仅补刷一次、最后离开释放、同库换会话及撤权后旧结果被丢弃。reference-index.test.tsx 已 mock useCapability，单用它不能证明网络去重。

### 未运行项

仅阅读源码和既有日志、trace、CPU 原件并汇总。按 task04 禁令没有运行单测、E2E、安装、构建、类型检查、lint、性能采样或任何新验证，无修复通过结论。

### 待 Lead 验证命令

主树整合修复后按 AGENTS.md 复核资源，逐项串行。定向单测建议放入以下对应文件并一并运行。保持同候选桌面和 Web 构建，确认有头前台实际 60 Hz 后运行原 V01。诊断轮与正式轮分目录。

~~~powershell
Set-Location -LiteralPath 'D:\Document\code\huhu'
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm.cmd exec vitest run plugins/tasks/test/tasks-module.test.tsx --maxWorkers=1
pnpm.cmd exec vitest run packages/workbench/test/reference-index.test.tsx --maxWorkers=1
pnpm.cmd exec vitest run packages/workbench/test/engine-client.test.ts --maxWorkers=1
pnpm.cmd exec vitest run packages/workbench/test/engine-reconnect.test.tsx --maxWorkers=1
pnpm.cmd exec vitest run packages/kernel/test/knowledge-access.test.ts --maxWorkers=1
$run = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-seven-integrated-verification\tasks\01-web' ('win-v01-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run
git -c core.symlinks=false rev-parse HEAD | Set-Content -Encoding UTF8 "$run\head"
git -c core.symlinks=false status --short | Set-Content -Encoding UTF8 "$run\changes"
$env:HUHU_UX12_MOTION = '1'
$env:HUHU_UX12_OUTPUT = Join-Path $run 'metrics'
pnpm.cmd e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Web 1280' --workers=1 --retries=0 --trace=off --output "$run\results" 2>&1 | Tee-Object -FilePath "$run\run.log"
~~~

另由 Lead 单独跑 tests/e2e/knowledge/governance.spec.ts 的「M03 Desktop、网页访问密钥、CLI 和 MCP 共用授权与撤回」。正式 V01 保持明暗两主题、三类各千条、预热和每动作 20 次、双编辑器可写、流水 1000 笔与明细表、收件 0 → 1 和缩窄返回、暗色 task-detail-close-2。按原规格核对反馈、呈现、边界帧、非 GC 长任务和样本完整性。不得插等待排空、删动作、放宽 4 s 或 30 s 门槛或混用两轮结果。

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-13-seven-integrated-verification/evidences/01-web.md)。
