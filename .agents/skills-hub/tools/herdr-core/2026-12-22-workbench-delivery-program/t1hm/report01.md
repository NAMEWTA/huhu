# t1hm · A01 E1 两宿主资产诊断

**建议保留 d4 的两条 Desktop 诊断结果，只补一次旧侧 Web 直达 Notes。** 第一个要判别的条件是 d4 `assets.mjs` 第 226 行的 `only.duration > 0`，其次是第 225 行的 `only.transfer > 0`。原件能定位到第 223–227 行的联合条件，无法还原其中哪一项为假。Worker 的构建身份已定位，实际响应体、传输量和耗时仍待取证。两次 Notes 失败均保留。

## 已证实

Windows，已先核对 Git 状态、`HC_TERMINAL_ID=t1hm`、topic、manifest、本单、根指令及指定技能。已用缓存执行 Modern Web Guidance 的 search 和 retrieve。依据整合树 `5f879b47e0` 的 A01、A14 原票、规格第三节、E1 实验及 t1hc 第 1 份、t1hd 第 4 份回执。旧侧主检出与四批原件均为 `5f5fa7f6cecb15609a3e9a7599255bdebe990d69`，与 `81ed9dc1d` 的产品差异为空。Desktop 构建记录为 v0.0.23 / `f5f3dffdc`。按 `common.mjs` 92–123 的顺序读得 Desktop、Web 产物摘要前缀分别为 `58d0cbf20170`、`f03737336840`，九文件驱动为 `8eade22daa29`、`5f071edf9ba9`，与对应原件相符。四批均 stable。Web 摘要只标识产物，不能由桌面构建记录推定 Web 的构建提交。

只读 2026-12-23 以下四份 assets 原件。均为 diagnostic、每场景 1 次、L1 有库 200 篇、无库 0 篇、交流电、忙碌、申报 100 Hz，Node 24.21.0、Playwright 1.65.0。桌面独立桌面 Electron 44.9.1 / Chromium 152，Web 无头 Chromium 158.0.8127.18。表中请求为全窗已入账的 JS、CSS、字体，均有 `body-equals-build`。

| UTC 起始 | 版本与宿主 | 适用场景 | 成功 / 失败 / 超时 | 关键覆盖 |
|---|---|---|---|---|
| 04:53:28.069 | e13 Desktop | 无库、Home | 0 / 2 / 0 | 33、35 条均缺对应 RT，均在资产核算失败 |
| 04:54:07.974 | e13 Web | 登录、Home、Notes | 2 / 1 / 0 | 36、35 条通过。Notes 只记 63 条，另有 1 条未归属脚本和 1 条未配对 RT |
| 04:58:54.385 | d4 Desktop | 无库、Home | 2 / 0 / 0 | 33、35 条均通过，`cdpOnly=true`，`resourceTimingComplete=false` |
| 04:59:45.467 | d4 Web | 仅 Notes | 0 / 1 / 0 | 同样 63 条及两项缺配，`workerBootstraps=0` |

四条失败均为 `asset-accounting / incomplete-loaded-assets`。四条成功均 eligible。Desktop 登录、直达 Notes 和 Web 无库在选全场景时为不适用，d4 Web 仅预排 Notes。上述为分次诊断，原失败不改判，不合并不同驱动求分位。

### Desktop

旧端 `index.ts` 342–352 由 `huhu-app` 协议处理本地渲染文件。探针在暖主进程上另做禁缓存重导航。无库、Home 的页面 RT 总条目分别是 0、19，**两者匹配资产的条目都是 0**。首版第 238 行要求无一缺失。d4 第 247–295 行只对桌面非空资产集全缺 RT 开例外，仍要求目标 frame 和 loader、窗内完成、200、无失败、缓存或重定向、逐体与构建相等、非负时长及有限 CDP 编码量，且无未归属、反向缺配、缓冲溢出或字体缺口。部分缺失、弱等长和 Web 均不适用。

两条入口 JS 各 2,018,131 B（逐文件 gzip 9），CSS 各 695,099 B，入口字体依次 423,684、611,008 B。无库操作阶段还取了 58,428 B 字体。全窗 CDP 编码量依次 10,065,200、10,194,096 B，RT transfer、encoded、decoded 汇总均为 null。空分桶的求和 0 不能解释为传输实测值。可保留为该协议下的实取资产诊断，不能外推为冷进程启动、完整 RT 或线上流量。

