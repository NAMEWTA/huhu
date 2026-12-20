# 01 · 在窗口中央查看和处理通知

[规格 N1–N5](../spec.md) · [原型 P1](../prototype-review.md) · [复用来源](../reuse.md)

用户已委托设计，入口和权限清单可用。Lead 独立执行。写入范围为 packages/ui 共享模态呈现、packages/workbench 外壳、通知、packages/workbench-app 实际装配、关联测试及用户文档。启动页和非通知面板保持原行为，通知中心仍复用列表。

- 新控件既能看未读也能在无未读时展开。按 P1 核对视觉中心、长库名、拖动、快捷键、焦点、触控及错误反馈。逐条进入任务、邮件和计划沿用原上下文。清除前后回读未读状态。
- 在 system-motion.test.tsx 与 slide-drawer.test.tsx 查互斥、回焦、回执、失败和减动。定向 Playwright 覆盖真实 Web 的窄宽、列表、管理分区、来源和重开。Electron 窗口与原生对话仅在隔离桌面或 CI 运行。
- 清理旧铃铛位置、右侧呈现与对应断言。核对 README、docs/workbench.md、随包指南和截图版本。验收记录在同名 evidences 文件。
