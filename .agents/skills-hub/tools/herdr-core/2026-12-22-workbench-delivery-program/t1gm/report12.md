REQUEST_CHANGES

# A08 顾问方案落地独立终审

Windows · t1gm / task12.md · t1gp / wt-slot-2 · `feat/a08-ledger-undo-derived-index`

对照 t1gm/report11.md、t1gr/report02.md 及其 Lead 验收、t1gp/task12.md 与 t1gp/report12.md。增量 `522de494575c4acb774849e209ed417c36e9b498..479b1772959e34573076fc10bafa800e4844c2a4`，分支基线 `14b4effb6eb8172990b0b0a5b056f762b8e8caa7`。行号以目标提交为准，账本 UI 路径相对 `plugins/ledger/src/ui/`。

**结论**　上轮两个原始反例均已关闭。仍有 1 个 Major、2 个 Minor。阻碍合入的是新鲜核权曾经失败后，同一连接已经恢复资格，原键核对仍会被历史拒绝结果持续拦住。未发现第二次确认写。

## 规格审查

### Major · 独立核权的拒绝状态无法随同一连接的授权刷新解除

- **位置**　`record-deletion.tsx:166–190,367–381,439–445`、`deletion-connection.ts:14–33,39–53`。核权或原键 GET 返回明确拒绝后，catch 记录 this.denied，但 this.ready 仍反映旧查询缓存的成功状态。之后三项授权即使全部重新读取成功，wasReady 仍为真且 lastReviewed 仍是同一目标，185–187 行不会解除旧拒绝。手动按钮和退出检查都在 372–375 行提前返回。
- **复现**　确认响应丢失，首次查回 accepted。保持主连接和常驻缓存健康，分别让独立核查读到只读、缺确认所需权限或原键 GET 返回 PERMISSION_DENIED。随后恢复可写与完整权限，设置原键回执为 completed。通过三个真实 QueryObserver 及 refetchQueries 重新请求 plugins.list、vault.info、能力目录，三次均成功，deletionAccess 已无 denied 或 pending。点击复核、推进 30 秒并分别检查两类退出。三组均新增核权 0 次、原键 GET 0 次，提示仍在 review，window 与 vault 均 false。仅补发主连接 reconnecting → connected 后，同一个键立即完成并放行。
- **影响**　用户已经恢复资格，仍无法通过现有入口确认结果、切库或关窗。现有工作台测试 448–468 行止于拒绝，470–505 行通过显式插件状态事件恢复。插件测试 677–699 行通过 offline → online 恢复。三者均未覆盖缓存一直保持 success、只有独立读取观察到拒绝的情况。
- **建议**　使独立拒绝参与资格状态转换。记录拒绝时的授权读取进度，在拒绝之后有新鲜、完整且与当前主体匹配的成功授权证据时，允许一次重新核权，核权通过后才 GET 原键。保留明确失权时停发以及旧缓存不能覆盖新拒绝的约束。加入上述三种稳定连接恢复用例，断言只核对原键、无补写、终态后双放行。

### Minor · Web 知识库重同步可反复重开已耗尽的自动重试预算

- `packages/workbench/src/engine-client/react.tsx:68–74` 在 Web resync 时移除 vault.info。`record-deletion.tsx:124–126,172–189,377–380,423–429` 将缓存短暂缺失视作 ready 变为 false。相同数据重新入缓存后按 recover 重置预算。期间连接、主体和实际权限均可保持不变。
- jsdom 中使用 React、TanStack Query 和目标删除逻辑。持续 accepted，首轮模拟 30 秒共 4 次 GET。按工作台同一谓词清缓存，重新渲染读取 vault.info 的组件，返回相同的原库可写信息。两轮分别再推进 30 秒，累计 GET 从 4 增至 8、12。每轮额外产生 4 组三项核权。仅更新已有成功缓存时保持 4 次，两次退出检查各主动读取一次后也没有追加自动重试。该反例依赖外部清缓存与重取，未发现自激死循环或重复写。
- 建议区分缓存暂缺和已确认失权，单纯清除重取时沿用原剩余预算。工作台测试 419–446 行仅发送 hello，需补 Web resync 后同值重取的断言。

### Minor · 缺失 capability 的终态回执仍被当作匹配成功

- `record-deletion.tsx:12,405–423,434–438` 只拒绝明确不同的 capability。模拟原键 GET 成功响应中 data 仅有 state=completed，退出检查返回 true，目标消失，blocksDelete 返回 false，并提示“已核实，流水已删除。”缺字段的响应没有提供能力匹配证据。
- `packages/kernel/src/operation-receipts.ts:102–103` 按主体、能力和键定位，`packages/kernel/src/dispatcher.ts:241–246` 正常返回 capability。此项是异常响应处理缺口，未观察到当前内核正常生成这样的数据。
- 建议仅在 capability 严格等于 ledger.records.confirmBatch 时接纳终态，其余保留目标。插件测试 701–720 行覆盖显式错配，却把省略能力名的 completed 作为成功样本。应同步修正样本并补缺字段用例。

## 顾问五组回归核查

下文工作台测试指 `packages/workbench-app/test/ledger-deletion-connection.test.tsx`，插件测试指 `plugins/ledger/test/record-deletion.test.tsx`。

