# A13 Round 2 残留八项诊断与 Round 3 实施方案

2026-12-23 · Windows / PowerShell · 只读顾问 · [任务原件](task01.md)

**当前提交仍应保留 REQUEST_CHANGES。** 两个阻断项分别涉及退出时的数据处置和首连时的读值正确性。M1–M3 有可达的丢稿或越过用户确认的时序。M5、M8 应在各自的契约边界修正，N4 修正命令历史的读写不一致。以下给出替换方案和独立复验条件。所有复现均为源码时序推演。

| 审查点 | Round 3 通过条件 |
| --- | --- |
| B5 | 旧树在首次确认失效时消失，最后输入进入原端点快照。只有匹配的退出确认可触发一次策略 |
| B2 | 日期键缺证补读，非日期键同水印不重拉。午夜、迟到响应、时区变化均有断言 |
| M1 | 返回时只结束干净布局编辑，习惯输入及原键不变 |
| M2 | 真实过期重连后旧敏感 DOM 与缓存为空，同身份复核成功后可找回原布局意图 |
| M3 | A 在途时 B 原地变化，线上只能收到 A 的已确认内容。重试只处理剩余代次 |
| M5 | P06 三例开启执行，内部 ID 和十一条出站事件期望分开断言 |
| M8 | 仅有效指标保留操作 ID，停用状态可读，原桌面断言保持 |
| N4 | 扩展命令可重挂排序，停用后不能显示或执行，结果路径不落盘 |

## 证据、写入边界与实施次序

- 主检出 `main @ a00bde66` 已有未跟踪交付记录。源码定位统一以 `temp/skills-hub/worktree/wt-slot-2` 的 `feat/a13-ws-subscribe-first-and-keepalive` 为准。该树干净，父链为 `a4a190e3e → 105869133 → 1ab421c1d9ec03f1ce7db59dbc18aae116aeda23`。以 [首轮审查](../t1gz/report01.md)、[二轮实施回执](../t1gx/report02.md)、[二轮复审](../t1gz/report02.md) 定位，回到生产者、真实调用方和断言分别核实。
- 下文 `W/` 为 `packages/workbench/src/`，`E/` 为其 `engine-client/`，`H/` 为其 `home/`，`K/` 为 `packages/kernel/src/`，`N/` 为 `plugins/notes/src/ui/documents/`，`T/` 为 `packages/workbench-app/test/`，`WT/` 为 `packages/workbench/test/`。标为“建议”的签名均为拟改接口。代码位置按上述 A13 提交计。
- 对照 [首轮清单](../t1gx/task01.md)、[二轮增补](../t1gx/task02.md)、[A12 清单](../t1gw/task01.md) 和 [A12 增补](../t1gw/task02.md)。`wt-slot-1` 的 A12 检查点为 `da184713`。基线到该点有 35 个变更路径，其中 Tasks 是引擎删除逻辑及测试。将下表缩写展开、去重后共 33 条拟写路径（31 个已有文件、2 个新文件），与 `git diff --name-only a4a190e3...da184713` 的 35 条路径逐一取交集，结果为空。**路径没有交集不等于已有写权**，尤其 A12 的原清单包含内核测试通配符。
- 交付前再核对新到的 [A12 第三轮分工](../t1gw/task03.md)。它将 Tasks 改动限定在引擎及测试，Notes 限定在知识库引擎及测试，内核测试限定在检索和授权，并明确排除工作台、WS 与 E2E。复查时该树另有 `plugins/tasks/test/service.test.ts` 的未提交变化，仍与下表范围无交集。B2 引用的 `plugins/tasks/src/engine/service.ts` 在 A12 第三轮范围内，A13 只读。合入后要重核 DTO 与 nextGroup 语义，变动时只调整客户端分类和自己的测试。

| 项 | 拟写产品文件 | 拟写测试文件 |
| --- | --- | --- |
| B5 | `apps/web/src/main.tsx`、`apps/web/src/session-screen.tsx`，`W/state/browser-drafts.ts`、`W/index.ts`、`W/state/flushers.ts`，检查点复用 M3 的 Notes 与 TaskEditor 文件 | `T/web-logout.test.tsx`、`WT/browser-drafts.test.ts` |
| B2 | `E/query.ts`、`E/react.tsx`、`E/client.ts`、`K/server/ws-workbench.ts` | `WT/engine-watermark.test.tsx`、`WT/engine-client.test.ts`、`packages/kernel/test/ws-snapshot.test.ts` |
| M1、M2 | `H/HomeModule.tsx`、`H/Dashboard.tsx`、`H/useDashboard.ts`、新建 `H/dashboard-session.ts`，复用 B2 三个客户端文件和 WS 文件，`apps/web/src/main.tsx`、`K/server/capability-http.ts`、`K/server/http-app.ts` | `WT/dashboard-draft.test.tsx`、`WT/keepalive-security.test.tsx`、`T/keepalive-business.test.tsx`、上述 ws-snapshot |
| M3 | `W/state/flushers.ts`、`W/shell/keep-alive.tsx`、`N/useDocumentSession.ts`、`N/DocumentSession.ts`、`plugins/tasks/src/ui/TaskEditor.tsx` | 上述两个 T 文件、`WT/app-shell-motion.test.tsx`、`WT/vault-switch.test.tsx`、`WT/browser-drafts.test.ts`，新增 `WT/settlement-revision.test.tsx` |
| M5 | 无 | 仅 `packages/kernel/test/workbench-event-delivery.test.ts` |
| M8、N4 | `H/HomeModule.tsx`、`W/command-palette/CommandPalette.tsx` | `T/keepalive-business.test.tsx`、`WT/command-palette-search.test.tsx` |

**交 Lead 锁定的精确增补。** 本单已点名 P06、flushers 和 useDocumentSession，其中 P06 须从 A12 测试通配符中明确划给 A13。前两轮未列 `W/state/browser-drafts.ts`、`W/index.ts`、`plugins/tasks/src/ui/TaskEditor.tsx`，建议同批单文件列明，分别负责封存、受控导出和真实第二个 DirtyDoc 生产者。M2 的两个 HTTP 文件已在首轮限于水印用途，若按下文在发现响应附带持久意图支持标志，Lead 应明确增补这两处用途。不要据此扩大到整个 state、Tasks、内核测试或 Notes 目录。既有 `ws-*.test.ts` 仍按 A13 单列。协议若要求跨标签页 Cookie 级保证，另见 B5 限定，不能由本单擅改会话服务。

只读追踪 `K/dispatcher.ts`、`K/capabilities/{system,home,home-dashboard}.ts`、`K/server/{public-web-session-http,public-workbench,web-sessions}.ts`、Tasks 引擎与共享投影、`apps/engine/src/boot*.ts` 及现有 E2E。不给 A12 的 Vault、Automations、权限/偏好、监听器或引擎启动文件分配写入。保留 A17 的顶底栏和 Rail 视觉。下文沿用项目现有调用、查询协调、写入队列、原生 Dialog 与测试夹具，无需引入库或另起一套保活框架。

先补可控失败用例，再按 B5 → B2/M2 共享的事件与隔离边界 → M1/M2 看板 → M3 → 三项契约修正实施。同一共享文件一次整合，移除旧分支和旧断言。下述策略均按浏览器端点、桌面令牌、同一库与当前授权区分，终端仍独立常驻，非终端含活动页至多四槽。

## 1. B5 · Blocker · 退出意图须活过旧工作台

### 证据和反例

`apps/web/src/main.tsx:57–89,123–170,183–200` 把隔离和策略放在同一个受 `active.current` 保护的 freeze 里。服务端 `K/server/public-web-session-http.ts:108–115` 先 logout 再发 204，`web-sessions.ts:134–138` 使凭据失效，`ws-workbench.ts:194–204` 可先断 WS。重连触发 bootstrap 401，`apps/web/src/web-host.ts:22–29` 返回 null。并发能力请求也能由 `E/client.ts:125–128` 直接 abort。两者都能先按 keep 清掉 active。晚到的成功回调随后被第 58 行短路。

还有两个必须同时解决的边界。

1. `E/react.tsx:103–119,232` 的 lifetime 订阅会同步清 QueryClient 并撤子树。`N/DocumentSessionRegistry.ts:51–62` 在已 abort 时释放会话并注销登记。父级被动 effect 注册的 ended 不能保证抢在这些监听器前取到富编辑器末次输入。仅在 ended 看 policy 仍可能导出旧稿。
2. `W/state/browser-drafts.ts:7–29,55–92` 的逻辑命名空间是 `[vaultId,draftScopeId]`，访问权则检查端点对象身份。同一密钥重登会复用命名空间，`previousScope()` 也会变。禁止晚到时临时切回旧 scope、调用无参 clear、按前缀重新枚举或删除整个命名空间。`web-host.ts:75–84` 已把 **DELETE 自身的 204 与 401** 都作为已退出处理。其他请求的 401 只用于隔离，普通 WS close 或网络错误连失效证明都不构成。

### 建议替换

