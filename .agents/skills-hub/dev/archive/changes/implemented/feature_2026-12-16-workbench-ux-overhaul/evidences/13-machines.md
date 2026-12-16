# 13 远端机器行直接删除并刷新

[原票](../tasks/13-machines.md) · [t1g2/report01.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g2/report01.md) · [整合记录与 CI](../evidence.md#ci)

原回执在活动 Space 和任务候选处受写入范围限制。整合提交补入删除后回退与过滤。机器单测有一项跳过，未在真实断线机器上操作。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [hc-machines.test.ts](../../../../../../../../plugins/homecli/test/hc-machines.test.ts)　11 passed, 1 skipped，步骤 286
- [target-workspaces.test.ts](../../../../../../../../plugins/homecli/test/target-workspaces.test.ts)　22/22 passed，步骤 458
- [tasks-module.test.tsx](../../../../../../../../plugins/tasks/test/tasks-module.test.tsx)　90/90 passed，步骤 606
