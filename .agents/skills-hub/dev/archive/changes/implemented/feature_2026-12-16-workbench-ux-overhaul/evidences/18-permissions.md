# 18 网关、主机和设置显示有效权限

[原票](../tasks/18-permissions.md) · [t1g5/report01.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g5/report01.md) · [整合记录与 CI](../evidence.md#ci)

权限和保险箱相关测试通过。真实主机密钥核对、跨 UTC 零点刷新及跨平台凭据恢复仍需独立取证。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [SshHostGrants.test.tsx](../../../../../../../../packages/workbench/src/gateway/SshHostGrants.test.tsx)　1/1 passed，步骤 407
- [personal-workspace.test.tsx](../../../../../../../../plugins/safe/test/personal-workspace.test.tsx)　23/23 passed，步骤 403
