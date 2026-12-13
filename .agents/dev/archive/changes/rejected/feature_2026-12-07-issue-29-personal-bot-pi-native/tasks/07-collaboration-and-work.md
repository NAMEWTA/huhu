# 07 · 建单、正式分派与分支回件

从一条对话建 Task，分别交给两位 Bot，负责人可以追问、退回和验收。

**直接依赖**　[04](04-native-extensions-and-dialogs.md) 身份受限的 Task 工具及原生会话。

**实现边界**　Tasks 持有 Bot 目标、正式委托、子任务、输入冻结、尝试、回执和验收。Bot 侧持有工作项、提案与原处回报。扩展 `TaskExecutionSchema`、资格、选择器、回复和取消。供 15 接入真实项目执行。

[产品规格](../spec.md) P12、P13、P28、P30 · [工作闭环](../dispatch.md) · [接线表](../coordination.md) · [体验依据](../experience.md)

## 签收

- [ ] 人工与 Agent 建单结果分开。仅建单不自动执行。已有 Task 可选 Bot 目标；每个接收者独立可追，分叉不争同一任务输入。
- [ ] A 收 B 完成及 C 阻塞时显示 2/2 仍待处理。拒绝、改派、问题、过期、取消和旧尝试迟到只改相应边。
- [ ] 等待外部与需要你可分，评论和附件有来源。已读或报告不能完成根任务。仅有权人能在必要条件满足后验收。

**验证**　[验收矩阵](../validation.md) T11、T20。拟增定向用例 `plugins/tasks/test/bot-dispatch.test.ts`。Lead 在拟增 `tests/e2e/workflows/bots-work.spec.ts` 核验「两份回件后仍需负责人验收」。

[返回 #29 实施计划](../plan.md)
