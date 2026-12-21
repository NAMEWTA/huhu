---
format: ops-summary-v1
run_id: 2026-12-21-huhu-v0.0.21
recorded_at: 2026-12-21T07:14:41.461Z
writer: codex
index_targets: NAMEWTA/huhu v0.0.21
index_result: 已公开并核验五份制品，主线 macOS 有一项 SSH 单测失败
---

# HUHU v0.0.21 已发布

[正式版](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.21) 于 2026-12-21T07:10:44Z 公开，产品提交 `f80e5b5ae6a1121327d0ee46e91433ffa3b28c94`。工作台与账本切换不再叠印，报表按数据量展示，统一可见文件选择器并清理重复导航。五份制品与校验清单已在公开前后核对，GitHub 最新正式版已确认。未替换本机应用。

[发行工作流](https://github.com/NAMEWTA/huhu/actions/runs/50743315421) 五个作业成功。Linux 4,547 项单测通过、48 项跳过。三个桌面平台各 6 项打包测试通过、1 项跳过。常规 CI 单列，截至台北时间 15:11 仍在运行。主线 macOS 的一项 SSH 测试失败，同一提交的标签 macOS 单测和 Windows 定向复验通过。首次失败详情见发行记录。

- [本地验证](steps/001-validation.md)
- [产品提交、附注标签及推送](steps/002-integration.md)
- [制品摘要、工作流与限制](steps/003-release.md)
