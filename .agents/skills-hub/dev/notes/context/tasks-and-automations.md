# 待办任务与自动化

任务是否完成由用户显式决定。Agent 返回结果、停止本轮或关闭会话都不会勾选待办。任务文件、派遣状态和自动化计划分别保存，排查时先用任务 ID 找到相应运行或计划。[产品决定](../../archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/decisions.md)

## 待办、执行与提醒各由谁写

- `.huhu/tasks/items/<标题>--<id>.md` 使用 schema 3。个人和 Agent 待办共用 `open`、`completed` 两态，分别对应空的 `completedAt` 和完成时间。列表与详情共用 `TaskCompletion`，带任务版本提交完成或重开。旧格式进入文件问题列表，保留原文件。[文件契约](../../../../../packages/contracts/src/kinds/task.ts) · [完成控件](../../../../../plugins/tasks/src/ui/TaskRows.tsx) · [写入与状态事件](../../../../../plugins/tasks/src/engine/service.ts)
- 每项待办用一个 `folderId` 归入分类树，左栏和行内路径从同一棵树生成，改名或移动分类后仍能用原 ID 定位。普通 `tags` 可有多个，供查找与自动化筛选。正文的 `<task>` 和执行配置决定输入指纹，`<comments>` 保存讨论与系统记录，追加评论时保留区段外的内容。[分类树](../../../../../plugins/tasks/src/engine/folders.ts) · [输入身份](../../../../../plugins/tasks/src/engine/input.ts)
- 「接下来」按完成状态、前置任务与依赖图或文件问题计算就绪状态。任务创建、更新、展示和调度都已移除 `startAt`，文件契约拒绝含该字段的任务。`order` 保留给内部排序，表单不提供数字排序输入。Agent 的最早派遣时间 `availableAt` 单独参与派遣准入，派发前还要核对执行配置与占用。预览后的前置可能被重开，因此冻结、受理和首次发送都要读当前资格。用户显式提前派发只能越过 `availableAt`。[就绪计算](../../../../../plugins/tasks/src/shared/task-board.ts) · [扫描与首发回归](../../archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/07-dispatch-admission.md)
- [DispatchStore](../../../../../plugins/tasks/src/engine/dispatch-store.ts) 在 Vault 状态目录的 `tasks/dispatches` 保存派遣记录，执行回执保存在 `tasks/receipts`。派发受理、等待、失败和结果写入运行记录及相应评论。输入由 `taskId + inputRevision + inputHash` 识别，重交时按原 `dispatchId` 对账。发送结果未知时保留占用。重开有占用的 Agent 待办沿用原运行，空闲时重开才递增输入修订。回答和补充回到绑定的原会话，终止进程有独立操作。[状态写入](../../../../../plugins/tasks/src/engine/service.ts) · [运行记录](../../../../../plugins/tasks/src/engine/dispatch.ts) · [回执](../../../../../plugins/tasks/src/engine/receipt-inbox.ts)

## 分类、详情与自动保存

父分类按稳定 ID 聚合自身及后代，批选范围限于可见任务。[任务详情](../../../../../plugins/tasks/src/ui/TaskDetail.tsx) 顶部显示执行方式、保存状态和操作菜单。运行中锁定执行方式。Agent 的 CLI 与模型并排，会话与最早派遣时间同组，窄栏改成单列。更换目录或目标时清除不再适用的会话、模型、推理、快速模式与权限选择。详情不再提供底部提醒编辑器、整页保存或源文件「更多信息」入口。

新建任务仍需显式创建。已有任务的[编辑器](../../../../../plugins/tasks/src/ui/TaskEditor.tsx)在逻辑字段失焦或选项变更时串行保存，输入法组合期间延后提交。[detail-draft.ts](../../../../../plugins/tasks/src/ui/detail-draft.ts) 管理草稿会话、差异和合并。切换任务、完成和派遣前通过 `flushTaskDetail` 等待在途写入，使用返回的新版本。写入结果未知时先核对原操作。不同字段可合并，同一字段冲突时保留输入，供用户选择新版或本地修改。

