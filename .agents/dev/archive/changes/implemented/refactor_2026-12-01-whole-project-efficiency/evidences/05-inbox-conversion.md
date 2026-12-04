# 05 收件转笔记、档案与任务的领域回执的验收记录

有证据保留。以 `d9b3eb9a` 为正式基线，笔记、档案和任务的首次转换各创建一次并查证一次目标。笔记写后丢回复仍只查证一次，处理后的重交无目标读取或写入。Lead 已在阶段二候选复测，见文末。

[实施票](../tasks/05-inbox-conversion.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

本轮持共享验证锁运行 `plugins/inbox/test/service.test.ts` 13 项通过，`apps/engine/test/engine.test.ts -t 'inbox/archives'` 1 项通过，52 项筛除。分析针对 `plugins/inbox/src/engine/{index,service}.ts` 及 `apps/engine/src/boot.ts` 的目标域组装，测量脚本为 `temp/dev/2026-12-01-whole-project-efficiency/t296/inbox.mjs`。目标创建和目标查证的授权及观测点目前保留。阶段一候选的桌面/Web 转换与 E2E 尚未复测。

原始 A/A 在 `temp/dev/2026-12-01-whole-project-efficiency/t296/inbox-aa.out`，每侧 9 次。首次笔记两侧 p50 分别为 27.370 / 27.391 ms，重交为 0.696 / 0.738 ms。首次和丢回复的笔记各有 18 次文件读取调用、10 次成功，重交只读取 1 次捕获。已知拒绝时两次检查分别保护绑定撤销和最终回填，将它们合并会跨越不同的外部状态观测点。若生产轨迹显示该分支或全域扫描占主要成本，再调查可验证的一致读取接口。

阶段一前已实现两个领域读口并移除核心旧导出，以下为历史取证。

分别执行 `pnpm exec vitest run plugins/inbox/test/service.test.ts` 和 `pnpm exec vitest run apps/engine/test/engine.test.ts -t "inbox/archives"`。Inbox 13/13 通过，包含目标写后回填丢失、重启、错误字段、撤销和插件关闭。HTTP 定向用例 1 项通过，另外 52 项被筛掉。P7 对任务、笔记、档案的值/空值/错误做代码分支对照。

最终集成父提交 `e1da6fd4`，应用差异 SHA-256 为 `4b00c941ae6fc4e8e0a1f3365de650cf3a6383af5f1cbecfa899b5e7af7f4d8e`。从源码重建主进程和 Engine，复用同提交桌面/Web/preload。Playwright 定向运行 `compact-inbox.spec.ts` 的“桌面与 Web 将捕获的 Markdown 直接写入笔记并保留关联”通过。同 Vault 的桌面及受邀 Chromium 写入原文、更改正文和空正文，磁盘文件、处理状态、原输入、目标 ID 与双链断言均通过。

## Lead 阶段二候选复测（2026-12-04）

本票没有保留产品改动。候选 `7ce75818` 的完整套件通过，收件转换的创建与查证次数沿原实现。[21 结算](21-integration.md)
