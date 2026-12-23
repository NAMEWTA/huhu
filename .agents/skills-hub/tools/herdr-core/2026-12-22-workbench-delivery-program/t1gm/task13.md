# 独立差异复审任务（A08 终审复核）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gm`（`codex-review-1`，只读审查角色）
- task — `task13.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report13.md`
- 被审工树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a08-ledger-undo-derived-index`）
- 复核增量 — `479b1772959e34573076fc10bafa800e4844c2a4..764c47ca002508e2fb77cd7f4718bbe8fe0e6fd0`
- 前次终审报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report12.md`
- 返修回执 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report13.md`

## 严格只读约束

- 严禁修改任何源码、测试或文档，严禁提交、合并或派发子 Agent。

## 复核要点

1. 核实增量严格限于授权的 4 个文件（`deletion-connection.ts`、`record-deletion.tsx`、`record-deletion.test.tsx`、`ledger-deletion-connection.test.tsx`），零改动其他文件。
2. 核实 `report12.md` 的 **Major**（独立拒绝后，仅当三项授权均有拒绝后新发起且成功的匹配证据时才解除历史 `denied` 并执行一次独立核权，通过后 GET 原键；旧缓存、拒绝前迟到响应、手动写回或仅两项刷新均不解除拒绝）。
3. 核实 **Minor 1**（Web `resync` 暂清 `vault.info` 后重取同值沿用原剩余自动重试预算，不重置 1/2/4s 预算；暂缺期间定时器到期恢复后仅补执行该次）。
4. 核实 **Minor 2**（终态回执严格要求 `capability === "ledger.records.confirmBatch"`，缺字段或错配均保留目标与退出保护，测试样本同步修正）。
5. 核实全部既有已通过保障零回退。

## 输出要求

- 原子写入审查报告至 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gm\report13.md`，顶部明确 `APPROVE` 或 `REQUEST_CHANGES`，末尾保留空的 `## Lead 验收`。
