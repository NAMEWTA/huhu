# 20 全域不变量差集与证明闭合

以固定源码和当前整合提交为范围，从每个入口和写入者回查登记表，将所有已识别义务推进到有效结论。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R5–R8；全表。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | [01](01-inventory.md) |
| 实施与取证 | 对行为域逐项建立量词、故障模型、原子边界和代码映射；高风险并发用可执行状态模型或代码级验证，任意规模命题补归纳。与各领域票共享证据，发生变化要重验该条。 |
| 验收判据 | 每个不变量给出证明、可达反例或可说明的未证前提，并在未证时保持开票。对有运行映射的证明破坏一处真代码后检查失败，撤回变体复验；新增入口能被覆盖审计发现。 |

现有代码与验证入口包括 [src](../../../../../../../../packages/kernel/src)、[src](../../../../../../../../packages/vault/src)、[engine](../../../../../../../../plugins/automations/src/engine)、[knowledge](../../../../../../../../plugins/notes/src/engine/knowledge)。

在阶段一提交上重跑 `inventory.mjs` 作为新分母，最终候选再跑一次差集，纳入 `tasks.folders.*`、`tasks.dependencies.*`，并登记 T2（依赖图并发无环）与 T3（前置未满足不首发、同一 dispatchId 至多投递一次）（[B7](../../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b7)）。

执行结果和未验证项写入[同名验收报告](../evidences/20-proof-closure.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
