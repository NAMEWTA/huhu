# A13 草稿与主页第四轮独立复审 · t1hd

**REQUEST_CHANGES。原 B5 双页丢稿、M1 预览丢输入、M2 回退丢核对上下文均有针对性修正。仍有 1 项 Major 直接回归，建议只退回 Web 退出失败恢复。** 登录时草稿范围只要枚举失败一次，即使存储恢复、当前页从未编辑，也无法在该页重试退出。以下为固定提交的静态判断，未在浏览器实跑。

| 轴 | 裁定 | 理由 |
| --- | --- | --- |
| 规格 | B5 原交错关闭，失败恢复未通过。M1、M2 所审路径静态通过 | 必要稿不全时阻止退出合理。故障消失后用户仍不能重新核实并退出，服务器会话未收到注销请求。 |
| 项目规范 | 请求修改 | 未发现越界修改引擎契约、旧格式兼容或删减原场景。根 AGENTS 要求保留已有入口和实际操作，存储层测试用重新初始化代替了用户能够执行的重试。 |

## Major · 登录枚举短暂失败后，确认退出一直被拒绝

**最小交错**。同一有效 Web 登录，草稿范围内无记录，存储中只有一条无关记录。登录初始化时让第一次枚举的 `Storage.key` 抛错，随即恢复。无需第二页、脏稿、网络故障或撤权。打开设置的退出框，确认，关闭再开并重试。

1. `apps/web/src/main.tsx:112–139` 仍挂载工作台。`packages/workbench/src/state/browser-drafts.ts:97–101,123–138` 在枚举前设 `indexedScope=false`，捕获异常只累计错误，只有成功切入范围才能置回 true。此时同一页的存储读写也会在 47–56 行被拒。
2. `main.tsx:230–238,287–298` 两次走封存。即使没有登记任何脏文档，`state/flushers.ts:77–87` 通过，`browser-drafts.ts:160–168` 仍直接抛错，根本不再接触已经恢复的存储。`session-screen.tsx:176–200,227` 显示数量未知，确认只返回错误。不会到达 `main.tsx:264` 的 DELETE，也不会进入 299–313 行已隔离后的重试界面。
3. `main.tsx:97–110,175–228` 的同身份复核、重新可见和网络重连都不会重建索引。正常切回非空范围只在认证初始化。刷新并重新初始化可能恢复，但有输入时不能把刷新当作安全重试。这里能确认的是**本页无法主动注销**，没有证据表明发生泄漏、错删或服务端拒绝。
4. 对照父提交同文件 `switchBrowserDraftScope` 与 `main.tsx:290–299`，旧实现也可能枚举失败，但确认只检查本轮检查点及其新增错误。在上述无稿条件下可发送 DELETE。本轮新增持久失败标志和每次强制封存共同造成回归。故障期间禁止把未知范围当空集仍应保留。

**最小修正与验证**。为当前端点、当前代次提供能从退出界面到达的重新核实路径。先覆盖存储恢复且本范围确实为空的情形，再覆盖期间 B 新写 k2 的情形。不得直接重置所有权，把 B 后写收作 A 可清除的稿。未能证明完整时继续明示失败，禁止部分下载或清除。不要跳过脏稿检查。

`packages/workbench/test/browser-drafts.test.ts:58–74` 已构造一次枚举失败并恢复，但第 72 行由测试直接调用 `switchBrowserDraftScope(owner)`。建议在 `packages/workbench-app/test/web-logout.test.tsx` 挂真实 BrowserRoot，按上述步骤注入故障。故障持续时断言零 DELETE、零下载、原页仍在。恢复后只操作界面，不重挂、不调用底层切换，空范围应恰好一次 DELETE，204 后撤树并显示登录页。另测 B 新写、A 仍脏和换身份，确保同一恢复路径不扩大删除权限、不漏 A、不复用旧授权。现有 417 例不能证明这个入口。

## 原三项与测试判别力

下文 W 为 `packages/workbench/src`，H 为 W 下 `home`，N 为 `plugins/notes/src/ui/documents`，T 为 `packages/workbench-app/test`，E 为 `tests/e2e/workflows`。行号指目标提交。

