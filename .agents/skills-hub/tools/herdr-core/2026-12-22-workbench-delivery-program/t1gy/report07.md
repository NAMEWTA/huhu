# A13 第三轮独立 Diff 审查

2026-12-23 · Windows · t1gy · [任务单](task07.md)

**REQUEST_CHANGES，暂不可合。** 本轮追踪的 8 项里，B2、M3、M5、M8、N4 的原问题按现有证据关闭，B5、M2、M1 部分关闭。M8 的桌面实跑仍待 Lead 完成。建议先处理下列 1 个 Blocker、2 个 Major，再交回独立复审。下列反例均来自固定提交的可达代码路径，本人未执行测试。

| 审查轴 | 结论 | 决定依据 |
|---|---|---|
| 规格 | 不通过 | B5 在双页编辑同一笔记时可以成功导出空稿。M2 在同身份重连时可能因一次原件读取失败永久丢掉布局和提交标识。M1 在仅预览默认布局后取消仍会丢输入。 |
| 项目规范 | 不通过 | 未发现越界修改、双写兼容、改 Cookie 或放宽原 E2E 断言。根 AGENTS 要求保留现有行为、验证回读、未知写入使用原标识。B5 的实际笔记检查点与夹具不同，M2 会丢失继续核实未决写所需的标识。文件范围合规不足以证明这两项。 |

## 版本、范围与方法

- 已核对本会话 t1gy、topic、manifest 中的 `task07.md active`、根 AGENTS 及两处 Git 状态。主检出在 main，已有交付调度及其他任务文件改动，未触碰。目标为 `D:/Document/code/huhu/temp/skills-hub/worktree/wt-slot-2`，分支 `feat/a13-ws-subscribe-first-and-keepalive`，复核时干净。
- 基线 `a4a190e3ea43e696263e3464df6e663187f1db19`，直接父提交 `1ab421c1d9ec03f1ce7db59dbc18aae116aeda23`，目标 `e230068aa658e0bbcab96e542def284c4819ec54`，树 `dde3e674e5d19ba81aa6cb814bb6207708f5f6f0`。累计 53 文件 +6220/−961，第三轮 32 文件 +2650/−588。两段 `git diff --check` 均通过。用 `git status --short --branch`、`git merge-base`、`git show`、`git diff`、`git grep` 核实提交链、文件、调用和断言。32 项落在[第三轮授权](../t1gx/task03.md)内，与 A12 的 `a4a190e3e..da184713c` 文件列表无交集。
- 按 dev-review 分轴审查，前端先执行 zh-modern-web-guidance 的 search 与 retrieve。依据 `.agents/skills-hub/dev/changes/2026-12-22-product-perfection-overhaul/` 下 `tasks/13-ws-subscribe-first-and-safe-keepalive.md:4–8,13–20`、`spec.md` 第一及第三节、K05/F06/F49，核对[二轮意见](../t1gz/report02.md)和[顾问建议](../t1h1/report01.md)。先追产品代码、调用者和测试，再对照[实施回执](../t1gx/report03.md)及原始日志。顾问方案用作检查线索，判定以行为契约为准。
- 以下行号均在目标提交。W 为 `packages/workbench/src`，E 为 `W/engine-client`，H 为 `W/home`，K 为 `packages/kernel/src`，N 为 `plugins/notes/src/ui/documents`，T 为 `packages/workbench-app/test`，WT 为 `packages/workbench/test`，KT 为 `packages/kernel/test`。

## 必须处理的可达反例

### 1. B5 · Blocker · 原页仍有脏正文，另一页换版后可以导出空数组

**条件与顺序。** 同源、同一已登录 Web 会话、相同资料库，关闭笔记自动保存。无需第二次登录、存储故障或 Cookie 竞争。

