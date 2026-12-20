---
format: ops-step-v1
run_id: 2026-12-20-huhu-v0.0.14
step_id: 001-source
recorded_at: 2026-12-20T04:04:36.136Z
writer: codex
---

# 通知灵动岛与版本提交

正式版从 v0.0.13 递增到 v0.0.14。目标为 NAMEWTA/huhu。发布前没有同名标签或草稿。最初远端、分支基线与集成前主线均为 a408b31b863d08fdecd92564609ff243c449a916。

1. [功能提交 cf2e2b0ca](https://github.com/NAMEWTA/huhu/commit/cf2e2b0ca1308147ef424825a639485ca3b561d8) 包含顶部居中的通知、交互原型、测试、说明图和版本同步。先推送 feature/2026-12-20-notification-island 并回读。
2. Windows 本机依次运行两份定向单测，41 项通过。真实无头 Web 场景 1 项通过，集成时复测通过。全仓类型、lint、格式、knip、根构建和编辑器样式冲突检查通过。单独记录了两次 lint 失败和修正。原型验证与正式产品的操作回读分别见[通知验收](https://github.com/NAMEWTA/huhu/blob/v0.0.14/.agents/skills-hub/dev/changes/2026-12-20-notification-island/evidences/01-island.md)及[发布准备](https://github.com/NAMEWTA/huhu/blob/v0.0.14/.agents/skills-hub/dev/changes/2026-12-20-notification-island/evidences/02-release.md)。
3. 独立集成树生成[双亲合并提交 70073c2f8](https://github.com/NAMEWTA/huhu/commit/70073c2f8a3809b5353ebc1b225495d41d3d6d1c)。文件树 8031ed15832c30c89d2eda71627aae0a38ad18d2 与上述功能提交、组合复验前后索引相同。主检出只快进。另一个任务未跟踪的文档未纳入。
4. 原子推送 main 和附注标签 v0.0.14 成功。远端回读的标签对象为 6326acf989720d3d67b28fa16a6ee568ab098105，解引用结果与当时 main 同为 70073c2f8a3809b5353ebc1b225495d41d3d6d1c。

[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50576260772)、[主线 CI](https://github.com/NAMEWTA/huhu/actions/runs/50576260143)和[标签 CI](https://github.com/NAMEWTA/huhu/actions/runs/50576260674) 均对应该产品提交。
