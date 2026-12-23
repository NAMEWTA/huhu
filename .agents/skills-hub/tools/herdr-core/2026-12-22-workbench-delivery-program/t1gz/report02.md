# A13 Round 2 独立只读复审

2026-12-23 · Windows · `feat/a13-ws-subscribe-first-and-keepalive`

**结论为 REQUEST_CHANGES。** 首轮 17 项中，10 项按静态证据关闭，5 项仍有可达反例，2 项实现符合原意但验收契约尚未对齐。另发现 1 项扩展命令最近记录回归。优先处理 Web 退出草稿策略被抢先失效吞掉、重连后看板丢稿，以及结算可能提交用户确认之后的新内容。

## 审查边界与证据

- 目标检出为 `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`。核对 `git status --short --branch`、`git rev-parse HEAD`、`git log -2 --format="%H %P"` 和 `git merge-base`，检出干净，以下三点为直接父子链。
- 整分支基线为 `a4a190e3ea43e696263e3464df6e663187f1db19`，首轮为 `1058691330e985dc0796fb5e4f4d8524620f8277`，复审目标为 `1ab421c1d9ec03f1ce7db59dbc18aae116aeda23`。
- 对首轮至目标、基线至目标分别检查 `git diff`、`--name-status`、`--shortstat`、`--check`。增量 32 文件（新增 2、修改 30，+1793/−240），整分支 40 文件（+3782/−585），两次空白检查均退出 0。逐项对照 A13 原授权及 [第二轮授权](../t1gx/task02.md)，新增文件均在 `packages/workbench-app/test/`，未发现越界文件或 A12 禁改项。下文读到的 P06、原有 E2E、会话服务等关联文件不代表本分支修改了它们。
- 依据 [复审单](task02.md)、[首轮原件](report01.md) 与 [实施回执](../t1gx/report02.md) 交叉检查实际调用方、事件生产与消费、卸载顺序和测试断言。以下行号均指目标提交。路径缩写 `W/` 指 `packages/workbench/src/`，`K/` 指 `packages/kernel/src/`，`T/` 指 `packages/workbench-app/test/`，`N/` 指 `plugins/notes/src/ui/`。
- 本次仅做静态审查和 Git 检查，未运行单测、E2E、构建、类型检查或格式化。下列复现步骤为代码路径推演。实施方记录的测试结果单列于文末。

## 17 项逐项判定