描述下方的[依赖关系卡](../../../../../plugins/tasks/src/ui/TaskDependencyPanel.tsx)分别列出前置与后续任务、数量和就绪状态，支持定位、添加和解除。候选排除自身、重复关系及会成环的任务，提交携带 `graphVersion`。[执行卡](../../../../../plugins/tasks/src/ui/TaskDispatchPanel.tsx)保留问答、定位原会话、停止、重试与新轮次入口，十项容量读数集中在[健康中心](workbench.md#全局新建与派遣资源)。

## 提醒计划

顶部属性卡的[提醒按钮](../../../../../plugins/tasks/src/ui/TaskReminderPlans.tsx)打开锚定列表，按任务读取各页并按计划 ID 去重，暂停项计入总数。新增、编辑、启停和删除确认都在浮层内完成，也可跳到自动化中心。提醒由统一计划保存，任务文件不接受 `reminders` 数组。

任务入口和自动化中心的[独立新建表单](../../../../../plugins/automations/src/ui/TaskReminderEditor.tsx)都支持一次性、每日和每周提醒。一次性记录绝对时刻。周期提醒用资料库时区的开始日期和时分排期，每周只取开始日对应的星期。中心独立新建默认暂停，启用后才按计划递送。跟进动作仍只支持一次。修改按原计划 ID 和修订提交，递送前复核修订、启用状态和任务状态。[动作约束](../../../../../plugins/tasks/src/engine/automation-plans.ts) · [计划编辑字段](../../../../../packages/workbench/src/AutomationPlanFields.tsx)

## 派遣目标与原生历史

Agent 未指定目标时默认新建会话。编辑器与执行卡通过[目标查询](../../../../../plugins/tasks/src/ui/execution-targets.ts)读取 `tasks.dispatch.targets` 的可用状态和拒绝原因。普通启动、受控新建、续用和原生历史恢复分别核验，具体权限见 [Home CLI](agent-launch.md#受控派遣)。显式选择已有会话或原生历史时，Home CLI 在派发前重新核验目标。[目标解析](../../../../../plugins/tasks/src/engine/service.ts) · [目标核验](../../../../../plugins/homecli/src/engine/dispatch.ts)

直接任务恢复限于经过摘要核验的 Linux x64 Codex 0.170.0 和独立受控资料目录。任务冻结 machine、Space 修订、原生 UUID、historyId 和来源修订，恢复同一 thread 和物理 rollout；原请求重交沿原派遣身份对账，不重发正文。恢复进程自己更新 rollout 后，使用已绑定凭据对账，不能把这次更新误判成用户换了来源。默认全局资料目录、其他提供者和其他平台没有这条受理证据，不能用「终端能启动」代替原生派遣资格。[受控配置](../../../../../plugins/homecli/src/engine/codex-dispatch.ts) · [原生桥](../../../../../plugins/homecli/src/engine/codex-dispatch-helper.cjs)

取消前须区分确知未发送与已经发送／结果未知。只有原 Tasks 终态与 Agent 未写入凭据一致时才释放准备好的 helper；首轮输入前同步复核配置、Space 与输入所有权。自动化预览和发生冻结共用 Tasks 的目标资格检查，保留失效或忙的原因。真实 writer 拒绝由原恢复进程返回并绑定签名，不以相同目录代替相同线程来源。[首轮输入](../../../../../plugins/homecli/src/engine/dispatch.ts) · [扫描资格](../../../../../plugins/tasks/src/engine/index.ts)

早期源码桌面 C01 用真实 Codex App Server 生成的 A/B 持久历史验证选择 B、原生问答和一次结果，A 不改、B 保持原 thread、rollout 和 cwd。模型响应为本地夹具，未验证线上模型或交互 TUI 创建来源的步骤。该次原始证据（本机原件 `temp/skills-hub/dev/feature_2026-11-23-closeout-preview-release/integration/legacy-7984bff4/history-rgl-reviewed.json`）

## 计划详情与触发记录

单击普通单元格或按 Enter 打开右侧抽屉。行内按钮、批选与选中文字各自处理。[计划目录](../../../../../plugins/automations/src/ui/PlanDirectory.tsx) 按 `planId` 读取，抽屉先呈现业务标题、状态和受阻原因，再列排期、下次触发、来源、记录和操作。知识计划以阶段命名。间隔按可整除的小时或分钟显示，调度器仍读取原值。在共享表单的「固定条件」展开查看原字段和锁定原因。编辑计划需显式保存，遵守来源锁定和修订检查。删除在末尾，确认默认聚焦取消。

[触发详情](../../../../../plugins/automations/src/ui/OccurrenceDetail.tsx) 按 `occurrenceId` 读取并核对计划归属，直接展示结果、原因和逐项回执。未完成和待核实项优先，按原效果核实或重试。用户无需展开技术字段或辨认内部编号。定时触发的原定时间取自该次记录的 `timing.scheduledFor`，实际开始取自 `actualAt`，缺失时显示「暂无开始记录」。计划改期或移除后仍按原发生展示，禁止用当前计划的下次时间补写历史。[记录列表](../../../../../plugins/automations/src/ui/OccurrenceHistory.tsx) · [抽屉交互用例](../../../../../plugins/automations/test/motion-adoption.test.tsx)

## 自动化与等待人工

- 调度器按已注册动作处理任务扫描、提醒、终端命令与各域的内置计划。预览和提交使用同一计划定义；每次触发生成发生记录，其中的通知、派遣等效果分别结算。来源页和中心按同一个计划 ID 和修订读写。核对某项效果时使用原发生 ID 与效果 ID。[计划契约](../../../../../packages/contracts/src/automation-plan.ts) · [任务来源](../../../../../plugins/tasks/src/engine/automation-plans.ts)
- 固定终端命令的本机批准和拒绝绑定计划修订、命令和目标工作区。仅桌面用户可核对，批准、拒绝和撤销还要复核原决策编号。拒绝后保持受阻，不向 CLI、MCP 或 Web 开放审批。Engine 用发生的 `operationRef` 生成稳定的启动请求标识，重启后据此查原 HC 会话。修改命令或工作区后需重新批准。[终端计划与对账](../../../../../plugins/automations/src/engine/terminal-plan.ts) · [批准存储](../../../../../plugins/automations/src/engine/terminal-approvals.ts)
- `WaitingWatcher` 继续用 Core 事件与快照同步会话等待状态，`waitingTasks` 控制相应提示。原生任务问题的等待和回答以已绑定执行回执为准，状态提示与实际送达各有证据。 [等待监视](../../../../../plugins/homecli/src/engine/waiting.ts) · [任务问答](../../../../../plugins/tasks/src/engine/native-replies.ts)

## 统一计划

- 资料库的 SQLite 计划库保存计划修订、来源对象、用户意图、下次触发、发生和效果。账本、Mail、SSH 与 Versioning 登记各自的动作和内置计划；调度器按设备或连接归属执行。中心和来源页使用预期修订提交，过期修改返回冲突。[持久化结构](../../../../../plugins/automations/src/engine/plan-database.ts) · [计划服务](../../../../../plugins/automations/src/engine/plan-service.ts) · [调度与对账](../../../../../plugins/automations/src/engine/plan-scheduler.ts)
- 插件 engine/shared 代码不得自建周期定时器或直接调用通知回退，由 oxlint 插件 `scripts/lint-scheduling.mjs` 的 `huhu-scheduling/no-private-periodic-timer`、`no-direct-notification-fallback` 强制。ACK、面板租约和已受理运行的收尾不属于业务计划，仍由各自模块处理。
- 暂停或删除计划后，未受理或可取消的动作停止；发送状态未知的动作先按原发生核实，核实为未发也不重新认领旧计划。手动执行使用独立发生，不改原排期。
- 周期检查按计划槽而不是完成时间推算下一次，否则会跳过下一槽（Mail 曾犯此错，`a3fad1df`）。

早期 Linux 固定包已有任务跨日触发、原生问答、回执重交及 CLI/MCP 会话验收。Windows/macOS 安装与系统后端、其他设备及真实 OS 输入法仍在交付验证范围之外。凭据所有权见 [工作台总体](workbench.md#模块凭据与邮件通知)。

2026-11-23 外部工具评论边界补齐：授权后的 CLI/MCP 可给 Agent 任务添加普通讨论，服务端确定评论身份和来源；普通评论不变成执行输入，也不能伪造运行或问题回执。显式派遣、问答与补充仍使用各自能力和原 execution 身份。[评论入口](../../../../../plugins/tasks/src/engine/index.ts) · [回归](../../../../../plugins/tasks/test/persistence-http.test.ts)
