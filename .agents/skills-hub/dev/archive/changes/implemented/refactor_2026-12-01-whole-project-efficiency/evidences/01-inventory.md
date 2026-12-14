# 01 全仓清点与实际拥有者的验收记录

已在阶段一基线 `dd60c31b` 重做清点（[B7](../../process_2026-12-02-tasks-motion-efficiency-program/decisions.md#b7)）。11 份清单 647 项，比 `1646a500` 的 628 项多出 Tasks 的分类、依赖、批量、删除恢复 18 项和 SSH 1 项；归属检查通过。直接计时 188 行，新增 16 行均为视图或宿主技术计时。语义盲点通过后续领域票继续追踪。

[实施票](../tasks/01-inventory.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

固定源树 `1646a500`。执行 `node .agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/inventory.mjs`。按提交而非工作树读取 Git 根和 manifest，另对真实产物做 SHA-256。目录和所有权数量见[全仓表](../audit.md)。174 行直接计时线索来自 103 个文件，五个显式来源均有路径。[计时清单](../scheduling-audit.md)

阶段一基线复点：执行 `node .agents/dev/archive/changes/implemented/refactor_2026-12-01-whole-project-efficiency/inventory.mjs dd60c31b` 与 `node .agents/skills/dev-formal-verify-huhu-domains/check.mjs`。后者报告 11 个插件 647 项能力归属一致，四个故障变体仍被拒绝。目录和计时差集见[全仓表复点](../audit.md#阶段一基线复点)与[计时复点](../scheduling-audit.md#阶段一基线复点dd60c31b)，原始输出在[清点 JSON](../../../../../../../../temp/skills-hub/dev/2026-12-01-whole-project-efficiency/lead/inventory-dd60c31b.json)。

## Lead 阶段二候选复测（2026-12-04）

本票清点在阶段一基线完成，阶段二候选没有新增或删除能力。领域不变量检查在候选 `7ce75818` 上通过，10 个插件 640 项能力归属一致（`agent-guide` 已在 `9489bc4d` 移除）。[21 结算](21-integration.md)