让 BrowserRoot 成为唯一所有者。把“谁可操作界面”“谁拥有这笔策略”“请求是否已确认”拆开。Ref 先于网络写入，React 的 busy 只管显示。建议形状如下。

```ts
type LogoutIntent = {
  readonly owner: BrowserEndpoint
  readonly policy: LogoutDraftPolicy
  readonly authRun: number
  attempt: number
  phase: "sending" | "sealed" | "unconfirmed" | "applying" | "local-error" | "done"
  confirmed: boolean
  snapshot?: SealedBrowserDrafts
}
const pendingLogoutIntent = useRef<LogoutIntent | null>(null)

type SealedBrowserDrafts = {
  readonly entries: readonly Readonly<{ resource: string, value: string }>[]
  clearUnchanged(): void
  release(): void
}
function sealBrowserDrafts(owner: EngineEndpoint): SealedBrowserDrafts
function isolate(owner: BrowserEndpoint, reason: string): void
function complete(intent: LogoutIntent, attempt: number): void
```

- 在 `browser-drafts.ts` 内复用 `scopeOf/storedKeys`，只允许 `active === owner` 且为浏览器时封存。同步复制本次实际存在的完整物理键、原始字符串值及解码后的资源名。键不出模块，导出仍是原有 JSON 数组。不要把 null 合成空串。作用域、解码或存储异常显式报错。封存对象只允许消费这组已捕获的记录，不能对任意旧 endpoint 开放读取。经 `W/index.ts:35–41` 显式导出函数。keep 无须持有正文副本。
- 清除按快照逐键比对，值变化、已删除、作用域被新 owner 接管的条目一律跳过，绝不重新扫描。保留未处理集合，删除成功立即移出，异常仅重试余项。已处置或明确放弃恢复后释放闭包中的字符串和引用。不要把快照写入全局 store、日志、登录组件 props 或另一份本地缓存。导出复用 Blob 和固定文件名，click 前先占用一次性执行权，finally 回收 URL。浏览器只能证明触发下载，不能证明文件已落盘。
- 将 `ended` 的**同步检查点入口**移到 `authenticated(current)`，在 `setEndpoint(current)` 和所有后代订阅之前给该 lifetime 注册一次性监听，处理已 aborted 的初值。切换/根卸载时解绑。保持 `EngineClient` 原有 401 先解开本请求 relay 再 abort 的处理，仍要读取 401 body 中写入结果。监听器只捕获所属 owner。原 effect 保留草稿守卫、可见性、pageshow 的安装与清理，删除重复失效入口。
- 提交时校验 owner 仍活跃、没有在途意图。同步存对象并固定 policy，再取一次检查点，发 `logoutBrowserSession(AbortSignal.timeout(10_000))`。DELETE 生命周期与旧工作台 lifetime 分开。打开弹窗时的数量只用于展示，**最终快照取自隔离瞬间**。同一 tick 双击必须只产生一笔。
- `isolate` 只在当前 owner 上进入一次。先标记正在隔离，阻断重入，暂不切浏览器草稿 scope。同步运行 `checkpointBrowserDrafts()`，再为匹配意图封存。按 `N/DocumentSession.ts:445–477`，富编辑器桥在启动 drain 时同步交付。检查点逐项捕获异常并继续其他项，显式退出还要识别内部吞掉的存储失败，不能把失败的空快照当成功。建议将 `checkpoint?(): void | boolean`、`checkpointForBrowser(): boolean` 和 `checkpointBrowserDrafts(): boolean` 串起来，只有明确失败或异常才返回 false。Notes 的 `storeBrowserCheckpoint` 要传出第 467 行的错误。Tasks 的 `keepLocal` 返回 Promise，`plugins/tasks/src/ui/task-drafts.ts:202–210,269–283` 的浏览器写在第一次 await 前发生，存储错误可能转成异步 false。故在 `browserDraftStorage` 的 write/remove 抛错前同步标记本轮检查失败，保留原错误传播。TaskEditor 对未就绪、恢复中或保存中的输入逐项判断能否证明已有本地副本，不能仅凭发起 keepLocal 计成功。预检失败时保留活动页，最终检查失败时仍必须清敏并报告保留结果未知。
- 在 finally 的同一同步提交中撤销 active、`switchBrowserDraftScope(null)`、移除 PreviousDrafts/退出弹窗、置 endpoint 为空、中止尚未中止的 lifetime。先失效后 abort 时防递归。此刻旧 DOM、Portal、旧缓存已不可达。**不得等待 DELETE、导出或动画才隔离**。继续使用现有 `flushSync`，只从最外层进入，内部用同步函数，避免 isolate 和 abort 回调互相嵌套提交。提前隔离时在无旧业务内容的宿主显示“正在确认退出”，禁用重登和上一会话批量删除。
- DELETE 正常 resolve 时先核对 `pendingLogoutIntent.current === intent`、attempt 和 authRun，置 confirmed。尚未隔离就立即 isolate，已隔离则直接消费封存。complete 只依赖该意图，不能再要求 active 是旧 owner。以同步的 `applying` 抢占副作用，再按 policy 执行，成功后 done 并释放。失败进入 local-error，允许只重试未执行的本地步骤，禁止再提交 DELETE。下载已触发后不能因后续清理异常自动重复触发。
- 等待期间普通换钥也走 isolate。把同页 `hashchange`、手动登录、initial 返回与 DELETE **串行化**。有进行中 DELETE 时先消费 URL 中的 key，暂存最新一次登录请求，仅在旧请求及策略收尾后启动 POST。请求回调，包括 catch/finally 和 verify，必须同时校验 owner/attempt 或登录代次，旧请求不能改新 busy、message、endpoint。完成旧意图前不显示新会话。若外部已替换身份，丢弃旧 UI 更新并拒绝对新作用域做处置。新端点即使同 vaultId 和 draftScopeId，也不是旧 owner。

### 线性化与失败复验

| 到达顺序 | 应观测的唯一结果 |
| --- | --- |
| DELETE 204 或其自身 401 在先，随后又收到失效 | 最后检查点一次、撤树一次、策略一次。abort 递归和后来的 bootstrap 均无副作用 |
| 最后一个 WS 断开 → bootstrap 401 → DELETE 204 | 401 时旧树已空，删除/下载次数仍为 0。204 消费封存一次 |
| 并发 call 返回 401 → lifetime abort → verify 401 → DELETE 204 | 在任一子树清理前封存，后两次失效不能覆盖策略。call 的 rejected/unknown 语义保留 |
| 仅 WS close，bootstrap 成功且身份相符或网络不通 | 保留编辑器，普通恢复仍按 M2。无 DELETE 确认不执行 clear/export |
| DELETE 503/超时，仍在原活动端点 | 清掉此次发送占用，错误留在原弹窗，恢复可编辑、可取消及再次提交，重试重新检查点。此后到达的迟发失效只保留稿件 |
| 已先隔离，DELETE 失败或超时 | 留在无正文的未确认状态，保留本机原稿和一次性封存。显式重试先 bootstrap，同一端点身份仍在时重发 DELETE。若为空会话，在未换身份且仍串行占有登录流程时重取 DELETE 401。若发现其他会话，绝不能发送 DELETE，终止旧意图并保留原稿 |
| 登录切换、旧请求重复返回、储存失败 | 新身份不接收旧提示、下载和清除。预检失败不发请求，隔离后不复活旧页。未确认允许显式选择保留并结束本次处理 |

**唯一确认规则。** `complete` 只从所绑定 DELETE 的 resolve 进入。bootstrap null 单独到达永远不能自动删稿。退出失败后的 retry、保留并结束使用普通按钮，避免用“取消”暗示已撤销服务器动作。

建议把 DELETE 成功分支收敛为以下同步操作。authRun 在新认证真正开始时递增，排队中的换钥不提前改变它。

```ts
function complete(i: LogoutIntent, attempt: number): void {
  if (pendingLogoutIntent.current !== i || i.authRun !== authRun.current || i.attempt !== attempt) return
  if (i.phase !== "sending" && i.phase !== "sealed") return
  i.confirmed = true
  if (active.current === i.owner) isolate(i.owner, "")
  if (pendingLogoutIntent.current !== i || i.phase !== "sealed" || !i.confirmed) return
  applyOnce(i)
}
```

isolate 只有封存成功才进 sealed，keep 视作无须复制的成功封存。封存失败单列错误，不允许再从磁盘任取一份代替。提前隔离后的请求失败将 sealed 置为 unconfirmed，再次发起时保留原快照、恢复 sealed 并递增 attempt。每次发送的 finally 只结束自己的请求标识，不能替仍待本地处理或新登录的流程解除 busy。

**跨标签页的硬边界。** 同一根内登录排队与逐键比对能防旧回调误删新登录或后改的值。共享 localStorage 的读后删除不是原子条件删除，尤其无法识别同值重写。要覆盖真正并发的同源编辑器，在同一封存模块把可删的物理记录绑定到每次写入唯一版本（资源名编码 + 独立随机写入 ID），成功写新版本后才退休写前已知的旧版本。版本不可复用或原地覆盖，clear 只删捕获的版本。逻辑 scope 仍为原库和密钥，读取、计数、恢复、显式上一会话清除统一用这一种格式。并发留下的独立版本要保留供核对，不靠“最后扫描到的键”选赢家。若不能扩大存储格式，须把保证限定为单根生命周期及有可观察值变化的后写，不能声称逐键相等就是跨页 CAS。

