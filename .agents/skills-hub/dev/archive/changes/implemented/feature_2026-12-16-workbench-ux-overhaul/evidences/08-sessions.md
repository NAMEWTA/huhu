# 08 Home CLI 双行主区与真实标签关闭

[原票](../tasks/08-sessions.md) · [t1g1/report02.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g1/report02.md) · [整合记录与 CI](../evidence.md#ci)

同标签切窗格在 427、438 失败，449 复查通过。审查后增加停止请求未送达的回归，996 通过。另有 waiting-inflight.test.ts 全部跳过（807），进程真实退出和外部接管未实测。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [workspace-canvas.test.tsx](../../../../../../../../plugins/homecli/test/workspace-canvas.test.tsx)　18/18 passed，步骤 418
- [workspace-lifecycle.test.ts](../../../../../../../../plugins/homecli/test/workspace-lifecycle.test.ts)　8/8 passed，步骤 420
- [workbench-motion.test.tsx](../../../../../../../../plugins/homecli/test/workbench-motion.test.tsx)　71/71 passed（含 `NOT_FOUND` 回归复验），步骤 996