1. A 页把某笔记改为 A1，待编辑桥交付，打开退出框并选择导出，先不确认。此时只有这一份本机稿，物理键记为 k1。设置入口在 `W/settings/SettingsModule.tsx:337–338`，检查点登记在 `N/useDocumentSession.ts:94–124`。
2. B 页此时用现有会话打开工作台，登录初始化把 k1 收入本页集合。打开同一笔记，恢复草稿并把正文替换成 B2。实际入口为 `plugins/notes/src/ui/NoteDocument.tsx:513`，恢复和编辑见 `N/DocumentSession.ts:1530–1552,636–648,397–401`。经 `N/browser-note-draft.ts:37–50`、`W/state/browser-drafts.ts:45–80,116–129`，B 写入 k2，随后移除已知的 k1。A 的内存仍有 A1，A 的集合仍只认 k1。
3. A 保持原文不动并确认。预检及隔离都会调用 `N/DocumentSession.ts:445–477`。第 456–463 行只比较内存中上次检查点的正文、基线和写入状态，内容相同直接返回，未核实原版本还存在。上层将其当成功。封存只遍历本页集合，缺失的 k1 被跳过，见 `W/state/browser-drafts.ts:151–162`。
4. `apps/web/src/main.tsx:74–97,232–242,267–278,290–299` 在确认后正常下载 `[]`。A1 没有写到服务端，也没有本机副本。退出清理释放原会话，见 `N/DocumentSessionRegistry.ts:51–60`。选保留也缺 A1。这个例子中 B2 没有被退出清除，问题出在 A1 的入封凭据。

**归因与修复。** 本轮引入不可变键和按页集合，原有内容缓存不能再独立证明草稿可恢复。`T/web-logout.test.tsx:22–48,150–198,244–253` 的替身每次都写 last，绕过了真正的快速返回。`WT/browser-drafts.test.ts:13–37` 覆盖封存之后的后写，漏掉了封存之前的换版。应核实当前页原版本与正文仍存在，缺失时仅为本页未保存内容生成独立版本，不能收编或删除其他页新稿。无法证明时返回失败，预检阻止退出，已失效则清敏并明确报告捕获失败。把有效载荷直接绑定到最终封存，避免检查和封存之间再次换版造成静默遗漏。用两套独立页状态共享存储，接真实 DocumentSession 和 browserNoteDraft，分别测确认前及 DELETE 等待中换版，断言 Blob 中含 A1、B2 未动、保留可恢复、清除只触及 A 的版本。

### 2. M2 · Major · 同代缺口恢复把一次文件读取失败当成撤权

**条件与顺序。** 当前身份、库、授权和 epoch 均未变，布局已有未提交改动，或原请求带有待核实的意图键和操作号。最后一条事件连接过期后重连，收到合法 history-gap。身份和能力复核通过，恰好这一读布局原件时发生临时 I/O 错误，后续读取恢复。

- `K/capabilities/home.ts:398–404` 的真实处理器调用 `K/capabilities/home-dashboard.ts:68–106`。非 ENOENT 的文件读取错误返回成功视图 `source="unreadable", writable=false`。无法识别或损坏的原件也走不可写回退。该返回值符合 `packages/contracts/src/home.ts:252–258`。
- `H/dashboard-session.ts:113–122,138–155` 先按 `!view.writable` 执行无参数 boundary，永久清空 sealed，再判断来源。对这些回退视图，原本可以保持隔离的来源检查到不了。此后 `H/useDashboard.ts:70–86,248–255` 已无 checking、draft 或 write，无法从核对按钮恢复原稿或查询原操作。旧代迟到成功也会被挡住。这里没有证据表明已发生重复提交，已确定的是恢复上下文丢失。
- `T/keepalive-business.test.tsx:576–669` 的 offline 在身份核对阶段，readOnly 仍是 stored。两个分支都没有构造上述真实的成功回退响应。这是本轮新增恢复逻辑中的分支顺序问题。

**建议。** 身份、授权、库或 epoch 明确不符时立即销毁。对身份仍有效但原件不可判定的视图，继续封存，保持不可展示、不可写、离开受保护，并允许重试。有效 stored/default 视图再判断只读与基线。补测一次 unreadable 后恢复到同基线、不同基线、原操作已完成三路，核对原键和操作号、零自动重发。重试期间撤权或换身份仍须清空。

### 3. M1 · Major · 自定义中仅预览默认布局，取消后习惯输入和原键已消失

**条件与顺序。** 已保存的首页含习惯卡，填写“散步”尚未提交，或添加失败仍保有重试键。进入自定义，选择恢复默认布局并确认只改草稿，再点取消编辑。原布局的习惯卡回来，输入为空。更短路径是暂时勾选习惯卡的隐藏，再取消编辑。不需要切页或占满四槽。

