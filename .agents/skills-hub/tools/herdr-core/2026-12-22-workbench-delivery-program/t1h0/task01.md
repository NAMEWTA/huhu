# Read-Only Advisor Brief — A12 Round 2 Escalation (`feat/a12-restricted-search-and-read-models`)

- **角色**：只读架构与并发顾问（`gpt-6.3-astra` `xhigh`，只读分析，严禁修改任何产品代码或运行重负载命令）
- **背景与两次尝试证据**：
  - 工作树：`D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-1`，分支 `feat/a12-restricted-search-and-read-models`，当前提交 `da184713ca6325f52ef6516c17bd8b3bb3e24ecc`（Round 1 `c2bd9a9a1` → Round 2 `da184713c`）
  - 首轮审查：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gy\report01.md`
  - 二轮实施回执：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gw\report02.md`
  - 二轮审查（5 项残留）：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gy\report02.md`
- **输出路径**：`D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1h0\report01.md`

## 顾问交付目标
请基于真实源码逐条彻底诊断 `t1gy/report02.md` 残留的 **5 项精确问题**，给出一套 **零补丁堆叠、零新回归、可一次通过 Round 3 独立审查** 的精确实施方案（含涉及文件、准确函数签名/数据结构、边界时序证明与精准回归测试用例清单，严守不与 A13 冲突的写入范围）：

1. **B1（单文件 `editDependency` / `create` 直接 `files.write` 绕过 `OperationLog` 导致 `task-dependencies.ts` `assertVersion` 读到旧图成环）**：
   - 设计最干净的读集/图校验强制核盘方案（既覆盖 `editDependency` 的 `beforeCommit`，又不破坏非写热路径读模型性能，避免再有其他 `SemanticRepository` 直接写路径漏掉强制核盘）。
2. **B2（墓碑不可核实 `invalidateVisibility(null)` 锁忙全清失败后，后续 `refreshPaths` 误清 `failure` 返回空失败集）**：
   - 厘清 `verified`、`clearPending`、`pendingPurgePaths`、`failure` 的状态机不变量，设计确保“只要全清或显式路径清理未在磁盘确认完成，任何关联清理/刷新调用绝不静默返回成功，且恢复有效快照时必定先完成磁盘对账”的状态转换表。
3. **新回归 #3（`clearIndex` 磁盘清理失败但已清空内存、外部 `indexGeneration` 未变且 `StoragePage.tsx` 把所有 `cleared: false` 显示为“正在重建索引”）**：
   - 核实 `vault-index.ts`、`packages/kernel/src/capabilities/vault.ts` 与 `packages/workbench/src/settings/StoragePage.tsx`（注意 `StoragePage.tsx` 是否允许纳入 A12 最小改动，检查与 A13 零冲突）：设计显式区分“重建占用”与“磁盘持久化清理失败”的契约与 `indexGeneration` 一致性（确保内存变更必伴随版本推进，或失败时不篡改内存态/显式报错可重试，绝不让工作台误报成功样式的“正在重建索引”）。
4. **B3（评分前磁盘已替换文件，但索引未刷新，导致新文件的动态授权覆盖了旧索引行内容/BM25）**：
   - 设计把 FTS 索引行与入库源内容版本/摘要（或文件身份）绑定的最小高性价比方案：在受限评分读取/校验该行前证明它对应当前获准文件字节，不匹配时先刷新该路径或拒绝整页（绝不在算完 BM25 后仅丢掉命中行），同时保证常规 L3 10,000 篇未变库热检索不退化为全库重读！
5. **M1（两份同 ID 冲突文件 `returned1.md`/`returned2.md` 重现被 `taskPresent` 误判为已消失并清依赖边）**：
   - 在 `SemanticRepository` 的 `Problem`（`ID_CONFLICT`）增加结构化 `entityId`（或提供 `hasConflictId(kind, id)`）并接入 `task-deletion.ts` `taskPresent`，确保任何同 ID 冲突副本都保持 `uncertain` 而不误清依赖。

请确保方案简洁、彻底、一次性闭环，并逐条核查不存在新的反例或与 A13 的文件冲突。