另外，服务端 DELETE 依赖请求 Cookie，连 401 都写 `Max-Age=0`。同页必须等旧响应结束再启动新登录。若验收包含**另一标签页同时 POST 新 Cookie**，现有端点无法仅凭 React 代次保证 Cookie 安全。需由 Lead 单独协调会话协议，例如请求绑定待撤销 sessionId/generation，服务端验配不符拒绝，退出通过服务端作废且不让旧响应无条件覆盖新 Cookie，同步修改 `packages/kernel/test/public-host-http.test.ts:672–678,721–724` 的清 Cookie 契约。该协议变更不在本轮写入清单，不能静默改行为。上述两点应明确区分本机草稿范围与浏览器凭据范围。

**定向测试。** `T/web-logout.test.tsx:43–49` 的 mock 忽略了 onConnection，需原样转给 EngineProvider，假 Socket 补 hello、onclose 和可控重连，按 URL 与 method 分派 fetch。用真实 EngineClient 的并发 call 401，另设在 abort 时同步注销 DirtyDoc 的子组件。上述前四行乘 keep/clear/export，先设置 `first`，发送后写入 `last`，隔离时断言末次输入与旧引用失效，放行后检查下载次数、解析 Blob、存储及缓存。再覆盖 503→重试、双击、超时、hash 切换、同密钥新 session、不同库、已变值/新增键、模拟存储异常及重复通知。保留原 110–145 行“失败后可重试”和动画一直未结束场景。`WT/browser-drafts.test.ts` 验证封存后任意旧编辑器都不能读写，过期 previous 回调无权删除、取消时无本地副作用。

## 2. B2 · Blocker · 水印只证明事件位置，业务日单独处理

### 哪些查询真的依赖日期

| 查询 | 源码依据与判定 |
| --- | --- |
| `home.habits.get` | `K/capabilities/home.ts:101–102,278–295,367–372`，跨日返回空 doneToday。工作台拿 habits()，没有外部调用的 dateKey |
| `home.focus.get` | 同文件 107–140、345–350，跨日 completedToday 归零。运行时还按 endsAt 算剩余秒数。`H/FocusCard.tsx:43–54` 的本地时钟只处理运行中倒计时 |
| `home.summary` | `apps/engine/src/boot-home-summary.ts:136–163` 包含 today 子请求，即便概览未显示今日数，缓存对象仍需更新。没有独立的 `home.summary.tasksToday` 查询键 |
| `tasks.list` | `plugins/tasks/src/engine/service.ts:137–182,321–343` 先做全任务投影再筛选。`shared/categories.ts:25–39` 的 today 会改变成员，`shared/task-board.ts:29–38,105–106,132–155` 的 ready 项还带随日变化的 nextGroup。所以默认 all、open、next 即使条数相同也可能变化。completed 项不生成 nextGroup |
| 其他 | 当前已证明事件覆盖的 settings.get、notes.list/read、home.notes.recent、home.dashboard.get、plugins.list、capabilities.discovered 按原水印。未证明的 storage.stats 等保留原逐键兜底。tasks.read 本来就不在跳读白名单，健康跨日需覆盖其同源投影 |

### 主方案采用收窄白名单

当前工作台快照没有能与 hello 配对的权威日戳。选择题单允许的保守分支，**首连对有日期依赖的既有查询补一次**。不凭响应完成时间、HTTP Date、客户端本地午夜或非空的最新 settings 反推首读业务日。无日期依赖的已覆盖查询同水印仍只读一次。这样不用给 hello 加字段，不会连带改 P06 控制帧。

建议在 `E/query.ts:132–200` 用同一个分类函数服务立即、迟到与恢复路径。

```ts
function dependsOnBusinessDay(key: QueryKey): boolean {
  const [, name, input] = key
  if (name === "tasks.list") {
    const q = input as { category?: string, status?: string[] } | undefined
    if (q?.category === "today") return true
    if (q?.category === "completed") return false
    const s = q?.status
    return !(Array.isArray(s) && s.length > 0 && s.every(x => x === "completed"))
  }
  return name === "tasks.read" || name === "home.habits.get" ||
    name === "home.focus.get" || name === "home.summary"
}
function canSkipInitial(query: Query, cursor: EventCursor | undefined, hello: EventCursor): boolean {
  return !!cursor && cursor.epoch === hello.epoch && cursor.seq === hello.seq &&
    eventBacked.has(String(query.queryKey[1])) && !dependsOnBusinessDay(query.queryKey)
}
```

1. 从 eventBacked 删去三个无条件日期能力，tasks.list 由输入再限定。保留两条路径先判 epoch 不同 → reset 的优先级，即使当前查询也依赖日期。其余不满足 canSkipInitial 的进 stale 集或逐实例 refreshQueries。未发起的 idle/pending 跳过，订阅后首次发起的正常读不因首连再补。
2. `observeRead` 在响应头到达时 finish，此刻 body 仍可能挂起。已有 `refreshAfterFetch` 以 Query 实例和 promise 合并后继读取，执行前检查缓存仍是原实例及 signal 有效。同一个查询的午夜、hello 和事件只预约一次后继。若在等待头时已因日期确定需补，仍须保留迟到 epoch 检查。不要并列直接 refetch。对于已经无观察者的查询只打失效标记。
3. 不能只修 hello。`E/react.tsx:94–97,206–229` 在健康 focus/visible 也要检查，持续前台跨日复用既有 15 秒心跳，无卡片级新轮询。取同一 qc 的 `queryKey(vaultId,"settings.get")`，仅接受成功、非失效、空闲且 `isValidVaultTimeZone(settings.dateTime.zone)` 的 zone。沿用 `@huhu/contracts` 的 `todayInZone(new Date(ms),zone)`。引擎与 Tasks 共用 `apps/engine/src/boot.ts:259,266–269,315–318` 的 settingsZone。比较 **zone 与 YYYY-MM-DD**，即使日期相同但 zone 改变也失效，不加固定 24 小时。
4. 建议在 `E/query.ts` 增加 `refreshBusinessDay(qc: QueryClient, vaultId: string, signal: AbortSignal): Promise<void>`，用 `waitForRefresh(refreshQueries(qc, {queryKey:[vaultId], predicate:q => dependsOnBusinessDay(q.queryKey)}, [signal]), signal)` 限定当前库和当前读取。每个 EngineSession 保留最近一次经检查的 `{zone,day}` 和检查代次。显式 focus/visible/pageshow 缺有效 zone 时定向补读，不能把未知等同上一次未知。短时间连续的 focus 与 visible 共享一个检查。正常 date-time-zone 事件复用 297–311 行的取消及失效逻辑，先废弃旧日戳，等有效设置回来再建立新基准。断网或心跳不健康仍走原完整 recover，不能再叠一次日期刷新。
5. 避免客户机时钟错误造成长期漏读。给 **heartbeat**（`K/server/ws-workbench.ts:169–177`）追加 `serverNowMs: Date.now()`，不动 hello、resync 和事件输出。`E/client.ts` 增 `onHeartbeat?(serverNowMs: number): void`，仅在通过 epoch、seq、健康检查并验证时间有效后调用。服务端日和本地已知日分别存基准，任一路变化皆触发，首次服务端样本与本地不符补一次并单独跟踪，避免时钟恒差每拍重读。设置未知时显式唤醒必补，常规心跳不得在后台无限重试坏设置，恢复有效时补一次。隐藏文档只标待处理，回到可见时立即复核。首次日期读跨日且 hello 已经在先时，也要在读开始记本地 `{zone,day}`，结束及首次有效心跳对照，跨日只排一个后继。一次观察无法证明日期时在首连/唤醒边界补读，禁止把“每次返回都缺证明”写成递归刷新。新连接和卸载清掉旧检查。

**时序与回归。** `WT/engine-watermark.test.tsx:47–52,86–149` 的 tasks.list 实际是无输入数字桩，未提供真实投影和业务日。将“同水印非日期只读一次”的表驱动输入改成真实无日期条件的 `{category:"completed"}` 或 notes.list，保留 changed / pending 的 1→2 计数。**同时新增**真实默认 all 和 today 分支，不得靠换桩掩盖默认键。第 204–260 行保留 B1 真实会话，unchanged 时 notes.read 仍 1，缺日证的 home.summary 为 2，单独计数。

在 UTC 23:59:59 冻结首读，习惯已勾、停止计时且 completedToday 非零、今日任务 A 明日 B。门控至次日 00:00:01 且 seq 不动，依次门控 hello、响应头、body、N+1 事件。断言同一在途窗口内的业务四键各恰好一个合并后继、A/B 成员与 nextGroup 更新、无关已覆盖键仍为 1。再测同日缺证、仅切区、夏令时、客户端偏时、健康可见、持续前台、隐藏再现、缓存替换、请求拒绝与 abort。保留 `ws-snapshot.test.ts:142–203` 的原写事件计数，该夹具直接读 HTTP 并未装配客户端查询策略。代价是首连日期键有明确的定向保守读，不宣称这些键同日零重读。

