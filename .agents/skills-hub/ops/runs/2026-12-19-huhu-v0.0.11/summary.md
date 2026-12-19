---
format: ops-summary-v1
run_id: 2026-12-19-huhu-v0.0.11
recorded_at: 2026-12-19T09:57:43.724Z
writer: codex
index_targets: NAMEWTA/huhu
index_result: v0.0.11 正式发布，5 个制品摘要一致
---

# HUHU v0.0.11

[正式版](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.11) 于 2026-12-19 17:46:52（UTC+8）发布并核实为最新正式版。产品提交 4cd008ba8。[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50469287497) 成功，5 个制品的 SHA-256 在发布前后均与清单一致。详见[代码验证](steps/001-source.md)和[制品记录](steps/002-release.md)。桌面安装包未签名，未在用户设备安装或迁移数据。

17:57 复核时，常规[标签 CI](https://github.com/NAMEWTA/huhu/actions/runs/50469287518) 的 macOS 作业有两项单测失败，原[分支 CI](https://github.com/NAMEWTA/huhu/actions/runs/50469287504) 的 Linux 作业有一项采样失败。后续窄屏抽屉高度和测试时序仅更新 main。[新分支 CI](https://github.com/NAMEWTA/huhu/actions/runs/50473404201) 仍待完成。
