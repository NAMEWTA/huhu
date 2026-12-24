# A08 M2 只读顾问报告

**建议两项 Major 继续保持打开，按一次修复交付。** 工作台负责声明当前主体和客户端，账本插件负责持有未决目标和复核。删除前保留临时事件流，确认结果不明后只用当前授权客户端查原回执。这样即使账本页面、侧栏和临时流都不存在，当前主体仍有退出保护和可点击的复核入口。

## 核对范围

Windows，`t1gr` / `codex-advisor-1`，依据 [task02.md](task02.md)。`wt-slot-2` 的 `feat/a08-ledger-undo-derived-index` 为 `522de494575c4acb774849e209ed417c36e9b498`，下文账本文件相对其 `plugins/ledger/src/ui/`。整合线 `wt-integration` 为 `045345f799c83da3c02671b7eaccbef58eac4e27`，合并基点 `14b4effb6`。对照 [一修](../t1gp/report10.md)、[复审](../t1gm/report10.md)、[二修](../t1gp/report11.md)、[终审](../t1gm/report11.md) 及 A09 同期的工作台差异。

用 `git status --short --branch`、`git worktree list --porcelain`、`git rev-parse HEAD`、`git merge-base`、`git diff` 和逐行源码核对。终审中的探针结果属于审查方。本次没有运行探针、单测、E2E、真实宿主或构建，没有改写源码或测试，未提交，未派发子 Agent。**可以从控制流说明下列条件如何闭合，不能据此声称已通过实机验收。**

## Major 1　主体的生命周期长于侧栏和页面

### 两处断点

- `f97844203` 按库保存未决项，断连后失去保护。`522de4945` 改正了主体键和批量拦截，但切换 owner 和释放旧 `releaseBlock` 仍靠 `record-deletion.tsx:71–110,371–383` 的 `connect()`。调用只来自 `Records.tsx:184`、`index.tsx:43–46,484–486` 的模块和 badge。授权查询成功只能唤醒已经订阅该查询缓存的连接，无法让旧客户端自动发现新 provider。
- `packages/workbench/src/shell/AppShell.tsx:183–184,368–405,502,546–564` 不常驻账本，≤820 px 或专注模式下只在抽屉渲染导航。`packages/ui/src/components/SlideDrawer.tsx:50–55,121,331` 默认不保留关闭的内容。停留首页或知识库时三个接入点可同时为零。桌面重启后 A 只剩拒绝退出，Web A → B 时 B 可被 A 的旧拦截误挡，B → A 又可能无人重建 A 的保护。`plugins/ledger/test/record-deletion.test.tsx:721–762` 的 Rail 主动补齐了缺失条件。

### 推荐接线

**把当前主体、可用客户端、授权结果分开管理。** 宿主生产代码只需在 `packages/workbench-app/src/workbench.tsx` 做以下局部接线。行号先列整合线，再列 A08。

| 位置 | 动作 |
| --- | --- |
| `8 / 8` 的 `@huhu/plugin-ledger/ui` | 从现有入口导入无界面 `LedgerDeletionConnection` 和账本连接状态通知函数。保留 `createLedgerContributions` 签名 |
| `418–424 / 408–414` 的 `withFilter` | 紧邻 `DocumentSessionConnection` 前插入一行 `{endpoint ? <LedgerDeletionConnection /> : null}`。组件位于主工作台 `EngineProvider` 和 `QuickActionsProvider` 内，桌面和 Web 都挂载。不要放入 SSH 子窗、菜单、页面、贡献工厂或任务插件的条件分支 |
| `204–211 / 194–201` 的 `handleConnection` | 在现有 endpoint 身份检查后，向当前账本绑定转发 `endpoint, status`。插件再比对绑定的 endpoint 对象，忽略旧事件。主连接重连时立即取消旧复核，恢复时唤醒当前未决项。保留原桌面插件列表重置和 Web 回调 |

`EngineProvider` 会另建客户端和缓存（`packages/workbench/src/engine-client/react.tsx:36–50,76–96`），应从组件用 `useEngine()`、`useQueryClient()` 取同一对实例。外层 `workbench.tsx:237` 的 client 与之代次不同。普通 `useEngineEvents` 收得到业务事件，收不到 `onState`，Web 的 reconnect 也可能保留原树（`apps/web/src/main.tsx:102–120`），因此保留上表第三处转发。不要为每次状态变化重建 provider。