## 3. M1 · Major · 让干净编辑态退出，保持卡片实例

`H/HomeModule.tsx:59–94,187–201,286–300` 的 HomeVisit 把“本次使用过布局工具”记成整棵 Dashboard 的 key。`H/useDashboard.ts:138–171,250–256,283` 在 start、恢复预览、备份时都能置位，cancel/wrote 结束布局编辑后没有消费标记。切走后再回来，`H/HabitsCard.tsx:20–58,151–166` 的 title、draft.current.key、adding 与保护登记随重挂丢失。真正的 `leave` 在布局已干净时正应放行，给它再加拦截会破坏正常跨页。

**最小替换。**

1. 删除 HomeVisit、generation、editingSession 及 onEditingSession 的全部透传和调用。HomeModule 直接返回 `<HomeDashboard key={vaultId} {...props} />`，外层 EngineSession 仍按连接代次重置。去掉第二个编辑标记参数，注册函数前移。合并 M2 后最终签名为 `useDashboard(ui: StoreApi<UiState>, registerProtection?: ModuleProps["registerProtection"], submissionMode?: () => "durable" | "ordinary" | undefined)`。同步修改 `T/keepalive-business.test.tsx:340`，原先只传 ui 的两个测试入口保持可用。
2. 不给 Dashboard、DashboardGrid、WidgetBoundary 或 HabitsCard 加访问次数 key。沿用 `H/Dashboard.tsx:351–365,422–443` 的 instanceId、widgetType 和编辑期 inert。用 `useCrossfadePaneActive()` 的 false→true 边沿在 layout effect 中执行 `resetVisit(): void`。只在没有 inFlight、未核实、离开决策或脏布局时结束**未修改的**编辑并清上次临时反馈/预览。Dashboard 内同步收起 addOpen、resetOpen、backupOpen、cardSettings、feedback，不清 width 和 ResizeObserver。出场保留原画面，返回首帧前收好工具。异步备份/预览用访问代次丢弃过期完成回调，不让它再次打开旧弹层。清态时只在活跃且没有其他模态时按 97–101 行还焦。
3. 保留 `H/HabitsCard.tsx` 的输入改变才换键、同一稿件失败沿用键、旧成功只清原对象、忙时不能放弃，以及 5 秒可撤销删除及退出登记。布局重置不得调用习惯 clear。无需把习惯文字带出本保活槽或写进布局文件。若更改卡片可见性本身会卸载有输入的卡片，应在进入隐藏/移除动作前处理该卡片未完成工作，不能把布局保存解释为提交习惯。此项跨页证明以习惯实例仍在布局中为界。

**回归。** 保留 `WT/dashboard-draft.test.tsx:164–224` 对隐藏零宽、恢复测量及干净编辑离开再入的断言。新增完整 HomeModule + CrossfadeSwitch / AppShell 用例，启用真实目录、非零宽、带可见 habits 的合法布局（默认板不能假定已有习惯）。分别执行自定义→取消、实改布局→保存、只开备份→关闭，然后输入“散步”，切一页再回。检查原 input 节点、值、活动控件、无意外写。用一次被拒的提交先观察键，再往返重试，断言键一致。等待请求时改成另一输入，旧成功不得清新值。再走 one/two/three/next 四保护页，取消或 Esc 回来仍有稿，重新选保存只成功一次。原 `T:240–259` 单挂 HabitsCard 只能作为下层用例。

## 4. M2 · Major · 重建安全视图，按连接保管未结布局

### 区分日志缺口与授权边界

`K/server/ws-workbench.ts:155–166,254–276` 在最后连接离开后安排 1000 ms 到期，期间新的受理 HTTP 可延长至 30 s。`ws-events.ts:34–38,76–80` 的 expire 保留 epoch、推进一格并丢帧。因此 `lastSeq=n` 在当前 n+1、count=0 时小于 oldest−1。客户端 `E/client.ts:351–377` 先在 open 报 connected，再从帧识别 resync。`E/react.tsx:147–168,191–203` 合成策略事件，`W/shell/keep-alive.tsx:220–227` 清槽，`AppShell.tsx:552–565` 换非终端 key。只在 recover 排除四个读键不能保住组件内部的事务。

**两个反例决定协议。** 同 epoch 不足以证明普通断线。第一，`ws-workbench.ts:104–125` 目前只遍历 active，休眠 scope 在宽限结束之后错过真实策略变化。第二，重放重新投影为 null（285 行）也发同代 resync，P06 正好有此用例。不能按 id=`knowledge-resync`、延迟时长、同库或仅 epoch 相等恢复。

- 在服务端对 `knowledge.policyChanged` 和 Notes 启停继续给活跃 scope 换代，同时也对 `scoped.values()` 中未 active 的日志换代。仅在这两类事件遍历休眠项，不重新激活、不补投影、不增加订阅或泄漏隐藏事件。活跃项只轮换一次。投影异常仍 resetScope。若活跃桌面 scope 刚好失去最后有效凭据，也须在移出 active 前完成本次换代。Web 信号 abort 后沿用 forget 删除。
- 将 `resync(journal: EventReplay, reason?: "history-gap")` 的可选原因**只**用于已鉴权、带准确原 epoch、非负安全整数 lastSeq 严格落后且 `since(last).resync` 的正常历史缺口。仅此分支附加 `reason: "history-gap"`。缺 epoch、非法/未来游标、换代、投影拒绝或异常绝不打标。第 124 行实时帧过大和第 288 行重放预算溢出另走原无标记控制帧，不改变 P06 的预算帧形状。第 276 行判游标要先验证 last 原串为十进制数字，再转数值，防止空串被转成 0。此次仅为有证明的历史缺口恢复草稿。缺证明的控制帧沿用清零路径。只有使用主体投影的日志才能发此证明，未经投影的通用 replay 不打标。
- `EventStreamOptions.onResync(info: { kind: "history-gap" | "reset", cursor?: EventCursor }): void`。覆盖 this.epoch/lastSeq **之前**保存旧游标，仅可信控制帧、reason 命中、原 epoch 已知且相等、序号有效向前才产生候选。`msg.type === "resync"` 要先判断这个原因，不能让普通的 seq 跳号判定抢先吞掉有证明的缺口。普通帧断序、过期连接、首次 HTTP/hello 异代及明确策略变化均走 reset。保留原有 `onEvent` 与 `onState` 语义，给 `reconcileSnapshots` 传 `() => resync({kind:"reset"})`。`E/client.ts:363` 的消息类型同步增加可选 reason 与 serverNowMs，并在运行时校验。`plugins/ledger/src/ui/deletion-connection.ts:124–155` 用无参回调，可忽略新增参数，仍须收到所有 resync。不要靠客户端推算服务器宽限期。
- `EngineSession` 对两类都先中止旧 refreshes，在同一个 commitBoundary 里隔离或清零事务、`purge(false)`、发布原合成策略事件。依旧撤下受限 Notes、Safe、搜索和 Portal，取消结算，终端独立。不得给 Home 整树豁免，首页近期笔记和活动也可能含敏感数据。检查 query.reset/remove 及晚到旧结果，保证旧缓存不回灌。explicit policy、连接更换、lifetime abort、换库、注销、实际撤权直接清零。safe.locked 仍只影响 Safe。短线、online 仍走 recover，不把 connected 当作重建完成或授权通过。

### 事务的所有权与重接

建议 `H/dashboard-session.ts` 只放状态和纯操作，不导入 hook 或 Provider。采用 `WeakMap<EngineClient, DashboardSession>`，`dashboardSession(engine)` 取值，`disposeDashboardSession(engine)` 清空并删除，EngineSession 的实际卸载和 lifetime 负责释放。单一客户端在 `packages/workbench-app/src/workbench.tsx:297,476–484` 创建并注入。**连接代次 + 客户端实例**界定所有者，禁止按 vaultId 全局复用。测试 mock 也须返回稳定的 engine、qc，不能像 `WT/dashboard-draft.test.tsx:15–29` 那样每次 render 造新对象。

```ts
type Draft = Readonly<{ base: DashboardBoard, board: DashboardBoard, requestId: string }>
type Submission = Readonly<{
  input: DashboardUpdate
  idempotencyKey: string
  intentKey?: string
  operationId?: string
}>
type Edit = {
  phase: "editing" | "saving" | "verify" | "retry" | "conflict"
  draft: Draft
  submitted?: Submission
}
type DashboardSession = {
  getSnapshot(): Readonly<{ generation: number, checking: boolean, edit?: Edit }>
  subscribe(notify: () => void): () => void
  hasPendingWork(): boolean
  setEdit(generation: number, edit: Edit | undefined): boolean
  suspend(): number
  resume(generation: number): void
  reset(): void
}
```

