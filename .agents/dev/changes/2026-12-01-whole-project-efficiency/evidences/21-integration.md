# 21 同一候选端到端、四种安装包及目标结算的验收记录

整体验收未完成。本轮候选已有部分入口的运行与对照，完整矩阵尚待执行。

[实施票](../tasks/21-integration.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

本轮工作树在 Linux 上通过 Vault、Notes、Inbox、Tasks、Engine 五个包的定向串行类型检查；六个单文件 Vitest 调用合计 92 项通过（Engine 另有 52 项被筛掉），最终候选两条 Playwright 旅程通过。离线 Linux 空窗口包两种格式已构建。全套测试、完整候选四包、其余业务旅程及 28 项跨域性质还有独立的验收义务。
