# 06 已迁入的四组消费者

Linux Electron 在 `98221e20` 桌面开发构建上串行运行 `pnpm e2e tests/e2e/workflows/automation-consumers.spec.ts --workers=1`。四例均通过，耗时 9.2 秒。

| 消费者 | 生产入口观察 |
| --- | --- |
| Versioning | Git 设置与中心查询到同一对内置同步计划。 |
| Notes | 手动运行的索引阶段保留发生，Wiki 无可用模型时展示对应阻塞。 |
| Ledger | 固定收支条目具有独立日历计划，来源可按预期修订修改，中心保留字段约束。 |
| SSH | 通过本机 SSH 测试服务复用面板连接，按统一计划记录采样发生。 |

四域提交末端 `d9e55951`，九个单文件共 52/52 通过。上述份额不覆盖通用提醒、提示词、专注、观察与无人值守终端的整体验收。[实施与单测](../../../../system/herdr-core/2026-12-10-seven-change-release/t2dj/report02.md) · [四域 Electron 运行](../../../../../temp/dev/2026-12-10-seven-release/consumer-e2e.log)
