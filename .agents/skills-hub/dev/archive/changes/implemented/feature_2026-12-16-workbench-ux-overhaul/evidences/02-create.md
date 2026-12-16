# 02 从任意模块直接建任务或速记

[原票](../tasks/02-create.md) · [t1g3/report02.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g3/report02.md) · [t1g1/report03.md](../../../../../../tools/herdr-core/2026-12-16-ux-overhaul-impl/t1g1/report03.md) · [整合记录与 CI](../evidence.md#ci)

新建菜单焦点与默认插件断言先后失败（700、717），复查分别通过（715、726）。移除的是独立收集插件，邮件 INBOX、任务回执和评论仍保留。未实测跨模块速记与切库。

2026-12-16 根据 Windows 开发工作区的 Vitest 记录补录。步骤号对应[主会话](../retrospective.md#sources)。以下结果仅覆盖当时的文件，最终提交为 `0ab3f4b05`。

- [builtin-plugin-defaults.test.ts](../../../../../../../../packages/kernel/test/builtin-plugin-defaults.test.ts)　1/1 passed，步骤 726
- [command-palette-search.test.tsx](../../../../../../../../packages/workbench/test/command-palette-search.test.tsx)　17/17 passed，步骤 543
- [dashboard-quick.test.tsx](../../../../../../../../packages/workbench/test/dashboard-quick.test.tsx)　4/4 passed，步骤 715
- [public-host.test.ts](../../../../../../../../apps/engine/test/public-host.test.ts)　1/1 passed，步骤 691
