# 06 Agent 与模型同排，解释目录授权

**已确认，待实施。** 并排选择执行工具和模型，能区分已注册 Space 与任务临时目录，切换不会误用旧授权。

- 对照[规格 A](../spec.md#a)及[决定 D04，Q1](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 直接依赖[04](04-task-edit.md) 交付的按字段保存、模式锁定及派发前等待写入的接口。先按前票验收入口复核实际产物。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S06 Agent 目标](../prototype/index.html#S06)、[S08 派发到 Home CLI](../prototype/index.html#S08)。
- 见[设计 `03、04`](../design.md)与[tasks.js](../prototype/js/tasks.js)、[pages.css](../prototype/css/pages.css)、[terminal.js](../prototype/js/terminal.js)、[terminal.css](../prototype/css/terminal.css) 的 agentFields、launchTask。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 plugins/tasks/src/ui/TaskEditor.tsx:188,228–282,698–789，engine/index.ts:867 起，Home CLI 的 Space 与 sessions.freezeLaunch，宿主 window.huhuHost。 [审计](../audit.md)记录了当前差距和调用方。

承担 A1–A2 配置和目录绑定。用宿主选择器，按真实路径复用同机注册项。仅任务引用新授权，记录机器、目录与修订。切换清除失效模型、会话和授权。09 承担实际受理准入。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/agent-launch.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 取消选择无写入；选已知目录定位同一 Space，另选目录不污染长期登记。重进能判断有效性，库切换和撤权后禁派。已运行会话 cwd 不随表单改变。
- [ ] 窄屏改单列，最早派遣按库时间，浏览器无能力、目录替换、跨机与失效模型分别可理解且不能越权。最后解除引用只清登记。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run plugins/tasks/test/tasks-module.test.tsx
pnpm exec vitest run plugins/homecli/test/spaces-package.test.ts
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/task-journey.spec.ts -g '临时目录不注册为常用空间'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
