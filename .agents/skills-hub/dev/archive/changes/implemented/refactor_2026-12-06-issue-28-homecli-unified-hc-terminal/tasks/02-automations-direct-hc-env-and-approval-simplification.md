# 02 Automations 直连 HC 环境变量交付与审批简化

规格：[spec.md](../spec.md)（[S01](../spec.md#s01-单一-hc-终端后端与禁止嵌套-ptyd01-d03)、[S03](../spec.md#s03-终端输出明文语义一致与-engine-重启可重读d02-d06)、[S04](../spec.md#s04-固定命令的桌面批准调度与重启对账)、[S07](../spec.md#s07-mcp-网关与外部工具权限边界保持不变d04-d10)；承担 A1/A3/A4/A5 的自动化引擎、审批弹窗与 CLI/Engine 集成单测部分） · 决策：[D01, D02, D05, D06, D07, D08](../decisions.md)
父项：`【HomeCLI 架构重构】统一由 Herdr Core 托管终端，移除嵌套 PTY 与终端输出遮蔽`（[NAMEWTA/huhu#28](https://github.com/NAMEWTA/huhu/issues/28) · 本地快照 [source/github-com-NAMEWTA-huhu-28.md](../source/github-com-NAMEWTA-huhu-28.md)）
共享上下文：[plan.md](../plan.md) · [design.md §3.3](../design.md#33-核心模块职责与类型草图) · [research.md §3.2 & §7.1](../research.md)

按 12 月 10 日[用户定案](../decisions.md)，固定命令采用本机批准和原会话对账。依赖 #28 01 的 `homecliTerminal` 服务和 #24 统一计划的发生日志。

## 交付与验收

1. 桌面在计划详情核对命令、Shell 与 Space，并绑定计划修订批准。撤销批准或目标身份变化后，后续启动须重新批准。
2. 执行复用共享终端。首次启动、答复丢失及 Engine 重启均按同一发生、效果与请求标识核对同一个 HC 会话。可从会话读取程序实际输出。
3. 清除旧规则执行、凭据配置与专用启动入口。既有凭据留在凭据库。
4. 用 `plugins/automations/test/fixed-terminal-plan.test.ts` 验证批准、重放和恢复。桌面实跑 `tests/e2e/workflows/automation-center.spec.ts` 的固定终端计划，核对 Safe 停用后一次启动、原会话输出、撤销和原回执。

[实施证据](../evidences/02-automations-direct-hc-env-and-approval-simplification.md) · [安装包验收](../evidences/07-e2e-and-acceptance-suite-rewrite.md)
