# 06 让 Task 和 Automations 使用目标机与可信回执

任务能复用一个 worker 连续执行多项已授权工作，重连后按同一个 attempt 对账。用户能在自动化中心维护目标机的周期观察。

- **规格范围**　P3/P5，规格 §2、§5，来源 §6.4、§8.4、§10–11。[本地规格](../spec.md) · [原 Issue](../source/issue-19.md)
- **直接依赖**　[04 在选定机器管理工作区、文件和 Git](04-target-workspaces.md) 提供 host-aware workspace、目标 CLI 矩阵与运行身份。
- **实施范围**　Task executor、homecli 的派遣/原生回执与输入所有权，以及 Automations 观察计划。区域按钮和导航改名由切换票统一。

当前实现可从以下位置查阅。[派遣执行器](../../../../../../../../plugins/tasks/src/engine/agent-dispatch-executor.ts) · [原生回执](../../../../../../../../plugins/agent-cli/src/engine/execution-receipts.ts) · [输入所有权](../../../../../../../../plugins/agent-cli/src/engine/input-ownership.ts) · [自动化观察](../../../../../../../../plugins/automations/src/engine/observations.ts)。

## 验收

- [x] 相同派遣意图重试只接到原 run/attempt。发送后断线显示待核对，按原生受理、完成证据恢复，终端文字不能单独推进任务状态。
- [x] 分别核对可交互但缺少原生回执的 provider、观察者尝试应答、授权被撤销及停用插件时已受理工作。另一任务或另一台同名终端不收到原输入。
- [x] 从自动化中心查看、改目标、暂停与删除观察计划。重启后删除项不恢复。旧目标解绑时保留原始运行/回执，重绑只影响后续发生。

## 验证入口

定向扩展 [Task executor 用例](../../../../../../../../plugins/tasks/test/agent-dispatch-executor.test.ts)。Lead 用 [外部 Agent 桌面流程](../../../../../../../../tests/e2e/workflows/external-agent-desktop.spec.ts) 和真实受支持 provider 核对回执，分别列远端限制。

[本票验收报告](../evidences/06-controlled-runs.md)
