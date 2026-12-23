---
format: ops-step-v1
run_id: 2026-12-23-huhu-workbench-release
step_id: 001-preflight
recorded_at: 2026-12-23T06:15:16.876Z
writer: codex-lead
---

# 01 · 发布前只读核对

2026-12-23 14:14:48–14:14:59 UTC+8。Windows 主检出 b2897753db77f132313ee6fcda4ee62625c5f18c，执行者 codex-lead。只查现有入口。

- git remote get-url origin 与 gh repo view 确认 https://github.com/NAMEWTA/huhu，默认 main，有管理权限。
- gh api repos/NAMEWTA/huhu/releases/latest 返回 [v0.0.23](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.23)，公开正式版，六个资产。gh release list 最近五条无草稿或预发布。升版前仍须复核全量草稿及目标标签。
- git ls-remote origin 返回 main 为 a00bde66f9691d69227522265ed4734abd863f3b，v0.0.23 附注对象 05fb7d5a523eff8f3e7bbd7ac6349c712d02cdcf 解引用为 81ed9dc1d9374d785c8d5ae99cd5cb6b9af5c0e1。未返回 v0.0.24。按当前基线补丁目标为 0.0.24，未改版本。
- 本地 ci.yml 同时监听 push 和 pull_request。release.yml 汇总 exe、dmg、AppImage、deb、server-linux-amd64.tar.gz 与 SHA256SUMS.txt 后创建草稿。A23 如调整工作流，按产品提交重新核对此清单与触发规则。

本步未推送、未触发工作流、未建立标签或草稿。待 A、B 原票完成、分支收齐，核对执行时基线后按 A24 冻结并验收。
