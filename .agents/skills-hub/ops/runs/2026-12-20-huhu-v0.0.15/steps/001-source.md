---
format: ops-step-v1
run_id: 2026-12-20-huhu-v0.0.15
step_id: 001-source
recorded_at: 2026-12-20T05:40:28.903Z
writer: codex
---

# 版本、主线与发行输入

2026-12-20，UTC+8。开始时本地和远端 main 均为 067fa29880c40f9105c5601d5336038b76f7f283，最新正式版为 v0.0.14，未发现 v0.0.15 标签及同名草稿。用户明确授权发行、核验五份附件和覆盖本机已有安装。

1. [任务提交 313b183c3](https://github.com/NAMEWTA/huhu/commit/313b183c346ca47aeff964abdcb4bba90bfe75ba) 包含原型、设计、通知与字体修改、定向用例、截图和版本同步。保留其他任务的文档。Windows 使用主检出现有依赖串行验证，独立任务树及集成树逐一核对 Git 文件树 `5b3a35208d82383efe65057d2e0f25dded44feb9`，集成时复测通知旅程。四份单测 96 项通过，真实无头 Web 旅程 1 项通过并复测。前两次过渡取样的修正见[通知记录](https://github.com/NAMEWTA/huhu/blob/v0.0.15/.agents/skills-hub/dev/changes/2026-12-20-island-theme-typography/evidences/01-notification.md)。
2. 版本同步及检查、根构建、桌面样式冲突、lint、knip、格式和全仓类型检查均通过。完整套件、三平台打包交由 Actions。确认原型指纹和两份同名报告。任务分支远端回读一致。
3. [发行提交 684866484](https://github.com/NAMEWTA/huhu/commit/684866484f76bf57d25dbb8f91e831fe60d15232) 的父提交为 067fa2988、313b183c3，文件树同上。13:39 原子推送 main 与 v0.0.15，附注标签 685ce0d137735fb107ef340d6140685a99d85f5a 解引用后等于产品提交。13:39:51 启动[发行](https://github.com/NAMEWTA/huhu/actions/runs/50587061700)、[主线 CI](https://github.com/NAMEWTA/huhu/actions/runs/50587061375)及[标签 CI](https://github.com/NAMEWTA/huhu/actions/runs/50587061685)。
