# 独立差异复审任务（A10 终审复核）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gs`（`codex-review-2`，只读审查角色）
- task — `task06.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report06.md`
- 被审工树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a10-engine-vault-hardening`）
- 复核增量 — `167d85e53b78907238fa09b90d186a185f28cdb1..a04fadb7ec91f2a7cb9fed759176e9e60ec9f433`
- 前次复审报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report05.md`
- 返修回执 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report16.md`

## 严格只读约束

- 严禁修改任何源码、测试或文档，严禁提交、合并或派发子 Agent。

## 复核要点（逐项查证 `report05.md` 6 项问题 B1 / R1–R5 已彻底关闭且零新缺陷）

1. **B1（退场封堵已排队与在途暂存写入）**：核实 `vault.ts` `WriterFiles.shutdown` 同步封住新写并等待本实例已受理提交排空；`write.ts` 在队列恢复、事务写、fsync/重试及实际发布前复核租约；保留原 `draft-attachments-engine.test.ts` 8/8 异步 rename 故障语义；12 组挂起回归严密。
2. **R1（瞬态核验异常可恢复清理自身锁 + 跨平台进程身份防 PID 复用）**：核实停写与安全清理分离（关库重新核对锁目录、随机租约、PID 身份与内容，核验抛错后可再次关闭）；核实 Windows/Linux/macOS 进程启动标记校验逻辑与探测无结论拒绝抢锁；核实子进程强杀回收与活写者保护回归。
3. **R2（暂存清理严格核验身份防误删替代目录）**：核实 `stagedDirectory` 在创建时记录文件身份，每步操作与异常/取消清理（含 `finally`）前核验身份，不符时保留替代目录且诊断不泄路径。
4. **R3（邮件附件提交阶段分界与 `MailComposer.tsx` 401 `unknown` 保留）**：核实 `mail-attachment-http.ts` 与 `web-attachments.ts` 在流读完且字节匹配、会话有效进入提交时才标记提交阶段（收取阶段撤权 `rejected`，提交/后撤权 `401 + unknown + handle + retryable: false`）；核实 `MailComposer.tsx` 遇 401 解除中止转发、冻结会话、解码结构化信封、`unknown` 禁用追加与发送且按 Vault/主体/草稿 ID 保留提示、不发取消请求。
5. **R4（`exportPackage` 先筛选后校验路径与预算）**：核实 `package.ts` 先执行 `includeFile` 筛选与计算条目覆盖关系，再进行 `packageKey` 规范校验、去重与预算计数，未入选路径不报错不泄漏。
6. **R5（仅对 Windows 错误 5 / EPERM / EACCES 重试）**：核实 `rename.ts` 保留 `details.systemCode`，`publish-directory.ts` 仅对系统码 5 / EPERM / EACCES 有限重试，其他错误只调一次。
7. **范围与依赖备注**：确认仅修改 13 个授权文件，零回退前轮已闭环项；核对回执提示的 `write-file-atomic` 依赖清理事项（待 Lead 在合并/清理阶段统一处理，不作为本轮范围外阻断，除非存在编译/运行时错误）。

## 输出要求

- 原子写入审查报告至 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report06.md`，顶部明确 `APPROVE` 或 `REQUEST_CHANGES`，末尾保留空的 `## Lead 验收`。