### Web Notes

- 两次均达到编辑器并点击获焦，路径、库和插件回查通过，4 项启用且 active、6 项禁用且 inactive。各有 48 JS、4 CSS、11 字体，已入账 63 条全在入口，均有对应 RT。两次各另见一条未完成标记的 Fetch 404，分类不属这三类，不能据此解释脚本缺配或声称所有网络均成功。
- 首版按 frame 和 loader 排除该 Script。d4 第 94–105、174–176、213–245 行新增本页 Worker 事件、RT 状态和分支。两次额外 Script 的 CDP 发起时刻分别为 3,742.379、3,671.929 ms，均早于 ready 的 4,088.986、4,020.439 ms。d4 确认为同 frame、空 loader、同源 GET，精确 URL 对应 1 个 Worker 事件和 1 条未消费的页面 RT，initiator 为 other，RT 200，decoded 与构建均 179 B。页面 CDP 快照未见状态和完成，也未报失败。首版未记键，只能说现象一致。
- 按第 11–15、219 行对构建相对键取 SHA-256 前 16 位，Web 601 个文件中仅 `awareness-heartbeat.worker-BoP2qet0.js` 命中 `8882f5919f6f7a74`。这是文件键摘要。构建内容 SHA-256 为 `c6a21aece922562d3c3b25fc652be0056862cfc04c5de92cda4f45629f16cbd6`，179 B，离线 gzip 9 为 149 B。唯一引用它的 rich 分块键 `08734c66be2082c4` 在两次 Notes 入口均已逐体核准。**不能把 179 或 149 加回旧样本当作已核准流量。**
- `TiptapEditor.tsx` 1270–1285 在活动文档有 awareness 时启动单例。依次见 `awareness-heartbeat-runtime.ts` 6–15、25–30，`awareness-heartbeat.ts` 1–3、28–32 及 `awareness-heartbeat.worker.ts` 1–22。模块 Worker 源码导入 15 秒常量，类型导入不产生运行时请求。该 Web 产物已内联常量，仅定时发消息，无独立导入、子 Worker 或取数调用。不能把源码依赖、已有父块或另一个宿主的 580 B 产物重复计入。

## 推断与可证伪点

