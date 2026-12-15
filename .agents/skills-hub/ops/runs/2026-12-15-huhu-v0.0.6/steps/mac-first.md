---
format: ops-step-v1
run_id: 2026-12-15-huhu-v0.0.6
step_id: mac-first
recorded_at: 2026-12-15T06:20:49.467Z
writer: release-lead
---

[macOS 首轮](https://github.com/NAMEWTA/huhu/actions/runs/49476591265/job/152309564357) 4 项通过、1 项跳过、1 项超时。自动化发生与任务详情用例在 90 s 超时，worker 退出时再超时。已核对诊断附件 16849618743，build-info.json 的版本与提交匹配。结果无调用栈、页面快照或具体断言错误，无法确定卡点。Windows 同提交包内 5 项通过、1 项跳过。计划保留首轮证据，在原提交上复验 macOS。Linux 作业仍进行时，GitHub 拒绝单作业重跑，等待该轮结束。

更正 windows 步骤的联合报告路径。[发布时固定版本](https://github.com/NAMEWTA/huhu/blob/a71a44c9fab97b7bb06b76d0c54649ba4cf94772/.agents/skills-hub/dev/changes/2026-12-13-program-system-alignment/evidences/04-acceptance.md)和[归档版](../../../../dev/archive/changes/implemented/process_2026-12-13-program-system-alignment/evidences/04-acceptance.md)分别对应产品和资料。
