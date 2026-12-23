# 只读顾问分析任务（A10 B1：单写者租约 × 多步事务暂存/回滚的彻底闭环方案）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gt`（`codex-advisor-1`，`gpt-6.3-astra` `xhigh`，严格只读顾问角色）
- task — `task01.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gt\report01.md`
- 核对工树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a10-engine-vault-hardening`，当前 HEAD `ea841396682e87f2cbcfab6b7383afa1c51430af`）

## 严格只读约束

- **严禁修改任何工作树的源码、测试、依赖或文档**，严禁运行测试/构建、提交、合并或派发子 Agent。

## 背景与前序记录（请完整阅读）

A10 的其余事项（R1–R5、M1–M5、N1–N2、S1–S8、K10/K12）已全部经独立复审通过，唯独 **B1（K09 单写者租约 × 多步事务暂存与回滚边界）** 在三轮返修中因跨 `vault.ts` / `write.ts` / `operations.ts` 边界授权受限与前置中断窗口不断暴露更早一格的竞态。按项目规则暂停实施并升级至只读顾问一次性定案。请阅读：
1. 审查演进：`t1gs/report05.md`、`t1gs/report06.md`、`t1gs/report07.md`
2. 实施演进：`t1gp/report16.md`、`t1gp/report17.md`
3. 工树 `wt-slot-2` 当前源码：`packages/vault/src/{vault.ts,write.ts,operations.ts,commit-queue.ts,receipts.ts}`

## 必须一次性彻底根治的 3 个剩余缺口（并避免再出现“再往前移一格就又漏”）

1. **创建暂存未登记前失锁导致按路径误删（`write.ts:280–291,312–328,342–352,371–386`）**：
   - `open` 成功后 `ownsStage = true`，若在 `file.stat` 或 `recordIdentity` 前失锁/抛错，当前 `rm` 不复核租约也不比对文件身份，既可能删掉 B 接管时仍在的暂存，也可能误删同路径替代文件。
2. **事务覆盖暂存路径在身份落盘前失锁导致 B 无法定位孤儿暂存（`operations.ts:215–240,342–369`）**：
   - `prepared` 日志未先记录覆盖暂存路径（`replace` 先 `open` 再登记），若在 `open` 后、`file.stat`/日志保存前失锁或抛错，空 `.huhu-create-*` 暂存既不能被已失锁的 A 删，也没有写入日志供 B `recover()` 清理。
   - 请给出对 **创建与覆盖统一、零重复代码（同时清理 `write.ts` 中 `publishReplacement` 的死分支/重复维护）** 的预登记协议（例如先将唯一暂存路径写入 `prepared` 日志再创建暂存文件，并在 `recover()` 时按日志登记路径+身份/安全校验回收；若路径身份不符或无法证明归属，明确保留并报告，绝不按前缀盲删！）。
3. **无 `assertHeld` 回退路径上的一次性核验异常被当作普通业务错误（`operations.ts:136–145,303,320–323`）**：
   - `afterPublish` 后直接调用 `files.assertWritable()` 未封装为 `OperationLeaseLost`，且普通 `VaultFiles` 一次性核验异常后第二次调用又成功会掩盖首次核验失败并继续回滚。请设计清晰、统一的租约检查原语（在 `vault.ts` + `write.ts` + `operations.ts` 之间直接定义稳定内部契约，不再依赖脆弱的运行时方法名探测），严格区分“仍持锁的正常排空/回滚”与“核验失败/失锁后的永久停写（不靠第二次成功掩盖首次核验失败）”。

## 交付要求

在 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gt\report01.md` 原子写入精炼、可直接执行的方案报告：
1. **统一状态机与不变量**：画出从“写前 `prepared` 日志 → 独占创建暂存（创建/覆盖统一）→ `stat` 身份落盘 → `fsync` → 发布前复核 → 发布后记账 → 正常回滚 / 失锁停写 / 新写者 B `recover()`”每一个可能中断点（包括每个 `await` 与同步系统调用间隙）的精确行为表，证明**不再存在更早一格的未保护窗口**！
2. **最小授权文件与改动清单**：明确 `vault.ts`、`write.ts`、`operations.ts`（及是否涉及 `receipts.ts`）的精确改动与需删除的冗余代码（零兼容，如不再有两套并行的替换逻辑或死钩子），确保既有 `plugins/mail/test/draft-attachments-engine.test.ts` 8/8 异步 rename EIO 语义零破坏。
3. **必须覆盖的回归场景清单**（对应 `t1gs/report07.md` 全部 3 条反例 + 既有 8 组场景零退化）。
4. 末尾保留空的 `## Lead 验收` 标题。
