---
format: ops-step-v1
run_id: 2026-12-15-huhu-v0.0.7
step_id: windows
recorded_at: 2026-12-15T12:33:42Z
writer: release-lead
---

# Windows 定向验收

基线 main@4a98db0ee，前版 v0.0.6。版本同步后执行 `node scripts/sync-version.mjs --check`。本机由 Lead 按文件串行运行受影响用例，前端另用无头 Edge 测量属性输入。真实桌面交互交给 CI 的隔离显示环境。

Windows 中途发现评论断言仍指向旧位置、Wiki 缺失受管读取授权、工作台仍有旧分栏断言。逐项修复，最后单独重跑原先失败的 6 条 Wiki 用例，全部通过。平台限定和筛选范围外的测试不计成功。未运行全量单测、全量 E2E。

[整合记录](../../../../dev/archive/changes/implemented/feature_2026-12-15-vault-workbench-feedback/evidence.md)列出范围及限制。仓库根 temp/skills-hub/dev/2026-12-15-vault-workbench-feedback 保留本次本地日志。
