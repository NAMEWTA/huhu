# 18 指南、示例与外部插件的依赖闭包的验收记录

**对象已移除，外部入口有证据保留**。main 的 `9489bc4d4182fe4b3386dfc2e748a67d94383f02` 删除了 `plugins/agent-guide`，随包技能同步由 Vault 和 Engine 接手。工作树中的 Guide 服务与测试改动已手工撤回。旧 Guide 的 A/B 仅作为合入前的测量记录。Lead 已在阶段二候选复测，见文末。

[实施票](../tasks/18-guide-external.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

- `git show --stat 9489bc4d -- plugins/agent-guide packages/vault/src/bundled-skills.ts apps/engine/src/bundled-skills.ts` 记录了旧服务、测试、UI 的删除与同步入口的变化。`git diff --exit-code HEAD -- plugins/agent-guide/src/engine/service.ts plugins/agent-guide/test/guide.test.ts` 通过，两个文件的 Git blob 与 HEAD 一致。Safe 的备份与 Git 同步正在调用共享的 `VaultFiles.read(path, "sha256")`。[Safe 调用点](../../../../../../../../plugins/safe/src/engine/store.ts#L338)
- 合入前的 `d9b3eb9a` 验证中，`apps/engine/test/external-plugins.test.ts` 19 项通过。每日回顾、便携导出和快速剪藏的直接命令均完成了预期副作用。每个安装 2 次 inspect、1 次登记和 1 次宿主启动，停用各观察到 1 个子进程退出，关闭重启后的 Engine 观察到 3 个退出。Notes 停用时便携导出拒绝。每日回顾经桌面代理调用曾收到 `PERMISSION_DENIED`，其直接入口通过。原件为 `/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/t297/` 下的 `external-plugins.log`、`engine-external-rerun.log` 和 `engine-external-proxy-attempt.log`。
- 新同步实现在内容相同时跳过事务，但读取仍会预先计算目标版本。源码发现路径还会重复读取和散列技能资源。建议与后续验证写入同终端的 `report02.md`。合入 `9489bc4d` 的候选尚待验证技能同步、三示例入口及桌面代理的授权结果。

## Lead 阶段二候选复测（2026-12-04）

对象已随 `9489bc4d` 移除。候选检出残留的 `plugins/agent-guide/node_modules` 已清理，领域检查按 10 个插件通过。[21 结算](21-integration.md)
