---
format: ops-summary-v1
run_id: 2026-12-20-huhu-v0.0.14
recorded_at: 2026-12-20T04:05:12.116Z
writer: codex
index_targets: NAMEWTA/huhu v0.0.14
index_result: 已正式发布，五份制品通过 SHA-256 清单核对
---

# HUHU v0.0.14 发布结果

[正式版](https://github.com/NAMEWTA/huhu/releases/tag/v0.0.14) 于 2026-12-20 12:04:00（UTC+8）公开。发布产品为 70073c2f8。顶栏中央的通知胶囊可展开查看、批量处理通知或进入通知中心。四份桌面安装包和一份 Linux 服务端包均与 SHA-256 清单一致，公开后复核通过。

[源码与提交](steps/001-source.md) · [发行验收与附件摘要](steps/002-release.md) · [Change 与原型](../../../dev/archive/changes/implemented/feature_2026-12-20-notification-island/brief.md)

发行的五个作业均已通过。三个桌面端均通过打包后的通知交互用例。Linux 无头截图缺少中文字形，已注明系统字体要求。常规 CI 独立运行，发布时尚未结束。归档记录随后单独合入 main，保留产品标签。
