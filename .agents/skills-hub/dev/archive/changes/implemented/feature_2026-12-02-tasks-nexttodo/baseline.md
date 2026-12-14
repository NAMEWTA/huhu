# Huhu 现状与切换面

核对于 2026-12-02，主检出 `df59a4262ebfc7c8edba386fc43aaeb1f005f4d6`。以下是源码读取得到的现状。运行候选和产品验收记在未来实施票中。

| 当前入口 | 现行机制 | 拟变更与应保留的约束 |
| --- | --- | --- |
| [任务文件契约](../../../../../../../packages/contracts/src/kinds/task.ts) · [DTO](../../../../../../../packages/contracts/src/dto/task.ts) · [TasksService](../../../../../../../plugins/tasks/src/engine/service.ts) | schema 2。类型 human/agent，状态 not_started/in_progress/completed。另有 completedAt、日期型 due、派发时刻 availableAt、单个 project、标签、可信 origin、Markdown 正文和评论。 | 新任务文件版本一次切换到二态。完成才有 completedAt。保持 id、文件级版本、输入修订、创建来源和正文区段边界。项目未发布，旧格式不读不迁移，保留用户文件。 |
| [工作台](../../../../../../../plugins/tasks/src/ui/TasksModule.tsx) · [列表/看板/月历](../../../../../../../plugins/tasks/src/ui/TaskViews.tsx) · [详情](../../../../../../../plugins/tasks/src/ui/TaskDetail.tsx) | 默认全部。行首三态菜单、三组列表、三列拖动看板。日历按自己的截止日。详情可复制、编辑、删除、写评论和处理执行。 | 替换旧状态入口和状态看板。沿用详情打开、任务编辑、资源跳转等成熟路径，使用 NextTodo 的首页与文件夹视图。 |
| [状态写入与撤销](../../../../../../../plugins/tasks/src/ui/useTaskStatusChanges.ts) · [服务](../../../../../../../plugins/tasks/src/engine/service.ts) | 列表可做 5 秒本地预览，离开时 flush。服务端带 expectedVersion 写入。已完成 Agent 任务重开时根据活动运行决定 status，若无活动运行可递增 inputRevision。 | 分清撤销未提交动作与事后重开。重开统一返回未完成，另行处理活动/未知运行、已结束的派遣意图。 |
| [选择任务与派发](../../../../../../../plugins/tasks/src/engine/dispatch.ts) · [派发存储](../../../../../../../plugins/tasks/src/engine/dispatch-store.ts) · [回执模式](../../../../../../../packages/contracts/src/task-dispatch.ts) | accept 先落 pending。finishSending 收到执行器肯定回执时落 running，linkTask 再调用 recordDispatchAccepted 写三态任务和系统评论。可能出现 sending/unknown。已有读取、重试、取消、停止、问答、结果递送路径。 | 改掉以任务状态承载受理事实的写入，保留可信凭据、原 runId、重试身份、所有权与审计。特别区分「已经排队」和「已经送达 Agent」。 |
| [扫描](../../../../../../../plugins/automations/src/engine/scan.ts) · [发生记录](../../../../../../../plugins/automations/src/engine/task-scan-occurrences.ts) · [活动观察](../../../../../../../plugins/automations/src/engine/index.ts) | classify 先硬筛 not_started，再按标签、availableAt、窗口、结构、空间和执行环境判断。发生冻结和实际送出另有复核。观察同时使用任务和执行状态。 | 统一前置/可做资格，再叠加已经占用、已处理输入及原环境门槛。改任务观察条件和编辑器。会话的运行/等待词汇仍有独立意义。 |
| [任务提醒](../../../../../../../plugins/tasks/src/ui/TaskReminderPlans.tsx) · [统一计划所有者](../../../../../../../plugins/automations/src/engine/task-reminder-plans.ts) · [工作台时区](../../../../../../../plugins/tasks/src/ui/useTaskToday.ts) | 添加提醒写 automations.plans.createTaskReminder，原 intentId 重试。到期前读计划 revision 与任务可用性。计划服务仍有读取旧任务内提醒的分支。 | 保留统一计划、全局时区、跳过关闭任务和真实递送回执。随新契约移除任务内旧提醒字段及其导入路径，统一计划数据归原所有者。 |
| [能力注册与来源](../../../../../../../plugins/tasks/src/engine/index.ts) · [Huhu CLI](../../../../../../../apps/cli/src/main.ts) · [MCP 网关](../../../../../../../packages/kernel/src/server/mcp-http.ts) | CLI 有 tasks create/list/status 与通用 call。tasks.create 可持久幂等。外部 Agent 类型写入、目标选择另有授权，了解执行结果需要相应读取权限。Inbox 转换只取任务 ID。 | 保留人、CLI/MCP、Inbox、规则模板等入口，统一二态与新查询。把 Agent 创建任务和派发任务作为两个动作。不得把桌面专用授权面板暴露给外部。 |
| [首页卡片](../../../../../../../plugins/tasks/src/ui/HomeWidget.tsx) · [桌面摘要](../../../../../../../apps/engine/src/boot.ts) · [状态事件](../../../../../../../packages/contracts/src/events.ts) · [事件文案](../../../../../../../packages/kernel/src/event-log.ts) | 首页和引擎摘要都用两个旧状态并集，事件和 CLI 帮助各自列出状态。Guide、测试、视觉夹具也有文字依赖。 | 同批替换调用方、示例、CLI 帮助和测试。保留首页「全部/今天」自身截止口径及回到同一 ID 的深链。 |
| [语义仓储](../../../../../../../packages/vault/src/semantic/repository.ts) · [多文件操作日志](../../../../../../../packages/vault/src/operations.ts) · [系统删除](../../../../../../../packages/vault/src/system-deletion.ts) | 仓储有按文件版本检查、操作日志、崩溃恢复和系统删除。日志明确只保证多文件操作可解释、可恢复。 | 批量操作和删任务时处理入边/出边，整组对外发布前隔离派发读者。冲突或恢复需要检查时保持可见。具体提交约束见规格。 |

## 共享边界

工作台沿用 `PageLayout`、Huhu 主题和宿主接口。React 渲染器不读 Vault 文件，也不自行投递任务或启动提醒计时器。CLI 只调用可发现/授权的 capability。日历相关读数看 `settings.time.zone`，任务过期按日历日期判断。现有性能 Change 在同一列表和派发回执上有未验证票，后续整合前应复核 HEAD 和接口，两个 Change 分别记录证据。[项目设计规范](../../../../notes/context/design-system.md) · [任务与自动化背景](../../../../notes/context/tasks-and-automations.md) · [效率 Change 任务票](../refactor_2026-12-01-whole-project-efficiency/tasks/11-tasks.md)

Electron 锁定 44.9.1，本次读取随包二进制的 `process.versions.chrome` 得 152.0.7977.167。独立 Web 按 Baseline Widely available。原型只需要本地 HTML、样式及脚本。产品的真实 Electron/Web 入口由 Lead 在未来另行验收。
