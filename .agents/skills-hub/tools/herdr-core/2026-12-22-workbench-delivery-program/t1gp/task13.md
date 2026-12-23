# 派发任务（A08 收口精准修复）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gp`
- task — `task13.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report13.md`
- 终审报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report12.md`（请逐条完整阅读）
- 工作目录 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a08-ledger-undo-derived-index`，当前 HEAD `479b1772959e34573076fc10bafa800e4844c2a4`）

## 目标

一次性精准关闭 `t1gm/report12.md` 仅剩的 **1 个 Major + 2 个 Minor**，零改动其他已通过区域（不改 `workbench.tsx`、`Records.tsx`、`index.tsx`、引擎或共享客户端）。

## 严格写入范围

仅允许修改以下文件：
1. `plugins/ledger/src/ui/record-deletion.tsx`
2. `plugins/ledger/src/ui/deletion-connection.ts`（仅如需配合）
3. `plugins/ledger/test/record-deletion.test.tsx`
4. `packages/workbench-app/test/ledger-deletion-connection.test.tsx`

## 三项精准修复要求

1. **Major — 独立核权拒绝状态随同一连接的授权刷新解除**：
   - 让独立核查记录的 `denied` 参与资格状态转换：记录拒绝发生时的授权读取进度（如三项查询快照/时间戳），在拒绝之后若同一连接收到了新鲜、完整且与当前主体匹配的成功授权证据（`plugins.list`、`vault.info`、`capabilities` 均重新成功且符合可写与三项能力），则解除旧 `denied` 并允许触发/执行一次重新核权，核权通过后再 GET 原键 `intentKey`。
   - 严格保留两条护栏：① 明确失权期间停发请求；② 拒绝前的旧成功缓存绝不能覆盖新拒绝。
   - 补齐稳定健康连接（无断连、无 `offline→online`、无显式插件状态事件、常驻缓存一直保持 success）下三种恢复用例：独立核查曾读到只读 / 缺确认权限 / 原键 GET 返回 `PERMISSION_DENIED`，随后恢复可写与完整权限并经真实 QueryObserver + `refetchQueries` 刷新三项授权，断言点击复核与退出均可只核对原键、无补写、`completed` 后双放行。
2. **Minor 1 — Web `resync` 暂清 `vault.info` 不重开已耗尽的自动重试预算**：
   - 区分缓存暂缺（如 Web `resync` 移除 `vault.info` 后重新取回相同的原库可写信息）与已确认失权/断连；单纯清缓存后重取同值时沿用原剩余自动重试预算，不重置 1/2/4s 预算。
   - 在 `packages/workbench-app/test/ledger-deletion-connection.test.tsx` 补 Web `resync` 清 `vault.info` 缓存并重取同值后推进 30 秒不追加自动 GET 的断言。
3. **Minor 2 — 缺失 `capability` 字段的终态回执不予接纳**：
   - 在 `record-deletion.tsx` 严格要求终态回执的 `capability === "ledger.records.confirmBatch"` 才接纳并解除目标；缺失或不同的 `capability` 均保留目标与退出保护。
   - 同步修正 `plugins/ledger/test/record-deletion.test.tsx:701–720` 的成功样本（补上明确 `capability: "ledger.records.confirmBatch"`）并新增缺失 `capability` 字段的负例。

## 验证与提交

- 互斥锁内串行逐文件运行：
  - `plugins/ledger/test/record-deletion.test.tsx`
  - `packages/workbench-app/test/ledger-deletion-connection.test.tsx`
  - 对改动文件运行定向 `oxfmt --write` 与 `oxlint -c oxlint.json`（0 诊断）。
- 严禁运行 E2E、全量测试、构建、typecheck、knip。
- 在 `wt-slot-2` 追加新 commit（不 amend/rebase），确保 `git status --short` 为空、`git diff --check` 通过。
- 原子写入回执到 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report13.md`，末尾保留空的 `## Lead 验收`。
