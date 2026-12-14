# 01　把一项任务勾完，再重新打开

从工作台或 CLI 在 open 和 completed 之间切换，卡片、详情、完成时间及事件一致。去掉执行器受理后把任务写为进行中的路径。

| 实施约定 | 内容 |
| --- | --- |
| 规格 | S1、S5 的状态隔离、S7。[行为契约](../spec.md) · [产品决定](../decisions.md) |
| 直接前置 | 无票据前置。 |
| 复刻依据 | [固定提交与复用台账](../reuse.md) · [界面映射](../design.md) |
| 原型位置 | 完成圆圈、已完成页及详情。[已确认的 v2 入口](../prototype/index.html) · [走查与确认范围](../prototype-review.md) |

拥有 TaskStatus、状态事件、TasksService 状态写入、现有消费面的二态替换、CLI 帮助、首页计数和活动日志。提供按当前输入查受理与占用的摘要，供自动化继续使用。会话运行状态仍独立。

### 可观察验收

1. 重复提交同一完成意图只产生一次 `task.statusChanged`，且保留首次成功的 `completedAt`。过期版本且目标不同拒绝，重开清除完成时间。
2. 有活动或未知运行时重开仍为 open，保留原绑定。空闲时按重开规则生成意图。Agent 受理、返回和失败都不自动勾完。
3. 旧 schema 文件原字节保留并报文件问题。逐一核查旧枚举在 Tasks、Home、观察、日志、CLI 和夹具中的业务含义。

### 接手位置与验证

[task.ts](../../../../../../../../packages/contracts/src/kinds/task.ts) · [service.ts](../../../../../../../../plugins/tasks/src/engine/service.ts) · [dispatch.ts](../../../../../../../../plugins/tasks/src/engine/dispatch.ts) · [events.ts](../../../../../../../../packages/contracts/src/events.ts)

实施者可从 `pnpm exec vitest run plugins/tasks/test/service.test.ts` 开始，按行为缺口补定向用例，一次只运行一个文件。Lead 的实际 E2E 入口为 [task-journey.spec.ts](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts)，场景「完成与重开独立于 Agent 回执」为拟增或修订的用例名。相关布局落地前核对具体原型确认范围。真实结果回填 [同名报告](../evidences/01-binary-completion.md)。