| 编号 | 判定 | 目标提交中的证据与覆盖 |
|---|---|---|
| B1 | 关闭 | `W/engine-client/client.ts:77–88`、`react.tsx:128–131,196–200` 将首连游标或强制复核送到同一客户端的订阅者。`N/documents/useDocumentSession.ts:18–25` 传入真实引擎，`DocumentSession.ts:222–245,255–262,364–388,1277–1339` 等待读取结果、比对代次和序号、校验连接后进入外部变更及冲突处理。`packages/workbench/test/engine-watermark.test.tsx:204–260` 同查摘要与真实会话的同水印、在途、干净和脏稿分支。 |
| B2 | 部分关闭 | `K/capabilities/home.ts:385–395` 两种习惯成功写入均通知，`apps/engine/src/boot-home-summary.ts:186–196` 发布实体事件，`W/engine-client/query.ts:41–44` 定向失效。`packages/kernel/test/ws-snapshot.test.ts:142–203` 用两个桌面凭据、真实 HomeStore 和能力处理器，调度调用由夹具代接，覆盖无写、读中、读后首连前及实时写。未证明的时间相关查询仍会跳读，见下文。 |
| B3 | 关闭 | `W/engine-client/query.ts:90–125,278–283,323–333,369–379` 将在途查询按实例合并后继读取，过滤失效作用域，已有值的后台权限读取先取消。`engine-watermark.test.tsx:261–345` 门控插件、能力发现及保险箱首读，兼测未知查询兜底。 |
| B4 | 关闭 | `W/settings/SettingsModule.tsx:68–86,102–109,240–262` 同时检查外层活跃、当前子页和锁定状态，敏感页进出即时切换，卸载时清理相应查询。`plugins/safe/src/ui/SafeSettingsPage.tsx:9–16` 的状态钩子随表单卸载。`T/keepalive-business.test.tsx:205–239` 覆盖切子页、切模块、锁定、密码节点、弹层和时钟。 |
| B5 | 部分关闭 | `apps/web/src/main.tsx:57–89,189–200` 在 HTTP 先成功时同步处理草稿、撤下旧树并中止生命周期，已解除对退场动画的依赖。服务端先断 WS 或并发 401 时仍会丢失清除或导出意图。 |
| B6 | 关闭 | `apps/engine/src/boot-home-summary.ts:52–74,85–95,136–179` 子调用传原主体，聚合结束后重新检查当前能力及各依赖。列表失权清路径与计数，正文失权清摘要，其余字段独立保留。`K/dispatcher.ts:127–147,846–862` 与 `apps/engine/test/home-summary.test.ts:110` 起的真实 Dispatcher 四组撤权用例相符。 |
| M1 | 部分关闭 | `packages/workbench-app/src/workbench.tsx:315`、`W/home/HomeModule.tsx:86–93,195–200`、`useDashboard.ts:104–127`、`HabitsCard.tsx:46–58`、`W/settings/SettingsModule.tsx:97–101` 已接入真实保护方。四槽可达，首页内部重挂仍能绕过保护。 |
| M2 | 部分关闭 | `W/engine-client/react.tsx:133–168,191–209` 普通恢复保留看板等四个查询，正常 online 和短线恢复已有覆盖。日志过期的普通重连仍会触发看板销毁。 |
| M3 | 部分关闭 | `W/shell/keep-alive.tsx:40–79,244–304` 重核导航、模块保护版本、已成功动作及退场后的释放条件。脏文档只比较对象身份，未覆盖同对象新内容。 |
| M4 | 关闭 | `W/command-palette/CommandPalette.tsx:52–61,112–129,382–393` 直接响应策略事件，取消搜索、清输入、结果和待执行动作，结果类条目不写最近记录。`T/keepalive-business.test.tsx:377–404` 覆盖打开、退场和关闭状态。扩展命令持久化回归另列。 |
| M5 | 实现关闭，验收未闭合 | `K/server/ws-events.ts:46–59` 在展开内部事件后覆盖外层 ID，`ws-workbench.ts:117–125,279–291` 实时和重放共用局部位置。`packages/kernel/test/ws-snapshot.test.ts:69–95,205–284` 核对隔离和重放。P06 三例仍红。 |
| M6 | 关闭 | `K/server/ws-workbench.ts:76–89,117–125,279–286` 区分明确不可见与投影异常，异常使该作用域换代、通知所有连接，重放完成复核才发送。`ws-snapshot.test.ts:96–141` 覆盖实时、HTTP 及重放异常。 |
| M7 | 关闭 | `W/state/ui-store.ts:94–126` 先走离页守卫并透传还焦目标，`W/command-palette/CommandPalette.tsx:96,273,302,361`、`W/shell/AppShell.tsx:604–632,798–799` 分别解析常驻按钮、抽屉入口、栏项及标签。`keep-alive.tsx:62` 交给弹窗，`packages/workbench/test/app-shell-motion.test.tsx:508,644` 起覆盖取消、Esc 与不同入口。 |
| M8 | 实现关闭，验收未闭合 | `apps/engine/src/boot-home-summary.ts:61–73,123–179` 使用启用选择和逐项状态，`W/home/HomeModule.tsx:307–368` 区分零值、拒绝、不可用及停用。`apps/engine/test/home-summary.test.ts:46,87,110` 与 `T/keepalive-business.test.tsx:405–423` 覆盖服务端和消费端。原桌面验收断言冲突。 |
| N1 | 关闭 | `W/shell/AppShell.tsx:198–213,269–271`、`W/state/ui-store.ts:133,188–201` 分离跟随外观标志和明确宽度。`app-shell-motion.test.tsx:739` 起检查从 260 拖过 220、取消、切页与重置。 |
| N2 | 关闭 | `N/NotesModule.tsx:113–124,307` 日记时钟按活跃性启动和清理，恢复立即取时，文档租约独立。`T/keepalive-business.test.tsx:187–204` 检查隐藏及跨日恢复。 |
| N3 | 关闭 | `tests/e2e/workflows/keepalive-lru-settle.spec.ts:26–33,48–78,116–138,159–171` 使用稳定面板 ID，夹具记录布局效果挂载峰值、释放顺序和两个终端实例生命周期。该证据限于断言设计，无法据此宣称真实 SSH 传输已连续运行。 |

