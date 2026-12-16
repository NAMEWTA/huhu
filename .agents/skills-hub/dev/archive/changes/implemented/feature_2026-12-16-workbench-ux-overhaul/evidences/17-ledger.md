# 17 账本筛选、期次与报表数据可读

[原票](../tasks/17-ledger.md) · [t1g4/report01.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g4/report01.md) · [整合记录与 CI](../evidence.md#ci)

账本使用业务日，导入时间保留来源时区。动效检查没有覆盖真实第三方导入、跨日记账或完整报表交互。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [motion-adoption.test.tsx](../../../../../../../../plugins/ledger/test/motion-adoption.test.tsx)　22/22 passed，步骤 416