- 以 `useSyncExternalStore` 订阅稳定不可变快照，修改时同步替换并通知。将现有 liveDraft、draft、unverified 与保存标识收为唯一事务，`busy`、受保护状态、是否显示 verify 从事务派生。不得保存 DOM、QueryClient 数据、密钥、插件查询、笔记预览、恢复备份、模态、离开回调或任意错误正文。普通 UI 的 notice、latest、recovery 和 leave decision 仍留本地。卸载只注销页面保护、终止待决导航与旧 UI 回调。成功、明确取消或身份边界才清相应稿。真实根卸载应同步使旧回调失效，effect 的依赖变化不能误作会话销毁。
- `suspend()` 同步递增 generation，隔离编辑数据。对外快照隐藏 edit、checking=true。原 saving 一律变成待核实，保留完整提交副本。原 verify/retry/conflict/脏布局保持语义。旧 Promise 仍可结束，但其 then/catch/finally 全部检查 store 实例、generation、原提交键和挂载租约，不能改缓存、清新 inFlight 或放行导航。特别在 `wrote` 的 cancelQueries 前后都要检查。先撤销旧 leave，再由新实例按 checking/有稿/在途重新登记保护。检查中不允许编辑、保存、丢弃或把“看不到稿”视为空闲。把 `H/useDashboard.ts:128–136` 的浏览器 beforeunload 登记移到 EngineSession 订阅事务的生命周期，用内部 `hasPendingWork(): boolean` 判断。只要尚有被隔离的编辑，保护就不能消失，真实退出后解绑。
- 浏览器身份校验复用 `apps/web/src/main.tsx:138–155` 的 bootstrap。建议在 `E/client.ts` 的 lifetime 同级按 endpoint 注册 `bindBrowserVerifier(endpoint: EngineEndpoint, verify: () => Promise<"same" | "changed" | "offline">): () => void`，BrowserRoot 在 authenticated 时绑定，切换及卸载解绑。复核 baseUrl、vaultId、vaultInstance、generation、sessionId、draftScopeId 和 active 对象。vaultInstance 只在 `apps/web/src/web-host.ts:3–8` 的 BrowserEndpoint 扩展上，不能假定通用 WorkbenchEndpoint 有此字段。401/不匹配走 B5 的隔离，网络失败保持封存并提供重试。缺 verifier 的 Web 不得默认为 same。桌面以同一 engine、endpoint、connectionGeneration 和当前授权读取为证，不把令牌串存入状态。
- 只在身份确认后用禁用旧缓存的当前请求取 `home.dashboard.get`，检查 observeCursor 的 epoch 与本次 resync 一致，核对 view.vaultId、有效来源、读写能力及 writable。发现读必须属于恢复后的代次，旧缓存里的能力名不能作授权证明。复用重同步后的新读取，避免命中 open 阶段的旧 Promise。可以让 `refresh` 对有挂起稿的看板键只失效，由受控的新读承担唯一补偿。遇到明确拒绝、身份不符或新安全代次即时 reset。网络失败、暂时不可识别的原件保持隔离，仅显示核实/重试入口。每次 await 前后复查 generation 和 lifetime，第二次 resync、logout、端点切换须废弃第一次的回调。非敏感未结写不能在重挂时重新生成键、自动重发或借旧视图越权展示。
- 仅当 generation 匹配且未 checking 时 `setEdit` 才同步成功。`resume` 核验代次后才公开已核准的 edit，`reset` 先递增 generation 再清明文及在途引用。未提交且基线未变恢复原稿，同库已出现不同 revision 则保留原稿进入 compare。冲突解决仍须用户明确选择。无论普通 resync 时 Home 是否活动，原 layout 输入只归属该事务。重新进入时从同一 store 订阅。未结或待核实期间禁止 resetVisit 清稿。工作台正常离开继续先走 leaveGuard，不提高四槽上限。

### 写入核实的具体协议

这里有一个容易误判的事实。`H/useDashboard.ts:174–209` 当前只给 `home.dashboard.update` 传 `idempotencyKey: current.requestId`。`E/client.ts:220–243,272–280` 还会另造传输 requestId，成功的 call 只返回 data。`K/dispatcher.ts:751–795` 的普通幂等库和按 intentKey 认领的持久回执是两条不同路径。`packages/contracts/src/capability.ts:168–185` 的 readOperation **不接受 idempotencyKey**。不能把现存键换个字段去查一条从未登记过的回执，不能把当前布局碰巧相同当作特定调用已完成。

1. 复用已有持久能力。`K/capabilities/home-dashboard.ts:189–205` 的 update 使用 durableExternal，工作台成功返回 DashboardView。`apps/engine/src/boot.ts:339–350` 仅可写且有 rootIdentity 时装配账本。完整发现接口第 31–43 行有 durableIntent，工作台使用的精简列表只有 name。用 `K/server/capability-http.ts:171–177` 现有工作台 names 发现调用，缓存一次 `defs = dispatcher.discover(caller)`，从其中选获准的 update 定义，调用 `dispatcher.supportsDurableIntent(def)`。将结果作为该次响应头 `x-huhu-dashboard-intent: 1` 或 `0`，保持 names JSON 形状，桌面 `K/server/http-app.ts:113` 同步 expose。在 `E/client.ts:194–218` 同次消费响应头，结果形状校验通过且仍属本次发现代次时更新，`dashboardIntentSupported(): boolean | undefined` 供提交时同步读取。只在明确 0 时使用普通模式，能力不在授权列表时禁止写入。真实首页未发现、标记缺失或发现失败时等待重取，不能在原键重试时降级。切换/撤权清空。该小改动须在 Lead 的 HTTP 清单中注明用途。真实首页已有发现门槛，不加全量 schema 请求。无持久能力的正常可写宿主仍可用原幂等写。
   - **调用方必须成套调整。** `H/HomeModule.tsx:93,113` 把已有 `useDiscoveredCapabilities()` 放到 useDashboard 前面，生产入口显式传第三参。该函数读取本轮有效的发现状态、update 是否获准及 engine 上的标志，给出 durable、ordinary 或暂不可提交。长寿命的保护登记通过 ref 调用最新函数，不能捕获首次 render 的空清单。`apps/desktop/test/use-dashboard.test.ts:73–125` 和 `WT/dashboard-draft.test.tsx:46–48` 仅挂独立 hook、没有发现观察者，前者还假定 fetch 全是 JSON POST。独立调用省略模式提供者时明确使用已有普通幂等契约，提供者存在却返回 undefined 则禁写，不能用 `provider?.() ?? "ordinary"` 混淆二者。真实 Home 测试显式配置能力列表及标志，`T/keepalive-business.test.tsx:340` 普通模式沿用两参，另加传第三参的持久模式用例。任何模式都不能切换已冻结的 Submission。
2. 编辑生成的 requestId 作为**唯一业务键 k**。提交前冻结 `{instances,layout,baseRevision}` 及写入模式，普通模式传 `{write:true,idempotencyKey:k}`，支持持久意图时同一请求再带 `intentKey:k`，由 Dispatcher 单次走 durable 分支，无双写。之后同一笔重试复用冻结输入、键与模式。若操作在等待中丢回执、反序到达或 `details.outcome === "unknown"`，先于普通错误码判断进入 verify，保存可信的 `details.operationId`。明确被拒走原错误/冲突流程。不要在卸载 finally、自动刷新或核对失败时换键。调用仍在途时重复 save 必须返回同一个 Promise。
3. `checkLatest()` 在持久模式先 `engine.readOperation({capability:"home.dashboard.update", intentKey:k}, signal)`，比对 capability、operationId 与本地已知值，若仅有 operationId 按 `{operationId}` 查。验证 receipt.state、result.ok、DashboardViewSchema 和 vaultId，参考 `plugins/tasks/src/ui/task-drafts.ts:346–383`。completed 并成功才算该操作完成。再读当前布局，若已有更新显示最新值及提示，不能以旧回执覆盖更新版本。accepted、paused、unknown、invalid-output、查询失败、已知 operationId 却查无结果、ID/库不匹配均保持锁定并可再核实，禁止重发。failed 且明确未写可解锁给用户处理，注意终态失败可能已被账本记住，不能自动换键再交。
4. 没有 operationId 且原 intent 查无记录，或原本就是普通幂等模式，读最新 `home.dashboard.get`。只接受同库、有效且授权的原件。相同基线只说明**目前尚未观察到提交**，提供用户显式原键重试，核实未结束前不可修改已提交副本。不要把当前 230 行“尚未保存”当作强证明。普通模式不同 revision 且布局一致可确认期望结果已在盘，明确这是布局回读，不能虚构 operationId。不同布局进入比较，未知原操作不得经 `resolveCompare(false)` 悄悄生成新键。只有原操作确知失败/冲突或用户明确解决差异、确认新的编辑意图时才产生新键。`K/dispatcher.ts:280–284` 缺失或停用也会给 NOT_FOUND，故原意图模式重试前必须再确认当前定义仍可见、写权有效且账本仍可用。核实动作不得自动写。保留 `K/capabilities/home-dashboard.ts:143–155,184` 的 baseRevision 与文件版本条件写。
5. 原 `useDashboard.ts:317–353` 的 recovery.commit 是另一种显式恢复写，不能把它转换成 dashboard.update 重试。该处原本只传 `{write:true}`。改在调用前生成并保存 idempotencyKey，另存 `type RecoveryCheck = { capability: "home.dashboard.recovery.commit", idempotencyKey: string, operationId?: string }`，与可重试的 Submission 分开，允许没有布局编辑的独立核实态。若恰逢重同步，有 operationId 按该 ID 核实，无 ID 仅重新读取已提交状态，明确提示无法归因。禁止在会话状态中携带整份导入备份或自动重放恢复确认。恢复预览本身重新生成。

