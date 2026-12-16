# 07 任务状态简明，健康中心显示容量

**已确认，待实施。** 执行卡能区分排队、问答、失败和结果，十项派遣指标集中到健康中心。

- 对照[规格 A](../spec.md#a)及[决定 D04](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 直接依赖[01](01-surface.md) 交付的时间与排版规则。先按前票验收入口复核实际产物。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S07 派遣资源](../prototype/index.html#S07)、[S08 派发到 Home CLI](../prototype/index.html#S08)。
- 见[设计 `03、04`](../design.md)与[plans.js](../prototype/js/plans.js)、[pages.css](../prototype/css/pages.css)、[terminal.js](../prototype/js/terminal.js)、[terminal.css](../prototype/css/terminal.css)、[tasks.js](../prototype/js/tasks.js) 的 healthPage、launchTask。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 plugins/tasks/src/ui/{TaskDispatchPanel,TaskFollowUp}.tsx，packages/workbench/src/health/HealthModule.tsx，tasks.dispatch.resources。 [审计](../audit.md)记录了当前差距和调用方。

承担 A3–A4。能力按插件启用和库隔离查询，保留上次刷新时间。任务留定位、权限、派发与尝试，移除资源大卡，停止/回答仍复用任务命令。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/tasks-and-automations.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 十项含本机与当前库活动/保留、队列/待核实/问答的数量及最早时间。空、零、不可用和无配置不同。刷新失败不清空，切库不串旧值。
- [ ] 等待回答释放活动并保留进程。授权默认关闭，撤销后失效，跟进一次。重试被调度受理时不显示为 Agent 已受理。任务禁用时无卡片或残留请求。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run plugins/tasks/test/dispatch-panel.test.tsx
pnpm exec vitest run packages/workbench/test/resources.test.ts
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/p7-domains.spec.ts -g '任务转到健康中心查看等待资源'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
