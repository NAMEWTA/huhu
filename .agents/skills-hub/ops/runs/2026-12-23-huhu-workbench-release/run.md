---
format: ops-run-v1
run_id: 2026-12-23-huhu-workbench-release
created_at: 2026-12-23T06:14:40.348Z
created_by: codex-lead
writer: codex-lead
parent_run_id: none
---

# HUHU 工作台整批补丁发布

本轮用户已明确授权唯一 Lead 在两项 Change 共 39 票按批次契约完成、分支逐级合回 main、补丁号只升一次并且同一产品提交本地终验通过后，将 main 与同提交的新标签推至 NAMEWTA/huhu 的 origin，核验主线 CI、标签 CI 与 release，审阅草稿后公开正式版。仅限该仓库的 Git、Actions 与 GitHub Releases。没有用户设备或生产服务器部署，不移动既有发行标签，不修改个人资料库。原会话只作历史证据。

运维工作根为本仓库主检出，记录仅在 .agents/skills-hub/ops。接续[总编排](../../../dev/changes/2026-12-22-workbench-delivery-program/program.md)的共同终验 A24，按[发布手册](../../projects/huhu/github/runbook.md)执行。前次记录见 [v0.0.23](../2026-12-22-huhu-v0.0.23/summary.md)。执行时先核最新正式版、远端分支、标签、草稿和权限。版本、候选 SHA、实际作业编号与制品摘要以本次步骤记录为准。

发布前逐条证明登记分支已进入产品主线与远端，确认 Windows、macOS、Linux 桌面与 Linux 服务端共五个附件和唯一清单一一对应。核对每份 SHA-256、说明、公开和最新正式版指向。失败、回执不明或待验时按原引用查询，暂停依赖动作并记录恢复条件。发布后归档、复盘和长期知识再推 main，产品标签保持原提交。