1. d4 的 `offDocument` 没有 `liveAtEnd` 字段。第 228–230 行即使求值失败也会写 false。本轮走到第 313 行且 `unscoped=1`，可定位在求值之前。第 244 行跳过后未消费这条 RT，第 276–280 行又按脚本扩展名计反向缺配。两项计数可由同一个事件解释，不能算两次下载。sameFrame、noLoader 现在只记入观察，尚未参与放行。
2. **首疑 RT 时长非正。** 对应 Chromium 版本的[模块 Worker 加载分支](https://github.com/chromium/chromium/blob/158.0.8127.18/third_party/blink/renderer/core/loader/modulescript/worker_module_script_fetcher.cc#L50-L72)接到已取回响应头的主脚本参数后，才在 [WorkerMainScriptLoader](https://github.com/chromium/chromium/blob/158.0.8127.18/third_party/blink/renderer/platform/loader/fetch/url_loader/worker_main_script_loader.cc#L38-L84) 第 48 行取当前时刻为起点。该文件第 154–176 行用网络完成时间作终点并标为 other。[资源计时条目](https://github.com/chromium/chromium/blob/158.0.8127.18/third_party/blink/renderer/core/timing/performance_resource_timing.cc#L89-L108)交给 [PerformanceEntry](https://github.com/chromium/chromium/blob/158.0.8127.18/third_party/blink/renderer/core/timing/performance_entry.cc#L45-L54) 作差。很小的回环响应可能在 Worker 接手前已完成，因而 duration 可负或为零。原件未保留该值。即便为正，页面 CDP 发起点加上另一起点的 RT duration 也不能证明真实结束时刻。
3. 若 duration 为正，再看 transfer 是否为零或不可用。[Resource Timing](https://w3c.github.io/resource-timing/#dom-performanceresourcetiming-transfersize) 区分缓存、验证和编码体积，不能从状态 200 或 decoded 179 推算。原件还缺 `q.cached`、`q.redirected`、同 URL 请求总数及核算瞬间的结束态。d4 快照在 trace 排空前生成，后续回调仍可改写请求。1 个 Worker 和 1 条未消费 RT 不能代替请求唯一性。尾窗终点 7,087.207 ms，距发起约 3,415 ms，单纯越窗排在后面。

## 给 Lead 的最小判别

1. **一次、只加观测、保留原判。** 新目录留证，由 Lead 按资源与单槽规则串行执行 `--host web --suite assets --case notes --tier L1 --mode diagnostic --runs 1`。固定旧构建、会话预置、夹具、插件、视口、负载及原禁缓存策略，不清系统缓存，不另发 GET、HEAD，不预热、不延窗、不挑成功轮。沿用文档 CDP 起点、ready、获焦确认、3 秒尾窗及字体就绪。保留原失败与新摘要，不重跑已过入口。
2. **在短路之前一次写齐。** 对这一候选记录逐条件布尔值和全部失败项。保留发起、快照、核算时刻，精确同 URL 的请求和 RT 总数、未消费数、重定向链、缓存来源、失败或完成、状态、Worker 创建和关闭、与本页及目标匹配结果。RT 同记 startTime、responseEnd、duration 原值、transferSize、encodedBodySize、decodedBodySize、responseStatus、deliveryType 与同页 end mark。缺值、0、负值分开。把存活检查移出短路作独立观察，限定超时，区分已关闭、求值报错、地址不符和未执行。只落摘要、数值和原因码。
3. **同轮被动取证。** 导航前挂本页 Worker 与 Playwright 请求、响应、完成、失败事件，按原请求对象配对。若需逐体证明，同轮观察关联的专用 Worker target。该版本[父侧请求](https://github.com/chromium/chromium/blob/158.0.8127.18/content/browser/devtools/devtools_instrumentation.cc#L2796-L2836)使用 Worker 标识和空 loader，[Worker 主资源标识](https://github.com/chromium/chromium/blob/158.0.8127.18/third_party/blink/renderer/core/inspector/identifiers_factory.cc#L48-L56)可跨目标核对。核实父 frame、专用 target、原请求 ID 和完整同源 URL 一一对应，把父侧发起和子侧响应、完成合成一行。只在实际持有响应的 CDP 会话按原 ID 用 `Network.getResponseBody`，内存逐字节比对后丢弃。Playwright 1.65.0 `coreBundle.js` 39615–39635、38098–38111、38158–38203 已有跨会话处理，但 `response.body()` 遇空体且预期有长度时对 script 可能触发 `Network.loadNetworkResource` 补取，故避开。无需为判别暂停 Worker 或重发请求。
4. **判定与记账。** 若仅时长异常，保留原值和异常原因。用同一单调时钟下实际 CDP 发起与完成定窗，独立核对页面 RT 的 responseEnd 与同页 end mark。仅有上界就写上界，无法证明时长则为 null。不取绝对值、不补零、不把活到核算时刻当作窗内完成。已真实完成的子侧事件应加强证据，勿因页面分支要求 `!q.end` 而丢弃。若 transfer 为零或不可知，保留原值和缓存证据，不能按解码长度折算传输。身份歧义、失败、缓存、重定向、越窗、体不符或覆盖不明仍阻断。等长只列弱证，不能升级为响应体相同。
5. 本体按父侧发起归入口一次，依赖按 Worker 自己的 Network 和资源时间线逐请求另列，核对静态及动态导入、子目标、丢失和溢出。Worker 的时间原点单独对齐。双侧都看到的同一请求只计一次，真实重复请求保留。本构建可写“无独立导入”，未观测子目标时运行时依赖覆盖保留未知。解析轨迹目前只含渲染主线程，Worker 解析另列未知。两端均无对应 Vite 清单，禁用插件独占与共享继续为 null。A14 正式对照须固定同一驱动重取双侧，不据这四批宣布达标或提速。

本单仅作只读分析，未派发，未执行任何验证、采样、安装、浏览器或构建。无本单在跑任务。未改产品、脚本、原件、Git 或协调清单，仅写本回执。