**与 A07、A09 的边界。** A07 在整合线 `80–104,148–162,423` 绑定桌面草稿库并按 tasks 可写条件挂载恢复。账本沿用常驻模式，独立拥有作用域，不能套用 `canWriteDrafts`、`listGeneration` 或含 sessionId 的 Web `exitScope`。保留 A07 三处原文。A09 本轮已提交的 `045345f79..e14f68ad0` 差异在 `SshHostGrants` 导入、`r.register(sshUi)` 后的 `grantPanels` 和 `createMcpContributions(r)`，不触碰这些行及 `252–264` 的账本命令包装。A08 从较早基点分出，按以上位置局部插入，不能整文件覆盖。工作台测试单独建文件，避开 A07 已扩展的测试。此为现有差异下无重叠的接线设计，未执行合并。

### 主体交接和退出判定

1. 保留 `deletion-connection.ts:10–12` 的 `desktop:<vaultId>` 和 `"browser:" + JSON.stringify([vaultId, draftScopeId])`。Web 的 `draftScopeId` 由库实例和稳定主体生成（`packages/kernel/src/server/public-web-session-http.ts:104–115`），同一 Key 换会话可恢复。`unresolved` 只存 `{vaultId, bookId, recordId, version, intentKey}`。令牌、sessionId、客户端和缓存均不写进该表。
2. 抽出共用的按 engine 取 owner 的逻辑。只有常驻组件的 `useLayoutEffect` 能绑定，返回带唯一令牌的清理函数。绑定提交时先发布新主体和当前 owner，再评估授权，不能等 `plugins.list` 成功才切换保护。`useRecordDeletion` 只订阅和读取，去掉第 380 行副作用和 `LedgerModule` 内无消费者的调用。保留徽标计数与流水页操作。开关抽屉、切页和普通后台刷新不抢占连接、不重启倒计时。
3. **把当前作用域与连接的释放拆开。** 插件仅保留当前作用域字符串和一份可撤销的连接绑定。桌面 provider 卸载时立即撤销旧客户端、事件监听、异步尝试、计时器和旧提示，结算旧等待为 false。若该库有未决项，保留库键和只读退出拦截直至下一次主体绑定。`apps/desktop/src/renderer/main.tsx:40–56` 的 endpoint 空档不清此键。Web 会话 abort 立即停用旧 owner，未决目标仍按 A 留存。下一次绑定 B 同步替换活动键，即使 B 的插件停用或授权数据还没到也不继承 A 的拦截。清理比较绑定对象，旧实例晚卸载不能撤掉新绑定。新主体没有未决项时不建专用流、不发探测。
4. **同一未决项只留一个退出裁决者。** 倒计时及确认写在途沿用 `leave` 的显式选择和等待语义，进入未决复核或连接撤下时切换为独立参与者。以当前 `scope` 查询 `unresolved`，不捕获旧客户端，不用全表大小。`navigation` 放行。`vault/window` 无当前未决则放行，有未决但无可用连接或资格待确认则拒绝，有资格则与按钮共用一次原键复核。原有 `releaseBlock` 不得与能复核的 `leave` 同时抢答，尤其不能让先登记的静态 false 把复核短路。推荐合并为按阶段分派的一个稳定参与者，未决保护在换客户端期间连续有效，最终没有待删或当前未决项就注销。`exit-participants.ts:23–29` 顺序短路，不能依赖后来的回调覆盖前一个拒绝。

| 仅 A 有未决项，其他参与者允许 | vault / window | 复核入口及读写 |
| --- | --- | --- |
| 桌面 A 掉线，或 A2 已接入但授权未明 | false / false | 旧请求取消。A2 核权前不读原键 |
| 桌面 A2 或 Web A 新会话，已授权，回执仍未定 | false / false | 无需打开抽屉，工作台显示原键复核。查询只用新客户端 |
| 同库 Web B，无自己的未决项 | true / true | 不显示 A 提示，不读 A 键。B 可独立操作 |
| 返回 A，尚未授权或仍未核实 | false / false | 立即恢复保护，获准后复核 A 原键 |
| A 已确认 completed 或明确 failed 并结算 | 后续均 true | 撤销未决和提示，刷新当前库账本查询。失败显示原原因，此次退出按既有语义拒绝 |

