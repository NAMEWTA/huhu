# 15 计划和触发记录可读可改

[原票](../tasks/15-automation.md) · [t1g5/report02.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g5/report02.md) · [整合记录与 CI](../evidence.md#ci)

定向检查覆盖计划展示、目录和动效。CI 的 cron-presets 与 runs-panel 仍有时间文案断言差异。包内自动化运行在派遣原因码处失败。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [plan-presentation.test.ts](../../../../../../../../plugins/automations/test/plan-presentation.test.ts)　2/2 passed，步骤 495
- [plan-directory.test.ts](../../../../../../../../plugins/automations/test/plan-directory.test.ts)　5/5 passed，步骤 565
- [motion-adoption.test.tsx](../../../../../../../../plugins/automations/test/motion-adoption.test.tsx)　22/22 passed，步骤 567
