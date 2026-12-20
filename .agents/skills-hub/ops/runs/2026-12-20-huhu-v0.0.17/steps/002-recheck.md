---
format: ops-step-v1
run_id: 2026-12-20-huhu-v0.0.17
step_id: 002-recheck
recorded_at: 2026-12-20T10:52:12.061Z
writer: codex
---

# 候选修正与标签复验

[首次发行任务](https://github.com/NAMEWTA/huhu/actions/runs/50611579985) 的 Linux 发行检查在全量单测阶段失败，4532 项通过、2 项失败、48 项跳过，未生成草稿。两项速记测试把资料库权限对象当作模板列表。主分支与标签的常规检查也复现。更新三个查询的模拟结果并补充日期、无正文输入、自定义模板参数和冲突回显断言。应用源码及版本不变。

本机命令面板测试修正前 15 项通过、2 项失败，修正后 18 项全部通过。工作台类型与定向 lint 通过。任务提交 `5e0f974239c0d28dd46a22dc06329b5a68a2d97d`，产品提交 `0c667de336504b17be9af52200db4a39169bc180`，树 `699735d42a3cda20e4454deda6af2ddb96262db3`。相较首次候选仅测试与验收记录变化。

[分支打包预检](https://github.com/NAMEWTA/huhu/actions/runs/50614471815) 只用于复验。核实 v0.0.17 尚无公开版、预发行版或草稿。用户明确授权调整未发布标签。以首次标签对象为租约限制，只更新这一标签。新对象 `228f1a6f5d852eaa8b402b2d0b6deb5b2e5c3398`，解引用与远端 main 均为 `0c667de336504b17be9af52200db4a39169bc180`。已公开的其他版本均未改动。

按 [标签发行](https://github.com/NAMEWTA/huhu/actions/runs/50615649452) 收取正式制品，另核对 [main CI](https://github.com/NAMEWTA/huhu/actions/runs/50613896855) 和 [标签 CI](https://github.com/NAMEWTA/huhu/actions/runs/50615649287)。
