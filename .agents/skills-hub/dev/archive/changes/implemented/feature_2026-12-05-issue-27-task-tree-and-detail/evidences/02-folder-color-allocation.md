# 02 分类色号与新树存储

代码提交 `f456ee71bc21b8bcca021e38ef51bfe02f85c272`。分类创建、移动、复制、删除和恢复均通过同一份新树文件的版本与游标。旧索引与既有任务文件在用户显式操作前保全。新树可经 Vault Git 同步。第一个色号为 0，前八个消费主题色，第九个起消费扩展色。[原票](../tasks/02-folder-color-allocation.md)

Linux 下 11 个 Vitest 文件逐一通过，共 270 项。覆盖重开、条件写入、两个并发创建、复制与创建竞争、失败回滚、删除最高号后继续分配、只读拒绝、未知归属与损坏树文件。Lead 核对原始输出并运行 `pnpm --filter @huhu/plugin-tasks run typecheck`，退出码 0。[各文件与原始日志](../../../../../../tools/herdr-core/2026-12-05-four-issue-delivery/t2cz/report02.md)

#27 03 的树和排序绑定，以及 #24 04 的 Tasks 动作注册，可分别从上述提交接手各自文件。桌面分类工作流的实际运行见下文，最终宽窄屏原型对照待 UI 确认及接线。

Lead 在独立 Linux 检出 `ac03205859915256c9b113531820c154cf67fc59` 先构建 Electron，再以 Playwright 单 worker 运行「分类色号自动分配，前八项取主题色且第九项使用扩展色」和「多级分类与任务移动」。两项均通过，耗时 11.1 秒。[实际桌面运行](../../../../../../../../temp/skills-hub/dev/2026-12-05-program-issues-21-24-25/runs/tree-ac032058-task-classifications.log)