1. **桌面同库交接通过。** 工作台测试 136–196、237–304 行从真实流水菜单触发确认，检查窄屏首页、专注模式知识库的内容可见及抽屉、账本按钮和模块均不存在。覆盖 A1 → null/crashed → A2、延迟授权、旧根晚卸载和旧请求迟到。独立 jsdom 探针中，A1 在途信号中止，两类旧等待和断线空档退出均 false。A2 仅用原键，A1 迟到 completed 未解除保护，A2 完成后双放行。
2. **Web 主体交接及提示通过。** 工作台测试 306–364 行按 sessionId 重挂并中止旧 lifetime，覆盖 B 等待授权、独立写入及返回 A。独立探针以真实 React 和 Sonner 重建通知树三轮，含 StrictMode，恢复时不挂账本页面或 Rail。B 无提示且双放行，A 每轮授权前后各有且仅有 1 个复核按钮，GET 均由当前 A 客户端使用原键，终态后按钮为 0。`workbench.tsx:154–157` 的 Toaster 位于工作台内容前，`record-deletion.tsx:104–150,209–223,545–575` 在布局期先发布主体与绑定并保护退出，再以被动 effect 发布恢复提示。active、noticeId 和幂等清理限制迟到与重复发布。所测顺序未见重复或漏提示。
3. **写后不再依赖临时流，通过。** 插件测试 759–792 行保留活动观察者，投递已关闭流的 close、resync 和 engine.closing，不靠手写成功缓存恢复。分别验证自动与手动完成。`record-deletion.tsx:322–350` 在唯一确认写前关流并登记目标，intentKey 与 idempotencyKey 一致。独立探针全程只创建写前流 1 条，只发确认写 1 次，写后无新增流、全局强制刷新或重做预览。
4. **并发、权限与预算部分通过。** 工作台测试 370–506 行区分核权、业务调用、原键 GET，覆盖并发点击与双退出、超时、撤权、主流恢复和明确失败。`record-deletion.tsx:25–42,355–466` 由单一参与者分派，无 releaseBlock。核权与 GET 共用一个 5 秒上限及在途 Promise，按绑定、代次、目标、尝试对象和 signal 排除旧结果。普通成功刷新、退出不重开预算，非终态首查后按 1、2、4 秒重试。上述三项边界尚需补测。
5. **既有保障未发现回退。** 插件测试 102–121 行由常驻组件绑定，切页只换内容。648–675 行在账户未就绪时同时检查横幅与 Toast，共用 checking。723–757 行覆盖批量预览和冻结确认。`Records.tsx:267–297,299–316,424,533` 保留未决检查和双入口。独立抽取 submitBatch 与 useLedgerAction 复现断连和恢复，单删、批量预览与确认均受阻，累计 5 次查回均为原键、确认写 1 次。

## 分支回归与规范

- **授权边界通过。** 增量 7 文件 +1061 / -283，父提交即指定增量基线。整条分支 4 提交、24 文件 +2840 / -72。两段 git diff --check 均通过。工作台生产文件仅第 8 行导入、第 197 行在 endpoint 校验后转发、第 411 行在 DocumentSessionConnection 前接入。对照整合线 `045345f79` 和 A09 `e14f68ad0` 的零上下文差异，与 A07 草稿绑定和 A09 SSH/MCP 接线无同一修改行。未实际合并。贡献工厂签名和命令包装未改，模块空订阅已去除，页面与 badge 仅读取订阅。未见新增 any 类型、TODO 或兼容别名。
- **Q8-A 与目录归属通过静态复核。** 自 `5f67cc2cc` 起引擎、shared 和派生索引测试无变化。复核 store.ts 的原文件版本与冻结快照、engine/index.ts 的三类投影、derived-index.ts:63–114 的六维匹配、校验、只读绕过及失败回退。state.json 仍为唯一事实来源。derived-index.test.ts:136–260 仍覆盖可写复用及删除重建、只读、EROFS、EBUSY 与独占锁、ENOSPC、截断及旧 schema 与坏行、关闭重开。金融评分与还款计划归 shared，两个评分文档链接正确，旧评分路径无命中。本轮未重跑存储故障注入。
- **M1、M3、m1 与共享客户端通过复查。** 两类知识库事件经服务端订阅分支模拟产生 resync，第 4999 ms 零业务调用，第 5000 ms 各确认一次。停用、撤权、只读、错库及探测超时均未写入。壁钟 ±10 秒时第 4 秒撤销、暂停 9 秒后取消离开及续计边界均通过。提示只携 noticeId，撤销后活动项删除。`packages/workbench/src/engine-client/client.ts:202–207` 的 closed 复检仍在，同步关闭未排入多余定时器。原跨截止点 E2E 断言未改。

## 验证边界

- Windows 上使用 git status --short --branch、git rev-parse、git merge-base、git diff、git show、git grep、git ls-tree 核对。目标提交树 `d1f3e6f225f893486143770763216ab5c0f4d918`，被审检出干净。
- 通过 `node <程序目录>/with-verify-slot.mjs -- node -` 串行执行只读内存探针。转译目标源码，使用实际 EngineClient、退出注册表、QueryClient、QueryObserver、EventStream，网络、WebSocket、时间和绑定上下文由夹具控制。提示探针另用 jsdom、真实 React 与 Sonner，简化按钮和宿主外壳。初次提示探针因替代时钟缺 React 所需方法、夹具遗漏 useRef 而失败，改为保留原生性能对象并接入实际 useRef 后重跑通过。未运行真实桌面或访问用户账本。
- 实施者回执记录插件 51、工作台 14、交互 25，合计 90/90，定向 Oxlint 7 文件通过。首轮工作台 13 例中两个 Web 恢复按钮缺失，调整提示时机后通过。以上套件仅核查源码和回执，未独立运行 Vitest、E2E、构建、打包、全仓检查或真实 Web 换键。无运行中探针。工作台退出协议结论不外推到浏览器原生关页或跨进程恢复。

## Lead 验收

- 2026-12-23：认可全部三项发现（1 Major + 2 Minor），确认原两项 Major 及全部既有保障均已闭环。已通过 `t1gp/task13.md` 派发精准收敛修复后交 `t1gm` 最终复核。
