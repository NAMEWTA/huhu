# AW3 真实 Tasks 扫描预览

服务提交 `21d88d9fefeac52635fab0c4672219f43e3d2b3a` 已交 08。t2df 回告界面已按候选和跳过分组，展示原因和截断差额，其组件用例通过。

## 实现

Tasks 预检复用一次扫描已有的候选、跳过项和任务路径，直接生成工作台详情。每组最多返回 20 行，同时提供该组可见总数。跳过行保留扫描器的原因码，附加说明最多 256 个字符。详情限获准的桌面和 Web 工作台直接调用内置动作。启用知识策略时按路径过滤，并省略可能引用其他任务的阻塞说明。异步期间知识策略版本改变即舍弃详情。外部和委托调用维持原安全摘要。

变更覆盖 contracts 的 automation-plan-model、task-automation，automations 引擎的 action-registry、index、plan-service、service，以及 Tasks 的 automation-plans 和 automation-task-chain.test.ts。

## 已验证

`/tmp/huhu-seven-run 12 pnpm exec vitest run plugins/tasks/test/automation-task-chain.test.ts` 通过 11/11，耗时 12.34 秒。日志在 `temp/dev/2026-12-10-seven-release/t2dr-aw3-preview.log`。

- 桌面和 Web 均取得真实候选标题、标签不符及非代理任务的标题和原因。各 21 个可见项目均只投影 20 行，受限任务标题被过滤。
- CLI、HTTP、MCP 及 Tasks 委托调用只取得摘要，其他来源的委托被拒绝。核对了网关审计与真实运行详情，均未出现候选或跳过标题。
- 对比预览前后的计划、任务、发生、通知和派遣，均无业务写入。后续实际运行仍引用该次发生的任务自动化操作。

## 留给 Lead 的验证

Electron 验收用例为 `tests/e2e/workflows/automation-center.spec.ts` 中的「AW3 扫描预览无写入，关闭保护和并发冲突保留原输入」。本票未运行 E2E、全仓类型检查或构建。
