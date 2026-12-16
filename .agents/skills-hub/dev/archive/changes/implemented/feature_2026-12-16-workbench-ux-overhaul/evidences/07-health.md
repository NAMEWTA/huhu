# 07 任务状态简明，健康中心显示容量

[原票](../tasks/07-health.md) · [t1g4/report02.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g4/report02.md) · [整合记录与 CI](../evidence.md#ci)

任务详情移除全局容量卡，健康中心承接资源读数。仍缺切库、插件停用和刷新失败组合下的实机证据。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [system-motion.test.tsx](../../../../../../../../packages/workbench/test/system-motion.test.tsx)　20/20 passed，步骤 482
- [resources.test.ts](../../../../../../../../packages/workbench/test/resources.test.ts)　6/6 passed，步骤 590
- [dispatch-panel.test.tsx](../../../../../../../../plugins/tasks/test/dispatch-panel.test.tsx)　10/10 passed，步骤 592
