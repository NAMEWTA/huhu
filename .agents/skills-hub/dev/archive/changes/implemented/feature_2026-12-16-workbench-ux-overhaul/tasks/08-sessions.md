# 08 Home CLI 双行主区与真实标签关闭

**已确认，待实施。** 文件、变更、历史在可调右栏，打开活会话只出现一个标签。点 × 真正终止，最后一项可关到空态。

- 对照[规格 H](../spec.md#h)、[规格 C](../spec.md#c)及[决定 D06、D07，Q2、Q3](../decisions.md)。遵守[计划的共享约束](../plan.md#shared)。
- 直接依赖[01](01-surface.md) 交付的工作台字阶与布局度量。先按前票验收入口复核实际产物。
- 以[本次候选和确认范围](../prototype-review.md#confirmation)为准。SHA-256 为 `248fe0dd7bdfbf513422a52ddbf3cd16950653bd9ea4ded57e6390ba1763362c`。[S08 派发到 Home CLI](../prototype/index.html#S08)、[S09 终端主区](../prototype/index.html#S09)、[S10 Pi 会话](../prototype/index.html#S10)、[S11 无窗格关闭](../prototype/index.html#S11)、[S12 终止并关闭](../prototype/index.html#S12)、[S16 字阶与变更](../prototype/index.html#S16)。
- 见[设计 `02、04`](../design.md)与[terminal.js](../prototype/js/terminal.js)、[terminal.css](../prototype/css/terminal.css)、[shell.css](../prototype/css/shell.css)、[review.js](../prototype/js/review.js) 的 launchTask、cliPage、endSession、rightPanel。跨模块样式以 [shell.css](../prototype/css/shell.css) 为准。

## 实施范围

基线定位为 plugins/homecli/src/ui/{HomecliModule,WorkspaceCanvas}.tsx、homecli.css，engine/{workspace-layout,sessions,target-workspaces}.ts，审计 S10–S12。 [审计](../audit.md)记录了当前差距和调用方。

替换独立预览、hide 与二选一对话框。统一树、导航、窗格、本机及目标机器布局。先验集合和代际，再终止，逐项核实后提交布局。沿用任务停止链并保留外部只读观察。正确处理历史与启动项披露。

按审计表的分类负责 `HcRuntimeStatus.tsx:90`、`HistoryDetail.tsx:117`、`LaunchMenu.tsx:289`、`WorkbenchSpaces.tsx:429`。行号取自基线，合入前按符号复核。

本票同批更新直接消费者、测试与[领域说明](../../../../../notes/context/agent-launch.md)对应段落及导航，删除被替换的旧入口，不为旧格式保留别名。

## 验收

- [ ] 1366×850 桌面普通终端外框至少高 680，路径一次。文件、差异、原生历史准确归属，拖动、键盘、收起、重连不丢输入。已放置、未放置和无 currentLeaf 均可定位。
- [ ] 最后一叶关闭、相邻选择、分屏、任务与外部观察符合 C。延迟导航、重启和旧代际不复活或误杀；超时仍见待核实，部分结束逐项收敛。必须核对真实 Core 列表和持久布局。
- [ ] 由 Lead 按本票场景对比同状态下的 Claude 浅色 1366×850 与 390×844、深色、键盘和减少动画，记录真实差异与未覆盖环境。

## 验证入口

以下为后续实施命令。先补齐相应断言。仓库根目录下实施者按资源规则逐个运行定向单测，每次一个文件。

```powershell
pnpm exec vitest run plugins/homecli/test/workspace-lifecycle.test.ts
pnpm exec vitest run plugins/homecli/test/workspace-canvas.test.tsx
pnpm exec vitest run plugins/homecli/test/target-workspaces.test.ts
```

实施者在现有 spec 中新增或调整下列命名用例。由 Lead 隔离运行，禁止在日常桌面启动有界面测试。

```powershell
pnpm e2e tests/e2e/workflows/p7-sessions.spec.ts -g '关闭最后一个会话不被迟到导航选回'
```

实际进度、候选提交、执行环境、结果与遗留问题在本票登记，未跑项单列。
