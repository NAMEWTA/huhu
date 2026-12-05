# 待办任务与自动化

2026-12-05 按 `main@631db5a1` 核对任务文件、完成状态、派发准入和提醒。用户把 Task 定义为可交给 Agent 的待办，任务是否完成由显式的完成操作决定。阶段一沿同一任务 ID 验过 CLI 创建、派发、回执和人工完成。[产品决定](../../archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/decisions.md) · [跨入口验收](../../archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/10-integrated-acceptance.md)

## 待办、执行与提醒各由谁写

- `Tasks/<标题>--<id>.md` 使用 schema 3。个人和 Agent 待办共用 `open`、`completed` 两态，分别对应空的 `completedAt` 和完成时间。列表与详情共用 `TaskCompletion`，带任务版本提交完成或重开。旧格式进入文件问题列表，保留原文件。[文件契约](../../../../packages/contracts/src/kinds/task.ts) · [完成控件](../../../../plugins/tasks/src/ui/TaskRows.tsx) · [写入与状态事件](../../../../plugins/tasks/src/engine/service.ts)
- 每项待办用一个 `folderId` 归入分类树，左栏和行内路径从同一棵树生成，改名或移动分类后仍能用原 ID 定位。普通 `tags` 可有多个，供查找与自动化筛选。正文的 `<task>` 和执行配置决定输入指纹，`<comments>` 保存讨论与系统记录，追加评论时保留区段外的内容。[分类树](../../../../plugins/tasks/src/engine/folders.ts) · [输入身份](../../../../plugins/tasks/src/shared/input.ts)
- 「接下来」按最早可做时间 `startAt`、前置任务和文件问题计算就绪状态。Agent 派发还要核对 `availableAt`、执行配置与占用。预览后的前置可能被重开，因此冻结、受理和首次发送都要读当前资格。用户显式提前派发只能越过 `availableAt`。[就绪计算](../../../../plugins/tasks/src/shared/task-board.ts) · [扫描与首发回归](../../archive/changes/implemented/feature_2026-12-02-tasks-nexttodo/evidences/07-dispatch-admission.md)
- 派发受理、等待、失败和结果写入运行记录及相应评论。输入由 `taskId + inputRevision + inputHash` 识别，重交时按原 `dispatchId` 对账。发送结果未知时保留占用。重开有占用的 Agent 待办沿用原运行，空闲时重开才递增输入修订。回答和补充回到绑定的原会话，终止进程有独立操作。[状态写入](../../../../plugins/tasks/src/engine/service.ts) · [运行记录](../../../../plugins/tasks/src/engine/dispatch.ts) · [回执](../../../../plugins/tasks/src/engine/receipt-inbox.ts)
- 任务详情将一次性提醒交给 Automations。提醒用任务 ID 关联来源，改期会更新同一计划的修订。递送前重新检查计划修订、启用状态与任务是否仍可用。任务 Markdown 的 schema 会拒绝旧的 `reminders` 字段。[任务详情入口](../../../../plugins/tasks/src/ui/TaskReminderPlans.tsx) · [提醒计划与递送条件](../../../../plugins/automations/src/engine/task-reminder-plans.ts)

## 受控原生历史派遣

Agent 未指定目标时默认新建会话。显式选择已有会话或原生历史时，Home CLI 在派发前重新核验目标。[目标解析](../../../../plugins/tasks/src/engine/service.ts) · [目标核验](../../../../plugins/homecli/src/engine/dispatch.ts)

直接任务恢复当前只开放固定 Linux x64 Codex 0.170.0 与独立受控 private home。任务冻结 machine、Space 修订、原生 UUID、historyId 和来源修订，恢复同一 thread 和物理 rollout；原请求重交沿原派遣身份对账，不重发正文。恢复进程自己更新 rollout 后，使用已绑定凭据对账，不能把这次更新误判成用户换了来源。默认全局 profile、Claude/Pi 和其他平台没有这条受理证据，不能用「终端能启动」代替原生派遣资格。[受控配置](../../../../plugins/homecli/src/engine/codex-dispatch.ts) · [原生桥](../../../../plugins/homecli/src/engine/codex-dispatch-helper.cjs)

