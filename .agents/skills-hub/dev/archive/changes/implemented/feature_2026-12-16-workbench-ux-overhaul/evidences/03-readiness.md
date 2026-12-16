# 03 删最早可做时间，保留依赖排序

[原票](../tasks/03-readiness.md) · [t1g2/report02.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g2/report02.md) · [整合记录与 CI](../evidence.md#ci)

实施回执标为受写入范围阻塞。整合提交已移除最早可做时间，任务合同拒绝旧字段，内部排序保留。单测结果不能证明每个 CLI 和桌面调用方。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [task-board.test.ts](../../../../../../../../plugins/tasks/test/task-board.test.ts)　13/13 passed，步骤 319
