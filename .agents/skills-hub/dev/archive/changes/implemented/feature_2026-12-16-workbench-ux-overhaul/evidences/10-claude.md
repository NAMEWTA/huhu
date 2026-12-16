# 10 Claude Code 新建、问答与结果回链

[原票](../tasks/10-claude.md) · [t1g4/report03.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g4/report03.md) · [整合记录与 CI](../evidence.md#ci)

Windows 夹具覆盖双向输入、问题、读授权和停止。Linux 全量中该文件失败。需要先定位启动或协议核验在哪一步中断，真实 Claude 会话未验证。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [claude-dispatch.test.ts](../../../../../../../../plugins/homecli/test/claude-dispatch.test.ts)　13/13 passed（含隔离修复后复验），步骤 1006