### B5 · A1 与 B2 分开处置

- 登录范围取库与 draftScopeId，页内集合收录初始化时可见版本及本页后写。物理键每写新建，笔记版本另计。A 写 A1、开退出框，B 此后才初始化并恢复 k1，改 B2 创建 k2、退掉 k1。A 不会因 B 后写而接管 k2。若两页都在 k1 之前初始化，就缺少这个退键前提。见 W/state/browser-drafts.ts:31–94,123–151。
- N/useDocumentSession.ts:121–129、DocumentSession.ts:425–486,542–559,1293–1320 与 browser-note-draft.ts:7–51 连到真实检查点。显式检查启动编辑桥排空，有在途写或未保存正文时复核访问资格、已加载状态、版本、正文、基线及未知结果与提交匹配标记。精确副本复用，缺失补写独立版本并回读，更新缓冲区引用。损坏、歧义、版本不符或资格未定不能当成功。依赖当前桥在排空启动时同步交付输入，未证明任意异步编辑器都能赶上。
- 打开、确认前、隔离撤树前各取一次。W/state/browser-drafts.ts:160–187 逐一核对必要键及原始字符串，无关稿不能掩盖缺失。Web main.tsx:73–96,230–298 中预检失败不发送。先失效则冻结范围并同步撤树，末次捕获失败明确不下载、不清除。确认后导出只含 A1，保留可有 A1 与 B2，清除按代次和原值只删捕获的 A，B2 留存。已确认后的本地重试不再发 DELETE。保证止于核实过的快照，Web Storage 没有跨页事务，登录前已存在的稿也不具备永久独占所有权。
- T/web-logout.test.tsx:269–435 用独立模块共享存储，实接笔记会话和退出根组件，断言 k1 消失、A 仍脏、k2 原值、Blob 内外两层、在途与提交后再编辑、配额失败、重登冲突或单稿恢复、无额外保存。存储测试 40–56 行另在核验和取值之间删键、替换、换代。E/keepalive-web-drafts.spec.ts:57–146 四例走同一浏览器上下文、真实编辑与退出，检查下载、磁盘原文和保存次数。“等待响应”停在路由放行 DELETE **之前**，能区分预检后换版，不能证明服务器已经注销后的所有时序。

### M1 · 预览取消与添加重试

- H/HomeModule.tsx:59–85,177–190 与 HabitsCard.tsx:19–173 将标题、原添加键、原实例、忙态与保护登记放在当前首页。Dashboard.tsx:271–282,425–465 隐藏或恢复默认仍会卸载卡片内容。取消后原实例重取输入，新实例不能接手。H/useDashboard.ts:194–208,390–404 对布局保存和恢复提交都检查未结习惯。忙时不能重复添加或放弃，旧成功只清同一稿，失败保留，实际编辑才换键。勾选和延迟删除仍受保护，卸载取消计时与登记。未跨客户端或撤权持久保存。
- T/keepalive-business.test.tsx:595–750 先输入或先失败，再真正移除内容、取消并重查已连接表单。第五页被挡、取消回访与保存释放可区分只保留 DOM 和真实保护，校验两次添加同键同体、迟到成功、新输入和撤权。替换实例另有 Hook 级对照。W/engine-client/client.ts:259–274 区分传输请求号与业务键。`packages/kernel/test/ws-snapshot.test.ts:226–266` 经 Dispatcher、IdempotencyStore 和 HomeStore 在成功后模拟响应丢失，换请求号沿原键再调，处理与事件各一次，回读同一 ID。
- E/keepalive-lru-settle.spec.ts:39–105 三例走桌面卡片，丢响应分支先取到成功再中断，检查原键、请求体与独立查询仅一项。这里只往返设置、插件和首页，未把这三例计为四槽满员实测。未评判一般外部布局替换或跨身份恢复。

### M2 · 同代回退与明确撤权