**必须覆盖。** `T/keepalive-business.test.tsx:30–45,152–175,336–375` 当前只模拟 open，且所有请求都 JSON.parse(body)。未挂 BrowserRoot 的测试须显式绑定同一 endpoint 的 verifier，结束时解绑。按 method/path 分派 bootstrap、names、GET operations、POST call。让 Socket 保存完整 URL、能发送自定义 epoch/seq/reason。联动 `packages/kernel/test/ws-snapshot.test.ts` 真实连接，最后一个 socket 关闭后等待服务端 close 确认，期间禁止水印 HTTP 续期，等超过 1000 ms（可沿用 `server.test.ts:669–686` 的 1150 ms），再带旧 epoch/lastSeq 重连，断言实际帧和后续实时事件。另测闲置后先撤权再重连必须换代，拒绝重放不带恢复证明。

客户端按原始帧次序跑编辑未写、在途、丢回执、已提交后又被第三方更新四组。门控身份核对，先断言旧受限节点、明文、弹层及旧 query 已消失，再验证未确认前不展示，成功后草稿/基线/键一致。对照 online、短断线无补帧、第二次 resync、撤权、换 session/同密钥、换库、注销和迟到旧成功。未发送的写次数 0，确认完成的不再写，查无记录且用户重试的两次传输同键同输入、业务提交至多一次。在 `packages/kernel/test/ws-snapshot.test.ts` 以真实 Dispatcher 和可用 ledger 测一次领取和回执，同时覆盖 names 响应 1/0、桌面跨域可见、查无记录与同键不同输入拒绝，不能仅凭 mock 的 `[k,k]` 宣称只落盘一次。保留 `apps/desktop/test/use-dashboard.test.ts:104–180` 的旧读取消、同 Promise、错误库与卸载行为。

## 5. M3 · Major · 结算锁定文档内容代次，队列只写获确认的快照

### 生产接口和不变量

`W/shell/keep-alive.tsx:242–304` 的 versions、completed 只记 ModuleProtection，`dirty.includes(doc)` 识别不了同对象 B 的延迟输入。`W/state/flushers.ts:38–49,112–129` 只给出活对象。`N/useDocumentSession.ts:115–122` 的 save 会一路 `flush({untilClean:true})`，`N/DocumentSession.ts:1127–1145` 内部能再次排空并写新版。仅在 save 后查 dirty、改成 untilClean:false 或只在对话框比较版本都挡不住队列内变化。

复用 `DocumentSession.ts:191,403–418,635–647` 的 revision/dirtyRevision 和 `699–705` 的 SaveSnapshot。建议在 DirtyDoc **强制**增加下列成员。原 save/keepDraft 继续服务切库和退出，和第五页的单代次授权有不同职责。

```ts
export type SavePermit = { readonly revision: number, current(): boolean }
export interface DirtyDoc {
  revision(): number
  saveRevision(permit: SavePermit): Promise<boolean | "draft">
  holdAutosave?(): () => void
  // 其余 label、drain、isDirty、save、keepDraft、checkpoint、subscribe 保持原职责
}
type FrozenDoc = { readonly doc: DirtyDoc, readonly revision: number }
```

内容变化时单调递增，A→B→A 也不同，不用时间、对象引用、isDirty、baseVersion 或发射次数替代。DirtyDoc 实例标识会话，revision 标识同一会话的稿件。基线代次另外挡住重载、断连和撤权。只切换“保存中/错误”不增内容代次。`clearDeniedBrowserDraft:1250–1274` 直接清空正文，需让内容代次也失效。所有用户修改、恢复、合并和字段重排均核对已有递增位置，避免 setText 双加。原切库 `collectDirtyDocs(): Promise<DirtyDoc[]>` 和 `settleDirtyDocs` 签名不变。

### 将检查放到真正的写边界

1. `useDocumentSession.ts` 登记 `revision: () => s.getSnapshot().dirtyRevision`、`saveRevision: permit => s.saveRevision(permit)`。在 `DocumentSession` 增加 `async saveRevision(permit: SavePermit): Promise<boolean>`。入场固定 `const expected = permit.revision, generation = this.baselineGeneration`。定义 `valid()` 同时验证导航/整批许可、revision、isBaselineCurrent(generation)、无 lateWriteConflict、无未核实/冲突及可提交输入状态。断线恢复中直接返回 false 待重新取样，不跨连接续写。
2. 首先 valid，沿用 `drainForWrite(generation):1107–1124` 交付桥内输入，保留 drain 失败时的草稿保护，await 返回立即 valid。若等候队头，在真正出队后再核对。**最多取一次** captureSave，只把这份快照交给原 `queueSave(snapshot, write)`，不再走 untilClean 循环。已由先前写入变干净则跳过，不追加请求。不得因结算失败永久取消新编辑的自动保存。原手动保存、退出保稿与 IME 规则继续独立。
3. `serializeWrite:939–957` 会 await previous。`writeFields:1037–1046` 甚至会原地重排 queuedSaves 的 text 和 revision。闭包必须比较**独立固定的 expected**，不能比较一份已被改写的 snapshot.revision 与当前 revision。建议把 `doSave(snapshot: SaveSnapshot, permitted?: () => boolean)` 的许可传到底，在入口及 `beginFileWrite(write)` **之后**、`outcome = "unknown"` 和 `this.request("notes.save",...)` **之前**再次同步判定。beginFileWrite 会 emit，订阅者能同步改稿。许可不成立以 unsubmitted 清理本轮 saving 状态，恢复 dirty/saved 或保留冲突，经 finally 正常 finish，不能制造未知写。普通保存无需结算许可。
4. 已经提交 A1 后出现 A2，必须照常吸收 A1 回执、更新文件版本、认领通知、进行必要对账，不能为了中止导航丢掉真实回执。外层返回 false、留下 A2，绝不因本次确认再排 A2。等价 Markdown 在 773–782 行内部规范化也会递增 revision，若不专门标识该次无写规范化，按变化保守刷新一次，已干净的记录下次不会再写。遇到未知或版本冲突保留原对账路径，不生成新 writeId 盲重试。
5. 排除独立自动保存干扰。验证“结算未提交新稿”时先关闭 autosave 再数 notes.save。另开 autosave=true 验证原本的定时保存不会被结算主动触发或吞掉。若定时器恰在结算内触发，令本轮受保护文档在动作期间暂缓**尚未发出的**自动写，记录待恢复，结算退出时按当前状态重新 arm。动作开始先为此次快照内所有支持自动保存的文档同步调用 `holdAutosave()`，在外层 finally 逐个释放。暂停计数归零后只恢复一次。队列内也检查暂停代次，已发请求只收回执。不要把自动保存的合法独立回执记成第二次结算。

### 结算协调

- 用 flushers 原活动 scope 维护只读同步取样 `currentDirtyDocs(): DirtyDoc[]` 和 `isRegistered(doc: DirtyDoc): boolean`。后者同时检查 `dirtyDocs.has(doc)` 与 `dirtyDocs.get(doc) === activeScope?.key`，避免未绑定 scope 时把已移除的对象误认成已登记。另把 `collectDirtyDocs` 的 drain 后重读结果转成不可变的 `FrozenDoc[]`。建议同一同步段完成“检查 scope、读取活跃登记、取 revision”，避免在 Promise 返回后才第一次锁版本。若等待 drain 期间注册集合改动，新加入的编辑器也须先 drain 或本轮暂停重取，不能把未排空者当干净。保留 `activeScope !== scope` 中断。对话框初次选择按展示时的版本生成。点击时再排空，若已有变动就刷新选项，不能静默改为确认新版本。
- 每个 Choice 闭包锁定 `Map<DirtyDoc, number>`、原模块保护版本和本次导航请求。把可变的最新 choices 与本次许可分开。同步 `same()` 校验当前 request、授权/导航、原登记和每个仍待处理的版本，查全体当前脏记录有无新增/换代。对已完成的 A 仍查它是否重脏，不能只查 B。原对象消失、重建、变代或由脏转净又被编辑都暂停。只因本次成功转净可继续。不能因文档已移出 dirty 数组就忽略其版本变化。
- 在每次 await 后及每一笔动作前、传入文档的 `permit.current()` 中同步检查整批。permit 只做同步检查，不可递归 drain。顺序执行保护动作和逐文档 `doc.saveRevision({revision, current:same})`。A 成功只记 `completedDocs.set(A, rA)`，若 B 此时已变，仍承认 A 的已知回执，暂停 B。`completedDocs` 挂在本次 Settlement，与模块 completed 同寿命，重建 choices 不清空。已确认成功的同代次禁止再次调用，若仍显示脏，提示核实并禁止释放。异常与 false 一律走重新采样、刷新 choices、可读错误、停留原页。旧请求失效直接结束，不能更新下一次弹窗。
- `W/shell/keep-alive.tsx:40–79` 的 `await action → verify → 退场 → verify` 都保留。最后一次异步 verify 之后，在 `finish(id)` 内、置空 pending 和 `enter(id)` 之前**同步再核对**原选择的版本、文档/模块为空、change.current() 仍真，不能在 verify 的 .then 间隙漏收输入。建议 `finish(id?: string): boolean` 返回本次是否已终结。最终校验失效返回 false，保留 pending，由 onClosed 走原 76–78 行复开弹窗并清 released。已失效的旧请求不能复开。取消/Esc 不执行写入，保留原触发点还焦。原 `W/state/ui-store.ts:94–126` 的先守卫后准入和 LIMIT 不动。

