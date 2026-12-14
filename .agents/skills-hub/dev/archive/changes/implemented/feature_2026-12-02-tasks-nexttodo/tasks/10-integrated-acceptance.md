# 10　对照原件验收同一候选的完整闭环

Lead 串起外部创建、依赖、人工完成、Agent 回执与提醒，以用户实际确认的原型和固定上游图对照真实候选。

| 实施约定 | 内容 |
| --- | --- |
| 规格 | S1–S7。[行为契约](../spec.md) · [产品决定](../decisions.md) |
| 直接前置 | [04](04-next-workspace.md)、[05](05-relations-view.md)、[06](06-folders-and-batch.md)、[07](07-dispatch-admission.md)、[08](08-calendar-reminders.md)、[09](09-external-entry.md) |
| 复刻依据 | [固定提交与复用台账](../reuse.md) · [界面映射](../design.md) |
| 原型位置 | 整套已确认的 v2 与用户确认记录。[已确认的 v2 入口](../prototype/index.html) · [走查与确认范围](../prototype-review.md) |

整合负责人核对共享契约与同仓效率 Change。每票回填原报告，实际整体验收完成后才写根 evidence.md。

### 可观察验收

1. 同一干净 Vault 的 UI、CLI/MCP、Inbox、自动化发生和提醒中心返回同一 ID。重试、断线、崩溃、只读和依赖重开均检查实际副作用。
2. Linux 真实渲染与原件和确认原型做同状态并排视觉验收，覆盖宽屏、1024 与窄屏、两种明暗及长标题。
3. Lead 按项目规则串行执行最终要求的套件，记录候选版本、退出结果、未运行项与环境限制。

### 接手位置与验证

[tasks-layout.spec.ts](../../../../../../../../tests/e2e/workflows/tasks-layout.spec.ts) · [external-task-web.spec.ts](../../../../../../../../tests/e2e/workflows/external-task-web.spec.ts) · [task-dispatch.live.test.ts](../../../../../../../../apps/engine/test/task-dispatch.live.test.ts)

整合验证仅由 Lead 在同一候选执行。Lead 的实际 E2E 入口为 [task-journey.spec.ts](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts)，场景「CLI 创建到派发回执与人工完成」为拟增或修订的用例名。相关布局落地前核对具体原型确认范围。真实结果回填 [同名报告](../evidences/10-integrated-acceptance.md)。
