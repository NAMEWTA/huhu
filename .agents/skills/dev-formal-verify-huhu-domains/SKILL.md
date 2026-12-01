---
name: dev-formal-verify-huhu-domains
description: 在 Huhu 能力清单、自动化门控或发生日志、知识快照枚举变更时，复核真实实现的有限状态检查、归纳前提与故障变体。
---

# 检查 Huhu 领域不变量

从仓库根执行 `node .agents/skills/dev-formal-verify-huhu-domains/check.mjs`。依赖当前锁文件已有的 TypeScript loader、Node SQLite 和工作区依赖。按根项目资源约定串行执行，临时 Vault 和源码变体在操作系统临时目录创建并清理。结果是 JSON；错误、断言和映射漂移以非零退出。

| 修改触发点 | 检查和范围 |
| --- | --- |
| `plugins/*/huhu-plugin.json`、Kernel `CapabilityRegistry.declare/knownPlugin`、`mcpToolName` | 遍历内置清单，检验能力名归属、外部工具名唯一性及完整登记。动态外部清单、活跃 handler 与权限策略另验 |
| `plugins/automations/src/engine/schedule-gate.ts` | 四个严格递增 UTC 时刻，每次可设暂停或恢复，覆盖重复设置，每步从实际文件重开。逐槽检查严格恢复边界、日历窗口的点集与不重叠。并发写者、倒拨和崩溃落盘另验 |
| `plugins/automations/src/engine/periodic-occurrences.ts` | 对两个发生 ID、一个计划、受理/完成及重开，用 BFS 枚举所有可达参考状态。每条边从最短参考轨迹在新的真实 SQLite 库执行，比较新增返回值、读取、枚举及最近发生；外部动作送达另验 |
| `plugins/notes/src/engine/knowledge/publication.ts` 的快照构造与 `entries` | 四个 Unicode/相邻路径的全部有序子集，八个前缀，外加重复路径拒绝。内容哈希、权限与任意发布事务另验 |

同步起点为 `1646a500c1d6bb30fdd3cf09c8c002af010bbbf1`，另覆盖本次构造及枚举的直接循环改动。与该提交比较实际代码，先确认拥有者、动作原子性、谓词、标准 UTC 时间、SQLite 约束和输入范围，再更新同步记录。反例用控制台给出的动作和真实类重放。故障变体刻意绑定一处生产语句，源码改名或重构时先校准映射；若变体未被捕获，保留失败并检查属性遗漏。

各属性的推导、外部假设和后续证明义务在 Change 内维护。[属性与代码映射](../../dev/changes/2026-12-01-whole-project-efficiency/invariants.md) · [检查程序](check.mjs)