- `H/Dashboard.tsx:271–282,646–661` 以默认实例替换预览，`packages/contracts/src/home.ts:325–351` 的默认列表没有习惯卡。隐藏路径在 `Dashboard.tsx:425–465` 同样卸载内容。取消只清布局草稿，见 `H/useDashboard.ts:160–166`。
- `H/HomeModule.tsx:180–185` 挂载的 `H/HabitsCard.tsx:17–58` 将输入、添加键和保护登记都放在卡内。预览卸载已销毁三者，用户没有确认放弃习惯输入。这个条件渲染在基线已存在，属第三轮“看板重置不丢习惯输入”未覆盖的路径，不能归为本轮新引入。
- `T/keepalive-business.test.tsx:538–574` 先取消编辑再输入，覆盖二轮原路径，无法证明反向顺序。建议把输入、键和保护放到当前身份下稳定的首页所有者，或在预览移除前先处理未结工作。补测先输入或添加失败，再恢复默认、隐藏、取消及第五页结算，断言原文字、原键、一次业务写。禁止跨登出、换库或撤权保留。

## 八项逐项复核

| 项目 | 判定 | 实现、调用与测试证据 |
|---|---|---|
| B5 | 部分关闭 | 原先早失效吞策略的反例已修复。下文列出各顺序，跨页换版见发现 1。 |
| B2 | 原问题关闭 | `E/query.ts:139–238` 把事件覆盖与日期依赖分开。首连同水印仍补习惯、专注、摘要、tasks.read 及可能含开放任务的列表，已完成列表和已覆盖的设置可跳过。真实列表、详情均用任务图，`plugins/tasks/src/engine/service.ts:325–365`、`plugins/tasks/src/shared/task-board.ts:132–155` 由 today 计算 nextGroup。迟到读按 Query 实例合并补读，异代先重置。 |
| M1 | 部分关闭 | `H/HomeModule.tsx:57–86` 与 `H/Dashboard.tsx:165–178` 不再因上次结束编辑而在重访时重挂整页。完整首页的切走返回、第五页取消和原键重试有断言。预览导致卡片卸载仍未解决，见发现 3。 |
| M2 | 部分关闭 | 短断线和真正过期已区分，同代可核实恢复、撤权清除、原键查回执有具体实现和测试。成功返回不可读原件时错误销毁封存，见发现 2。 |
| M3 | 原问题关闭 | 本次检查了两种 DirtyDoc 登记、桥接输入、排队、写中更新、成功步骤和退场复核。未发现原确认自动追写 A2/B2 或直接放行旧导航的可达路径。真实交互边界见下。 |
| M5 | 关闭，有实跑记录 | `K/server/ws-events.ts:46–53` 仅在出站帧覆盖 id 和 seq。`KT/workbench-event-delivery.test.ts:120–205,216–275` 仍比较内部 event.id、投影次数、19 个隐藏事件、终端无帧、离线重放及换代。主体独立局部序号，重放复用原出站 ID，超预算时检查完整 resync 后下一帧。开关和三例结果已核原件。 |
| M8 | 实现与断言冲突关闭，桌面待跑 | `H/HomeModule.tsx:319–352` 仅 ok 渲染操作按钮，零值可点。停用、拒绝、异常分别显示状态，只有异常提供重试。`T/keepalive-business.test.tsx:764–814` 核零值、其他指标、恢复和导航。未改 `tests/e2e/shell.spec.ts:1465–1472,2767–2774`，停用时 card-open 数量应为 0。card-today 的负断言单独不能证明停用。 |
| N4 | 关闭 | `W/command-palette/CommandPalette.tsx:52–76,229–261,350–381,414–435` 逐项过滤、去重、最多 8 条，扩展按三段 ID 回读。历史只能给当前清单排序，客户端和注册表快照绑定，选择及执行前复核可见性。结果不写历史。合法外部 ID 见 `packages/contracts/src/plugin-manifest.ts:4–11`。`WT/command-palette-search.test.tsx:249–287` 核坏项、路径、真实写入值、重新挂载、停用及执行次数。 |

### 退出顺序与跨日边界

