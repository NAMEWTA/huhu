# 14 SSH 合一控制栏与可调文件区

[原票](../tasks/14-ssh.md) · [t1g3/report01.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g3/report01.md) · [整合记录与 CI](../evidence.md#ci)

连接抽屉在 375 未收集到用例，415 重跑通过。CI 的 host-sidebar.test.tsx 窄屏焦点失败，Linux 与 macOS 另有 public-resources.engine.test.ts 超时。未实测 SFTP 拖宽与传输组合。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [workspace-device-layout.test.ts](../../../../../../../../plugins/ssh/test/workspace-device-layout.test.ts)　12/12 passed，步骤 369
- [ssh-panels.test.tsx](../../../../../../../../plugins/ssh/test/ssh-panels.test.tsx)　9/9 passed，步骤 372
- [connection-drawer.test.tsx](../../../../../../../../plugins/ssh/test/connection-drawer.test.tsx)　15/15 passed，步骤 415
