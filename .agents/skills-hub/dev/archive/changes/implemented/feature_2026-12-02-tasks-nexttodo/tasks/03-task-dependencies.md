# 03　连起前置和后续，得到可做清单

从详情为跨夹事项添加前置。完成最后一个前置后，Tasks 权威查询出现新解锁项。重开或变更开始时间即时重新推导。

| 实施约定 | 内容 |
| --- | --- |
| 规格 | S3、S5 共用资格、S7。[行为契约](../spec.md) · [产品决定](../decisions.md) |
| 直接前置 | [01](01-binary-completion.md)、[02](02-folder-library.md) |
| 复刻依据 | [固定提交与复用台账](../reuse.md) · [界面映射](../design.md) |
| 原型位置 | 前置/后续面板、继承截止与行尾展开。[已确认的 v2 入口](../prototype/index.html) · [走查与确认范围](../prototype-review.md) |

拥有单向关系、反向索引、串行图校验、有效截止、解锁数与可做投影。不把引用双链作为依赖。与 07 共用资格函数和权威快照。

### 可观察验收

1. 在菱形、跨夹、多层链中核对直接解锁数、最早后续截止和稳定排序。完成/重开中间节点或时刻未到均有反例。
2. 并发写入 A→B 和 B→A 至多一笔成功。重复边不增计数。悬空前置或恢复中明确可见且不放行扫描。
3. 用 T−1、T、T+1、T+7、T+8、无截止和跨午夜校对五组。先计算全图再筛分类。用上游 fixtures/board.json 对照适用子集。

### 接手位置与验证

[index.ts](../../../../../../../../plugins/tasks/src/engine/index.ts) · [categories.ts](../../../../../../../../plugins/tasks/src/shared/categories.ts) · [task.ts](../../../../../../../../packages/contracts/src/kinds/task.ts) · [operations.ts](../../../../../../../../packages/vault/src/operations.ts)

实施者可从 `pnpm exec vitest run plugins/tasks/test/service.test.ts` 开始，按行为缺口补定向用例，一次只运行一个文件。Lead 的实际 E2E 入口为 [task-journey.spec.ts](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts)，场景「前置解锁、有效截止与循环拒绝」为拟增或修订的用例名。相关布局落地前核对具体原型确认范围。真实结果回填 [同名报告](../evidences/03-task-dependencies.md)。