- `apps/web/src/main.tsx:36–44,74–141,151–229,252–313` 在子树前挂 abort 监听，失效先取检查点和封存，再冻结 scope、撤树和终止 lifetime。WS close 只触发身份核实。bootstrap 无会话及并发调用 401 可先隔离，均不能单独触发删除或下载。`E/client.ts:118–145` 为当前 401 保留读取结果的机会。DELETE 自身 204 或 401 才确认，见 `apps/web/src/web-host.ts:75–84`。
- 在途重复点击受意图对象和 sending 限制。未隔离时远端失败留原页，已隔离时重试先查身份，换人则停止。已确认后的本地清理失败仅重试余项。同页 hash 换钥排队，过期封存不能清新代次。`T/web-logout.test.tsx:62–67,160–255` 包含 4 种先后顺序乘 3 策略及 5 个附加分支。不能把 503 用例等同于实际网络超时。
- 日期变化由 `K/server/ws-workbench.ts:174–178` 的服务端时间、`E/client.ts:415–442` 的合法心跳和 `E/react.tsx:197–218,239–298` 的时区、唤醒及隐藏状态校准。`WT/engine-watermark.test.tsx:115–246,336–394` 区分同日、午夜、首读未完成、唤醒、服务端偏差、无效时区与文档首连。`KT/ws-snapshot.test.ts:226–288,369–394` 补真实习惯写入及水印边界。服务端偏差夹具仍以本地时钟构造正文，只证明触发次数和不持续重拉。建议另断言服务端跨日后的新值及 tasks.read 的 nextGroup。

### 恢复、身份与未结写入

- `K/server/ws-events.ts:34–38,76–84` 过期推进序号并清历史。`K/server/ws-workbench.ts:98–129,159–170,273–305` 仅对有效同代落后游标且无历史的投影日志标记 history-gap，闲置期间策略或 Notes 授权变化也换代。投影异常、异代、预算不足均不能凭普通 resync 恢复私有草稿。`KT/ws-snapshot.test.ts:133–151` 确实关闭最后连接并等待 1150 ms，对照闲置撤权。
- `E/client.ts:382–444` 在 open 后仍复核控制帧。经 `E/react.tsx:66–94,158–196` 及 `W/shell/keep-alive.tsx:226–234`、`AppShell.tsx:552–565` 撤旧树、清受限查询、终止旧结算。仅布局和写入上下文按 EngineClient 封存。浏览器核对 baseUrl、库、库实例、generation、sessionId、draftScopeId，再要求新能力和原件两次同代且序号足够。重复缺口作废旧核验，换客户端、登出、明确失权没有复用许可。
- `K/server/capability-http.ts:177–178` 与 `http-app.ts:113` 添加并暴露 `x-huhu-dashboard-intent`，应纳入 Lead 的 HTTP 清单。`E/client.ts:207–261`、`H/HomeModule.tsx:74–78` 在发现标志缺失时不授权提交。`H/useDashboard.ts:193–310,382–427`、`H/dashboard-session.ts:46–84` 保留原输入和提交方式，优先以原意图或已知操作号核对能力、编号、终态、结果、库及最新布局。查无记录且基线未变才允许用户按原键重试。普通模式的布局相同只能证明当前内容。恢复写独立，不自动重放备份。
- `KT/ws-snapshot.test.ts:20–125` 覆盖真实 Dispatcher、账本和受控处理器，`WT/dashboard-draft.test.tsx:162–297` 覆盖提交方式、操作号及恢复写，`T/keepalive-business.test.tsx:576–735` 用受控 Socket 和核验器检查清敏、原键、迟到响应、冲突、换库、换身份与撤权。这些证据分别覆盖不同层，尚未串成真实浏览器断线到文件回读的单一场景。

### 结算期间的编辑

