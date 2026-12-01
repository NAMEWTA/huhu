# 05 收件转笔记、档案与任务的领域回执的验收记录

已实现两个领域读口并移除核心旧导出。Inbox 服务 13 项、本轮 Engine HTTP 目标转换用例 1 项通过；桌面及 Web 的验证结果见本票下方。

[实施票](../tasks/05-inbox-conversion.md) · [版本与指标](../measurement.md) · [不变量登记表](../invariants.md)

分别执行 `pnpm exec vitest run plugins/inbox/test/service.test.ts` 和 `pnpm exec vitest run apps/engine/test/engine.test.ts -t "inbox/archives"`。Inbox 13/13 通过，包含目标写后回填丢失、重启、错误字段、撤销和插件关闭。HTTP 定向用例 1 项通过，另外 52 项被筛掉。P7 对任务、笔记、档案的值/空值/错误做代码分支对照。

最终集成父提交 `e1da6fd4`，应用差异 SHA-256 为 `4b00c941ae6fc4e8e0a1f3365de650cf3a6383af5f1cbecfa899b5e7af7f4d8e`。从源码重建主进程和 Engine，复用同提交桌面/Web/preload。Playwright 定向运行 `compact-inbox.spec.ts` 的“桌面与 Web 将捕获的 Markdown 直接写入笔记并保留关联”通过。同 Vault 的桌面及受邀 Chromium 写入原文、更改正文和空正文，磁盘文件、处理状态、原输入、目标 ID 与双链断言均通过。
