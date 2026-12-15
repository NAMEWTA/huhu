---
format: ops-step-v1
run_id: 2026-12-15-huhu-v0.0.6
step_id: windows
recorded_at: 2026-12-15T06:08:10.465Z
writer: release-lead
---

2026-12-15 14:07 +08:00。五份根报告、42 对本批票据与报告已核对。全库结构通过 36 项、632 对。Windows 隔离桌面串行验证范围见[联合报告](../../../dev/changes/2026-12-13-program-system-alignment/evidences/04-acceptance.md)。P7 比对实测 225 个功能栏图标外框，23 个视图保留 60 张图。前版 macOS CI 发现的 Wiki 删除残留在 Windows 无通知与批量删除时复现，修复后 4 种场景分别通过，保留首轮日志。未将既有硬件、性能和完整套件缺项计入通过。

git push --atomic 同时推送 main 和 v0.0.6。回读只有 main，SHA 为 a71a44c9fab97b7bb06b76d0c54649ba4cf94772，附注标签 04af85bbf83b545303cfa5ca87ad6946da979802 解引用一致。前一正式版 v0.0.5 未变。[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/49476591265) 与普通 CI 分别跟踪。
