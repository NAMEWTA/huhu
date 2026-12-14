# G5b.2 外部管理自动化规则和已排队任务

[验收报告](../evidences/G5b.2-automation-rules.md)

上级交付 **G5b 任务、自动化与 Agent**。本片承接[规格 · 各业务归属与端到端样例](../spec.md#各业务归属与端到端样例)与[原 Issue D02](../source.md)。[本组架构及对象归属](../design.md)

**可见结果与边界**　规则的预览、立即运行、启停、删除和历史归 Automations；沿用 #5 已决定的队列语义。

**前置产物**　[G3.1 CLI 与外部 API 发现并调用同一能力](G3.1-cli-api.md)；[G3.2 两种 MCP 传输读取同一份目录与变更](G3.2-mcp-discovery.md)；[G3.3 响应丢失后查询同一操作的结果](G3.3-intent-outcomes.md)；[#5 的入队、问答、可信送达与取消合同](../../feature_2026-11-19-issue-5-task-automation/spec.md)

**已有代码入口**　[plugins/automations/src/engine/index.ts](../../../../../../../../plugins/automations/src/engine/index.ts)。

## 验收

使用独立测试 Vault。记录所用入口、身份、操作前后版本或状态以及失败实得。

1. 从公共入口新建、编辑、启用并预览测试规则；排入一个任务后分别演示停用和删除，未来触发停止，已入队未发送项仍可单独取消。
2. 重复立即运行意图不重复派发；取消已结束项读取其终态，规则停用不伪报任务取消。

## 原型对照与确认范围

打开[本地原型](../prototype/index.html)，从[侧栏导航](../prototype/prototype.js)的「工具目录」对照「浏览器工作台／规则的运行历史」。规则历史和排队判据在 #5 验证。本片验证领域或接口结果，该场景用于对照结果在工作台的解释。可见效果的确认以[原型确认记录](../prototype-review.md)为准；后端合同可独立验证。

## Windows 联验

- 独立测试 Vault 中，用 CLI 身份先得默认关闭，再逐项授权创建、编辑、启用、预览和立即运行。合成提醒先保存为停用草稿。过期规则版本返回冲突。两个并发请求和 Engine 重启后的重交返回同一发生记录，只创建一个任务、一条通知和一份发生记录。受控终端规则沿用按目标批准的入口。
- 同一发生记录给出原任务和派遣 ID。暂停并按新版本删除规则后，CLI 仍读到并能单项取消原派遣。重复取消读回同一终态，执行器调用数为零。
- `pnpm exec vitest run plugins/automations/test/task-scan-occurrences.test.ts --pool forks --maxWorkers 1` 在 Windows 通过 16 项，覆盖真实 Engine HTTP 和授权存储。本次提醒和任务均用合成输入。 [测试源码](../../../../../../../../plugins/automations/test/task-scan-occurrences.test.ts)
