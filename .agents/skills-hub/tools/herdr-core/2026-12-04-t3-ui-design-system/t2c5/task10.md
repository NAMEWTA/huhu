# task10.md 全量 E2E 追加失败

## 定位

- 共享根 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system；terminal_address — t2c5；Lead 为 `t2br`
- 当前任务 — task10.md；任务文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/task10.md；回执文件 — /home/wta/projects/huhu/.agents/system/herdr-core/2026-12-04-t3-ui-design-system/t2c5/report10.md
- 工作目录、背景、要求（根因优先、共用检出只按具体文件提交、锁被全量占用时先分析修改并在回执列出待跑单测与 E2E）与回执格式同你上一份 task。

## 本次失败（全量日志 `/home/wta/projects/huhu/temp/dev/2026-12-04-t3-ui-design-system/final/e2e.log`，产物在 `/home/wta/projects/huhu/.agents/dev/worktree/wave-t3-settings/test-results/`）

账本（票 03 改了 `plugins/ledger/src/ui/Records.tsx`、`ledger.css`；票 06 改了 `ledger/src/ui/index.tsx`）：
- #755 `tests/e2e/workflows/ledger.spec.ts:214`「L2 收入、支出与转账得到 95/125，带凭证流水重开后可编辑」
- #756 `ledger.spec.ts:296`「L4 跨账户平账保持资金余额，撤销后恢复统计并可预览合并重复流水」
- #758/#759 `ledger.spec.ts:448`「L5 桌面 / 独立 Web 图表随主题重绘，画布与键盘下钻得到同一组流水」
- #768 `ledger.spec.ts:1032`「L6 预算页依同一筛选分页、批量编辑并显示逐月复制冲突」
- #771 `ledger.spec.ts:1386`「U05 账本九页共用页头，建立空账后按页面显示空态」
- #772 `ledger.spec.ts:1471`「U05 记账后总览、流水、日历和报表对应业务日，筛选无结果保留卡片与表头」
- #773 `ledger.spec.ts:1557`「U05 桌面与 Web 组合类型和账户多选，CSV 沿用当前筛选」

另：#737 `automation-linux-approval-revoke.spec.ts:6`（2ms）请核对是否同为全量环境缺固定 provider（与 #369 同类），只记录。

很可能有共同根因（DataTable 改动后的行定位/表头/空态/操作列），先找共性。
