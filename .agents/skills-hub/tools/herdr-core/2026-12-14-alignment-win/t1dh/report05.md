# 派发回执

- 共享根 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win
- terminal_address — t1dh（Windows 本机默认 Core，外部 Lead）
- task — task05.md
- 任务文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dh\task05.md
- 回执文件 — D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-14-alignment-win\t1dh\report05.md
- 业务验收报告 — 主树 .agents/skills-hub/dev/changes/2026-12-13-seven-integrated-verification/evidences/01-web.md，留给 Lead，未改写。
- 执行结果 — done（实现和单测已提交，未运行，待 Lead 验收）

## 成果与运行指针

工作目录 D:\Document\code\huhu\temp\skills-hub\worktree\alignment-wiki，分支 alignment/wiki。父提交 a91ae144f3dd77c8b1aafb965d33ae99eb422caf，交付提交 f03707e9ce88bb11a8ef441281565c8faba48f90。仅列名提交以下五个文件，提交后 git -c core.symlinks=false status -sb 未列出工作区改动。终端交回，无附件。未合并、推送或清理。

### 依据与选择

对照共享根 t1dg/report04.md 和主树 2026-12-13-seven-integrated-verification 的 tasks/01-web.md 与同名证据。既有运行目录为 D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-seven-integrated-verification\tasks\01-web\win-calls-2cdef183f，参见 run.log 和 metrics/web-1280-1797249392339-26212/calls.json。首开富文本约 1967 ms，messages 和 dist 约 3780 ms，期间 vault.indexSnapshot 用时 1651 ms。task-detail-open-0 未在原 4 s 内稳定。这组旧记录只能说明时间重叠，未单独证明索引是全部延迟的原因。

按主树 zh-modern-web-guidance 执行 search 和 retrieve，参考 Modern Web Guidance 的 js/performance/deprioritize-background-fetches。这里用编辑器已有的就绪回调选择请求时机，保留原资源加载路径、请求信号与 React Query 的过期策略。未引入浏览器特定调度 API、额外依赖或跨连接 Promise 表。

### 改动文件与边界

- plugins/tasks/src/ui/TasksModule.tsx 按当前面板活动状态包裹 TasksWorkbench。关闭详情、切换任务不卸下作用域，后台面板或离开工作台释放观察者。
- plugins/tasks/src/ui/TaskReferences.tsx 只对当前库、vault.indexSnapshot、空输入添加 enabled 为 false 的 useCapability 观察者。无富文本消费者时不预取。编辑器离开时允许已发出的同键查询继续，不使查询保持活跃。普通失效、进行中变更的后继刷新和增量更新继续走 workbench 原逻辑。会话中断或 engine.closing 停止订阅。同库更换 EngineClient 时先解除旧观察，再重置这一个精确键。策略变化重置索引，浏览器重同步移除查询后按查询哈希重新挂接订阅。搜索函数保持稳定，订阅释放时清空候选。未改后端、权限判断、提醒、动效、时限或 E2E。
- plugins/tasks/src/ui/compact.tsx 可写输入框在 onPort 收到非空端口后挂载 useReferenceIndex 订阅，继续转发端口与断开回调。订阅独立于编辑器，缓存更新可传回双链候选和 @ 搜索。只读富文本不等待端口，原轻量阅读路径保留。工作台外的运行结果没有保留请求的观察者。
- plugins/tasks/test/task-references.test.tsx 新增五组受控延时挂载用例，使用真实 EngineProvider、QueryClient、useCapability 和 useReferenceIndex，替换网络、事件传输和编辑器外壳。覆盖就绪前零请求、双输入框同读、换行复用、已挂载更新、只读打开、过期刷新、连续失效、无读者时标陈旧、提醒隔离、显式取消、后台与卸载、移除重订阅、策略变化、同库不同会话和连接、冻结及关闭、旧结果迟到。
- plugins/tasks/test/tasks-module.test.tsx 补齐既有组件测试中的端点、代际、事件和查询缓存替身。保留只读纯文本与 wiki 链接断言。

## 阻碍与接续

### 剩余缺口

无提交阻碍。活动工作台内的禁用观察者会延长该索引缓存的驻留期。若另有同键消费者，离开 Tasks 只释放本模块观察者。请在大库检查驻留、切后台和离开后的请求情况。只读富文本可独立发起首读。受控挂载不模拟真实编辑器资源、服务端投影或同源请求排队，不能据此认定 V01 已过。请复核首个非空端口相对 messages、dist 和索引的时序，比较连续开关的索引发出数、取消数及后续账本等待。若仍超时，单列其他能力及服务端耗时。诊断与验收分目录，勿混用样本。

### 未运行项

按 task05 的验证额度约定，本终端未运行任何验证，包括新增及既有单测、类型检查、lint、构建、E2E、权限回归、性能采样和视觉取证，未安装依赖。未产生新测量或通过结论。

### 待 Lead 验证命令

整合后由 Lead 按主树 AGENTS.md 核对资源及独占额度，每次一个文件串行执行。V01 使用同一候选版本的桌面与 Web 产物及原有头前台 60 Hz 条件。保留原工作负载、动作次数和时限。另按原票复核 M03 授权与撤回。

~~~powershell
Set-Location -LiteralPath 'D:\Document\code\huhu'
$env:TEMP = $env:TMP = 'D:\huhu-win-1214-1bcfae9'
$env:NPM_CONFIG_CACHE = 'D:\Document\code\huhu\temp\npm-cache'
pnpm.cmd exec vitest run plugins/tasks/test/task-references.test.tsx --maxWorkers=1
pnpm.cmd exec vitest run plugins/tasks/test/tasks-module.test.tsx --maxWorkers=1
pnpm.cmd exec vitest run packages/workbench/test/reference-index.test.tsx --maxWorkers=1
pnpm.cmd exec vitest run packages/workbench/test/engine-client.test.ts --maxWorkers=1
pnpm.cmd exec vitest run packages/workbench/test/engine-reconnect.test.tsx --maxWorkers=1
pnpm.cmd exec vitest run packages/kernel/test/knowledge-access.test.ts --maxWorkers=1
pnpm.cmd e2e tests/e2e/knowledge/governance.spec.ts -g 'M03 Desktop、网页访问密钥、CLI 和 MCP 共用授权与撤回' --workers=1
$run = Join-Path 'D:\Document\code\huhu\temp\skills-hub\dev\2026-12-13-seven-integrated-verification\tasks\01-web' ('win-v01-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run
git -c core.symlinks=false rev-parse HEAD | Set-Content -Encoding UTF8 "$run\head"
git -c core.symlinks=false status --short | Set-Content -Encoding UTF8 "$run\changes"
$env:HUHU_UX12_MOTION = '1'
$env:HUHU_UX12_OUTPUT = Join-Path $run 'metrics'
pnpm.cmd e2e tests/e2e/workflows/ux-motion-budget.spec.ts -g 'UX12 Web 1280' --workers=1 --retries=0 --trace=off --output "$run\results" 2>&1 | Tee-Object -FilePath "$run\run.log"
~~~

## Lead 验收


Lead 已核实任务和源码交回，验证及余项跟踪见 [同名报告](../../../../dev/changes/2026-12-13-seven-integrated-verification/evidences/01-web.md)。
