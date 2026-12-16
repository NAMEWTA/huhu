# 04 详情首项切执行方式，失焦保存与依赖联动

[原票](../tasks/04-task-edit.md) · [t1g2/report03.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g2/report03.md) · [整合记录与 CI](../evidence.md#ci)

目录切换场景在 597 失败，606 复查通过。后续 CI 中，同一文件的无 CLI 场景在切换到 Agent 后期望字段折叠，实际展开。真实中文输入法与写入冲突未实测。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [tasks-module.test.tsx](../../../../../../../../plugins/tasks/test/tasks-module.test.tsx)　90/90 passed，步骤 606
