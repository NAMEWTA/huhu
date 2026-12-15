---
format: ops-run-v1
run_id: 2026-12-15-huhu-v0.0.6
created_at: 2026-12-15T05:50:50.079Z
created_by: release-lead
writer: release-lead
parent_run_id: none
---

# HUHU v0.0.6 发布

用户要求核对开发目录五个 Change，统一提交、推送并发布补丁版，随后归档和提炼项目经验。目标仓库为 NAMEWTA/huhu，基线 main@fa9c20f65，前版 v0.0.5。只在 Windows 本机运行验证，其他平台交 GitHub Actions。保留用户数据、已有发行版和所有历史标签。

确认票据与实现，复核 UI 修正，核对待提交差异和版本。通过 main 和新标签触发 .github/workflows/release.yml。核实工作流、草稿和五个制品的摘要，再发布正式版。出现失败时保留运行编号和日志，修复并按影响复验。