### 不能漏掉的第二个生产者与复验

`plugins/tasks/src/ui/TaskEditor.tsx:602–675` 同时登记新任务和现有详情，每次渲染会重登记。第 739–755 行 save 能排队追写，887–942 行在读取编辑器和暂存后才真正发请求。只给 Notes 加必填签名会留下编译错误，给其他文档默认 revision=0 并继续普通 save 会留下同类越权提交。

- 使 DirtyDoc 在同一个编辑会话内身份稳定，最新回调由 ref 提供，任务切换或关闭才换登记。与独立的 registerTaskDetailSession 分开管理。以递增 ref 跟踪 `replaceDraft`、标签文本和 body bridge 的实际内容改变，`drain` 运行现有 `readDraft()/port.flush()`，覆盖 `liveDraft()` 的待入标签和富文本。自有成功回执只换文件基线时不当作用户新编辑，回执中合并的后到输入仍须新代次。
- 新任务继续仅 keepLocal，不能把结算变成创建任务。只有本代次确已暂存且可恢复，才允许该结算把这条记录视作已处理。当前 `isDirty: () => true` 不能配合“save 后必须 clean”原样照搬。建议为此类登记返回明确的 `"draft"` 回执，结算只对这次选择的相同代次豁免该项，并把 `saveRevision` 的返回类型统一为 `Promise<boolean | "draft">`，普通 true 仍必须干净。`verify` 和 `finish` 都要从当前脏集里仅减去同对象、同代次且收到 `"draft"` 的条目，不能放宽其余条目的清空条件。任何后续编辑立即取消豁免。切库和退出保留原检查。
- 详情保存给 `writeOnce(permit?: SavePermit)` 传入受限许可，复用同一互斥及原操作核实。若已有提交先等待回执并重新检查，禁止把 queued 置真来追写。每次 await 后、尤其 readDraft、keepLocal 后和 tasks.update 前再验许可。冲突 rebase 需新确认，受限路径不进入 do/while。用户新输入的独立排队不能被旧结算清掉。未知写仍按 tasks 的原意图核实。
- 同步更新所有测试登记，含 `WT/vault-switch.test.tsx:119,163,218,228`、`WT/browser-drafts.test.ts:92`、`WT/app-shell-motion.test.tsx:695`、`T/web-logout.test.tsx:26`、`T/keepalive-business.test.tsx:281,291`。没有给缺失实现自动放行的兼容分支。

| 门控点 | 第一次确认之后 | 再次确认 |
| --- | --- | --- |
| 两个真实 DocumentSession，A1 正在写，原 B 对象从 B1 变 B2 | 正文请求只有 A1，B 的 saveRevision 不进队，原页和弹窗仍在 | 只提交 B2，成功后才导航 |
| A1 发出后本身改 A2，B 未动 | 只吸收 A1 版本，A2 留脏，B 不发 | 用 A1 的新文件版本写 A2，再写 B1，A1 不重复 |
| 弹窗展示到点击、drain 期间、队头受阻、字段重排、beginFileWrite 的同步 listener 各变一次 | 过期许可不发 notes.save，A→B→A 同样拦住 | 用户看到刷新后的选择并重新确认 |
| A 成功、B 失败/未知，或退场中新增 C、原对象被替换 | 不释放，不重复 A，不越过未知结果 | 已确认者跳过，未知先核对，仅剩余版本可写 |
| 等待中撤权、换库、卸载、取消，或设置保存中又提交新编辑 | 旧请求不能执行下一动作或导航，错误不得污染新请求 | 新会话无旧选择，原触发点还焦规则不变 |
| 任务详情等待 keepLocal 时迟到输入，新任务已经暂存 | 详情新版未随原许可写出，新任务不触发 create | 重新确认仅处理剩余代次，重开真实回读本地草稿 |

保留 `T/keepalive-business.test.tsx:261–334` 的新增对象和撤权用例，另用真实会话、deferred 回执及内容数组断言 `[{path,text,expectedVersion}]`，不能只看 dirty 的最终布尔值。

## 6. M5 · P06 · 三个场景共有十一条事件期望

`K/server/ws-events.ts:46–54` 在展开事件后用局部 epoch/seq 覆盖外层 id，缓冲中的 event 仍是原投影事件。`ws-workbench.ts:117–125,279–291` 重放重新授权，必要时重新编码。当前只需改 `packages/kernel/test/workbench-event-delivery.test.ts` 的期望构造。不能直接调用被测 EventReplay.frame 生成期望。

```ts
type Published = ReturnType<Awaited<ReturnType<typeof fixture>>["publish"]>["event"]
function wire(event: Published, epoch: string, seq: number) {
  return { ...event, seq, id: `${epoch}-${seq}` }
}
```

| 现行行号 | 精确替换，外围 expect / poll 保持 |
| --- | --- |
| 161 → 167、168 | `[hello, wire(one.event, hello.epoch, 1), wire(two.event, hello.epoch, 2), wire(shared.event, hello.epoch, 3)]`，first 和 sibling 共用 |
| 169–172 | `[otherHello, { ...wire(shared.event, otherHello.epoch, 1), payload: { path: "shared.md", change: "modified" } }]`，继续验证另一个主体拿不到 writeId |
| 189–190 | `[wire(offline.event, hello.epoch, 4), wire(last.event, hello.epoch, 5)]`，游标已到 3 |
| 199、204–205 | 两个拒绝重放的 resync 仍为 cursor 作用域 seq 5，不给控制帧加业务 id。尾帧换 `wire(tail.event, hello.epoch, 6)` |
| 222、227 | 第二用例换代前用 `[wire(first.event, original.epoch, 1)]` 和 `wire(next.event, original.epoch, 2)`，不能提前引用第 229 行变量 |
| 246、249 | stale 的 resync 保留新 desktopEpoch、seq 0。后续用 `wire(fresh.event, desktopEpoch, 1)`，不能用初代或 webEpoch |
| 272–274 | 超预算只发 resync seq 2，随后 `wire(live.event, hello.epoch, 3)`，仍要求没有部分重放 |

保留 33–41、102–111 的投影/发布和 139、151、155、159、181、192–194 的原 `event.id` 比较，保留投影次数、19 次隐藏事件、终端无帧、监听器回收和两主体换代断言。三处首红只是 167、222、272，不能只改这三行。静态反查 apps、packages、plugins、tests 的测试文件中 `evt-N`、对象展开和 WS 消费。内核 `event-log.test.ts:85` 是总线失败日志，保留 evt-1。`server.test.ts:499–701` 主要断言 seq、预算与控制帧，`public-workbench.test.ts:344–385,468–489` 验证身份和投影，`ws-snapshot.test.ts:69–141,205–284` 已覆盖局部 ID。未发现第二个要替换出站全局 ID 的文件。**静态检索不能代替启用 P06 后的实际复跑。**

## 7. M8 · 让可操作指标和状态占位各有身份

`tests/e2e/shell.spec.ts:2703,2767–2774` 停用 Tasks 前等待 card-open 可见，停用后两个 ID 数量为 0，隐藏仍算存在。`H/HomeModule.tsx:157–167,187–193,307–368` 的 metrics 属 kernel，任务插件停用后概览仍在。第 345 行非 ok 的 div 错用了操作 ID。**生产代码没有 card-today 渲染点**，只有第 2774 行的零数量断言。tasksToday 是服务端独立字段，不能为满足负断言新增指标。