以上覆盖工作台 `checkExitParticipants` 协议。桌面切库与关窗分别见 `AppShell.tsx:244–255`、`apps/desktop/src/renderer/main.tsx:85–98`。Web 换键经 `apps/web/src/main.tsx:40–52,87–94,192` 中止旧会话、换树，浏览器原生关页与登出另走草稿保护。不要宣称账本拦住了浏览器原生关页，也不承诺进程销毁后的恢复。

## Major 2　复核原键无需重新握手

**卡死的因果链。** `record-deletion.tsx:101–140` 的 `restoreReview → attach` 重新创建 `watchDeletionConnection`。`deletion-connection.ts:122–129` 只有收到 connected 后断开才传 refresh。新流未收到 hello 就关闭时，`disconnect → withdraw` 同步关闭流，`engine-client/client.ts:182–193,202–214` 第 205 行正确阻止了内建重连计时器。`watchDeletionRecovery:51–69` 只剩等待缓存成功或 online，`connect:79` 因已有 stopRecovery 提前返回。`recheck:207–209` 只接受 review，`Records.tsx:515–525` 又禁用 disconnected。主连接和 HTTP 即使健康，也未必再有一个事件。测试第 689–691 行手写缓存成功恰好补了这个事件。保留共享客户端的关闭复检。

**为何可以分开。** 当前 `attach` 创建流后即返回，并未等待 hello，`valid()` 也未检查 connected。`EngineClient.readOperation:103–112` 是独立、可传 signal 的 HTTP GET。`packages/kernel/src/server/capability-http.ts:99–106` 按当前认证主体处理，`dispatcher.ts:219–230,241–246` 按库实例和稳定主体查操作，再校验插件与权限。没有临时流握手前置条件。

| 设计 | 可靠性与代价 |
| --- | --- |
| 继续让复核走临时流，握手失败后按 1、2、4 秒有限重建 | 可避免立即刷新循环，但临时流持续失效时仍须另做 HTTP 入口，还要管理套接字、退避、缓存和退出等待四者的竞态 |
| **推荐将写前观察与写后查证分开** | 保留 5 秒保护，未决阶段使用主工作台连接、主动 HTTP 核权与原键查证。删除复核时重建临时流和强制刷新插件查询的分支，第二次握手不再是恢复条件 |

### 建议的最小处理流程

1. **确认发出前。** 保留 `record-deletion.tsx:147–183,288–318` 的单调时钟、暂停/续计、撤销与立即删除。临时流仅服务于这次删除准备，到期按原版本 list、preview，等最新 resync 探测通过后才允许确认。保持 `deletion-connection.ts:72–167` 的停用、断连、撤权、只读、库错配、超时即取消和无关 resync 不重置截止时间。确认前失效零写，重连不续发。
2. **越过写入边界。** 保留 `record-deletion.tsx:249–256` 的顺序，在唯一一次 `confirmBatch` 前同步登记 target，`intentKey === idempotencyKey`。真实确认尚在途时复用现有等待，禁止同时开另一条写入。收到成功或明确失败正常结算。断连、换客户端或结果未知时，关闭写前观察、释放旧等待并保留 target。进入复核不再调用 `attach/start/resume`，也不能再走 `run` 中的 list、preview、confirm 或新建键。将提示登记从创建流中抽出，保留只携 noticeId 的工作台提示。`verify` 不能再调用要求 `this.watch?.valid()` 的 `live`，否则拆流后仍会立刻断开。
3. **恢复入口独立可达。** 当前主体有未决项时，即使流水页已卸载也保留独立的工作台提示。已知离线、会话终止或明确无权时不发请求，说明原因。主体有效但连接或授权待核实时，Toast 和 `Records` 横幅均提供“重新核对删除结果”，可主动发起一次只读核权。正在核对时两处共用 checking 状态，成功恢复后显示可用的复核入口。主体切换撤下旧提示，旧按钮须验证绑定和 target。不要只改横幅，`Records.tsx:299` 还有数据未就绪时的提前返回。
4. **一个可取消的复核流程。** 首次未知、同一主体新绑定重新获准、主连接恢复、主动点击及退出检查共用一次在途 Promise。先锁定绑定令牌、scope、engine、generation、target 对象及本次尝试序号，再异步执行。复用 `deletion-connection.ts:14–38,81–94` 的授权判断与探测，取当前 `plugins.list`、`vault.info`、`engine.capabilities(signal)`。要求 ledger 的 `desiredEnabled` 且 `runtimeState === "active"`，原库 id 相符且可写，具有 `ledger.records.list / previewBatch / confirmBatch` 三项能力。缺失的缓存可由本次新鲜查询核实，旧成功缓存不能盖过新撤权。不要用工具开放开关代替主体权限。通过后只调用 `engine.readOperation({ capability: "ledger.records.confirmBatch", intentKey: target.intentKey }, signal)`。核权请求不通过反复刷新全局缓存触发自身。
5. **竞态与结果。** 主连接断开、engine.closing、offline、会话 abort、主体或代次变化、撤权、卸载时中止旧复核并及时把旧退出等待结算为 false。清掉所属计时器与监听，每次 await 后复验令牌、目标仍是 `unresolved.get(scope)` 及信号，忽略不响应 abort 的迟到结果，旧 finally 不得清新尝试。只由匹配的 completed 或明确 failed 解除该目标。accepted、unknown、invalid-output、NOT_FOUND、权限不足、超时、网络异常均保留原键和退出保护。原 `finish` 只检查 notice，须再核对当前归属。继续保留 `blocksDelete`、`Records.tsx:267–297,405–408` 的单删、批量当前选择和冻结预览双检查。
6. **有限恢复。** 主体接入时先绑定，再等`PluginFilter` 和 `QuickActionsProvider` 持有的三项查询就绪，授权恢复时自动重建入口。首查和每次真实恢复最多触发一次即时核对。监听授权查询的有效性变化只负责唤醒与暂停，组件卸载时清理，不再依靠最后一个观察者离场推断新客户端是谁。可采用每次核权与回查合计 5 秒上限、临时网络失败或 accepted/unknown 后追加 1、2、4 秒各一次的有限重试，耗尽保留可点击入口。该次数是建议参数。明确失权时停发，等资格恢复。只有新连接、真实不可用 → 可用或用户主动操作才开新一轮，普通缓存 success、同一 owner 重挂、通知重绘和退出检查均不重置预算。按钮可提前取代等待中的定时器，连点与并发退出复用本次请求。终态、换主体或失效立即停表。避免 `refetch → success → attach → close → refetch` 或无延迟递归。

