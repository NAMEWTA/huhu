# 09 Codex 受控派发后进入唯一可交互会话

**已确认，待实施。** 三系统发起 Codex 新建后，任务与 Home CLI 追踪同一运行，可回答、回看、定位及停止。

- 对照[规格 D](../spec.md#d)、[规格 C](../spec.md#c)、[规格 A](../spec.md#a)及[决定 D05、D07，Q1–Q3、Q6](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 直接依赖[06](06-target.md) 交付的有效目录引用、切换失效和最终草稿提交、[07](07-health.md) 交付的尝试、等待与健康投影入口、[08](08-sessions.md) 交付的唯一标签放置、代际关闭及导航命令。先按前票验收入口复核实际产物。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S06 Agent 目标](../prototype/index.html#S06)、[S07 派遣资源](../prototype/index.html#S07)、[S08 派发到 Home CLI](../prototype/index.html#S08)、[S12 终止并关闭](../prototype/index.html#S12)。演示只能说明状态与导航，受理与进程归属须在真实适配器上另证。
- 见[设计 `03、04`](../design.md)与[tasks.js](../prototype/js/tasks.js)、[pages.css](../prototype/css/pages.css)、[plans.js](../prototype/js/plans.js)、[terminal.js](../prototype/js/terminal.js)、[terminal.css](../prototype/css/terminal.css)、[review.js](../prototype/js/review.js) 的 agentFields、healthPage、launchTask、endSession。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 apps/desktop/src/main/engine-supervisor.ts:193、apps/engine/src/boot.ts:452，plugins/tasks/src/engine/{dispatch,agent-dispatch-executor}.ts，plugins/homecli/src/engine/{index,dispatch,dispatch-store,dispatch-capabilities,codex-dispatch,sessions,remote-task-dispatch}.ts 和 codex-dispatch-helper.cjs。 [审计](../audit.md)记录了当前差距和调用方。

完成 D1–D4 共用契约和 Codex 路径。首查三项配置、隔离根、版本与协议桥，按平台和能力复核，不裸删摘要。复用 Core 启动、requestId、租约、finalAdmission 与原生回执。首写前失败和写后未知分别收敛。调整任务表单、CLI、MCP 和自动化。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/agent-launch.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] Windows/macOS/Linux 各完成一次真实受理、手动导航、问答、断线重查、结果和停止；后台不抢焦点，MCP 撤销有效。记录唯一 terminal、generation 与 turn 对应，不记录敏感正文。
- [ ] 配置缺项、桥不匹配、忙、远端拒绝、哈希变化与进程重启有具体状态。模拟首写后回执丢失，重启不重复发；无权客户端不能写，× 与任务停止只结算一次。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run plugins/tasks/test/agent-dispatch-executor.test.ts
pnpm exec vitest run plugins/homecli/test/remote-task-dispatch.test.ts
pnpm exec vitest run plugins/homecli/test/launch-reconcile.test.ts
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/p7-sessions.spec.ts -g 'Codex 受理后定位与任务返回同一会话'
```

Lead 另按 [D3](../spec.md#d) 核对该提供者三系统实机矩阵，参考 apps/engine/test/task-dispatch.live.test.ts，单测和模拟 E2E 不足以签收。实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
