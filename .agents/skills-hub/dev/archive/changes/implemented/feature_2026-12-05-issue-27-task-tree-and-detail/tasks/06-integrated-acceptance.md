# 06 验证桌面、窄屏与跨 Change 的任务旅程

**规格与来源**　T01–T13。使用 [T1–T6 共同样例](../spec.md)、[Issue 原文](../source/issue-27.md) 及[决策记录](../decisions.md)。

**直接依赖**　[05](05-inline-detail.md) 提供可编辑详情；[#21 09](../../feature_2026-12-05-issue-21-web-h5-unified-host/tasks/09-deep-links-and-h5.md) 交出窄屏返回与深链。

**交付与验收**　同候选运行 T1–T6 桌面、窄屏与只读路径，验证颜色重开/并发、提醒关联、停用恢复、草稿会话边界。带未保存正文的 T2 在过期后零新提交，核对原在途回执，同 Key 显式恢复或比较冲突、异 Key/Vault 隔离。验证来源改期只更新计划且只读评论零写入，截图聚合和直接编辑并记录行为与副作用。将候选 SHA、测试名、截图、设备与未验证项交给 #21 10，复用已取得的同 SHA 证据。

**主要写入范围**　tests/e2e/workflows/tasks-layout.spec.ts、相应 Tasks 单测；跨宿主整合只由 Lead 执行。跨票写同一文件时使用[批次交接顺序](../../process_2026-12-05-program-issues-21-24-25/program.md)。

**验证入口**　[tasks-layout.spec.ts](../../../../../../../../tests/e2e/workflows/tasks-layout.spec.ts)。Lead 按实际用例逐一串行运行，并把结果对照用户确认版本。 [原型路线与确认范围](../prototype-review.md)