**首轮 M4 勘误。** 首轮报告遗漏了当时 `AppShell.tsx` 中包裹搜索节点的 `<Fragment key={revision}>`，因此“组件在 revision 重建范围之外”的判断有误。增量删除了此包裹，现由面板直接清理。首轮最近记录可写入结果路径的问题仍有独立依据。

## 仍可触发的五项问题

### B5 · Blocker · 会话失效先到时，已确认退出仍跳过清除或导出

**路径。** 在浏览器留下可识别的草稿，选“清除”或“导出”，门控 DELETE 的 204 响应。`K/server/public-web-session-http.ts:108–115` 先调用 logout，再发送 204。`K/server/web-sessions.ts:134–138` 撤销会话时，`K/server/ws-workbench.ts:194–204` 即可终止连接。客户端 `W/engine-client/client.ts:322–328,381–385` 通知重连，`apps/web/src/main.tsx:138–170` 复核会话，`apps/web/src/web-host.ts:22–29` 将 401 解释为无会话。并发能力请求的 401 也可经 `client.ts:125–128` 直接中止生命周期。

**影响。** 两条路径都可先按默认 keep 调用 freeze，清空 active 并切走草稿作用域。此后放行 204，`main.tsx:195` 带所选策略第二次调用时被第 58 行短路。旧树已清，但用户要求删除的本地数据仍在，或没有导出下载。`W/state/browser-drafts.ts:56–60,76–91` 对非活动端点也拒绝读写，仅移除短路不能解决。`T/web-logout.test.tsx:110–145` 覆盖失败重试及 204 先到，缺少反序。

**修复与复验。** 提交退出时给当前端点记录一次性意图。先收到失效信号时立即隔离旧树，在解除作用域前完成最后检查点并封存该次操作所需的精确范围。确认退出后只完成一次对应策略，禁止对新会话或后写入的数据做宽泛删除。未确认时保留草稿。分别门控 WS 先断后复核 401、并发请求先 401、HTTP 先完成及失败重试，检查末次输入、下载次数、旧缓存和新会话隔离。

### B2 · Blocker · 同一水印无法证明日期相关的读值未变

**路径。** 将资料库时区固定为 UTC，午夜前让首页完成已勾选习惯和非零今日专注次数的首读，专注计时器处于停止状态。门控 hello 到午夜后，期间无业务写入且游标相同。`K/capabilities/home.ts:101–111,278–294` 按当前日期计算，重新读取会清空当天勾选并将今日次数置零。仅日期推进不会发布上述写事件。`W/engine-client/query.ts:159–200` 却按能力名把两项均列入同水印可跳读集合。`W/engine-client/react.tsx:94–97,206–209` 关闭默认焦点重拉，健康连接不会走恢复。`W/home/HabitsCard.tsx:16–27` 与 `FocusCard.tsx:43–54` 也没有跨日补读，后者时钟只服务运行中的倒计时。

