# t1hf · task01 · A01 E2 长文未到达的只读诊断

**两轮打开均超时。40 个计划按键全部跳过，保存没有发起，长文输入 p95 为空。** 第二轮直达入口有效。最有依据的解释是旧版 Web 在恢复文件选择前等大列表，后续刷新继续与正文读取争用同一 Engine。探针把读完正文后才有的文件名当作首个定位条件，让大列表与正文读取共用了标题的 89 秒窗口。不能据此判定路由失效、单次 `notes.read` 用了 89 秒或富文本输入超标。建议保留原窗判定，在同一次真实打开中按目标请求、确认正文、挂载编辑器依次判定，沿用原打开总预算。

- **交回状态**　done，仅限只读顾问。`HC_TERMINAL_ID=t1hf`，已核对本机 Core、[topic](../topic.md)、[manifest](../manifest.tsv) 的 `t1hf / task01.md / active` 与[派发单](task01.md)。共享根为 `D:/Document/code/huhu/.agents/skills-hub/tools/herdr-core/2026-12-22-workbench-delivery-program`，单据和回执分别为其下 `t1hf/task01.md`、`t1hf/report01.md`。业务验收仍由 Lead 汇入 A 的 `evidences/01-perf-baselines-e1-e3.md`。
- **依据**　根 AGENTS、A `2026-12-22-product-perfection-overhaul` 的 `tasks/01-perf-baselines-e1-e3.md`、`spec.md:35–49`、`breakthrough.md:69–82`，以及[原驱动说明](../t1h1/report02.md)、[首审第 4 项与计时边界](../t1gy/report04.md)、[校准交接](../t1h3/report02.md)。按 dev-benchmark、dev-debug 和 dev-guardrails 核对原件。Modern Web Guidance 已通过本机缓存 CLI search / retrieve 核对输入、渲染和长任务的测量边界。

## 两轮原件与可比范围

主检出 `main @ a00bde66f9691d69227522265ed4734abd863f3b`。`git status --short --branch` 显示已有协调资料变动。`git diff --name-only v0.0.23 HEAD -- . ':(exclude).agents/**'` 为空，产品同 `81ed9dc1d`。两轮均为 Windows x64、Node 24.21.0、无头 Chromium 158.0.8127.18、DPR 1、ac / shared，按派单在独立桌面。Web 入口摘要 `77ac5510…`、235 个资源摘要 `7735a339…`、逻辑输入 `bceef959…` 一致。两轮都通过索引就绪、10,000 篇笔记、2,000 项任务及首尾预检。第二轮另有启动前磁盘清单 `72e68a58…`，12,000 个文件共 1,011,733 B。第一轮无此清单。摘要相同不能单独证明构建来源或缓存状态相同。

