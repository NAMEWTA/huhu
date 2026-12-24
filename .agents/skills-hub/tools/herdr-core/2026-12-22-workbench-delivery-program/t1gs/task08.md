# 独立差异复审任务（A10 B1 顾问方案落地终审）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gs`（`codex-review-2`，只读审查角色）
- task — `task08.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report08.md`
- 被审工树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a10-engine-vault-hardening`）
- 复核增量 — `ea841396682e87f2cbcfab6b7383afa1c51430af..519fe93a81602ec526df7c2b62eff423b1ea3ea3`
- 顾问定案（核对依据） — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gt\report01.md`
- 前次复审报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report07.md`
- 实施回执 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report18.md`

## 严格只读约束

- 严禁修改任何源码、测试或文档，严禁提交、合并或派发子 Agent。

## 复核要点（逐项查证 `t1gt/report01.md` 方案完整落地与 `t1gs/report07.md` 3 项彻底闭环）

1. **范围与零兼容清理**：核实仅修改 5 个授权文件（`vault.ts`、`write.ts`、`operations.ts`、`vault.test.ts`、`operations.test.ts`），确认旧 `WriteOptions` `creationStage`/`publishReplacement`/`retainStage`、重复 `OperationLog.replace`、`rollingBack` WeakSet、运行时 `assertHeld` 探测、旧 `ownsEntry` 两段回退及旧 `backups` 递归删除均已清理。
2. **统一预约作用域与不可逆首次失效**：核实 `VaultFiles.withOperation` 将正式日志绝对路径与业务路径统一入队并共享路径冲突检查，`protected get draining()` / `protected verifyHeld()` 由 `WriterFiles` 显式覆写；首次租约核验失败或心跳失效永久记录首因并阻断所有后续写/回滚/清理，绝不靠第二次探针成功掩盖（关闭 `report07` 第 3 条）；普通只读/封口拒绝新写仍报 `READ_ONLY_VAULT`。
3. **先记路径 → 句柄取证 → 凭身份回收**：核实 `operations.ts` 与 `write.ts` 共用生成器暂存流程，所有写步骤（含创建与覆盖）统一在 `wx` 前将精确暂存路径与父目录写入正式 `prepared` 日志，取句柄 `fstat` 身份落盘后再写字节；每次 `save` 用候选副本独占临时稿写、刷新、核对身份与内容后再改名；关闭 `report07` 第 1 条（`write.ts` 不再无租约/无身份按路径 `rm`）与第 2 条（覆盖暂存 `wx` 前已进正式日志，`recover()` 凭精确身份回收，缺身份或替代项保留并报 `needs_attention` 且不按前缀盲删）。
4. **邮件原测与既有不变量零退化**：核实普通无条件写仍走异步 `rename`（锁与预约保持到回调，保留 `plugins/mail/test/draft-attachments-engine.test.ts` 8/8 语义），条件写同步 `renameSync`，保留显式 `rollback` 与 `apps/engine/test/write-boundaries.test.ts` 读取字段，前轮已闭环的 R1–R5、M1–M5、N1–N2、S1–S8 与 K10/K12 红线无回退。
5. **回归测试覆盖质量**：核对 `vault.test.ts`（75 例）与 `operations.test.ts`（90 例）是否真实覆盖 `t1gt/report01.md` 六组必验清单。

## 输出要求

- 原子写入审查报告至 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report08.md`，顶部明确 `APPROVE` 或 `REQUEST_CHANGES`，末尾保留空的 `## Lead 验收`。