**影响与修复。** 原习惯写入漏通知已经修复，但此时首连仍会显示昨日状态。对依赖业务日的查询，只有能核对快照业务日及当前时区时才跳读，缺少证明时定向补读。检查 `home.summary.tasksToday` 及有日期条件的 `tasks.list`，避免把整种能力一概列为安全。以假时钟覆盖同日无写、跨日同序号、首读跨日迟到、健康连接恢复可见，断言无关查询不重拉。

### M1 · Major · 命中保活槽仍会丢失习惯输入

**路径。** 在真实首页进入自定义，然后取消或保存。随后填写新习惯，暂不提交，切到另一页再返回，全程不超过四槽。`W/home/useDashboard.ts:138–155,159–171` 开始编辑会标记 editingSession，结束编辑只清看板草稿。`HomeModule.tsx:64–79` 直到重新激活才消费标志，递增 generation 并更换整个 HomeDashboard 的 key。`HabitsCard.tsx:20–58` 的输入、请求键和保护登记随子树销毁。看板本身已干净，`useDashboard.ts:79–84` 正常放行。该内部重挂逻辑在基线已存在，第二轮保护尚未覆盖它。

**修复与复验。** 将重置限于布局编辑控件，或让习惯草稿及原键由跨访问的稳定实例持有。用完整 HomeModule 重复上述步骤，另测第五页取消后返回和再次保存，确保文字、键及写入次数正确。`T/keepalive-business.test.tsx:240–259` 直接装配 HabitsCard，绕过 HomeVisit。

### M2 · Major · 超过一秒的普通断线会进入销毁路径

**路径。** 保持同一 Web 会话、权限和资料库，编辑布局或制造一次结果未知的布局写入。断开该作用域最后一个事件连接，期间无新 HTTP 请求延长日志寿命，等待超过 `REPLAY_GRACE_MS = 1000` 后重连。`K/server/ws-workbench.ts:35,155–161,254–257,269–276` 与 `ws-events.ts:34–38,76–80` 会让日志过期、推进序号并丢弃帧，旧游标即使同代也收到 resync。

**影响。** `W/engine-client/client.ts:343–377` 先在 open 通知 connected，再处理 resync。`react.tsx:147–168,191–203` 随后合成策略变更，`W/shell/keep-alive.tsx:220–227` 清槽并递增 revision，`AppShell.tsx:552–565` 更换非终端边界 key。`W/home/useDashboard.ts:54–71,174–208` 的草稿、待核实标志和原请求键随实例消失。`T/keepalive-business.test.tsx:336–375` 只模拟到连接重新打开。

**修复与复验。** 将非敏感布局编辑和待核实写入上下文放在按端点、身份和资料库隔离且能跨该次重建存活的位置。重同步仍须立即清除受限 DOM 和缓存，身份确认前不得恢复旧内容。模拟服务端日志过期后真实返回 resync，核对布局和原键，对照短断线、真实撤权与换身份，禁止换键重发。

### M3 · Major · 文档对象不变时，新稿可随旧确认一并提交

**路径。** 四槽保护下，文档 A、B 均脏，确认“保存所有未保存文档并释放”。暂停 A 的保存，令已登记的 B 收到延迟编辑，仍保持脏状态，再放行 A。`W/shell/keep-alive.tsx:251–283` 的 versions 只覆盖 ModuleProtection。重新收集后，B 仍是原引用，`dirty.includes(doc)` 成立，循环直接保存新版 B。保存完成后验证只见已干净，可能继续导航。

**依据与修复。** `W/state/flushers.ts:38–49,112–118` 没有文档内容版本。`N/documents/useDocumentSession.ts:115–122` 在同一登记对象上调用 `flush({ untilClean: true })`，`DocumentSession.ts:1127–1145` 甚至可能在一次保存内继续写后到内容。结算应在排空编辑器后记录内容代次，逐次等待后与下一次写入前核对，保存仅限已确认代次。发现变化就刷新选项并留页，已完成代次不重复写。补同对象 B 改稿和 A 自身写入中改稿两例，断言新版未写、未导航、再次确认后只提交剩余版本。`T/keepalive-business.test.tsx:275–300` 新增对象的用例无法检出这一差异。

