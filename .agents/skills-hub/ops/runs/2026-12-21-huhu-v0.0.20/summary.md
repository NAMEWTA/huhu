---
format: ops-summary-v1
run_id: 2026-12-21-huhu-v0.0.20
recorded_at: 2026-12-21T05:14:54.347Z
writer: codex
index_targets: NAMEWTA/huhu v0.0.20
index_result: 已发布并核验五份制品，常规 CI 另行跟踪
---

# HUHU v0.0.20 已发布

[正式版](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.20) 在 2026-12-21T05:13:49Z 公开，对应提交 `8ee5c2ef2503b1bae3546614ceddd3808aa3592b`。本次优化了一本账里添加多个账户、查看余额和按账户记账的路径。版本、标签、安装包诊断与五份制品摘要一致。公开前后均核对清单。未改动本机安装。

发行作业全部成功。Linux 全仓单测 4,547 项通过、48 项跳过。三个桌面平台各有 6 项打包用例通过、1 项凭据用例跳过。截至 2026-12-21 13:14（台北），[主线常规 CI](https://github.com/NAMEWTA/huhu/actions/runs/50730291415) 与 [标签常规 CI](https://github.com/NAMEWTA/huhu/actions/runs/50730292406) 仍在执行。两边的第三方依赖测试和三平台类型检查已通过。常规全量端到端尚无最终结果。

[基线](steps/001-source.md) · [本机验证](steps/002-validation.md) · [集成](steps/003-integration.md) · [制品与检查](steps/004-release.md) · [账本变更归档](../../../dev/archive/changes/implemented/refactor_2026-12-21-ledger-experience/evidence.md)
