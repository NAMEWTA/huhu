# 12 AGY 新建、问答与结果回链

[原票](../tasks/12-agy.md) · [t1g2/report04.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g2/report04.md) · [整合记录与 CI](../evidence.md#ci)

Q6 保留生产阻塞。stock 夹具在 981 失败，修正场景预期后 990 通过。Linux 的 tui 场景返回 controlled_configuration_unavailable，尚未到达预期的 manual_launch_only。未证明真实双向受理。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [agy-dispatch.test.ts](../../../../../../../../plugins/homecli/test/agy-dispatch.test.ts)　14/14 passed（含 Q6 映射修复后复验），步骤 990