取消前须区分确知未发送与已经发送／结果未知。只有原 Tasks 终态与 Agent 未写入凭据一致时才释放准备好的 helper；首轮输入前同步复核配置、Space 与输入所有权。自动化预览和发生冻结共用 Tasks 的目标资格检查，保留失效或忙的原因。真实 writer 拒绝由原恢复进程返回并绑定签名，不以相同目录代替相同线程来源。[首轮输入](../../../../plugins/homecli/src/engine/dispatch.ts) · [扫描资格](../../../../plugins/automations/src/engine/service.ts)

源码桌面 C01 已用真实 Codex App Server 生成的 A/B 持久历史验证选择 B、原生问答和一次结果，A 不改、B 保持原 thread、rollout 和 cwd。模型响应为本地夹具，未验证线上模型或交互 TUI 创建来源的步骤。本轮原始证据（本机原件 `temp/dev/feature_2026-11-23-closeout-preview-release/integration/legacy-7984bff4/history-rgl-reviewed.json`）

## 自动化与等待人工

- 动作仍为 `agent`（任务扫描或独立提示词）、`terminal` 和 `reminder`。**工作台单一全局时区（P02）**：任务提醒、`availableAt`、自动化定时规则、统一计划与内置任务扫描窗口全部动态读取 Vault 全局设置 `settings.time.zone`（不再在规则或日程上保存独立 `trigger.zone`），修改全局时区后实时刷新调度预览与未来触发。删除默认扫描规则会留下标记，显式恢复才重建。 [规则 schema](../../../../packages/contracts/src/kinds/automation.ts) · [默认扫描规则](../../../../plugins/automations/src/engine/default-task-scan.ts)
- 终端规则按 `autorun-<runId>` 对账。现役受保护值由自动化模块按审批和本轮运行解析，再交本机受保护终端；旧 `envRefs` 只作为旧规则识别信息，规则需重新配置。会话的 `hasEnv` 用于输出脱敏及退出后的清理与重试，不能从可编辑的当前规则反推历史。 [终端环境](../../../../plugins/automations/src/engine/terminal-environment.ts) · [运行与释放](../../../../plugins/automations/src/engine/service.ts)
- `WaitingWatcher` 继续用 Core 事件与快照同步会话等待状态，`waitingTasks` 控制相应提示。原生任务问题的等待和回答以已绑定执行回执为准，状态提示与实际送达各有证据。 [等待监视](../../../../plugins/homecli/src/engine/waiting.ts) · [任务问答](../../../../plugins/tasks/src/engine/native-replies.ts)

## 统一计划（2026-11-29 按 `b423453d` 核对）

- 所有用户业务定时都进入自动化插件的统一计划。计划身份是 `planId + revision`（`PlanRefSchema`），来源对象为 `PlanSource { plugin, object }`，归属分 vault/device/connection 三级（`packages/contracts/src/automation-plan.ts`）。账本固定收支、Mail 同步、SSH 监控和 Versioning 通过 `PeriodicPlanSource` 登记（`plugins/automations/src/engine/periodic-plans.ts`），中心与来源页打开的是同一计划和修订，过期修改返回冲突。
- 插件 engine/shared 代码不得自建周期定时器或直接调用通知回退，由 oxlint 插件 `scripts/lint-scheduling.mjs` 的 `huhu-scheduling/no-private-periodic-timer`、`no-direct-notification-fallback` 强制。ACK、面板租约和已受理运行的收尾不属于业务计划，仍由各自模块处理。
- 暂停或删除计划后，未受理或可取消的动作停止；发送状态未知的动作先按原发生核实，核实为未发也不重新认领旧计划。手动执行使用独立发生，不改原排期。
- 周期检查按计划槽而不是完成时间推算下一次，否则会跳过下一槽（Mail 曾犯此错，`a3fad1df`）。

Linux 固定包已有任务跨日触发、原生问答、回执重交及 CLI/MCP 会话验收。Windows/macOS 安装与系统后端、其他设备及真实 OS 输入法仍在交付验证范围之外。凭据所有权见 [工作台总体](workbench.md#模块凭据与邮件通知)。

2026-11-23 外部工具评论边界补齐：授权后的 CLI/MCP 可给 Agent 任务添加普通讨论，服务端确定评论身份和来源；普通评论不变成执行输入，也不能伪造运行或问题回执。显式派遣、问答与补充仍使用各自能力和原 execution 身份。[评论入口](../../../../plugins/tasks/src/engine/index.ts) · [回归](../../../../plugins/tasks/test/persistence-http.test.ts)
