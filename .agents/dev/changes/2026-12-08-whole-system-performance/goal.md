# 启动与接续

**交付目标**　在相同资源、工作量、功能和服务质量下，取得能在实际产品入口重复测得的性能收益，并说明每条路线还能走多远。对没有收益或破坏契约的候选，保留原因和数据，撤出候选改动。

**启动顺序**

1. 读取[原始请求](source/request.md)、[规格](spec.md)、[小范围实测与取舍](breakthrough.md)和[跨 Change 交接](coordination.md)。记录当日 main SHA、相关路径的变动与当前 CI，复查既有 Change 已经交付哪些工作。
2. 从[计划](plan.md)的 01 开始冻结对照。原评估基线是 822c3fa。仅当实际冻结版本及夹具、运行环境与边界一致时，才能把已有数字用作 A；产品链尚未可运行时，先完成可独立开展的诊断，注明端到端证据缺口。
3. 选择一个实际旅程，先定成功条件、资源与功能不变量，再做有对照的候选。共享文件已有实施者时，使用已交付的接口或等待该触点合流，随后重测；无冲突的工作继续。
4. 用同一冻结候选复核功能、故障恢复、固定资源和整条旅程。逐票记录“采纳／撤回／无可测收益／证据不足”，最终验收覆盖已采纳改动的组合和其他模块的回归。整体倍数填实测数，证据不足保留未知。

本轮依 [dev-breakthrough](https://github.com/NAMEWTA/skills-hub/blob/8c15daa545903f4130f6e04018f7c2cc0f852bbc/skills/dev/dev-breakthrough/SKILL.md) 把必要工作、成本转移、收益上限和反例写入同一 Change。使用 HUHU 当前版本的 [dev-benchmark](../../../skills/dev-benchmark/SKILL.md) 确立测量协议，[dev-spec](../../../skills/dev-spec/SKILL.md) 固定行为与验收，[dev-plan](../../../skills/dev-plan/SKILL.md) 拆分本地票据，[dev-issue](../../../skills/dev-issue/SKILL.md) 发布可认领的工单。这些方法可直接沿本 Change 接续。
