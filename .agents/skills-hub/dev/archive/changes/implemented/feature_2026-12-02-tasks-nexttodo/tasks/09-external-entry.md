# 09　从外部创建，在打开着的待办页继续处理

由 CLI、获授权的 MCP 或 Inbox 创建同 ID 待办，当前窗口自动出现。外部调用者可按权限读可做查询和管理依赖。

| 实施约定 | 内容 |
| --- | --- |
| 规格 | S4 的实时刷新、S6 外部入口、S7。[行为契约](../spec.md) · [产品决定](../decisions.md) |
| 直接前置 | [03](03-task-dependencies.md) |
| 复刻依据 | [固定提交与复用台账](../reuse.md) · [界面映射](../design.md) |
| 原型位置 | 演练的外部创建、详情中的来源。[已确认的 v2 入口](../prototype/index.html) · [走查与确认范围](../prototype-review.md) |

拥有公开 list/create/status 及分类/依赖能力边界、CLI 帮助、Agent Guide、Inbox/模板调用、工作台失效映射。01 负责二态机械切换，本票对齐新分类和关系输入。

### 可观察验收

1. CLI 创建普通任务，获取同 ID 后显式完成，在 UI 重开。区分运行 CLI 的人/Agent、网关来源与任务 type。
2. 受支持写操作按同一 intentKey 重试只产生一次。伪造 origin、未开放能力、未授权执行目标被拒，不产生副作用。
3. Inbox 重交仍对应原任务。规则模板按 occurrence 去重。断线后外部移动分类/改边，重连后权威快照一致，用户草稿不丢。

### 接手位置与验证

[index.ts](../../../../../../../../plugins/tasks/src/engine/index.ts) · [main.ts](../../../../../../../../apps/cli/src/main.ts) · [mcp-http.ts](../../../../../../../../packages/kernel/src/server/mcp-http.ts) · [query.ts](../../../../../../../../packages/workbench/src/engine-client/query.ts)

实施者可从 `pnpm exec vitest run apps/cli/test/cli.test.ts` 开始，按行为缺口补定向用例，一次只运行一个文件。Lead 的实际 E2E 入口为 [external-task-web.spec.ts](../../../../../../../../tests/e2e/workflows/external-task-web.spec.ts)，场景「CLI 与 MCP 创建的待办即时进入 Tasks」为拟增或修订的用例名。相关布局落地前核对具体原型确认范围。真实结果回填 [同名报告](../evidences/09-external-entry.md)。