## 新回归与验收冲突

### M5 · Major · P06 三个场景的帧断言仍使用内部总线 ID

`packages/kernel/test/workbench-event-delivery.test.ts:161,167–171,189–190,205,222,227,249,272–274` 把内部 event 直接展开至帧期望。实施方启用 `HUHU_P06=1` 后三例首次分别失败在 167、222、272 行，后续断言未获通过证据。按实际日志的 epoch 与局部 seq 构造期望，在展开事件之后覆盖 id，另一主体使用 otherHello.epoch，桌面换代后使用 desktopEpoch。保留投影调用的原始 event.id 断言，禁止恢复全局出站 ID。该文件超出 A13 的 `ws-*.test.ts` 授权，需由 Lead 协调归属后启用相同环境变量重跑整个文件。

### M8 · Major · 停用任务后两套验收对同一节点要求相反

`tests/e2e/shell.spec.ts:2767–2774` 在插件中心停用任务后要求 card-open 和 card-today 数量均为零。`W/home/HomeModule.tsx:157–167,187–193,342–365` 的概览属于 kernel，任务停用时仍生成带 card-open 的“已停用”节点，`T/keepalive-business.test.tsx:405–423` 明确要求该节点存在。即使加载阶段短暂为空，最终态也矛盾。此为静态冲突，未实跑 E2E。建议把 card-open 留给可操作指标，停用状态使用单独可定位的状态节点，同步更新组件测试。由 Lead 复验原桌面用例，确认任务卡和入口消失、状态可读、重新启用后指标可用。

### 新增 N4 · Minor · 扩展命令写入最近记录后，重启即失去排序

`W/command-palette/CommandPalette.tsx:329–344,382–391` 将可见扩展命令作为 command 写入 `ext:` ID，第二轮新增的读取过滤器（52–61 行）只允许 `mod:` 和 `cmd:`。`palette-model.ts:41–53` 的空查询排序因而在重新挂载后丢失扩展记录。执行可见扩展命令、重载工作台、空查询打开即可核对。统一读写允许的命令类型，扩展命令仍须经过当前可见性检查，结果路径继续排除。补重挂后排序、扩展停用及受限结果不落盘测试。

## 整分支交叉核对与验证状态

- `K/server/capability-http.ts:83–99,152,176–177` 在派发前取游标，`ws-workbench.ts:43,131–166` 将 HTTP 与 WS 绑定到桌面主体或 Web 会话信号。未见改回响应完成后取序号。`packages/workbench-app/src/workbench.tsx:222–238,297,476–484` 与 `W/engine-client/react.tsx:57–69` 区分独立入口和工作台注入实例，外观通过查询读取。
- `W/state/ui-store.ts:94–126` 与 `W/shell/keep-alive.tsx:30–32,204–218,233–248,324–330` 保留先守卫再准入的顺序，目标页占槽，SSH 与 HomeCLI 按标签独立保留。未发现新增的越界写入或第五槽放行分支。上述 M1–M3 涉及槽内状态和异步确认，不能由槽数正确推出安全。
- **实施方回执**记录 Windows 下 30 个定向文件按末次结果合计 445 通过、3 失败、48 因 `-t home.summary` 筛选跳过。P06 失败尚未消除。其余首轮失败与复跑见 [实施回执的验证记录](../t1gx/report02.md)。本次未独立重跑，无本审查启动的在途验证。不得据此宣称全量、构建或桌面端到端通过。
- **复验顺序**建议先补 B5、B2 和 M1–M3 的门控反例，再对齐 P06、概览断言及扩展命令持久化。由 Lead 串行执行受影响桌面用例与 `tests/e2e/workflows/keepalive-lru-settle.spec.ts` 两例，保留首次失败和复验依据。仅写本报告，未改动目标工作树。

REQUEST_CHANGES
