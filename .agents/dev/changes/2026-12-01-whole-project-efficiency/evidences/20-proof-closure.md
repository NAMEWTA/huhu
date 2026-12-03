# 20 全域不变量差集与证明闭合的验收记录

已建立不变量登记表，P1–P5 有有限机器检查，P6–P8 以代码分支和函数语义推导。28 项跨域义务逐项登记。其余实现级义务及外部假设按领域票继续验证。

[实施票](../tasks/20-proof-closure.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

执行 `node .agents/skills/dev-formal-verify-huhu-domains/check.mjs`。628 项清单归属、9,792 次时间槽/日历判断、65 条本地日志转移、520 次前缀差分全部完成，重复逻辑路径被拒绝。四个故障变体均触发预期反例；原实现再跑一次得到相同计数。P2–P5 的无界推导依赖列明的存储/时间/输入语义，机器结果只覆盖公布的状态域。P6–P8 是针对本轮实现的源码级推导；其余 28 项各有待验证的实现点、反例和方法。

## Lead 阶段二候选复测（2026-12-04）

`node .agents/skills/dev-formal-verify-huhu-domains/check.mjs` 在候选检出通过：计划 16 条历史、9,792 次时间槽判定，发生日志 13 个状态 65 条转移，Tasks T2 25 个可达图 450 条转移、T3 36 个准入用例，7 个故意破坏的变体全部被拒绝。[检查输出](/home/wta/projects/huhu/temp/dev/2026-12-01-whole-project-efficiency/lead/s2/formal-check.json)