## 最小文件与授权

| 文件 | 责任 |
| --- | --- |
| `plugins/ledger/src/ui/deletion-connection.ts` | 复用主体、核权和倒计时监视。移除复核流的 refresh 握手分支，复用主连接恢复信号 |
| `plugins/ledger/src/ui/record-deletion.tsx` | 常驻绑定、清理、退出分派、独立提示与原键复核。只读订阅保留给页面 |
| `plugins/ledger/src/ui/index.tsx` | 导出连接组件和状态通知，删模块空订阅，保留 badge 和命令 |
| `plugins/ledger/src/ui/Records.tsx` | 让待核实状态可主动核权，保留全部删除防绕过检查 |
| `plugins/ledger/test/record-deletion.test.tsx` | 改用常驻组件夹具，覆盖无握手恢复、旧结果和并发 |
| `packages/workbench-app/src/workbench.tsx` | **Lead 追加授权**，仅上表三处接线 |
| `packages/workbench-app/test/ledger-deletion-connection.test.tsx` | **Lead 追加授权**，新增独立真实工作台回归，避免改 A07、A09 的测试 |

[上轮派发](../t1gp/task11.md) 明确排除了 workbench-app，原共享客户端单行授权不可外推。无需修改 `packages/workbench/**`、`apps/**`、MCP、共享贡献接口、索引、账本引擎或权限描述符。沿用现有进程内表、查询和 UI，不增加持久层、兼容分支或第二套写入。

## 必须回归的场景

**工作台层。** 新文件用 jsdom、假时钟和可控的 fetch/WebSocket，挂真实 `WorkbenchApp`、主 provider、插件过滤、账本贡献、工作台提示和退出注册表。复用工作台现有夹具思路，知识库可用最小可见面板替身。初次允许宽屏进入账本，经流水行菜单“删除流水”启动，参见 `tests/e2e/workflows/ledger-ux10.spec.ts:125–136`。原确认响应丢失，首次回执 accepted，截取请求中的原键 K。切往其他模块并等退出动画结束，后续全程禁止打开导航和账本。每阶段都实际调用 `checkExitParticipants(localExitRequest("vault"))` 和 `checkExitParticipants({ ...localExitRequest("vault"), reason: "window" })`，分别创建新请求，普通导航为 true。模拟回执在明确放开前持续返回 accepted，避免退出检查自己消耗唯一的 completed。