- `W/state/flushers.ts:137–151` 排空桥后按当前范围取脏文档和修订号。`W/shell/keep-alive.tsx:40–85,210–219,245–355` 将目标计入四槽，独立终端排除在外。动作前后检查导航、保护对象及版本、文档登记与修订，记录已成功步骤。退场完再排空，最终提交前同步复核，变化时重开确认。撤权终止原请求。
- 笔记经 `N/useDocumentSession.ts:115–125` 走单代保存。`N/DocumentSession.ts:655–685,701–710,774–813,958–1004` 暂缓自动保存，排队后及 beginFileWrite 同步通知后重核许可。已发 A1 仍吸收真实回执，后到的 A2 或另一份 B2 使旧许可失效。`packages/editor/src/rich/RichMarkdownEditor.tsx:660–663` 的 flush 开始即调用 emitNow。
- 任务经 `plugins/tasks/src/ui/TaskEditor.tsx:309–320,358–364,440–447,617–704,924–962,1002–1061` 读取实时字段、标签与正文，稳定登记，暂存后、调用前复核，未知结果按原操作核实。新任务只暂存，不调用创建。`T/keepalive-business.test.tsx:368–536`、`WT/settlement-revision.test.tsx:36–79`、`WT/app-shell-motion.test.tsx:691–736` 分别覆盖两文档、任务、撤权、排队、回退同值、开始写通知和退场变动。
- **理论边界。** TaskEditor 第 608–615、655–662 行仍允许独立失焦或选择产生的排队保存，笔记释放 hold 后也恢复自动保存。没有证据表明仅凭旧确认会触发这些独立动作。建议补真实输入法、富文本桥与退场期间失焦的交叉验证，记录每次写入来源，勿将正常自动保存计作重复结算。

## 其余回归、证据强度与放行条件

- 二轮已关十项按影响面抽查，未见本增量重新打开原反例。B1 文档首次补读、B3 在途合并见 `WT/engine-watermark.test.tsx:336–443`。B4 设置清理、M4 搜索清敏、N2 日记时钟见 `T/keepalive-business.test.tsx:239–291,736–763`。B6 摘要主体和逐项权限沿用 `apps/engine/src/boot-home-summary.ts:52–95,136–179`。M6 投影异常见 `KT/ws-snapshot.test.ts:180–225`。M7 还焦、N1 宽度及 N3 端到端夹具保留原入口和断言。静态检查不能证明真实终端连续传输。
- **协议外限制。** `K/server/public-web-session-http.ts:108–115` 的 DELETE 按共享 Cookie 处理，401 也回清 Cookie。其他页并发登录的响应顺序无法靠当前页代次原子约束。实施方已披露且本轮禁止修改协议。发现 1 完全不需要该竞争。浏览器下载只证实触发和 Blob 内容，不能证明用户文件已落盘。
- **异常条件待补证。** `W/state/browser-drafts.ts:116–129,151–162` 初始化枚举异常会留下空集合，`W/state/flushers.ts:77–88` 只比较本次错误增量。若新页面枚举失败后存储又恢复，旧稿可能未计入退出清单。未取得真实宿主发生该故障的证据，不另计阻断项。建议注入一次枚举失败，确保界面将数量标为未知，避免按空集合宣告成功。
- **实施方运行原件。** 已对照主检出 `temp/skills-hub/dev/2026-12-22-product-perfection-overhaul/A13-r3/` 下回执所列 24 份末次日志的 Tests 和退出码，合计 527 通过、0 失败、1 跳过，均 Exit 0。唯一跳过为 server.test.ts 的 Windows IPv6 回环。P06 的 red 和 probe 日志首行均有 `HUHU_P06=1`，通过 `with-verify-slot.mjs -- pnpm --config.verify-deps-before-run=false exec vitest run packages/kernel/test/workbench-event-delivery.test.ts`，首跑 3 败 Exit 1，修正出站断言后 3 过 Exit 0。保留实施方记录的 dashboard-save 默认超时及延长超时复验。以上是工作区分阶段末次记录，不代表在目标提交上统一重跑。
- **本次独立审查。** 按单无验证名额。本人没有运行单测、E2E、类型检查、构建、性能测试或截图，没有本轮执行中的验证。未派发、未改产品、Git 状态或其他交付物。不对冷启动、常驻内存或轮询收益作结论。
- **再审入口。** 优先补双页同笔记换版、同代原件短暂不可读和先输入再重置取消三个回归场景。由 Lead 在同一候选版、隔离桌面串行复验 `tests/e2e/workflows/keepalive-lru-settle.spec.ts` 两例、`tests/e2e/shell.spec.ts` 的首页及停用任务场景、`tests/e2e/workflows/acceptance.spec.ts` 的概览重试、窄屏和布局冲突、`tests/e2e/workflows/web-host.spec.ts` 的 F06。F06 直接 DELETE 不能覆盖本报告的双页导出路径，需单独验证。三处丢稿风险关闭前维持不可合结论。
