# 七项开发合并后的复杂验证

2026-12-13 用户决定先按开发范围关单和归档，另立本 Change 集中处理未完成的复杂验证。后续候选须包含修复 d740dfbeb6c482dcbe91c8e34face0c14472f11e。复核前测量基准为 `6b67391ec0b2f0e5eae0bcd9c9f880b23fbcb10d`，见[批次结果](../../archive/changes/implemented/process_2026-12-05-program-issues-21-24-25/evidence.md)。当前分支为 `batch/seven-validated-patch`，后续选定候选时先重新确认内容、环境和版本。

本项只收拢验证与由实证定位的缺陷。不要启动全仓性能重构，不包含 #29、#30 或其他独立项目。由用户另决合入 main 和发布，本 Change 不授予该权限。
