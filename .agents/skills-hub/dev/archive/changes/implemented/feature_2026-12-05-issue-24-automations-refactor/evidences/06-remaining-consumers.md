# 06 已迁入的四组消费者

Linux Electron 在 `98221e20` 桌面开发构建上串行运行 `pnpm e2e tests/e2e/workflows/automation-consumers.spec.ts --workers=1`。四例均通过，耗时 9.2 秒。

| 消费者 | 生产入口观察 |
| --- | --- |
| Versioning | Git 设置与中心查询到同一对内置同步计划。 |
| Notes | 手动运行的索引阶段保留发生，Wiki 无可用模型时展示对应阻塞。 |
| Ledger | 固定收支条目具有独立日历计划，来源可按预期修订修改，中心保留字段约束。 |
| SSH | 通过本机 SSH 测试服务复用面板连接，按统一计划记录采样发生。 |

四域提交末端 `d9e55951`，九个单文件共 52/52 通过。上述份额不覆盖通用提醒、提示词、专注、观察与无人值守终端的整体验收。[实施与单测](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dj/report02.md) · [四域 Electron 运行](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/consumer-e2e.log)

## 提醒、专注、固定提示词与活动观察

`b79ec255` 与 `2c478845` 接入工作台动作，七个定向文件共 82 项通过。Linux Electron 实跑两例。固定提示词在原工作区只启动一次 HomeCLI，并从历史读到原回执。首页和中心使用同一专注计划与修订，提醒的通知及任务效果可逐项核实。`e1d3f79f` 另恢复了用户在暂停意图下立即运行通用提醒的能力，执行后计划仍暂停。无人值守终端的迁移受 C01 约束。[领域回执](../../../../../../tools/herdr-core/2026-12-10-seven-change-release/t2dh/report03.md) · [两条桌面旅程](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/workbench-action-e2e.log) · [暂停时手动运行](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/reminder-paused.log)

AU03 在 Linux Electron 从一次性任务提醒的真实通知进入发生详情，回读发生 ID、计划 ID 和修订、预定时间与效果，再转到原任务并核对已读状态。单例通过。[通知旅程](../../../../../../../../temp/skills-hub/dev/2026-12-10-seven-release/au03-revision.log)