原件根 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/baselines/calibrated/e2/`，下文脚本相对此目录。用 `Get-Content -Encoding UTF8`、`ConvertFrom-Json` 按 `phase=editor`、`type=sample` 取事件，与 `report.json` 的 editor 阶段按序 `Compare-Object -Property name,status,wallMs,reason -SyncWindow 0`，两轮分别 32、36 条，差异均为 0。`Get-FileHash -Algorithm SHA256` 对比报告中 driver，首轮同级 `../old01-03-driver/` 9/9、次轮当前驱动 11/11 匹配（`editor.mjs` 摘要 `951e5baa23edcbe5…`）。交回前复核两份事件与两份 JSON，四个 SHA-256 均未变。

| 目录及原件指针 | editor 成功 / 普通失败 / 超时 / 跳过 | 实测窗口，单位 ms |
| --- | --- | --- |
| `old03-20261223T033816768Z-08f0876f`，`events.ndjson:1–26`，`report.json` 的首阶段 | 10 / 0 / 1 / 21 | 1280×800。Home 可见 42541.6649 成功，`editor.open` 169584.9582 超时。20 键和 persist 未到达 |
| `old04-editor-20261223T040900676Z-3d48b332`，`events.ndjson:1–61` 及后续 skipped、summary，`report.json` 的首阶段 | 12 / 0 / 1 / 23 | 1440×900、zh-CN。直达工作台 573.1254 成功，`locate` 89006.4654 超时，含失败诊断的 `editor.open` 89031.0699。焦点、20 键、persist、terminal 均未到达 |

两份报告均 `state=failed`、`fullReadback=false`，worker 退出 0 只说明流程收尾。两轮各有一次桌面主体的 50,000 B 预检读取成功，分别为 21.3861 和 12.2155 ms，不能替代 Web 读取。首轮的 sftp、watch 不计入此表。入口、视口、进程和预热不同，不能相减宣称提速。监控未记录资源停机，NTFS inode 无指标。

## 超时发生在哪一步

1. **首轮无法细分。** `../old01-03-driver/browser.mjs:15–35,48–66` 在同一 Engine 进程里处理 Playwright 路由、Home、Rail、全部、虚拟树行点击及正文等待。各动作默认 90 秒，`observations.mjs:30–47` 的 240 秒只在返回后判超限。缺各步事件，不能反推卡在哪次 click。`plugins/notes/src/ui/NoteExplorer.tsx:166–184` 和 `explorer/filesDeps.ts:114–135` 说明树还要加载真实目录。根文件数字前缀不保证已经挂载。第二轮直达已不点树，不能用其树行数倒推首轮。
2. **次轮壳已就绪。** 事件 38–48 的导航、会话、路由、工作台分别成功 386.25、83.23、1.13、102.10 ms。session 204、bootstrap 200 且库匹配、应用路由双向解析和去密钥确认，失败快照仍 `direct=true`、`allSelected=true`。`apps/web/src/main.tsx:189–192` 在持有 endpoint 时给工作台传 ready，`packages/workbench/src/shell/AppShell.tsx:646–649` 的状态可隐藏。探针 `editor.mjs:234–242` 只等它 attached。
3. **正文加载决定标题出现。** `plugins/notes/src/ui/NotesModule.tsx:248–265,361,400,633–648` 在 `notes.list(all)` 与 `vault.indexSnapshot` 都有 data 后才让 `useWebSelection` 恢复目标。`packages/workbench/src/state/web-location.ts:114–116,127–137` 注册时回放目标。命中才开 rich 文件标签。`documents/useDocumentSession.ts:70–114` 获取会话，`documents/DocumentSession.ts:444–451,503` 等正文与草稿再接纳，浏览器草稿可在正文后本地读取。`NoteDocument.tsx:74–75,326–360` 在 loaded 前只返回骨架或错误，之后才渲染 `note-document` 和 `.notes-filename`。本例根文件的 basename 等于完整路径，标题及 title 条件静态匹配。
4. **探针等待顺序把读前和读后混在一起。** `editor.mjs:243–257` 先等可见标题 89000 ms，外包 90000 ms，之后才进入 read。事件 50–53 的 `reason=timeout`、时长和缺少 read.begin 都指向内层 Playwright 等待。`observations.mjs:18–35,51–81` 的外层若超时会带 `editor-locate`，256000 ms 总限只在操作返回后检查。`run.mjs:227–245` 的 1800 秒 worker 截止未触发。诊断只见可见文档、阅读区、可编辑区、冲突条均为 0。未记录骨架或错误条，不能判为选择器错误或只读拒绝。

## 次轮的队列证据与最强假设

以事件 51 的失败快照为准。`editor.mjs:84–145` 中 `requests=15` 是已收头或请求失败的记录数，另有 14 项尚未见响应头，`decoding=0` 仅指探针监看的正文解码。以下为不同请求，存在重叠，不能累加。

| 已收响应头的请求 | Playwright 请求事件至响应头 | 浏览器 requestStart 前 | requestStart 至 responseStart |
| --- | ---: | ---: | ---: |
| 首个 vault.info | 20948.61 | 0.74 | 20940.59 |
| 后一项 settings.get | 21120.30 | 21085.97 | 22.67 |
| 首个 notes.list | 49568.81 | 21109.22 | 28449.00 |
| 最晚一项 other | 84339.74 | 49579.45 | 34751.89 |

- 表中单位均为 ms。`settings.get` 的长等待几乎都在发请求前，`vault.info` 恰好相反。前一段可能包含拦截调度和连接等待，后一段含传输、排队和服务处理。HTTP 200 仍需检查业务信封。`known` 漏掉 `vault.indexSnapshot`、`notes.tags`、`notes.folders` 等，不能把某个 other 直接改名。
- 从 `locate` 起算，`89006.4654 − ageMs` 得到又一项 vault.info 在 +20868.75、又一项 notes.list 在 +49543.14、knowledge.search 在 +84341.09、notes.read 在 **+84341.84** 被浏览器控制进程看到。最后一项只观察了 **4664.63 ms** 就截断，事件 54 再晚约 25 ms。`traffic` 内部算了 target，快照仅保留 kind 和 age。与 `NoteDocument.tsx:83`、`SourceMemories.tsx:9–25` 同步启动的知识检索符合打开文档时序，但还不能证明这一读已到服务端、命中目标或遭拒。`targetRead=false` 只表示没有核实成功。事件 57 的失败后回查仍是原 50,000 B、原摘要、版本未变，`diskMatch=false` 比较的是预期编辑后内容。
- **强旁证来自转发迟到。** `editor.mjs:43–59` 把浏览器放在独立子进程，事件仍经 Engine worker 转发。`observations.mjs:24` 记 sourceUtc，`run.mjs:73–74,213–215` 收到才记 utc。事件 42、46、50、51 的差分别为 20937、20924、20970、14781 ms。会话本身仅 83 ms，接收滞后却与首个 vault.info 等头同量级。浏览器控制器在工作，Engine 同步占用很可疑。IPC、系统调度和监督端也在差值内，缺逐请求服务区间和循环采样，不能认定单次阻塞时长。

**旧版为何会出现这种量级。** `apps/engine/src/boot.ts:369–370,733–769,936–946` 与 `public-host.ts:50–83` 让公开 Host 共用这个进程和 Dispatcher。`packages/kernel/src/server/web-sessions.ts:181–184` 的 Web 会话属于工作台，但 `knowledge-access.ts:139–143` 只把桌面本人视为 owner。即使没有知识发布，`plugins/notes/src/engine/knowledge/access.ts:48–54` 也提供 allowUnregistered。Web 路径检查因此可激活。`packages/kernel/src/knowledge-access.ts:187–232` 对路径执行同步 realpath、lstat，普通 Markdown 再经 `plugins/notes/src/engine/knowledge/document-policy.ts:52–57`、`knowledge/publication.ts:94–99` 和 `packages/vault/src/write.ts:67–75` 现场读字节、算摘要和检查内容。

- `packages/kernel/src/capabilities/vault.ts:113–119,171–178` 与 `packages/vault/src/index/vault-index.ts:400–416` 解释了 vault.info 按文件、笔记各遍历一次，notes.tags 也按笔记检查。`plugins/notes/src/engine/index.ts:616,788–789` 绑定列表和标签。`packages/kernel/src/dispatcher.ts:157–164,195–203,549,681–704` 在 execute 与 dispatch 都投影，`knowledge-access.ts:304–328,344–351` 对数组和 entries 再逐条核权。正常全可见路径上，notes.list 可走两遍，indexSnapshot 还含处理函数自己的一遍。万篇下有多轮同步访问，检查次数是源码推断，未实测各段占比。
- `packages/workbench/src/engine-client/client.ts:187–194` 收到 WS hello 即报 connected，`react.tsx:50–54,76–82` 触发刷新，`query.ts:70–105` 对尚在读取的活动查询安排完成后补刷。重复请求紧随首批完成，与此机制吻合。原件无 hello 时刻，不能排除其他失效或重挂载。保存还会发 fileChanged，Web 的 noteIndex 可能被去掉并引发广泛刷新（`dispatcher.ts:184–190`、`query.ts:167–170,194–196`）。后续读回也要区分排队和写失败。

## 键入与保存的可达性

静态链路成立，两轮都没走到这里。以下是下一轮的判据。

- **文档与标记。** 两版 `engine.mjs:9–16` 一致。按常量在内存独立复算，780 段、末段 46 个 a 加 `E2EndOfDocument`，末尾一个 LF，共 26,600 个 UTF-16 码元。`NoteDocument.tsx:26,108,217–225` 默认 live，未到 256 Ki 字符的切源码阈值。`packages/editor/src/vendor/open-knowledge/core/src/extensions/shared.ts:62–64` 关闭自动尾段，`markdown/doc-edge-blank-runs.ts:33–46` 单个 LF 不产生尾空段。富文本期望首个 h1 为 `E2LongDocument`、末段 p 以尾标记结束。`editor.mjs:250–268` 还假定整棵 textContent 首尾无装饰、光标落在单一文本节点末端。建议同时记录首标题、末段、整棵首尾和选区的布尔结果。可借 `../e13/hosts.mjs:259–264,303–312` 用 Range 核到真实段尾，避免文本节点切分误判。验证同一文档、唯一可见可编辑区、手动保存按钮、无覆盖及冲突。禁止强点、改 DOM、切源码或换目标。
- **20 键。** `editor.mjs:156–189,258–282` 点击尾段、Ctrl+End 后逐键 press a 至 t。保留可信 keydown、可信 insertText 及字符、上一步和本步完整尾串、文档可见、帧后确认与无提前保存。主值 domMs 从浏览器 keydown 监听开始，到 input 与预期尾串都被观察到。首个 mutation、input、帧后代理、控制器往返分列，不当作 INP。失败保留首个键序号与各条件真假，区分 5 秒等帧、6.5 秒操作上限与校验失败。
- **一次写入与两次回读。** `NoteDocument.tsx:229–238,311–316,486–495,525–538`、`documents/DocumentSession.ts:528–553,629–676,956–972` 支持 dirty → Ctrl+S → flush → notes.save。`plugins/notes/src/engine/index.ts:175–183,675–690` 返回 version。按 `editor.mjs:11–31,49–76,283–299` 校验原路径、expectedVersion、精确全文、唯一请求及新版本、saved，再由独立桌面 API 与磁盘逐字节核对，关闭浏览器后再核一遍。以 `packages/vault/src/write.ts:17–22` 的 SHA-256 前 16 位为版本。原文 `6756cdef56ba3e1c` 与事件 32 吻合，20 个 ASCII 字符插在最后 LF 前应为 **50,020 B、`d2a886f7b162b7a8`**，这是预期值。不能 trim、统一换行或放宽回执。59 秒等回执和 15 秒等 saved 共用外层 60 秒，回读 IPC 另限 65 秒。分别标记已派发、已获回执、UI 已保存、回读已开始及完成。未知写入按原业务标识、路径及版本核实，保留原会话的回执和读回证据，绝不再按一次或换键重发。不要假定普通 notes.save 一定有持久意图回执。

## 交给 Lead 的最小判别方案与止损

1. **只做一轮同规模 editor 诊断。** 冻结 old03、old04 的脚本和原件，新标签新目录。沿用 old04 的真实直达、同 SHA Web 构建、手动保存、权限、插件、预检顺序、缓存状态、视口、浏览器和隔离条件。保留网络防外发与 WS。禁止代答、阻断补刷、改用桌面主体编辑或缩库。只调整临时驱动的观察和阶段划分，产品保持原样。
2. **一次导航，全程记录，不重开。** 从导航前持续记录请求序号、同目标布尔值、白名单能力（补 indexSnapshot、tags、folders、hidden.get、vault.location）、WS hello、请求事件、响应头、完成、HTTP 与业务成功及固定错误分类。两份列表只留数量和含目标布尔值。以首个有效数据恢复为准，补刷另编号。沿用 `engine.mjs:157–170` 的 20 ms 心跳在 Engine 记录真实相邻间隔和超额，保留跨结束尾拍。浏览器控制进程也记心跳和来源时钟，页面按支持情况记 longtask、可见性和骨架。诊断轮可在临时 worker 对 `boot` 返回的同一个 dispatcher.call 用只计时的透传观测，按原请求在内存关联收发，原参数、身份、返回、异常不变，结束撤去。只记阶段、相对时间、次数、长度或布尔值，不存标识、正文、原始 URL、头、帧内容、令牌、真实路径或堆栈。
3. **重新分配原 256 秒打开预算。** 用客户端单调钟和主动硬截止。以工作台确认作零点，首个区间等匹配的目标读请求（在 `editor.mjs:104–109` 记 target=true 的首次时间），第二个等它的成功信封及原文版本，随后等同目标标题和可编辑区，再核标记。建议依次最多 90、90、60、15 秒，均受同一总限约束。照次轮时序，首段约 84.34 秒能见到一笔待读请求，只有路径匹配才进入第二段。请求和 DOM 事件先监听后消费，保留更早的命中。在原 +89 秒单列标题是否可见、在途年龄与未到达阶段，提前完成也保留原时刻。原窗作为独立结果保存，切勿把同一失败样本改判为成功。若错过原窗，只能在独立的热操作口径记录之后实际完成的 20 键与回读，原窗仍记未达。避免用全局 networkidle 或固定睡眠挑选有利时机。
4. **按首个分叉停止。** 列表没回齐且 Engine 心跳长缺口与大请求执行重叠，优先查同步核权及补刷。Engine 连续有拍、浏览器 requestStart 前长等且调用迟入，查路由拦截、连接和资源排队。两表均含目标而迟迟无匹配读，查 active、选择恢复或显式拒绝。读成功仍无标题，查草稿、会话接纳、错误与挂载。标题有而无可编辑区，再查懒加载、模式与布局。任一确定性错误、预算耗尽、首个错误键、冲突或未知写入即停止该路径，只读核实并收尾。若仍未达，交回首个缺失事件和同窗证据，不续加超时。
5. **正式比较另采。** Lead 经共享 slot、lead-run.py、Windows 独立桌面串行运行。启动前 RAM ≥20 GiB，各卷按驱动含预留 ≥41 GiB、占用 ≤85%，运行中 RAM <6 GiB、卷余量 <40 GiB、占用超限、OOM 或监控丢失即停，清理未确认不继续。剥离诊断开销后冻结同版驱动，两侧同条件交错取样。Web 编辑与五档受限工具分组，单列打开、首次可编、按键、保存、回读和各自分母。保留 `run.mjs:126–171` 资格门槛，20 键、persist、terminal 全成并无失败或中止才认 `fullReadback` 和 `typingVerified`。按成功原值升序 `ceil(n×p)−1`，20 键的 p95 为第 19 个，空集 null。5 轮仅探查，正式补尾部样本，逐轮列范围、成功、失败、超时和跳过。当前不足以判定 M2 的 12 ms 目标或签收 A01。

本会话只读分析既有证据，未派发、实跑、启动服务或浏览器、修改产品、探针、原件、配置、测试、Git 或协调清单。没有本任务运行中的验证或后台进程。唯一交回为本报告。

## Lead 验收

2026-12-23 12:30 Windows 已核对两次失败、第一次与第二次不同入口及事件次序，接收诊断。保留 89 秒旧窗与总预算，后续只在独立诊断中拆开读请求、匹配正文和编辑区，暂不签收性能。