- W/engine-client/client.ts:402–437、react.tsx:66–94,126–195 和 H/dashboard-session.ts:88–181 将同代 history-gap 与清敏边界分开。先撤旧展示和缓存，未结稿与提交信息只封存在原客户端。身份变更、跨库、跨代、缺能力、明确拒绝或两份水印有效且可信原件确认为只读，均销毁。旧核实请求由取消信号及封存对象隔离。
- `packages/kernel/src/capabilities/home-dashboard.ts:66–106` 的非 ENOENT 读取异常可返回成功但不可写的 unreadable。此次先查目录和原件同代且序号均不落后，再认 stored/default。离线、缺水印、落后、unreadable、invalid、unrecognized 保持封存和离开保护，不能用占位板覆盖基线。手动核实同版恢复，异版未结草稿进入比较。
- H/dashboard-session.ts:46–84、useDashboard.ts:73–109,132–165,200–311 与 Dashboard.tsx:297–306 保留核对入口。首次复核解除封存，后续按原能力与意图键或仅有的操作号查回执。已知号查无、错号或未终结不能当成功。无已知号且查无记录仍需比对基线和提交方式，允许用户沿原键再试，不自动重发。终态还要读取当前布局。
- T/keepalive-business.test.tsx:752–1056 有 19 种受控缺口与两种完整首页路径，检查旧内容、Portal、缓存、离开保护、重试、冲突、撤权及一次写入。E/keepalive-web-drafts.spec.ts:149–265 两例要求实际断线重连、缺口帧、游标及响应水印，注入一次成功但 unreadable 的返回，丢响应分支还查原 intentKey、单次写入和最终卡片。该注入靠请求次序匹配，需实跑确认并发读取没有抢走注入。未制造真实磁盘 I/O 错误。

## 范围、证据与未验

- Windows / PowerShell。先查主检出 `git status --short --branch`，main 领先 origin/main 1 个提交，有既存协调改动。核对 t1hd、[任务](task08.md)、[topic](../topic.md)、[manifest](../manifest.tsv) 的 active 项与根 AGENTS。按 dev-review 两轴复审，zh-modern-web-guidance 搜索草稿、表单失败和退出生命周期，取回 full-session-analytics 核对生命周期限制。未把卸载阶段的网络请求当作退出成功证据。
- 只读 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-2` 固定对象。用 Git show、diff、grep 核对唯一父提交 `e230068aa658e0bbcab96e542def284c4819ec54` 至 `dc39c7592d02148491ed586a62828e10ca68162b`，目标树 `ccf157abcf57d3c74990300c37d298eb1e3e6d8d`，18 文件 +1259/−207。对照 Change A 的 `tasks/13-ws-subscribe-first-and-safe-keepalive.md`、`performance-engineering.md` §2.2、`plan.md:60,132` 与 `adversarial-review-codex.md:49,87`。A13 直接约束为 K05，含当前页四槽、离开结算、撤权清敏。K03 的 Safe 复核和代际回收、K09 的锁与监听顺序不在这 18 文件内，未替其他票签收。另对照[前审](../t1gy/report07.md)、[顾问](../t1hg/report01.md)、[实施单](../t1gx/task04.md)与[回执](../t1gx/report04.md)。
- 只读 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A13-r4/` 已有日志。实施者按共享槽逐文件 `pnpm exec vitest run <文件>`，末次 12 份 green 加内核 repro 共 13 文件，417 通过、0 失败、0 跳过，含 Web 退出 30、首页业务 52、存储 11、内核 17。首次 Web 2 过 25 败含夹具漏接 response，修夹具后旧产品 19 过 8 败。首页首轮 33 过 13 败另有概览夹具噪声，存储 7 过 3 败。内核首跑即过，只作处理器对照。未把这些原件当成本人对固定提交的独立复跑。
- 按单未派发、未运行任何测试、服务、构建、类型检查、截图或性能验证，无本人在途验证。Lead 仍需在隔离桌面或 CI 独占串行执行上述两个 spec 的 Web 双页 4 例、缺口 2 例和桌面习惯 3 例，另按实施回执保留原回归清单。Web 缺 Chromium 或 Edge 会跳过。真实下载、浏览器失效顺序、焦点及桌面渲染均待验。仅写本报告，不裁定 A13 全票。
