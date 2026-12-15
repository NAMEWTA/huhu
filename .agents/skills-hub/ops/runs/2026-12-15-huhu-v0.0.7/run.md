---
format: ops-run-v1
run_id: 2026-12-15-huhu-v0.0.7
created_at: 2026-12-15T11:58:00Z
created_by: release-lead
writer: release-lead
parent_run_id: none
---

# HUHU v0.0.7 发布

用户指定完成 Vault 工作台反馈后归档、提交、推送、发布下一个补丁版，排除全量测试和全量 E2E。基线 NAMEWTA/huhu main@4a98db0ee，前版 v0.0.6。保留已有标签和用户数据。

使用带跳过自动 CI 标记的产品提交，手动触发限本次版本的 release 验收。保留静态检查、三平台桌面打包、包内旅程和 Linux Server，Linux 串行运行受影响单测和指定交互。所有作业成功才创建草稿。核对产品 SHA、五项制品、摘要和非预发布状态后公开。收尾恢复通用工作流。
