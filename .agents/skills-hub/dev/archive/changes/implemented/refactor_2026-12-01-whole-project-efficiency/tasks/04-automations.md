# 04 从来源设置到一次业务发生

所有一次性/周期业务排期归 Automations。先覆盖已存在的五个来源和任务跟进，验证暂停、修订、重复与恢复，再按实测减少空闲唤醒。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R2、R3、R5、R7；P2–P4、S1–S3。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线 |
| 实施与取证 | 逐行审计 timer 候选及第三方 cron、事件派生截止；记录来源、销毁点和已受理动作。比较无计划/大量计划、时区切换、休眠跨期、停用和历史回执未知。 |
| 验收判据 | 真实来源页和中心修改同一计划，旧修订拒绝；同槽的本地发生有一行，已受理未回执能核实；暂停期间新动作不启动。量唤醒、到期偏差和副作用计数。 |

现有代码与验证入口包括 [periodic-plans.ts](../../../../../../../../plugins/automations/src/engine/periodic-plans.ts)、[schedule-gate.ts](../../../../../../../../plugins/automations/src/engine/schedule-gate.ts)、[automation-center.spec.ts](../../../../../../../../tests/e2e/workflows/automation-center.spec.ts)。

现已建立[103 个文件的计时清单](../scheduling-audit.md)，包含 174 个字面命中和五个周期来源。跨模块定时和第三方计时须由来源登记与运行轨迹补查。

执行结果和未验证项写入[同名验收报告](../evidences/04-automations.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
