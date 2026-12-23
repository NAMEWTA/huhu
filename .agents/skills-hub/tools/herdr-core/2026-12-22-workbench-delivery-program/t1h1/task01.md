# Read-Only Advisor Brief — A13 Round 2 Escalation (`feat/a13-ws-subscribe-first-and-keepalive`)

- **角色**：只读架构与并发顾问（`gpt-6.3-astra` `xhigh`，只读分析，严禁修改任何产品代码或运行重负载命令）
- **背景与两次尝试证据**：
  - 工作树：`D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`，分支 `feat/a13-ws-subscribe-first-and-keepalive`，当前提交 `1ab421c1d9ec03f1ce7db59dbc18aae116aeda23`（Round 1 `105869133` → Round 2 `1ab421c1d`）
  - 首轮审查：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gz\report01.md`
  - 二轮实施回执：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gx\report02.md`
  - 二轮审查（残留 5 项 + 2 项验收对齐 + 1 项 Minor）：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gz\report02.md`
- **输出路径**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1h1\report01.md`

## 顾问交付目标
请基于真实源码逐条彻底诊断 `t1gz/report02.md` 残留的全部 **8 项问题**（B5、B2、M1、M2、M3、M5 契约对齐、M8 断言对齐、N4），给出一套 **零补丁堆叠、零新回归、可一次通过 Round 3 独立审查** 的精确实施方案（含涉及文件、准确函数签名/数据结构、边界时序证明与精准回归测试用例清单，严守不与 A12 冲突的写入范围）：

1. **B5（Blocker · Web 显式退出时，服务端先撤销会话断 WS / 并发 401 抢先触发默认 `keep` `freeze()`，吞掉用户选择的 `clear` / `export` 草稿策略）**：
   - 设计针对当前端点的一次性退出意图状态机（`pendingLogoutIntent`）：无论 WS 断连 401、并发 HTTP 401 还是 `DELETE` 204 谁先到达，都能立即隔离旧树、在解除草稿作用域前完成最后检查点并封存精确草稿范围，并在确认退出后严格执行且只执行一次所选策略（失败保留现场重试，未确认不误删，绝不伤及新会话）。
2. **B2（Blocker · 同 `(epoch, seq)` 水印无法证明依赖业务日的查询如 `home.habits.get` / `home.focus.get` / `home.summary.tasksToday` / 日期筛选 `tasks.list` 在跨午夜后未变）**：
   - 设计最简洁可靠的业务日/时区校验或白名单收窄方案：凡依赖业务日的查询，必须核对服务端/客户端已知业务日与时区快照才可跳读，无业务日证明（或跨日）时必定向补读；无关非日期查询保持零冗余重拉。
3. **M1（Major · `HomeModule` 退出看板编辑后再切走返回，`editingSession` 递增 `generation` 重挂整个 `HomeDashboard` 导致 `HabitsCard` 未提交输入与请求键丢失）**：
   - 设计最小且彻底的隔离方案：把编辑重置范围仅限布局编辑器状态，或让 `HabitsCard` 草稿/提交键与看板布局重挂解耦，确保保活槽内往返绝不丢习惯输入。
4. **M2（Major · 超过 1 秒 `REPLAY_GRACE_MS` 的普通断线触发服务端 `resync`，进而重建非终端子树丢掉首页未保存看板草稿与待核实原请求键）**：
   - 设计区分“敏感视图撤权卸载”与“非敏感看板编辑草稿/待核实原键的端点+身份+库隔离持久状态”的干净方案：普通 `resync` 仍立即清空受限知识库/Safe DOM 与缓存，但非敏感看板草稿与待核实 `operationId`/`idempotencyKey` 在同端点同身份同库下存活并准确回读/原键重试（换身份/换库/注销/撤权立即清零）。
5. **M3（Major · 结算弹窗保存多份脏文档时，`DirtyDoc` 对象引用不变导致等待期对文档 B 的延迟新编辑被随旧确认一并提交）**：
   - 设计给 `DirtyDoc`（`packages/workbench/src/state/flushers.ts` + `useDocumentSession.ts` + `DocumentSession.ts` + `keep-alive.tsx`）引入单调内容代次（`revision` / `snapshotVersion`）与受限代次落盘机制：结算弹窗锁定待保存内容代次，每次 `await` 后与写入前核对代次，若期间产生新编辑则暂停并刷新结算选项留原页，已完成代次不重复写。
6. **M5（P06 测试对齐）**：核对 `packages/kernel/test/workbench-event-delivery.test.ts`（Lead 将显式纳入 A13 Round 3 写入清单）中 3 处旧 `evt-N` 帧断言，给出精确改动方案，确保保留内部 `filterEvent` 对原 `event.id` 的断言同时将出站帧断言对齐到作用域 `${epoch}-${seq}`，并验证无其他测试受影响。
7. **M8（`tests/e2e/shell.spec.ts:2767–2774` `card-open` / `card-today` 冲突）**：核实 `shell.spec.ts` 原断言与 `HomeModule.tsx` 的契约冲突，给出最符合双侧契约的方案（如保留 `card-open` / `card-today` 仅用于可操作指标卡，停用态用独立状态节点/占位测试 ID，既满足原 E2E 断言又满足 M8 显式区分启用/停用/无权/不可用）。
8. **N4（Minor · `CommandPalette` 扩展命令 `ext:` 写入最近记录但读取过滤丢弃）**：统一读写白名单（允许 `mod:`、`cmd:`、`ext:` 且回读经当前可见性校验，继续严格排除 `res:` 路径）。

请确保方案简洁、彻底、一次性闭环，并逐条核查不存在新的反例或与 A12 的文件冲突。
