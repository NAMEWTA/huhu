# 06 Agent 与模型同排，解释目录授权

[原票](../tasks/06-target.md) · [t1g4/report02.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g4/report02.md) · [整合记录与 CI](../evidence.md#ci)

目录取消、机器过滤和模型清除场景见 597、606。后续 CI 暴露无 CLI 时字段折叠断言失败。未做真实跨机器授权复验。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [tasks-module.test.tsx](../../../../../../../../plugins/tasks/test/tasks-module.test.tsx)　90/90 passed，步骤 606
- [spaces-package.test.ts](../../../../../../../../plugins/homecli/test/spaces-package.test.ts)　7/7 passed，步骤 588
- [target-workspaces.test.ts](../../../../../../../../plugins/homecli/test/target-workspaces.test.ts)　22/22 passed，步骤 458
