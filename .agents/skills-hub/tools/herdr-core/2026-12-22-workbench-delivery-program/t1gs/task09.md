# 独立差异复审任务（A10 终审收口复核）

- 共享根 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program`
- terminal_address — `t1gs`（`codex-review-2`，只读审查角色）
- task — `task09.md`
- 回执文件 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report09.md`
- 被审工树 — `D:\Document\code\huhu\temp\skills-hub\worktree\wt-slot-2`（分支 `feat/a10-engine-vault-hardening`）
- 复核增量 — `519fe93a81602ec526df7c2b62eff423b1ea3ea3..2ec11a8ec503e1f73f8552a8fa30cd2806476585`
- 前次终审报告 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report08.md`
- 返修回执 — `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gp\report19.md`

## 严格只读约束

- 严禁修改任何源码、测试或文档，严禁提交、合并或派发子 Agent。

## 复核要点

1. 核实增量严格限于 5 个授权文件（`vault.ts`、`write.ts`、`operations.ts`、`vault.test.ts`、`operations.test.ts`），未放宽 `package.ts` 外部硬链接过滤。
2. **发现 1**：核实 `operations.ts` 在认可末项缺席前先按目录移动映射核验预期父目录存在且完整身份相符；父目录移走（无论原位新建空目录或不重建）时未提交报 `needs_attention`、已结算保留结论并阻止虚报清除、同 opId 覆盖和 30 天过期删除；同事务合法目录迁移正例正常。
3. **发现 2**：核实 `write.ts` 与 `vault.ts` 在正常持锁 `close()` 时取消后台定时器并在放锁前经 `verifyHeld()` + 父目录/暂存身份复核对未发布暂存与待重试硬链接暂存完成安全收尾（在途删除失败也收尾，持续占用保留现场并记录警告，真失锁与替代条目绝不删）；核实硬链接 `seal` 后重开目标 `nlink === 1`、导出入包且解包字节一致，三类普通写 `fsync` 后正常关闭零暂存残留。
4. 确认前轮已闭环的所有项无回退。

## 输出要求

- 原子写入审查报告至 `D:\Document\code\huhu\.agents\skills-hub\tools\herdr-core\2026-12-22-workbench-delivery-program\t1gs\report09.md`，顶部明确 `APPROVE` 或 `REQUEST_CHANGES`，末尾保留空的 `## Lead 验收`。
