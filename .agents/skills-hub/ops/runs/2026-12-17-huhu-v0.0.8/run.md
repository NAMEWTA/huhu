---
format: ops-run-v1
run_id: 2026-12-17-huhu-v0.0.8
created_at: 2026-12-17T01:52:42Z
created_by: release-lead
writer: release-lead
parent_run_id: none
---

# HUHU v0.0.8 发布

用户明确授权修复 `v0.0.8` 前两轮发行失败（`49776432636`、`49809897225`）后重新发布 `v0.0.8`（并授权重打未成稿的 `v0.0.8` 标签与公开正式版本）。基线 `NAMEWTA/huhu` 前版 `v0.0.7`，经修复提交 `f4b01a2c9` 与 `92e21af32` 收敛至最终产品提交 `92e21af3269ed9b9bf13b1d88f9451ba05815481`。

执行标准 `.github/workflows/release.yml` 完整三平台桌面打包与包内 E2E、Linux 全量 `pnpm test` 及 Linux 服务端解包验证。5 个作业全部通过并生成草稿 `485744137` 后，下载 `SHA256SUMS.txt` 逐项核对全部 5 份安装包 GitHub 摘要一致，随后公开发布并回读 `Latest` 状态。
