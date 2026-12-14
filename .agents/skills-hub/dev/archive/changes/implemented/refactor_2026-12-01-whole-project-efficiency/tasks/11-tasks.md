# 11 任务列表与派遣回执

定位任务列表全域扫描、详情重复读取和派遣回执的实际成本，时间触发仍通过 Automations。

| 交付约定 | 本票范围 |
| --- | --- |
| 来源与覆盖 | R2、R3、R5、R7；T1、S2。[行为规格](../spec.md) · [插件归属](../boundaries.md) · [证明登记](../invariants.md) |
| 直接前置 | 批次阶段一提交（[D10](../decisions.md)）及 [02](02-baselines.md) 在该提交上的正式基线。基线已是 tasks-nexttodo 的 v3 任务模型 |
| 实施与取证 | 用固定 1k 任务（含多级分类与跨夹依赖）在接下来、文件夹列表和派发摘要上滚动/筛选，比较普通评论、人工状态更改和同一派遣重交。只为被证明重复的读取共享版本。 |
| 验收判据 | 列表、排序、执行输入修订、一次受理和原回执一致；旧回复被拒绝。输出操作 p50/p95、扫描文件数与写入数。 |

现有代码与验证入口包括 [service.ts](../../../../../../../../plugins/tasks/src/engine/service.ts)、[dispatch.ts](../../../../../../../../plugins/tasks/src/engine/dispatch.ts)、[receipt-inbox.ts](../../../../../../../../plugins/tasks/src/engine/receipt-inbox.ts)、[task-journey.spec.ts](../../../../../../../../tests/e2e/workflows/task-journey.spec.ts)。

处理笔记改名时同步更新任务正文双链的交界。核对原始任务 frontmatter、正文/评论、行内代码与其他笔记后，再判断 Tasks 提供哪一段变更；提交必须与改名共享同一事务与版本。

执行结果和未验证项写入[同名验收报告](../evidences/11-tasks.md)，按[测量协议](../measurement.md)记录提交、范围和副作用。
