---
format: ops-summary-v1
run_id: 2026-12-17-huhu-v0.0.8
recorded_at: 2026-12-17T08:15:00Z
writer: release-lead
index_targets: NAMEWTA/huhu
index_result: v0.0.8 正式发布，5 个制品摘要一致
---

# HUHU v0.0.8

[正式发布](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.8)于 2026-12-17 10:31:03 UTC+8 完成，产品提交 `92e21af3269ed9b9bf13b1d88f9451ba05815481`，附注标签 `v0.0.8` 对象 `85f758be65ff060a8bf04be291b65baed0a1755e`（解引用与产品提交一致）。Windows、macOS、Linux 桌面包及 Linux Server 共 5 个制品与 `SHA256SUMS.txt` 摘要全部匹配。桌面包未签名。

[发行 CI 与普通 CI 核对](steps/ci.md) · [公开版与摘要](steps/publish.md) · [开发复盘](../../../dev/archive/changes/implemented/feature_2026-12-16-workbench-ux-overhaul/retrospective.md)

发行工作流 `49954464776` 全部 5 个作业（含 Linux 全量 `pnpm test`、三平台包内 E2E 与 Linux Server 解包验证）均通过。同一提交触发的普通全量 CI（`49954444218`）中，Ubuntu 全量开发态 E2E（102 失败 / 768 通过）、macOS 单测 `persistence-http.test.ts`（1 失败 / 4474 通过）和 Windows 单测 `workbench-tools.test.ts` 5 秒超时（1 失败 / 4421 通过）留待后续专项清理，单列于步骤记录，不计为通过。
