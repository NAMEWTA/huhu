# 01 全仓清点与实际拥有者

为固定提交列出每个可交付根、内置清单、真实注册与外部样例。逐域说明权威状态、调用者、写者、停止者和恢复者。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R5–R8；P1。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)） |
| 实施与取证 | 从 Git 树列出所有工作空间、native、vendor、打包资源及 CI，与 Engine 的 declare/register、工作台贡献和样例逐一核对。登记间接服务与静态扫描的盲点。 |
| 验收判据 | 枚举的插件 ID、完整能力集合、工具名映射和 owner 对得上。跨域同名故障必须失败。产物清点区分源文件、本机构建与已发制品。 |

现有代码与验证入口包括 [boot.ts](../../../../../../../../apps/engine/src/boot.ts)、[define.ts](../../../../../../../../packages/kernel/src/capabilities/define.ts)、[pnpm-workspace.yaml](../../../../../../../../pnpm-workspace.yaml)。

执行结果和未验证项写入[同名验收报告](../evidences/01-inventory.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
