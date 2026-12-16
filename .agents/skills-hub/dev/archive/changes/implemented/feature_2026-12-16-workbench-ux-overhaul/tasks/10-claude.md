# 10 Claude Code 新建、问答与结果回链

**已确认，待实施。** 在三系统用 Claude Code 从任务打开受控实例，验证双向结构化流与权限询问，受理证据与同一实例关联。

- 对照[规格 D](../spec.md#d)及[决定 D05，Q6](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 直接依赖[09](09-codex.md) 交付的生产目标发现、受理与会话投影契约，Codex 端到端样本。先按前票验收入口复核实际产物。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S08 派发到 Home CLI](../prototype/index.html#S08)。演示只能说明状态与导航，受理与进程归属须在真实适配器上另证。
- 见[设计 `03、04`](../design.md)与[terminal.js](../prototype/js/terminal.js)、[terminal.css](../prototype/css/terminal.css) 的 launchTask。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 plugins/homecli/src/shared/catalog.ts、engine/{index,dispatch-capabilities,dispatch-store,dispatch,sessions}.ts，apps/engine/src/boot.ts，plugins/tasks/src/ui/TaskEditor.tsx。新增本提供者适配器和协议样例。 [审计](../audit.md)记录了当前差距和调用方。

在私有运行根接通双向结构化输入输出，将提交、工具问题、授权响应及取消绑定 session 和父消息。仅初始化、无交互输出或其他 session 的消息必须拒绝受理。 在执行机注册并检查启动包，复用统一列表、首写和终止命令。已有、恢复、远端和 MCP 权限分别探测，不继承 Codex 特权。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/agent-launch.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 三平台各留一格 Claude Code 真实新建证据。UI、工具与计划看到一致能力。核对首次受理、同 Space 单标签、问答单次生效、返回结果、人工完成和停止回执。
- [ ] 覆盖重复工具请求、撤回授权、单向安装版本和迟到的其他会话消息。写后未知不自动重发。不可核验时说明缺项且不占用幽灵会话，未通过的格子单列。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run plugins/homecli/test/execution-receipts.test.ts
pnpm exec vitest run plugins/tasks/test/agent-dispatch-executor.test.ts
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/p7-sessions.spec.ts -g 'Claude Code 任务受理与停止归属同一代际'
```

Lead 另按 [D3](../spec.md#d) 核对该提供者三系统实机矩阵，参考 apps/engine/test/task-dispatch.live.test.ts，单测和模拟 E2E 不足以签收。实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
