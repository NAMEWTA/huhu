---
format: ops-summary-v1
run_id: 2026-12-15-huhu-v0.0.6
recorded_at: 2026-12-15T06:46:38.037Z
writer: release-lead
index_targets: NAMEWTA/huhu
index_result: v0.0.6 正式发布，5 个制品摘要一致
---

# HUHU v0.0.6

[正式版](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.6) 于 2026-12-15 14:45:47 台北时间发布，产品提交 `a71a44c9fab97b7bb06b76d0c54649ba4cf94772`。四个桌面包和 Linux Server 包摘要一致，桌面包未签名。上一版和所有既有标签均保留。

[本机范围](steps/windows.md) · [首次失败与报告路径更正](steps/mac-first.md) · [重跑、发布及回读](steps/publish.md) · [复盘](../../../dev/archive/changes/implemented/process_2026-12-13-program-system-alignment/retrospective.md)

发行作业全部成功。另一路普通 CI 的账本单测首次失败，修正测试等待后在 Windows 本机通过。普通 CI 的全量运行状态不并入发行结果。