- `metric(testId, icon, labelAndUnit, value, target, field)` 保留 `data.enabled[target] ? data.status[field] : "disabled"`。只有 ok 渲染原 MetricButton，保留 `data-testid={testId}`、图标、数字、点击目标及合法 0。只在 ok 时应用任务卡回传的 tasksOpen，不能让旧卡片回传覆盖无权状态。
- 其余分支用 ``<div data-testid={`${testId}-status`} data-status={status}>``，保留可读标签和“已停用 / 无读取权限 / 暂不可用”。不可用才有按钮定向 refetch summary，停用与拒绝均不导航、不显示数字。整体查询失败仍走 WidgetReadStatus。notes、plans 同一规则，互不牵连。保留真正任务插件 widget 的 allowed 检查及现有布局占位。无需修改聚合、schema、样式或原 E2E。
- 改 `T/keepalive-business.test.tsx:405–423`，固定 `status.tasksToday` 和完整返回体。分别断言 ok 的 card-open 是可聚焦按钮且为 0，status 节点不存在。另外三态反之，核对原文、data-status、无数字、无任务入口。模拟仅 today 失败而 open 可用、反向故障、拒绝带旧计数、重试成功、停用再启用。检查其他两指标仍为 3/4。等待稳定状态节点后再判数量，不能用加载瞬间的空 DOM 冒充成功。保留 `shell.spec.ts:1465,1472` 的 0→1 与 `workflows/acceptance.spec.ts:1129–1141` 整体失败重试后 card-notes 可见。

## 8. N4 · 扩展命令历史只排序当前可执行项

`W/command-palette/CommandPalette.tsx:52–61,112,221–240,291–350,382–403` 写入所有非 result 项，却只回读 mod/cmd。扩展 ID 为 `ext:${pluginId}:${id}`。`palette-model.ts:38–56` 对空查询按 recents 排序，故重挂后丢排序。另一个反例是畸形数组中一个非字符串会让当前 filter 抛错，丢掉所有合法记录。

建议同文件内设单一入口 `normalizeRecents(value: unknown): string[]`。先 Array.isArray，再逐项检查字符串，允许非空 `mod:`、`cmd:` 和插件名与命令名均非空的 `ext:`，拒绝路径分隔符、空段和控制字符。按原序去重、最多 8 条。禁止 res、search、未知前缀、非字符串。读保持 try/catch，写须同时满足 `it.group !== "result"` 与该允许项规则，然后只对 `[it.id,...recents]` 做同一规范化并存 `huhu.palette.recents`。存储失败仍能执行。不能因为选择了 result 就重写历史，更不能记录标题、搜索词、路径、参数或闭包。

回读只提供 ID 排名，`rankItems(base, q, visibleRecents)` 的 visibleRecents 从当前 base 取交集。base 必须来自已打开的当前 registry 与客户端的最新插件清单，且扩展还满足 `registry.hasVisiblePlugin(pluginId)`。加载中不能用空清单永久剪掉磁盘历史，也不能用历史反建命令。切客户端、清单换代或关闭再开时使旧异步结果失效，旧列表不可执行。在选择和 214–219 行执行 pendingAction 前复查 isCurrent，防止选择后停用仍调用 `plugins.commands.run`。保持关闭态无新增订阅、非空搜索分数顺序和安全事件清空逻辑。

在 `WT/command-palette-search.test.tsx:249–264,473 起` 扩展已有 sample/clip 夹具。执行可见扩展、确认仅存 ID、卸载重建但保留 localStorage、等待异步清单后空查询排第一。随后停用/换端点/旧响应迟到，不能显示或执行。再测重复去重、超过八项、非法 JSON、混合坏值、存储抛错、mod/cmd 仍可用，执行 res 和 search 均不改存储。保留 `T/keepalive-business.test.tsx:377–403` 的打开、退场、关闭三种撤权检查。关闭触发的正常执行须使用选中时的清单代次、当前客户端和最新可见性复核，不能用关闭后自然为空的 base 拦掉所有正常命令。

## 9. 交给实施者和独立审查者的验收顺序

**现有证据。** [二轮回执](../t1gx/report02.md) 记录的是 Windows 30 个文件最后一次结果，445 通过、3 失败、48 因筛选跳过。三个首次失败点都来自开启 P06 的事件帧比较。M8 是静态断言矛盾，不能写成已观察到的 Playwright 失败。以上均未由本顾问重跑。

**后续定向验证。** 在 A13 候选提交记录 SHA、相对 1ab421c1d 的文件差异，并再对照 A12 当时的实际 diff 和单文件分工。按主机内存、磁盘、共享验证锁和 Windows 桌面隔离要求执行。单测启动前物理可用内存至少 12 GiB，E2E 至少 20 GiB，相关卷逐一满足仓库门槛。每次仅跑一个文件，保留首红和修复后的实际成功、失败、跳过数。下列命令是交接清单。

按 [本批协调记录](../topic.md)，Windows 单测在 A13 检出内执行，使用主检出的启动脚本。下面仅展示命令模板，测试表中的每个文件都要各自通过同一个验证锁。

```powershell
$repo = "D:\Document\code\huhu"
$tools = Join-Path $repo "temp\skills-hub\dev\2026-12-22-workbench-delivery-program"
$env:PATH = "$(Join-Path $tools 'bin');$env:PATH"
$env:TEMP = $env:TMP = Join-Path $repo "temp\win-tmp"
$slot = Join-Path $tools "with-verify-slot.mjs"
node $slot -- pnpm exec vitest run packages/workbench-app/test/web-logout.test.tsx
```

| 顺序 | 每个文件分别执行 `pnpm exec vitest run <相对路径>` | 判定重点 |
| --- | --- | --- |
| 1 | `packages/workbench-app/test/web-logout.test.tsx`、`packages/workbench/test/browser-drafts.test.ts`、`apps/web/test/web-host.test.ts` | 失效顺序、意图消费、末次输入、重试、登录隔离 |
| 2 | `packages/workbench/test/engine-watermark.test.tsx`、`packages/workbench/test/engine-client.test.ts`、`packages/kernel/test/ws-snapshot.test.ts` | 真实首读/迟到头与体、非日期计数、跨日、错区、失效及休眠日志 |
| 3 | `packages/workbench/test/dashboard-draft.test.tsx`、`packages/workbench-app/test/keepalive-business.test.tsx`、`packages/workbench/test/keepalive-security.test.tsx`、`apps/desktop/test/use-dashboard.test.ts`、`apps/engine/test/dashboard-save.test.ts` | 完整 Home、真实重同步、权限、原键、已确认写及重挂后回读 |
| 4 | `packages/workbench/test/app-shell-motion.test.tsx`、`packages/workbench/test/vault-switch.test.tsx`、`plugins/notes/test/document-session.test.ts`、新增 `packages/workbench/test/settlement-revision.test.tsx` | 原对象改稿、桥、队列、迟到回执、退场、任务登记、保护释放 |
| 5 | `packages/kernel/test/server.test.ts`（可用 `-t "WS 事件"`）、`packages/kernel/test/public-workbench.test.ts`、`packages/kernel/test/event-log.test.ts`，再单独跑下方 P06 | 同主体重放、不可见事件、控制帧、日志原 ID 与预算后恢复 |
| 6 | `apps/engine/test/home-summary.test.ts`、`packages/workbench/test/command-palette-search.test.tsx`，M8 的组件测试已列在第 3 组 | 四态、数字 0、扩展可见性、无路径落盘 |

P06 在单独的 PowerShell 验证进程中沿用上述环境与 `$slot` 变量执行，保留退出码，不能省略环境变量或只跑第一个场景。

```powershell
$env:HUHU_P06 = '1'
node $slot -- pnpm exec vitest run packages/kernel/test/workbench-event-delivery.test.ts
```

**Lead 独占的行为复验。** 每条独立运行 `pnpm e2e <spec> -g '<名称片段>' --workers=1`，只用隔离的测试库。无法隔离原生桌面时交 CI。

- `tests/e2e/workflows/keepalive-lru-settle.spec.ts` 用 `-g A13` 跑两个用例，检查全部生命周期挂载峰值、取消/Esc 焦点及终端不重挂。夹具不能证明真实 SSH 网络连续。
- `tests/e2e/shell.spec.ts` 选“首页：专注计时到点”“首页与健康中心”和“时区改变后页面显示”。先看任务指标可用，再停用，等稳定后核对无操作入口。重新启用的正向行为另由 M8 组件复验。
- `tests/e2e/workflows/acceptance.spec.ts` 选“ACC-WB-05”“旧看板任务卡保留独立筛选”“概览读取失败由卡片重试”“窄屏调整顺序时保留草稿”“其他会话先保存后”。
- `tests/e2e/workflows/web-host.spec.ts` 选“F06 浏览器刷新前询问”，验证原密钥恢复、另一密钥隔离与撤销。该旧用例直接 DELETE，不替代 BrowserRoot 三种退出策略的时序测试。

前端设计已按 Modern Web Guidance 核对日历日与时区、异步取消、隐藏面板和对话框。保留现有原生模态、安全取消默认焦点、Esc 及精准还焦，隐藏面板沿用 inert 与现有回退，不引入新的浏览器最低版本要求。

**顾问交付状态。** 唯一仓库写入为本报告。没有实施产品修改、提交、派生 worker 或创建检出。未运行单测、E2E、构建、类型检查、格式化或其他重负载，本次无执行中验证。策略、修改范围与用例是 Round 3 建议，实际闭环以同一候选提交的定向复验和独立审查为准。
