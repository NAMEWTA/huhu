# 01 共享字阶、时间与抽屉安全区

[原票](../tasks/01-surface.md) · [t1g1/report01.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g1/report01.md) · [整合记录与 CI](../evidence.md#ci)

抽屉安全区和日期控件有组件测试。跨年通知接入共享格式化函数后，仍缺真实窗控、读屏和缩放对照。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [slide-drawer.test.tsx](../../../../../../../../packages/ui/test/slide-drawer.test.tsx)　18/18 passed，步骤 300
- [date-fields.test.tsx](../../../../../../../../packages/ui/test/date-fields.test.tsx)　22/22 passed，步骤 300
- [theme.test.ts](../../../../../../../../packages/ui/test/theme.test.ts)　53/53 passed，步骤 300
- [shared-layout.test.tsx](../../../../../../../../packages/ui/test/shared-layout.test.tsx)　11/11 passed，步骤 300
