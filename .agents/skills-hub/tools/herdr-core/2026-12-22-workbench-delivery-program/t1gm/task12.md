# 独立差异复审任务（A08 终审 — 顾问方案落地）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gm`（`codex-review-1`，只读审查角色）
- task — `task12.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report12.md`
- 被审工树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a08-ledger-undo-derived-index`）
- 重点审查增量 — `522de494575c4acb774849e209ed417c36e9b498..479b1772959e34573076fc10bafa800e4844c2a4`（并确认整条分支 `14b4effb6eb8172990b0b0a5b056f762b8e8caa7..479b1772959e34573076fc10bafa800e4844c2a4` 零回退）
- 前次审查报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report11.md`
- 顾问采纳方案 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gr\report02.md`
- 实施回执 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report12.md`

## 严格只读约束

- 严禁修改任何源码、测试或文档，严禁提交、合并或派发子 Agent。

## 重点核查清单

1. **授权与接线边界**：
   - 核实本次增量仅触及 7 个授权文件；`packages/workbench-app/src/workbench.tsx` 仅含导入、`handleConnection` 状态转发、`withFilter` 内 `<LedgerDeletionConnection />` 三处最小改动，与整合线上的 A07 / A09 改动零重叠，未改 `createLedgerContributions` 签名或命令包装。
2. **Major 1（常驻主体绑定与退出分派）**：
   - 验证 `<LedgerDeletionConnection />` 使用 `useEngine()` + `useQueryClient()` 在 layout 阶段先发布新作用域与绑定对象、再评估授权；`useRecordDeletion` 仅只读订阅、已去空订阅。
   - 验证桌面 A1→null/crashed→A2、Web A1→B→A2、旧 owner 晚卸载、窄屏/专注模式无抽屉无账本挂载时：B 绝不继承 A 的拦截、返回 A 立即恢复保护并在获准后仅用 A 新客户端查原键 K；单退出参与者按阶段分派、无静态 `releaseBlock` 短路可复核 `leave`。
   - 特别核对回执提到的“恢复提示移至订阅生效后的 effect”是否存在任何竞态、重复提示或漏提示缺陷。
3. **Major 2（写前观察与写后原键查证分离）**：
   - 验证越过唯一 `confirmBatch` 写入边界（`intentKey === idempotencyKey`）后，复核阶段**不再新建临时流、不再强制刷新全局插件查询、不再重做 list/preview/confirm 或换键**；临时流仅服务写前 5 秒窗口与到期 `resync`。
   - 验证单个可取消的在途核查 Promise 正确核验 `plugins.list`（`desiredEnabled` + `active`）、`vault.info`（原库 id + 可写）、`engine.capabilities(signal)`（三项能力），每次 `await` 后复验令牌/归属/signal，仅匹配 `completed` 或明确 `failed` 解除 target；有限重试（5s 超时 + 1/2/4s 重试，不因普通刷新或退出检查重置预算）无死循环，耗尽后仍可点击“重新核对删除结果”；`Records.tsx` 数据未就绪时横幅与工作台 Toast 均独立可达。
4. **零回退与回归测试质量**：
   - 确认 `report11.md` 中已关闭的 Q8-A 派生索引、7 种故障模式、目录归属、M1、M3、m1、单删/批量防绕过、`client.ts` 单行复检无任何回退。
   - 逐项核对 `plugins/ledger/test/record-deletion.test.tsx` 与新增 `packages/workbench-app/test/ledger-deletion-connection.test.tsx` 是否真实按 `t1gr/report02.md` 5 项场景做严密断言（非假绿、无 Rail 兜底假前提）。

## 输出要求

- 原子写入审查报告至 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report12.md`，顶部明确 `APPROVE` 或 `REQUEST_CHANGES`，末尾保留空的 `## Lead 验收`。