1. **桌面同库换客户端。** 覆盖窄屏首页和专注模式知识库。窄屏让 `matchMedia("(max-width: 820px)")` 命中，专注模式用真实按钮进入。断言当前内容可见且 `workbench-drawer`、`rail-module-ledger`、`ledger-module` 均不存在。保持同路径 key，A1 → endpoint null/crashed → A2 新 token/端口、同 vaultId。断线和授权延迟期间两类退出均拒绝。放开 A2 权限请求，自动出现唯一工作台复核按钮。仅 A2 用 K，完成后两类均放行，A1 迟到无效。旧版会保留拦截却没有入口。
2. **Web 同库 A1 → B → A2。** 始终窄屏，按实际流程 abort 原 lifetime、换 sessionId 并重建工作台。A1/A2 同 draftScopeId，B 不同。B 尚在等列表时就不受 A 阻挡，B 授权后也无 A 的提示、查回或写入。返回 A2 先双拒绝，获准后在默认首页只查 K 并恢复入口，终态才放行。另测 B 独立删除用自己的键，分主体计数。旧版 A→B 可残留拒绝，B 独立结算后返回 A 又可能误放行。
3. **二次握手失败。** 在 `record-deletion.test.tsx:669–697` 的活动 QueryObserver 场景中保留健康主连接和 HTTP，第一条临时流先收 hello，确认已发出后让首次回查返回 accepted，再模拟断开。若新实现已主动关闭该流，直接投递其迟到的 close 事件。让任何后续临时流在 hello 前关闭。不要断主流，不手写查询缓存、不触发 online、不换页或重挂。旧版第二条流关闭后卡住。推荐方案断言复核阶段新增临时流为 **0**，另投递已关闭流的迟到帧验证其无效。分别让下一次自动查回及点击“重新核对删除结果”得到 completed，验证两条路径都能独立解除拦截。不得以“必须创建第二条流”为通过条件。
4. **并发、撤权与次数。** 延迟授权或原键 GET，连续点击并同时发起两类退出，仅一个复核在途。模拟换主体、旧 owner 晚清理、主流断开、会话 abort、停用、只读、库不符或缺任一能力，旧信号中止，迟到完成不清目标、不显示旧提示。主流恢复时复核原键。持续非终态推进 30 秒，检查有限次数、无缓存刷新循环，耗尽后仍可手动重查。明确 failed 展示原原因。核权读取与账本业务调用分开计数，所有 GET 都核对 capability、K、客户端。每个已发出确认的 A 场景 `confirmBatch` 总计 **1 次**，复核阶段 list、preview、confirm 均 **0 次**。
5. **不回退既有保障。** 插件夹具让常驻组件与 `WorkbenchToaster` 同寿命，切页只换内容，去掉第 743–752 行用 Rail 主动恢复的前提。保留 `621–668` 的批量预览、冻结确认和单删防绕过，保留 4 秒撤销、4999/5000 ms、离场三选、原版本冲突、无关 resync 与探测超时。新增核权读及 signal 后按请求种类断言，不能用总调用数替代写次数。

后续由实施者逐文件定向验证 `plugins/ledger/test/record-deletion.test.tsx`、新增工作台测试及 `plugins/ledger/test/motion-adoption.test.tsx`，整合后复核 A07 的 `packages/workbench-app/test/workbench-plugin-filter.test.tsx`。真实桌面重启、Web 换键和 `ledger-ux10.spec.ts` 由 Lead 串行验收。以上全部为待执行清单。

## Lead 验收

- 2026-12-23：采纳顾问建议，保留两项 Major 打开并一次闭环修复。
- 追加授权 `t1gp` 在 `wt-slot-2`（`feat/a08-ledger-undo-derived-index`）按本报告修改 `packages/workbench-app/src/workbench.tsx`（仅限导入、`handleConnection` 转发与 `withFilter` 插入 `LedgerDeletionConnection` 三处，零重叠于 A07/A09）及新增 `packages/workbench-app/test/ledger-deletion-connection.test.tsx`，同时在 `plugins/ledger/src/ui/{deletion-connection.ts,record-deletion.tsx,index.tsx,Records.tsx}` 与 `plugins/ledger/test/record-deletion.test.tsx` 落地写前观察/写后原键核查分离和常驻主体交接。
- 顾问会话 `t1gr` 已完成交付，按资源规则回收。
