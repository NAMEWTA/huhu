# 03 删最早可做时间，保留依赖排序

**已确认，待实施。** 任务无需填写开始门槛，接下来列表只受真实就绪条件影响，内部排序保持稳定。

- 对照[规格 T](../spec.md#t)及[决定 D03](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 无直接前置票。原型与 Q1–Q6 已于 2026-12-16 确认，可开工。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S02 任务属性](../prototype/index.html#S02)。
- 见[设计 `03`](../design.md)与[tasks.js](../prototype/js/tasks.js)、[pages.css](../prototype/css/pages.css)、[review.js](../prototype/js/review.js) 的 tasksPage。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 packages/contracts/src/{kinds,dto}/task.ts，plugins/tasks/src/shared/{task-board,dependency-index,draft}.ts、engine/service.ts、ui/TaskEditor.tsx，plugins/versioning/src/engine/index.ts。 [审计](../audit.md)记录了当前差距和调用方。

依审计 S02 同步删除输入、持久化、同步、版本恢复、CLI 和 MCP 的 startAt 及唤醒。移除 order 编辑与回填差异，保留内部比较和 availableAt。批量与复制命令一起切换。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/tasks-and-automations.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 前置完成立即变可做，重开恢复等待；跨日、循环、断链、坏文件、截止传播、同序决胜和完整重读符合 T2。未编辑排序时 order 不变。
- [ ] 旧 CLI 参数与工具字段被拒绝，schema 和开放描述均无旧名。个人待办无派发时刻限制，提前派发不能跨越依赖。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run plugins/tasks/test/task-board.test.ts
pnpm exec vitest run plugins/tasks/test/service.test.ts
pnpm exec vitest run plugins/tasks/test/persistence-http.test.ts
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g '完成前置立即进入接下来'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
